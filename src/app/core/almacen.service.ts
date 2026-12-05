import { Injectable, computed, effect, signal } from '@angular/core';
import { CodigoLeido } from './codigos';
import { NEUMATICOS_MOCK, UBICACIONES_MOCK, ZONAS_MOCK } from './datos-mock';
import { Movimiento, Neumatico, Ubicacion } from './models';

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

export const SIN_ZONA = 'Sin zona';

export interface EstadoGuardado {
  neumaticos: Neumatico[];
  movimientos: (Omit<Movimiento, 'fecha'> & { fecha: string })[];
  zonas?: string[];
  ubicaciones?: Ubicacion[];
}

export interface Sugerencia {
  codigo: string;
  motivo: string;
}

/**
 * Estado del almacén. Vive en signals y se guarda en el propio dispositivo
 * (localStorage), así que sobrevive a recargas. Sin backend todavía.
 *
 * Las ubicaciones son las del taller (la etiqueta del larguero: A-753, T-01…), agrupadas por zonas
 * (Tienda, Rampa…). En una ubicación caben varias referencias.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenService {
  private readonly _neumaticos = signal<Neumatico[]>([]);
  private readonly _movimientos = signal<Movimiento[]>([]);
  private readonly _zonas = signal<string[]>([]);
  private readonly _ubicaciones = signal<Ubicacion[]>([]);

  readonly neumaticos = this._neumaticos.asReadonly();
  readonly movimientos = this._movimientos.asReadonly();
  readonly zonas = this._zonas.asReadonly();
  readonly ubicaciones = this._ubicaciones.asReadonly();

  readonly ultimosMovimientos = computed(() =>
    this._movimientos()
      .slice(0, 5)
      .map((m) => ({ ...m, neumatico: this.porId(m.neumaticoId) }))
      .filter((m) => !!m.neumatico),
  );

  /** Zonas que se muestran (incluye "Sin zona" sólo si hay ubicaciones en ella) */
  readonly zonasVisibles = computed(() => {
    const z = [...this._zonas()];
    if (this._ubicaciones().some((u) => u.zona === SIN_ZONA) && !z.includes(SIN_ZONA)) z.push(SIN_ZONA);
    return z;
  });

  /** Todo el estado en forma serializable (lo que se guarda en el dispositivo y en el servidor). */
  readonly instantanea = computed<EstadoGuardado>(() => ({
    neumaticos: this._neumaticos(),
    movimientos: this._movimientos().map((m) => ({ ...m, fecha: m.fecha.toISOString() })),
    zonas: this._zonas(),
    ubicaciones: this._ubicaciones(),
  }));

  constructor() {
    if (!this.cargar()) this.restablecer();
    effect(() => this.guardar());
  }

  /** Sustituye todo el estado (p. ej. con lo que viene del servidor). */
  importar(e: EstadoGuardado): void {
    this.aplicar(e);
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

  /** Búsqueda libre por medida, marca, modelo, EAN o ubicación. */
  buscar(texto: string): Neumatico[] {
    const t = normalizar(texto);
    if (!t) return this._neumaticos();
    return this._neumaticos().filter((n) =>
      normalizar(`${medida(n)} ${medidaCompacta(n)} ${n.marca} ${n.modelo} ${n.ean} ${n.eprel} ${n.hueco} ${this.zonaDe(n.hueco)}`).includes(t),
    );
  }

  ubicacion(codigo: string): Ubicacion | undefined {
    const c = normalizarCodigo(codigo);
    return this._ubicaciones().find((u) => u.codigo === c);
  }

  zonaDe(codigo: string): string {
    return this.ubicacion(codigo)?.zona ?? SIN_ZONA;
  }

  /** Referencias guardadas en una ubicación (con o sin stock). */
  contenido(codigo: string): Neumatico[] {
    const c = normalizarCodigo(codigo);
    return this._neumaticos().filter((n) => n.hueco === c);
  }

  ubicacionesDeZona(zona: string): Ubicacion[] {
    return this._ubicaciones()
      .filter((u) => u.zona === zona)
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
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
   * Dónde poner una medida nueva:
   * 1. donde ya hay neumáticos de la misma medida (mejor si son de la misma marca),
   * 2. donde hay otros de la misma llanta,
   * 3. la última ubicación usada.
   */
  ubicacionSugerida(anchoPerfil: string, llanta: number, marca = ''): Sugerencia | null {
    const conStock = this._neumaticos().filter((n) => n.stock > 0 && n.hueco);
    const misma = conStock.filter((n) => n.anchoPerfil === anchoPerfil && n.llanta === llanta);
    if (misma.length) {
      const deMarca = misma.find((n) => marca && n.marca.toLowerCase() === marca.toLowerCase());
      const n = deMarca ?? masRepetida(misma);
      return { codigo: n.hueco, motivo: `Junto a los otros ${anchoPerfil} R${llanta}` };
    }
    const llantaIgual = conStock.filter((n) => n.llanta === llanta);
    if (llantaIgual.length) return { codigo: masRepetida(llantaIgual).hueco, motivo: `Con otros de llanta R${llanta}` };
    const ultimo = this._movimientos().find((m) => m.cantidad > 0 && m.hueco);
    if (ultimo) return { codigo: ultimo.hueco, motivo: 'Última ubicación usada' };
    return null;
  }

  // ---------- cambios de stock ----------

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

  /** Da de alta una referencia nueva en la ubicación indicada y registra la entrada. */
  alta(datos: DatosAlta, codigoUbicacion: string, zonaNueva?: string): Neumatico {
    const hueco = this.asegurarUbicacion(codigoUbicacion, zonaNueva);
    const { cantidad, ...resto } = datos;
    const id = datos.ean || (datos.eprel ? `eprel-${datos.eprel}` : `ref-${Date.now()}`);
    const nuevo: Neumatico = { ...resto, id, hueco, stock: 0 };
    this._neumaticos.update((l) => [...l.filter((x) => x.id !== id), nuevo]);
    this.registrar(id, cantidad);
    return this.porId(id)!;
  }

  /** Cambia un neumático de ubicación. */
  mover(id: string, codigoUbicacion: string, zonaNueva?: string): void {
    const hueco = this.asegurarUbicacion(codigoUbicacion, zonaNueva);
    this._neumaticos.update((l) => l.map((n) => (n.id === id ? { ...n, hueco } : n)));
  }

  // ---------- ubicaciones y zonas ----------

  /** Crea la ubicación si no existe y devuelve su código normalizado. */
  asegurarUbicacion(codigo: string, zona?: string): string {
    const c = normalizarCodigo(codigo);
    if (!c) return c;
    if (!this.ubicacion(c)) {
      const z = zona?.trim() || SIN_ZONA;
      if (z !== SIN_ZONA && !this._zonas().includes(z)) this._zonas.update((zs) => [...zs, z]);
      this._ubicaciones.update((u) => [...u, { codigo: c, zona: z }]);
    }
    return c;
  }

  crearUbicacion(codigo: string, zona: string): string | null {
    const c = normalizarCodigo(codigo);
    if (!c) return 'Escribe el código de la ubicación';
    if (this.ubicacion(c)) return `${c} ya existe (en ${this.zonaDe(c)})`;
    this.asegurarUbicacion(c, zona);
    return null;
  }

  /** Renombra o cambia de zona una ubicación; los neumáticos que tiene se van con ella. */
  editarUbicacion(codigo: string, nuevoCodigo: string, zona: string): string | null {
    const viejo = normalizarCodigo(codigo);
    const nuevo = normalizarCodigo(nuevoCodigo);
    if (!nuevo) return 'El código no puede estar vacío';
    if (nuevo !== viejo && this.ubicacion(nuevo)) return `${nuevo} ya existe`;
    this._ubicaciones.update((u) => u.map((x) => (x.codigo === viejo ? { codigo: nuevo, zona } : x)));
    if (nuevo !== viejo) {
      this._neumaticos.update((l) => l.map((n) => (n.hueco === viejo ? { ...n, hueco: nuevo } : n)));
      this._movimientos.update((l) => l.map((m) => (m.hueco === viejo ? { ...m, hueco: nuevo } : m)));
    }
    return null;
  }

  borrarUbicacion(codigo: string): string | null {
    const c = normalizarCodigo(codigo);
    if (this.contenido(c).some((n) => n.stock > 0)) return 'Tiene neumáticos con stock. Muévelos antes de borrarla.';
    this._neumaticos.update((l) => l.filter((n) => n.hueco !== c));
    this._ubicaciones.update((u) => u.filter((x) => x.codigo !== c));
    return null;
  }

  crearZona(nombre: string): string | null {
    const z = nombre.trim();
    if (!z) return 'Escribe un nombre';
    if (this.zonasVisibles().some((x) => x.toLowerCase() === z.toLowerCase())) return 'Ya existe esa zona';
    this._zonas.update((zs) => [...zs, z]);
    return null;
  }

  renombrarZona(vieja: string, nueva: string): string | null {
    const z = nueva.trim();
    if (!z) return 'Escribe un nombre';
    if (z !== vieja && this.zonasVisibles().some((x) => x.toLowerCase() === z.toLowerCase())) return 'Ya existe esa zona';
    this._zonas.update((zs) => (zs.includes(vieja) ? zs.map((x) => (x === vieja ? z : x)) : [...zs, z]));
    this._ubicaciones.update((u) => u.map((x) => (x.zona === vieja ? { ...x, zona: z } : x)));
    return null;
  }

  borrarZona(nombre: string): string | null {
    if (this.ubicacionesDeZona(nombre).length) return 'La zona tiene ubicaciones. Bórralas o muévelas antes.';
    this._zonas.update((zs) => zs.filter((x) => x !== nombre));
    return null;
  }

  // ---------- datos ----------

  /** Borra todo lo guardado y vuelve a los datos de ejemplo. */
  restablecer(): void {
    this._neumaticos.set(NEUMATICOS_MOCK.map((n) => ({ ...n, verificadoEprel: true })));
    this._zonas.set([...ZONAS_MOCK]);
    this._ubicaciones.set(UBICACIONES_MOCK.map((u) => ({ ...u })));
    this._movimientos.set([
      { neumaticoId: '3528704567891', cantidad: 4, hueco: 'A-757', fecha: new Date() },
      { neumaticoId: '8808563411111', cantidad: -2, hueco: 'T-02', fecha: new Date() },
    ]);
  }

  /** Deja el almacén sin neumáticos (mantiene zonas y ubicaciones) para empezar a usarlo de verdad. */
  vaciar(): void {
    this._neumaticos.set([]);
    this._movimientos.set([]);
  }

  // ---------- persistencia ----------

  private cargar(): boolean {
    try {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      if (!raw) return false;
      this.aplicar(JSON.parse(raw) as EstadoGuardado);
      return true;
    } catch {
      return false;
    }
  }

  private aplicar(e: EstadoGuardado): void {
    this._neumaticos.set(e.neumaticos ?? []);
    this._movimientos.set((e.movimientos ?? []).map((m) => ({ ...m, fecha: new Date(m.fecha) })));
    if (e.ubicaciones) {
      this._zonas.set(e.zonas ?? []);
      this._ubicaciones.set(e.ubicaciones);
    } else {
      // Datos de la versión anterior (huecos tipo B-03-2): se conservan como ubicaciones "Sin zona"
      this._zonas.set([...ZONAS_MOCK]);
      const codigos = [...new Set((e.neumaticos ?? []).map((n) => n.hueco).filter(Boolean))];
      this._ubicaciones.set(codigos.map((codigo) => ({ codigo, zona: SIN_ZONA })));
    }
  }

  private guardar(): void {
    const e = this.instantanea();
    try {
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(e));
    } catch {
      /* almacenamiento no disponible (modo privado, etc.): seguimos en memoria */
    }
  }
}

/** "a 753" → "A-753"; "t01" → "T01"; quita espacios sobrantes y pone mayúsculas. */
export function normalizarCodigo(codigo: string): string {
  const c = codigo.trim().toUpperCase().replace(/\s+/g, ' ');
  const m = c.match(/^([A-Z]{1,3})[\s-]?(\d+)$/);
  return m ? `${m[1]}-${m[2]}` : c;
}

function masRepetida(lista: Neumatico[]): Neumatico {
  const cuenta = new Map<string, number>();
  for (const n of lista) cuenta.set(n.hueco, (cuenta.get(n.hueco) ?? 0) + n.stock);
  const mejor = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return lista.find((n) => n.hueco === mejor)!;
}

export function medida(n: Pick<Neumatico, 'anchoPerfil' | 'llanta' | 'indiceCarga' | 'codigoVelocidad' | 'xl' | 'c'>): string {
  return `${n.anchoPerfil} R${n.llanta}${n.c ? 'C' : ''} ${n.indiceCarga}${n.codigoVelocidad}${n.xl ? ' XL' : ''}`;
}

function medidaCompacta(n: Neumatico): string {
  return `${n.anchoPerfil.replace('/', '')}${n.llanta} ${n.anchoPerfil}r${n.llanta}`;
}

function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}
