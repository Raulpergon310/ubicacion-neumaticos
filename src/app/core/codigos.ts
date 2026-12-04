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

export function urlEprel(eprel: string): string {
  return `https://eprel.ec.europa.eu/screen/product/tyres/${encodeURIComponent(eprel)}`;
}

export interface MedidaParseada {
  anchoPerfil: string;
  llanta: number;
  indiceCarga: number;
  codigoVelocidad: string;
  xl: boolean;
}

/** Acepta "205/55 R16 91V", "205/55R16 91 V XL", "205 55 16 91V"... */
export function parsearMedida(texto: string): MedidaParseada | null {
  const m = texto
    .toUpperCase()
    .match(/(\d{3})\s*[\/\s]\s*(\d{2})\s*Z?R?F?\s*(\d{2})\s*(\d{2,3})\s*([A-Z])\b(.*)?/);
  if (!m) return null;
  const llanta = Number(m[3]);
  if (llanta < 10 || llanta > 24) return null;
  return {
    anchoPerfil: `${m[1]}/${m[2]}`,
    llanta,
    indiceCarga: Number(m[4]),
    codigoVelocidad: m[5],
    xl: /\b(XL|RF|EXTRA LOAD)\b/.test(m[6] ?? ''),
  };
}
