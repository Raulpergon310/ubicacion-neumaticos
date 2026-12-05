import { Injectable } from '@angular/core';
import { apiUrl } from './config';
import { Temporada } from './models';

/** Datos de un neumático tal como los publica EPREL (registro europeo de etiquetado). */
export interface DatosEprel {
  eprel: string;
  marca: string;
  modelo: string;
  /** Identificador del tipo de neumático que da el fabricante (a veces es el EAN). */
  identificador: string;
  anchoPerfil: string;
  llanta: number;
  c: boolean;
  indiceCarga: number;
  codigoVelocidad: string;
  xl: boolean;
  consumo?: string;
  mojado?: string;
  ruidoDb?: number;
  ruidoClase?: string;
  nieve: boolean;
  hielo: boolean;
  temporada: Temporada;
  /** false si la temporada es una suposición (3PMSF y el nombre no aclara si es invierno o todo tiempo) */
  temporadaSegura: boolean;
}

export type ResultadoEprel =
  | { ok: true; datos: DatosEprel; via: string }
  | { ok: false; motivo: 'no-existe' | 'sin-conexion' | 'formato' | 'sin-servidor' };

const API = 'https://eprel.ec.europa.eu/api/product/';
const CLAVE_CACHE = 'eprel/cache/v1';
const CLAVE_VIA = 'eprel/via';
export const CLAVE_PROXY = 'eprel/proxy';
const TIEMPO_MAX_MS = 9000;

/**
 * Consulta EPREL por nº de registro (lo que lleva el QR de la etiqueta).
 * La API es pública y no necesita clave, pero el navegador puede bloquear la llamada directa (CORS),
 * así que se prueban varias rutas y se recuerda la que funcionó:
 *  1. directa · 2. proxy propio (si se ha configurado) · 3. proxies CORS públicos.
 * Las respuestas se guardan en el dispositivo para no repetir consultas.
 */
@Injectable({ providedIn: 'root' })
export class EprelService {
  private cache: Record<string, DatosEprel> = leerCache();
  private enCurso = new Map<string, Promise<ResultadoEprel>>();

  enCache(eprel: string): DatosEprel | undefined {
    return this.cache[eprel];
  }

  consultar(eprel: string): Promise<ResultadoEprel> {
    const n = eprel.trim();
    if (!/^\d+$/.test(n)) return Promise.resolve({ ok: false, motivo: 'formato' });
    const guardado = this.cache[n];
    if (guardado) return Promise.resolve({ ok: true, datos: guardado, via: 'cache' });
    const previo = this.enCurso.get(n);
    if (previo) return previo;
    const p = this.pedir(n).finally(() => this.enCurso.delete(n));
    this.enCurso.set(n, p);
    return p;
  }

  private async pedir(n: string): Promise<ResultadoEprel> {
    const url = API + n;
    const rutas = this.rutas(url);
    let algunaRespondio = false;
    for (const { nombre, destino } of rutas) {
      const r = await descargar(destino);
      if (r.estado === 'ok') {
        const datos = mapear(n, r.json);
        if (!datos) return { ok: false, motivo: 'formato' };
        this.cache[n] = datos;
        guardarCache(this.cache);
        try {
          localStorage.setItem(CLAVE_VIA, nombre);
        } catch {
          /* ignorar */
        }
        return { ok: true, datos, via: nombre };
      }
      if (r.estado === 'no-existe') {
        algunaRespondio = true;
        break;
      }
    }
    if (algunaRespondio) return { ok: false, motivo: 'no-existe' };
    // Con internet pero sin API propia, el fallo es casi seguro el bloqueo CORS, no la cobertura
    return { ok: false, motivo: navigator.onLine && !apiUrl() ? 'sin-servidor' : 'sin-conexion' };
  }

  private rutas(url: string): { nombre: string; destino: string }[] {
    const lista: { nombre: string; destino: string }[] = [];
    // 1. Nuestra API (Cloudflare Worker): es la única ruta fiable desde el navegador
    const api = apiUrl();
    if (api) lista.push({ nombre: 'api propia', destino: `${api}/eprel/${url.split('/').pop()}` });
    // 2. Directa: EPREL no manda cabeceras CORS, así que en navegador casi siempre falla
    lista.push({ nombre: 'directa', destino: url });
    const propio = leer(CLAVE_PROXY);
    if (propio) {
      lista.push({
        nombre: 'proxy propio',
        destino: propio.includes('{url}') ? propio.replace('{url}', encodeURIComponent(url)) : propio.replace(/\/?$/, '/') + url.split('/').pop(),
      });
    }
    // Último recurso. corsproxy.io ya no sirve: desde 2025 pide clave de pago (responde 401).
    lista.push({ nombre: 'allorigins', destino: `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}` });
    // La que funcionó la última vez va primero (salvo que haya API propia, que siempre va primero)
    const via = leer(CLAVE_VIA);
    const i = lista.findIndex((r) => r.nombre === via);
    if (i > 0 && !api) lista.unshift(...lista.splice(i, 1));
    return lista;
  }
}

async function descargar(url: string): Promise<{ estado: 'ok'; json: unknown } | { estado: 'no-existe' | 'error' }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIEMPO_MAX_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (res.status === 404 || res.status === 412) return { estado: 'no-existe' };
    if (!res.ok) return { estado: 'error' };
    const texto = await res.text();
    try {
      return { estado: 'ok', json: JSON.parse(texto) };
    } catch {
      return { estado: 'error' };
    }
  } catch {
    return { estado: 'error' };
  } finally {
    clearTimeout(t);
  }
}

type Json = Record<string, unknown>;

/** Convierte la respuesta de EPREL a nuestros datos. Tolera pequeñas variaciones de nombres. */
export function mapear(eprel: string, json: unknown): DatosEprel | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Json;
  // El mismo nº puede ser de otro tipo de producto (p. ej. 1028489 es una bombilla)
  if (o['productGroup'] && o['productGroup'] !== 'tyres') return null;
  const extra = (o['additionalDetails'] ?? {}) as Json;
  const txt = (...claves: string[]) => {
    for (const c of claves) {
      const v = o[c] ?? extra[c];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number') return String(v);
    }
    return '';
  };
  const num = (...claves: string[]) => {
    const v = txt(...claves);
    return v && !Number.isNaN(Number(v)) ? Number(v) : undefined;
  };
  const bool = (...claves: string[]) => claves.some((c) => o[c] === true || extra[c] === true);

  const tam = (txt('sizeDesignation', 'tyreSizeDesignation') || '').toUpperCase().replace(/\s+/g, '');
  const mt = tam.match(/^(?:HL)?(\d{2,3})(?:\/(\d{2}))?Z?R?F?(\d{2})(?:[.,]5)?(C)?/);
  const carga = num('loadCapacityIndex', 'loadCapacityIndexSingle', 'loadIndex');
  const vel = txt('speedCategorySymbol', 'speedCategory', 'speedSymbol').charAt(0).toUpperCase();
  if (!mt || carga === undefined || !vel) return null;

  const nieve = bool('severeSnowTyre', 'snowTyre');
  const hielo = bool('iceTyre');
  const { temporada, temporadaSegura } = deducirTemporada(txt('commercialName', 'tradeName'), nieve, hielo);
  const xl = /XL|EXTRA/i.test(txt('loadCapacityIndicator', 'loadVersion'));
  return {
    eprel,
    marca: txt('supplierOrTrademark', 'trademark', 'supplierName'),
    modelo: txt('commercialName', 'tradeName'),
    identificador: txt('modelIdentifier', 'tyreTypeIdentifier'),
    anchoPerfil: mt[2] ? `${mt[1]}/${mt[2]}` : mt[1],
    llanta: Number(mt[3]),
    c: mt[4] === 'C' || txt('tyreClass') === 'C2',
    indiceCarga: carga,
    codigoVelocidad: vel,
    xl,
    consumo: txt('energyClass', 'fuelEfficiencyClass') || undefined,
    mojado: txt('wetGripClass') || undefined,
    ruidoDb: num('externalRollingNoiseValue', 'noiseValue'),
    ruidoClase: txt('externalRollingNoiseClass', 'noiseClass') || undefined,
    nieve,
    hielo,
    temporada,
    temporadaSegura,
  };
}

// EPREL no tiene campo de temporada. El símbolo de nieve (3PMSF) lo llevan los de invierno y los de todo tiempo,
// así que se decide por el nombre comercial (comprobado con una muestra de fichas reales de EPREL).
const RE_TODO_TIEMPO =
  /all[\s-]?seasons?|all[\s-]?weather|4[\s-]?seasons?|\b4S\b|quatrac|cross ?climate|multi[\s-]?seasons?|weather ?control|season ?master|\bA\/T\b|all[\s-]?terrain|\bAT\d?\b|terramax|\bKO2\b|\bHA3\d\b|kinergy 4s/i;
const RE_INVIERNO =
  /winter|snow|alpin|\bwin\b|bluewin|frost|nordic|\bice\b|icept|i\*cept|polar|blizzak|sottozero|wintrac|ultra ?grip|everest|\bWS\d|\bCW\d|\bKW\d|hakkapeliitta|\bW\d{3}\b|arctic|tundra/i;

export function deducirTemporada(nombre: string, nieve: boolean, hielo: boolean): { temporada: Temporada; temporadaSegura: boolean } {
  if (hielo) return { temporada: 'invierno', temporadaSegura: true };
  if (RE_TODO_TIEMPO.test(nombre)) return { temporada: 'todo', temporadaSegura: true };
  if (RE_INVIERNO.test(nombre)) return { temporada: 'invierno', temporadaSegura: true };
  // Con 3PMSF y nombre que no aclara: más probable invierno o todo tiempo; se avisa para revisarlo
  if (nieve) return { temporada: 'todo', temporadaSegura: false };
  return { temporada: 'verano', temporadaSegura: true };
}

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function leerCache(): Record<string, DatosEprel> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_CACHE) ?? '{}');
  } catch {
    return {};
  }
}

function guardarCache(c: Record<string, DatosEprel>): void {
  try {
    localStorage.setItem(CLAVE_CACHE, JSON.stringify(c));
  } catch {
    /* lleno o no disponible */
  }
}
