import { Injectable, computed, signal } from '@angular/core';
import { NEUMATICOS_MOCK } from './datos-mock';
import { Movimiento, Neumatico, Pasillo, ReglaColocacion } from './models';

export const PLAZAS_POR_HUECO = 8;
const ANTIGUEDAD_MAX_ANIOS = 5;

/** Mapa de códigos de velocidad → km/h */
const VELOCIDADES: Record<string, number> = {
  Q: 160, R: 170, S: 180, T: 190, U: 200, H: 210, V: 240, W: 270, Y: 300,
};

/** Índice de carga → kg (subconjunto habitual en turismo) */
const CARGAS: Record<number, number> = {
  80: 450, 81: 462, 82: 475, 83: 487, 84: 500, 85: 515, 86: 530, 87: 545, 88: 560,
  89: 580, 90: 600, 91: 615, 92: 630, 93: 650, 94: 670, 95: 690, 96: 710, 97: 730,
};

/**
 * Estado del almacén para el prototipo. Todo vive en memoria con signals;
 * en una versión real esto hablaría con la API / EPREL.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenService {
  readonly reglas: ReglaColocacion[] = [
    { etiqueta: 'Llanta R13 – R14', min: 13, max: 14, pasillo: 'A' },
    { etiqueta: 'Llanta R15 – R16', min: 15, max: 16, pasillo: 'B' },
    { etiqueta: 'Llanta R17 o más', min: 17, max: 99, pasillo: 'C' },
  ];

  readonly pasillos: Pasillo[] = ['A', 'B', 'C'];

  private readonly _neumaticos = signal<Neumatico[]>(structuredClone(NEUMATICOS_MOCK));
  private readonly _movimientos = signal<Movimiento[]>([
    { neumaticoId: '3528704567891', cantidad: 4, hueco: 'B-03-2', fecha: new Date() },
    { neumaticoId: '8808563411111', cantidad: -2, hueco: 'C-01-1', fecha: new Date() },
  ]);

  readonly neumaticos = this._neumaticos.asReadonly();
  readonly movimientos = this._movimientos.asReadonly();

  readonly ultimosMovimientos = computed(() =>
    this._movimientos()
      .slice(0, 4)
      .map((m) => ({ ...m, neumatico: this.porId(m.neumaticoId) }))
      .filter((m) => !!m.neumatico),
  );

  porId(id: string): Neumatico | undefined {
    return this._neumaticos().find((n) => n.id === id);
  }

  /** Busca por EAN o nº EPREL exacto (lo que daría el lector o la entrada manual). */
  buscarPorCodigo(codigo: string): Neumatico | undefined {
    const c = codigo.trim();
    if (!c) return undefined;
    return this._neumaticos().find((n) => n.ean === c || n.eprel === c);
  }

  /** Simula una lectura del escáner devolviendo un neumático cualquiera. */
  simularLectura(): Neumatico {
    const lista = this._neumaticos();
    return lista[Math.floor(Math.random() * lista.length)];
  }

  /** Búsqueda libre por medida, marca, modelo o EAN. */
  buscar(texto: string): Neumatico[] {
    const t = normalizar(texto);
    if (!t) return this._neumaticos();
    return this._neumaticos().filter((n) =>
      normalizar(`${medida(n)} ${n.marca} ${n.modelo} ${n.ean} ${n.eprel} ${n.hueco}`).includes(t),
    );
  }

  enHueco(codigoHueco: string): Neumatico | undefined {
    return this._neumaticos().find((n) => n.hueco === codigoHueco);
  }

  reglaPara(n: Neumatico): ReglaColocacion | undefined {
    return this.reglas.find((r) => n.llanta >= r.min && n.llanta <= r.max);
  }

  esViejo(n: Neumatico): boolean {
    return new Date().getFullYear() - n.dotAnio > ANTIGUEDAD_MAX_ANIOS;
  }

  kg(indice: number): number | undefined {
    return CARGAS[indice];
  }

  kmh(codigo: string): number | undefined {
    return VELOCIDADES[codigo];
  }

  /** Registra entrada (+) o salida (−) de unidades. */
  registrar(id: string, cantidad: number): void {
    const n = this.porId(id);
    if (!n || cantidad === 0) return;
    const nuevoStock = Math.max(0, n.stock + cantidad);
    const real = nuevoStock - n.stock;
    this._neumaticos.update((lista) =>
      lista.map((x) => (x.id === id ? { ...x, stock: nuevoStock } : x)),
    );
    this._movimientos.update((m) => [
      { neumaticoId: id, cantidad: real, hueco: n.hueco, fecha: new Date() },
      ...m,
    ]);
  }
}

export function medida(n: Neumatico): string {
  return `${n.anchoPerfil} R${n.llanta} ${n.indiceCarga}${n.codigoVelocidad}${n.xl ? ' XL' : ''}`;
}

export function describirHueco(codigo: string): string {
  const [pasillo, modulo, altura] = codigo.split('-');
  return `Pasillo ${pasillo} · módulo ${Number(modulo)} · altura ${Number(altura)}`;
}

function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}
