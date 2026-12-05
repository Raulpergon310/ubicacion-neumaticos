import { Injectable, computed, effect, signal } from '@angular/core';
import { CodigoLeido } from './codigos';
import { NEUMATICOS_MOCK } from './datos-mock';
import { Movimiento, Neumatico, Pasillo, ReglaColocacion } from './models';

export const PLAZAS_POR_HUECO = 8;
export const MODULOS = 4;
export const ALTURAS = 3;
const ANTIGUEDAD_MAX_ANIOS = 5;
const CLAVE_STORAGE = 'almacen-neumaticos/v1';

/** Mapa de códigos de velocidad → km/h */
const VELOCIDADES: Record<string, number> = {
  L: 120, M: 130, N: 140, P: 150, Q: 160, R: 170, S: 180, T: 190, U: 200, H: 210, V: 240, W: 270, Y: 300,
};

/** Índice de carga → kg (rango habitual en turismo / SUV / furgoneta) */
const CARGAS: Record<number, number> = {
  70: 335, 71: 345, 72: 355, 73: 365, 74: 375, 75: 387, 76: 400, 77: 412, 78: 425, 79: 437,
  80: 450, 81: 462, 82: 475, 83: 487, 84: 500, 85: 515, 86: 530, 87: 545, 88: 560, 89: 580,
  90: 600, 91: 615, 92: 630, 93: 650, 94: 670, 95: 690, 96: 710, 97: 730, 98: 750, 99: 775,
  100: 800, 101: 825, 102: 850, 103: 875, 104: 900, 105: 925, 106: 950, 107: 975, 108: 1000,
  109: 1030, 110: 1060, 111: 1090, 112: 1120, 113: 1150, 114: 1180, 115: 1215, 116: 1250,
};

export type DatosAlta = Omit<Neumatico, 'id' | 'stock' | 'hueco'> & { cantidad: number };

interface EstadoGuardado {
  neumaticos: Neumatico[];
  movimientos: (Omit<Movimiento, 'fecha'> & { fecha: string })[];
}

/**
 * Estado del almacén. Vive en signals y se guarda en el propio dispositivo
 * (localStorage), así que sobrevive a recargas. Sin backend todavía.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenService {
  readonly reglas: ReglaColocacion[] = [
    { etiqueta: 'Llanta R13 – R14', min: 0, max: 14, pasillo: 'A' },
    { etiqueta: 'Llanta R15 – R16', min: 15, max: 16, pasillo: 'B' },
    { etiqueta: 'Llanta R17 o más', min: 17, max: 99, pasillo: 'C' },
  ];

  readonly pasillos: Pasillo[] = ['A', 'B', 'C'];

  private readonly _neumaticos = signal<Neumatico[]>([]);
  private readonly _movimientos = signal<Movimiento[]>([]);

  readonly neumaticos = this._neumaticos.asReadonly();
  readonly movimientos = this._movimientos.asReadonly();

  readonly ultimosMovimientos = computed(() =>
    this._movimientos()
      .slice(0, 5)
      .map((m) => ({ ...m, neumatico: this.porId(m.neumaticoId) }))
      .filter((m) => !!m.neumatico),
  );

  constructor() {
    if (!this.cargar()) this.restablecer();
    effect(() => this.guardar(this._neumaticos(), this._movimientos()));
  }

  // ---------- consultas ----------

  porId(id: string): Neumatico | undefined {
    return this._neumaticos().find((n) => n.id === id);
  }

  /** Busca por EAN o nº EPREL exacto. */
  buscarPorCodigo(codigo: CodigoLeido | string): Neumatico | undefined {
    const valor = (typeof codigo === 'string' ? codigo : codigo.valor).trim();
    if (!valor) return undefined;
    return this._neumaticos().find((n) => n.ean === valor || n.eprel === valor);
  }

  /** Búsqueda libre por medida, marca, modelo, EAN o hueco. */
  buscar(texto: string): Neumatico[] {
    const t = normalizar(texto);
    if (!t) return this._neumaticos();
    return this._neumaticos().filter((n) =>
      normalizar(`${medida(n)} ${medidaCompacta(n)} ${n.marca} ${n.modelo} ${n.ean} ${n.eprel} ${n.hueco}`).includes(t),
    );
  }

  enHueco(codigoHueco: string): Neumatico | undefined {
    return this._neumaticos().find((n) => n.hueco === codigoHueco);
  }

  reglaPara(llanta: number): ReglaColocacion | undefined {
    return this.reglas.find((r) => llanta >= r.min && llanta <= r.max);
  }

  esViejo(n: Neumatico): boolean {
    return !!n.dotAnio && new Date().getFullYear() - n.dotAnio > ANTIGUEDAD_MAX_ANIOS;
  }

  kg(indice: number): number | undefined {
    return CARGAS[indice];
  }

  kmh(codigo: string): number | undefined {
    return VELOCIDADES[codigo];
  }

  /**
   * Hueco libre para una medida nueva: pasillo según la regla de llanta y,
   * dentro del pasillo, el hueco vacío más cercano a otros de la misma medida.
   */
  huecoSugerido(anchoPerfil: string, llanta: number): string | null {
    const regla = this.reglaPara(llanta);
    if (!regla) return null;
    const p = regla.pasillo;
    const ocupados = new Set(this._neumaticos().map((n) => n.hueco));
    const libres: string[] = [];
    for (let modulo = 1; modulo <= MODULOS; modulo++) {
      for (let altura = ALTURAS; altura >= 1; altura--) {
        const c = codigoHueco(p, modulo, altura);
        if (!ocupados.has(c)) libres.push(c);
      }
    }
    if (!libres.length) return null;
    const vecinos = this._neumaticos()
      .filter((n) => n.hueco.startsWith(p + '-') && n.anchoPerfil === anchoPerfil && n.llanta === llanta)
      .map((n) => Number(n.hueco.split('-')[1]));
    if (!vecinos.length) return libres[0];
    const distancia = (c: string) => Math.min(...vecinos.map((v) => Math.abs(Number(c.split('-')[1]) - v)));
    return [...libres].sort((a, b) => distancia(a) - distancia(b))[0];
  }

  // ---------- cambios ----------

  /** Registra entrada (+) o salida (−) de unidades. */
  registrar(id: string, cantidad: number): void {
    const n = this.porId(id);
    if (!n || cantidad === 0) return;
    const nuevoStock = Math.max(0, n.stock + cantidad);
    const real = nuevoStock - n.stock;
    if (real === 0) return;
    this._neumaticos.update((lista) => lista.map((x) => (x.id === id ? { ...x, stock: nuevoStock } : x)));
    this._movimientos.update((m) => [{ neumaticoId: id, cantidad: real, hueco: n.hueco, fecha: new Date() }, ...m].slice(0, 200));
  }

  /** Da de alta una referencia nueva en el hueco indicado y registra la entrada. */
  alta(datos: DatosAlta, hueco: string): Neumatico {
    const { cantidad, ...resto } = datos;
    const id = datos.ean || (datos.eprel ? `eprel-${datos.eprel}` : `ref-${Date.now()}`);
    const nuevo: Neumatico = { ...resto, id, hueco, stock: 0 };
    this._neumaticos.update((l) => [...l.filter((x) => x.id !== id), nuevo]);
    this.registrar(id, cantidad);
    return this.porId(id)!;
  }

  /** Borra todo lo guardado y vuelve a los datos de ejemplo. */
  restablecer(): void {
    this._neumaticos.set(NEUMATICOS_MOCK.map((n) => ({ ...n, verificadoEprel: true })));
    this._movimientos.set([
      { neumaticoId: '3528704567891', cantidad: 4, hueco: 'B-03-2', fecha: new Date() },
      { neumaticoId: '8808563411111', cantidad: -2, hueco: 'C-01-1', fecha: new Date() },
    ]);
  }

  /** Deja el almacén vacío para empezar a usarlo de verdad. */
  vaciar(): void {
    this._neumaticos.set([]);
    this._movimientos.set([]);
  }

  // ---------- persistencia ----------

  private cargar(): boolean {
    try {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      if (!raw) return false;
      const e = JSON.parse(raw) as EstadoGuardado;
      this._neumaticos.set(e.neumaticos ?? []);
      this._movimientos.set((e.movimientos ?? []).map((m) => ({ ...m, fecha: new Date(m.fecha) })));
      return true;
    } catch {
      return false;
    }
  }

  private guardar(neumaticos: Neumatico[], movimientos: Movimiento[]): void {
    try {
      const e: EstadoGuardado = {
        neumaticos,
        movimientos: movimientos.map((m) => ({ ...m, fecha: m.fecha.toISOString() })),
      };
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(e));
    } catch {
      /* almacenamiento no disponible (modo privado, etc.): seguimos en memoria */
    }
  }
}

export function codigoHueco(pasillo: string, modulo: number, altura: number): string {
  return `${pasillo}-${String(modulo).padStart(2, '0')}-${altura}`;
}

export function medida(n: Pick<Neumatico, 'anchoPerfil' | 'llanta' | 'indiceCarga' | 'codigoVelocidad' | 'xl' | 'c'>): string {
  return `${n.anchoPerfil} R${n.llanta}${n.c ? 'C' : ''} ${n.indiceCarga}${n.codigoVelocidad}${n.xl ? ' XL' : ''}`;
}

function medidaCompacta(n: Neumatico): string {
  return `${n.anchoPerfil.replace('/', '')}${n.llanta} ${n.anchoPerfil}r${n.llanta}`;
}

export function describirHueco(codigo: string): string {
  const [pasillo, modulo, altura] = codigo.split('-');
  return `Pasillo ${pasillo} · módulo ${Number(modulo)} · altura ${Number(altura)}`;
}

function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}
