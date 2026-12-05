import { Injectable, effect, inject, signal } from '@angular/core';
import { AlmacenService, EstadoGuardado } from './almacen.service';
import { apiClave, apiUrl, guardarServidor } from './config';

export type EstadoSync = 'local' | 'conectando' | 'sincronizado' | 'guardando' | 'sin-conexion' | 'clave' | 'error';

const CLAVE_VERSION = 'servidor/version';
const CLAVE_PENDIENTE = 'servidor/pendiente';
const ESPERA_ENVIO_MS = 1200;
const CADA_MS = 20_000;

/**
 * Comparte el almacén entre móviles y PC a través de la API propia (api/, Cloudflare Worker + D1).
 * Sin servidor configurado no hace nada: cada dispositivo sigue con sus datos en local.
 *
 * Modelo sencillo para la primera prueba: se guarda el almacén entero con un nº de versión.
 * Si otro dispositivo guardó antes (409), se carga su versión y se avisa.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly almacen = inject(AlmacenService);

  readonly estado = signal<EstadoSync>('local');
  readonly aviso = signal('');
  readonly ultima = signal<Date | null>(null);

  private version = Number(leer(CLAVE_VERSION) ?? 0);
  /** JSON que sabemos que coincide con el servidor */
  private sincronizado = '';
  private temporizador?: ReturnType<typeof setTimeout>;
  private ocupado = false;

  constructor() {
    effect(() => {
      const json = JSON.stringify(this.almacen.instantanea());
      if (!this.activo() || json === this.sincronizado || this.estado() === 'conectando') return;
      escribir(CLAVE_PENDIENTE, '1');
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => this.enviar(), ESPERA_ENVIO_MS);
    });
    setInterval(() => {
      if (document.visibilityState === 'visible') this.refrescar();
    }, CADA_MS);
    addEventListener('online', () => this.refrescar());
    addEventListener('focus', () => this.refrescar());
    this.conectar();
  }

  /** Sube lo pendiente o trae lo nuevo; si nunca llegó a conectar, lo reintenta. */
  refrescar(): void {
    if (!this.activo() || this.ocupado) return;
    if (!this.sincronizado) this.conectar();
    else if (JSON.stringify(this.almacen.instantanea()) !== this.sincronizado) this.enviar();
    else this.traer();
  }

  activo(): boolean {
    return !!apiUrl() && !!apiClave();
  }

  servidor(): { url: string; clave: string } {
    return { url: apiUrl(), clave: apiClave() };
  }

  /** Guarda URL y clave en este dispositivo y conecta. */
  async configurar(url: string, clave: string): Promise<void> {
    guardarServidor(url, clave);
    this.version = 0;
    escribir(CLAVE_VERSION, '0');
    await this.conectar();
  }

  async conectar(): Promise<void> {
    this.aviso.set('');
    if (!this.activo()) {
      this.estado.set('local');
      return;
    }
    this.estado.set('conectando');
    await this.traer(true);
  }

  /** Trae los cambios de otros dispositivos. */
  async traer(inicio = false): Promise<void> {
    if (!this.activo() || this.ocupado || (!inicio && this.estado() === 'conectando')) return;
    if (!inicio && JSON.stringify(this.almacen.instantanea()) !== this.sincronizado) return; // hay un envío pendiente
    this.ocupado = true;
    try {
      const r = await this.pedir('GET');
      if (!r) return;
      const s = (await r.json()) as { version: number; datos: EstadoGuardado | null };
      const pendiente = leer(CLAVE_PENDIENTE) === '1';
      if (!s.datos) {
        // Servidor vacío: se sube lo de este dispositivo
        this.version = 0;
        this.ocupado = false;
        await this.enviar(true);
        return;
      }
      if (inicio && pendiente && s.version === this.version) {
        // Hay cambios de este dispositivo sin subir y nadie más ha guardado: se suben
        this.ocupado = false;
        await this.enviar(true);
        return;
      }
      if (s.version !== this.version || inicio) {
        if (inicio && pendiente && s.version !== this.version) {
          this.aviso.set('Había cambios en este dispositivo sin subir y otro dispositivo guardó antes: se ha cargado la versión del servidor.');
        }
        this.aplicar(s.datos, s.version);
      }
      this.estado.set('sincronizado');
      this.ultima.set(new Date());
    } finally {
      this.ocupado = false;
    }
  }

  private async enviar(forzar = false): Promise<void> {
    if (!this.activo()) return;
    if (this.ocupado) {
      this.temporizador = setTimeout(() => this.enviar(forzar), ESPERA_ENVIO_MS);
      return;
    }
    const datos = this.almacen.instantanea();
    const json = JSON.stringify(datos);
    if (!forzar && json === this.sincronizado) return;
    this.ocupado = true;
    this.estado.set('guardando');
    try {
      const r = await this.pedir('PUT', { version: this.version, datos });
      if (!r) return;
      if (r.status === 409) {
        const s = (await r.json()) as { version: number; datos: EstadoGuardado };
        this.aviso.set('Otro dispositivo guardó cambios a la vez: se ha cargado su versión. Revisa tu último cambio.');
        this.aplicar(s.datos, s.version);
      } else {
        const s = (await r.json()) as { version: number };
        this.version = s.version;
        escribir(CLAVE_VERSION, String(s.version));
        this.sincronizado = json;
        escribir(CLAVE_PENDIENTE, '0');
      }
      this.estado.set('sincronizado');
      this.ultima.set(new Date());
    } finally {
      this.ocupado = false;
    }
  }

  private aplicar(datos: EstadoGuardado, version: number): void {
    this.almacen.importar(datos);
    this.sincronizado = JSON.stringify(this.almacen.instantanea());
    this.version = version;
    escribir(CLAVE_VERSION, String(version));
    escribir(CLAVE_PENDIENTE, '0');
  }

  /** Devuelve la respuesta, o null si falló (y deja el estado puesto). */
  private async pedir(metodo: 'GET' | 'PUT', cuerpo?: unknown): Promise<Response | null> {
    try {
      const r = await fetch(`${apiUrl()}/estado`, {
        method: metodo,
        headers: { Authorization: `Bearer ${apiClave()}`, 'Content-Type': 'application/json' },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      if (r.status === 401) {
        this.estado.set('clave');
        return null;
      }
      if (!r.ok && r.status !== 409) {
        this.estado.set('error');
        this.aviso.set(`El servidor respondió ${r.status}`);
        return null;
      }
      return r;
    } catch {
      this.estado.set('sin-conexion');
      return null;
    }
  }
}

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function escribir(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* sin almacenamiento */
  }
}
