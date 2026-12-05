export type Temporada = 'verano' | 'invierno' | 'todo';

export interface Neumatico {
  /** Identificador interno (usamos el EAN). */
  id: string;
  ean: string;
  eprel: string;
  refFabricante: string;
  marca: string;
  modelo: string;
  /** p. ej. "205/55" */
  anchoPerfil: string;
  /** diámetro de llanta en pulgadas */
  llanta: number;
  indiceCarga: number;
  codigoVelocidad: string;
  xl?: boolean;
  /** Furgoneta (R16C) */
  c?: boolean;
  temporada: Temporada;
  /** Etiqueta europea (opcional en altas manuales) */
  consumo?: string;
  mojado?: string;
  ruidoDb?: number;
  ruidoClase?: string;
  /** Año de fabricación (DOT) */
  dotAnio?: number;
  /** true si los datos se han comprobado con EPREL */
  verificadoEprel?: boolean;
  stock: number;
  /** Código de la ubicación (A-753…) */
  hueco: string;
}

export interface Movimiento {
  neumaticoId: string;
  cantidad: number; // positivo = entrada, negativo = salida
  hueco: string;
  fecha: Date;
}

/** Sitio físico donde se dejan neumáticos: la etiqueta del larguero (A-753, T-01…). */
export interface Ubicacion {
  codigo: string;
  zona: string;
}
