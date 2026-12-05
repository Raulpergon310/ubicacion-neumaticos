# API del almacén · Cloudflare Worker + D1 (gratis)

Hace dos cosas que la app no puede hacer sola desde el navegador:

1. **Proxy de EPREL** (`GET /eprel/<nº>`): EPREL no manda cabeceras CORS, así que el navegador bloquea la
   llamada directa. El Worker la hace por la app, añade CORS y guarda la respuesta en caché 7 días.
2. **Base de datos compartida** (`GET/PUT /estado`): el almacén se guarda en D1 (SQLite de Cloudflare) para que
   todos los móviles y el PC vean lo mismo. Protegido con una clave compartida.

## Coste: 0 €

| Servicio | Plan gratuito | Uso esperado |
|---|---|---|
| Cloudflare Workers | 100.000 peticiones/día | unos cientos al día |
| Cloudflare D1 | 5 GB, 5 M lecturas y 100.000 escrituras/día | 1 fila de < 2 MB |
| GitHub Pages (la web) | gratis en repos públicos | — |

No hace falta tarjeta para Workers + D1.

## Desplegar (una vez, ~10 minutos)

Hace falta una cuenta gratuita de Cloudflare (https://dash.cloudflare.com/sign-up).

```powershell
cd api
npm install
npx wrangler login                              # abre el navegador para autorizar
npx wrangler d1 create almacen-neumaticos       # copia el database_id que devuelve a wrangler.toml
npm run db:remota                               # crea la tabla
npx wrangler secret put CLAVE                   # escribe una clave larga; la meterán los móviles y el PC
npm run deploy                                  # publica en https://almacen-neumaticos-api.<cuenta>.workers.dev
```

Después:

1. Pon esa URL en `src/app/core/config.ts` → `API_URL_POR_DEFECTO` y haz push (GitHub Pages la vuelve a publicar).
2. En cada dispositivo: **Ubicaciones → Servidor → Conectar a un servidor**, escribe la clave.
   El primer dispositivo que conecta sube su almacén; los siguientes lo descargan.
3. (Opcional) En `wrangler.toml` cambia `ORIGENES = "*"` por `"https://raulpergon310.github.io"` y vuelve a desplegar.

Comprobar: abrir `https://almacen-neumaticos-api.<cuenta>.workers.dev/eprel/500000` debe mostrar el JSON de un Hankook.

## Probar en local

```powershell
cd api
"CLAVE=clave-de-prueba-local" | Out-File -Encoding ascii .dev.vars
npm run db:local
npm run dev        # http://127.0.0.1:8787
```

## Limitaciones de esta primera versión

- Se guarda el almacén **entero** con un nº de versión. Si dos dispositivos guardan en el mismo segundo, el segundo
  recibe la versión del otro y se avisa ("revisa tu último cambio"). Para 2–5 personas va bien; con más uso
  conviene pasar a guardar cada movimiento por separado (tablas `neumaticos`, `movimientos`, `ubicaciones`).
- Una sola clave para todos: no hay usuarios ni permisos.
- Si EPREL bloqueara las IPs de Cloudflare, `/eprel` devolvería 502; la app seguiría dejando rellenar a mano.
