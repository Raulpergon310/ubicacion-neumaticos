/**
 * API del almacén de neumáticos · Cloudflare Worker (plan gratuito).
 *
 *   GET  /salud          → comprobar que responde
 *   GET  /eprel/:numero  → datos de EPREL con CORS (EPREL no deja llamarla desde el navegador)
 *   GET  /estado         → estado del almacén compartido     (requiere Authorization: Bearer <CLAVE>)
 *   PUT  /estado         → guardar { version, datos }         (requiere clave; 409 si otro dispositivo guardó antes)
 *
 * Datos en Cloudflare D1 (SQLite). Ver api/README.md para desplegar.
 */

export interface Env {
  DB: D1Database;
  /** Clave compartida que meten los móviles/PC. Se guarda con `wrangler secret put CLAVE`. */
  CLAVE: string;
  /** Orígenes permitidos separados por comas, o "*" */
  ORIGENES?: string;
}

const EPREL = 'https://eprel.ec.europa.eu/api/product/';
const CACHE_EPREL_S = 60 * 60 * 24 * 7;
const MAX_BYTES = 1_800_000; // D1 admite filas de hasta ~2 MB

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const cors = cabecerasCors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    const ruta = url.pathname.replace(/\/+$/, '') || '/';
    try {
      let res: Response;
      if (ruta === '/salud' || ruta === '/') res = json({ ok: true, servicio: 'almacen-neumaticos' });
      else if (ruta.startsWith('/eprel/') && req.method === 'GET') res = await eprel(ruta.slice(7), ctx);
      else if (ruta === '/estado') {
        if (!autorizado(req, env)) res = json({ error: 'clave incorrecta' }, 401);
        else if (req.method === 'GET') res = await leerEstado(env);
        else if (req.method === 'PUT') res = await guardarEstado(req, env);
        else res = json({ error: 'método no permitido' }, 405);
      } else res = json({ error: 'no existe' }, 404);
      return conCors(res, cors);
    } catch (e) {
      return conCors(json({ error: 'error interno', detalle: String(e) }, 500), cors);
    }
  },
} satisfies ExportedHandler<Env>;

// ---------- EPREL ----------

async function eprel(numero: string, ctx: ExecutionContext): Promise<Response> {
  if (!/^\d{1,10}$/.test(numero)) return json({ error: 'formato' }, 400);
  const cache = caches.default;
  const clave = new Request(`https://cache.interno/eprel/${numero}`);
  const guardada = await cache.match(clave);
  if (guardada) return new Response(guardada.body, guardada);

  // EPREL responde 403 si la petición no lleva User-Agent
  const r = await fetch(EPREL + numero, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; almacen-neumaticos/1.0)' },
  });
  if (r.status === 404 || r.status === 412) return json({ error: 'no-existe' }, 404);
  if (!r.ok) return json({ error: 'eprel', estado: r.status }, 502);
  const res = new Response(await r.text(), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${CACHE_EPREL_S}` },
  });
  ctx.waitUntil(cache.put(clave, res.clone()));
  return res;
}

// ---------- estado compartido ----------

interface Fila {
  version: number;
  datos: string;
  actualizado: string;
}

async function leerEstado(env: Env): Promise<Response> {
  const f = await env.DB.prepare('SELECT version, datos, actualizado FROM estado WHERE id = 1').first<Fila>();
  if (!f) return json({ version: 0, datos: null, actualizado: null });
  return json({ version: f.version, datos: JSON.parse(f.datos), actualizado: f.actualizado });
}

async function guardarEstado(req: Request, env: Env): Promise<Response> {
  const texto = await req.text();
  if (texto.length > MAX_BYTES) return json({ error: 'demasiado grande' }, 413);
  let cuerpo: { version?: unknown; datos?: unknown };
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return json({ error: 'JSON no válido' }, 400);
  }
  const version = Number(cuerpo.version);
  if (!Number.isInteger(version) || version < 0 || !cuerpo.datos || typeof cuerpo.datos !== 'object') {
    return json({ error: 'se espera { version, datos }' }, 400);
  }
  const datos = JSON.stringify(cuerpo.datos);
  const ahora = new Date().toISOString();

  // Sólo se guarda si nadie lo ha cambiado desde la versión que tenía este dispositivo
  const r =
    version === 0
      ? await env.DB.prepare('INSERT OR IGNORE INTO estado (id, version, datos, actualizado) VALUES (1, 1, ?, ?)').bind(datos, ahora).run()
      : await env.DB.prepare('UPDATE estado SET version = version + 1, datos = ?, actualizado = ? WHERE id = 1 AND version = ?')
          .bind(datos, ahora, version)
          .run();

  if (!r.meta.changes) {
    const actual = await leerEstado(env);
    return new Response(actual.body, { status: 409, headers: actual.headers });
  }
  return json({ version: version + 1, actualizado: ahora });
}

// ---------- utilidades ----------

function autorizado(req: Request, env: Env): boolean {
  // trim: al guardar el secreto desde la terminal se cuela a veces un salto de línea
  const clave = env.CLAVE?.trim();
  if (!clave) return false;
  const h = (req.headers.get('Authorization') ?? '').trim();
  return h === `Bearer ${clave}`;
}

function cabecerasCors(req: Request, env: Env): Record<string, string> {
  const permitidos = (env.ORIGENES ?? '*').split(',').map((s) => s.trim());
  const origen = req.headers.get('Origin') ?? '';
  const permitido = permitidos.includes('*') ? '*' : permitidos.includes(origen) ? origen : permitidos[0];
  return {
    'Access-Control-Allow-Origin': permitido,
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function conCors(res: Response, cors: Record<string, string>): Response {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
  return r;
}

function json(datos: unknown, estado = 200): Response {
  return new Response(JSON.stringify(datos), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
