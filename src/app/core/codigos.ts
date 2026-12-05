export type TipoCodigo = 'eprel' | 'ean' | 'desconocido';

export interface CodigoLeido {
  tipo: TipoCodigo;
  valor: string;
  bruto: string;
}

/**
 * Interpreta lo que devuelve el lector:
 * - QR de la etiqueta europea → URL de EPREL tipo https://eprel.ec.europa.eu/qr/500000
 * - Código de barras EAN-8 / EAN-13 / UPC → sólo dígitos
 * - Entrada manual: dígitos (EAN si tiene 8, 12 o 13; si no, nº EPREL)
 */
export function interpretarCodigo(bruto: string): CodigoLeido {
  const texto = bruto.trim();

  const enUrl = texto.match(/eprel\.ec\.europa\.eu\/(?:qr|screen\/product\/tyres|api\/products\/tyres)\/(\d+)/i);
  if (enUrl) return { tipo: 'eprel', valor: enUrl[1], bruto: texto };

  const soloDigitos = texto.replace(/\s/g, '');
  if (/^\d+$/.test(soloDigitos)) {
    if ([8, 12, 13, 14].includes(soloDigitos.length)) return { tipo: 'ean', valor: soloDigitos, bruto: texto };
    return { tipo: 'eprel', valor: soloDigitos, bruto: texto };
  }

  return { tipo: 'desconocido', valor: texto, bruto: texto };
}

/** El QR de la etiqueta UE apunta a eprel.ec.europa.eu/qr/<nº registro>. */
export function esQrEprel(texto: string): boolean {
  return /eprel\.ec\.europa\.eu\/(?:qr|screen\/product\/tyres)\/\d+/i.test(texto);
}

export function urlEprel(eprel: string): string {
  return `https://eprel.ec.europa.eu/screen/product/tyres/${encodeURIComponent(eprel)}`;
}

export interface MedidaParseada {
  anchoPerfil: string;
  llanta: number;
  indiceCarga: number;
  codigoVelocidad: string;
  xl: boolean;
  /** Neumático de furgoneta (16C, 115/113S...) */
  c?: boolean;
}

/** Parte de la medida que identifica el tamaño: "205/55R16", "235/65R16C", "155R13". */
export interface Tamano {
  anchoPerfil: string;
  llanta: number;
  c: boolean;
}

// ancho[/perfil] (R|X|ZR|-) llanta [C]
const RE_TAMANO = /(\d{2,3})(?:\s*[\/\s]\s*(\d{2}))?\s*(?:Z?R|X|-)\s*F?\s*(\d{2})(?:[.,]5)?\s*(C)?(?![0-9])/;
const RE_TAMANO_SIN_R = /(\d{3})\s*[\/\s]\s*(\d{2})\s+(\d{2})(?![0-9])/;
// índice de carga (con o sin doble: 115/113) + código de velocidad
const RE_CARGA = /\b(\d{2,3})(?:\s*\/\s*\d{2,3})?\s?([L-NP-WYH])\b/;

export function claveTamano(t: Tamano): string {
  return `${t.anchoPerfil}R${t.llanta}${t.c ? 'C' : ''}`;
}

/** Busca el tamaño en cualquier texto ("155/70X13 NEXEN…", "205/55 R 16", "235/65R16C…"). */
export function parsearTamano(texto: string): (Tamano & { fin: number; inicio: number }) | null {
  const t = texto.toUpperCase();
  const m = t.match(RE_TAMANO) ?? t.match(RE_TAMANO_SIN_R);
  if (!m || m.index === undefined) return null;
  const llanta = Number(m[3]);
  if (llanta < 8 || llanta > 24) return null;
  return {
    anchoPerfil: m[2] ? `${m[1]}/${m[2]}` : m[1],
    llanta,
    c: m[4] === 'C',
    inicio: m.index,
    fin: m.index + m[0].length,
  };
}

/** Acepta "205/55 R16 91V", "205/55R16 91 V XL", "235/65R16C 115/113S", "155/70X13 NEXEN NBLUE HD+ 75T"... */
export function parsearMedida(texto: string): MedidaParseada | null {
  const tam = parsearTamano(texto);
  if (!tam) return null;
  const resto = texto.toUpperCase().slice(tam.fin);
  const carga = resto.match(RE_CARGA);
  if (!carga) return null;
  return {
    anchoPerfil: tam.anchoPerfil,
    llanta: tam.llanta,
    c: tam.c,
    indiceCarga: Number(carga[1]),
    codigoVelocidad: carga[2],
    xl: /\b(XL|RF|EXTRA LOAD)\b/.test(resto),
  };
}

/** Marcas abreviadas que se ven en albaranes y hojas de inventario. */
const ALIAS_MARCA: Record<string, string> = {
  HA: 'HANKOOK', HK: 'HANKOOK', NX: 'NEXEN', GY: 'GOODYEAR', BFG: 'BFGOODRICH', BF: 'BFGOODRICH',
  MC: 'MICHELIN', MICH: 'MICHELIN', CONTI: 'CONTINENTAL', CT: 'CONTINENTAL', BS: 'BRIDGESTONE',
  PI: 'PIRELLI', DU: 'DUNLOP', FI: 'FIRESTONE', WL: 'WESTLAKE', 'WEST LAKE': 'WESTLAKE', HBL: 'HABILEAD',
};

export function normalizarMarca(m: string): string {
  const t = m.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
  return ALIAS_MARCA[t] ?? t.replace(/\s+/g, '');
}

/** ¿Es la misma marca? Tolera mayúsculas, abreviaturas y nombres largos ("Goodyear Dunlop…"). */
export function mismaMarca(a: string, b: string): boolean {
  const x = normalizarMarca(a);
  const y = normalizarMarca(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(y) || y.startsWith(x);
}
