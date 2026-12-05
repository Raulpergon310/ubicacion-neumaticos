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
  hueco: string;
}

export interface Movimiento {
  neumaticoId: string;
  cantidad: number; // positivo = entrada, negativo = salida
  hueco: string;
  fecha: Date;
}

export interface ReglaColocacion {
  etiqueta: string;
  min: number;
  max: number;
  pasillo: string;
}

export type Pasillo = 'A' | 'B' | 'C';
