import { Neumatico, Ubicacion } from './models';

/** Datos de ejemplo para el prototipo (sin backend). */
export const NEUMATICOS_MOCK: Neumatico[] = [
  {
    id: '8808563401234', ean: '8808563401234', eprel: '500000', refFabricante: '1022775',
    marca: 'Hankook', modelo: 'Kinergy eco2', anchoPerfil: '185/70', llanta: 13,
    indiceCarga: 86, codigoVelocidad: 'T', temporada: 'verano',
    consumo: 'C', mojado: 'B', ruidoDb: 70, ruidoClase: 'B', dotAnio: 2025, stock: 8, hueco: 'A-753',
  },
  {
    id: '3528704567891', ean: '3528704567891', eprel: '512345', refFabricante: '894512',
    marca: 'Michelin', modelo: 'Primacy 4+', anchoPerfil: '205/55', llanta: 16,
    indiceCarga: 91, codigoVelocidad: 'V', temporada: 'verano',
    consumo: 'B', mojado: 'A', ruidoDb: 69, ruidoClase: 'A', dotAnio: 2025, stock: 6, hueco: 'A-757',
  },
  {
    id: '4019238045671', ean: '4019238045671', eprel: '498123', refFabricante: '03588920000',
    marca: 'Continental', modelo: 'EcoContact 6', anchoPerfil: '205/55', llanta: 16,
    indiceCarga: 91, codigoVelocidad: 'H', temporada: 'verano',
    consumo: 'A', mojado: 'B', ruidoDb: 71, ruidoClase: 'B', dotAnio: 2024, stock: 4, hueco: 'A-757',
  },
  {
    id: '8808563498765', ean: '8808563498765', eprel: '505678', refFabricante: '1024247',
    marca: 'Hankook', modelo: 'Ventus Prime 4', anchoPerfil: '205/55', llanta: 16,
    indiceCarga: 94, codigoVelocidad: 'V', xl: true, temporada: 'verano',
    consumo: 'B', mojado: 'A', ruidoDb: 71, ruidoClase: 'B', dotAnio: 2025, stock: 2, hueco: 'A-757',
  },
  {
    id: '3286341234567', ean: '3286341234567', eprel: '476001', refFabricante: '19213',
    marca: 'Bridgestone', modelo: 'Blizzak LM005', anchoPerfil: '205/55', llanta: 16,
    indiceCarga: 91, codigoVelocidad: 'H', temporada: 'invierno',
    consumo: 'C', mojado: 'A', ruidoDb: 72, ruidoClase: 'B', dotAnio: 2024, stock: 8, hueco: 'A-760',
  },
  {
    id: '5452000654321', ean: '5452000654321', eprel: '401234', refFabricante: '528921',
    marca: 'Goodyear', modelo: 'Vector 4Seasons', anchoPerfil: '205/55', llanta: 16,
    indiceCarga: 91, codigoVelocidad: 'V', temporada: 'todo',
    consumo: 'C', mojado: 'B', ruidoDb: 68, ruidoClase: 'B', dotAnio: 2019, stock: 3, hueco: 'A-760',
  },
  {
    id: '8808563411111', ean: '8808563411111', eprel: '507777', refFabricante: '1021011',
    marca: 'Hankook', modelo: 'Ventus S1 evo3', anchoPerfil: '225/45', llanta: 17,
    indiceCarga: 94, codigoVelocidad: 'W', xl: true, temporada: 'verano',
    consumo: 'C', mojado: 'A', ruidoDb: 71, ruidoClase: 'B', dotAnio: 2025, stock: 5, hueco: 'T-02',
  },
  {
    id: '8019227222222', ean: '8019227222222', eprel: '480222', refFabricante: '3528900',
    marca: 'Pirelli', modelo: 'Cinturato P7', anchoPerfil: '225/45', llanta: 17,
    indiceCarga: 91, codigoVelocidad: 'Y', temporada: 'verano',
    consumo: 'B', mojado: 'A', ruidoDb: 70, ruidoClase: 'B', dotAnio: 2024, stock: 4, hueco: 'T-02',
  },
  {
    id: '3528703333333', ean: '3528703333333', eprel: '515333', refFabricante: '271044',
    marca: 'Michelin', modelo: 'Energy Saver+', anchoPerfil: '175/65', llanta: 14,
    indiceCarga: 82, codigoVelocidad: 'T', temporada: 'verano',
    consumo: 'A', mojado: 'B', ruidoDb: 68, ruidoClase: 'A', dotAnio: 2025, stock: 10, hueco: 'A-753',
  },
];

export const ZONAS_MOCK = ['Tienda', 'Rampa', 'Rampa lado izquierdo'];

export const UBICACIONES_MOCK: Ubicacion[] = [
  { codigo: 'T-01', zona: 'Tienda' },
  { codigo: 'T-02', zona: 'Tienda' },
  { codigo: 'A-753', zona: 'Rampa' },
  { codigo: 'A-757', zona: 'Rampa' },
  { codigo: 'A-760', zona: 'Rampa' },
  { codigo: 'A-767', zona: 'Rampa' },
  { codigo: 'S-702', zona: 'Rampa lado izquierdo' },
  { codigo: 'S-705', zona: 'Rampa lado izquierdo' },
];
