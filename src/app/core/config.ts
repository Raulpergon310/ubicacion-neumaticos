/**
 * Dirección de la API propia (Cloudflare Worker, carpeta api/).
 * Cada dispositivo puede cambiarla en Ubicaciones → Servidor (se guarda en el propio dispositivo).
 * La consulta de EPREL no necesita clave; compartir el almacén sí (se mete en Ubicaciones → Servidor).
 */
export const API_URL_POR_DEFECTO = 'https://almacen-neumaticos-api.almacen-neumaticos-api.workers.dev';

const CLAVE_URL = 'servidor/url';
const CLAVE_CLAVE = 'servidor/clave';

export function apiUrl(): string {
  return (leer(CLAVE_URL) ?? API_URL_POR_DEFECTO).trim().replace(/\/+$/, '');
}

export function apiClave(): string {
  return leer(CLAVE_CLAVE) ?? '';
}

export function guardarServidor(url: string, clave: string): void {
  try {
    localStorage.setItem(CLAVE_URL, url.trim());
    localStorage.setItem(CLAVE_CLAVE, clave.trim());
  } catch {
    /* sin almacenamiento */
  }
}

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}
