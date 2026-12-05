# Almacén de neumáticos · prototipo

**Abrir en el móvil:** https://raulpergon310.github.io/ubicacion-neumaticos/

Primer prototipo en **Angular 22** de la app móvil para ubicar neumáticos en el almacén.
Implementa las cuatro pantallas del diseño:

| Ruta | Pantalla | Qué hace |
|---|---|---|
| `#/escanear` | Escanear | Elige QR de etiqueta UE o código de barras, simula una lectura o busca un EAN / nº EPREL a mano. Muestra los últimos movimientos. |
| `#/alta` | Neumático nuevo | Alta de un código que no está en el almacén, con hueco asignado automáticamente. |
| `#/neumatico/:id` | Neumático identificado | Ficha con datos de la etiqueta europea, hueco asignado según las reglas de colocación, stock y botones para **guardar** (entrada) o **dar salida**. |
| `#/recuento` | Recuento | Carga el listado del programa (Excel o JSON del recuento), cuenta escaneando o a mano y muestra las diferencias. Exporta a Excel y a JSON con `CANTIDAD_RECONTADA`. |
| `#/buscar` | Buscar | Búsqueda libre por medida, marca, modelo o EAN con filtro por temporada. Avisa de neumáticos con DOT de más de 5 años. |
| `#/ubicaciones` | Ubicaciones | Ubicaciones reales del taller (la etiqueta del larguero: A-753, T-01…) agrupadas por zonas (Tienda, Rampa…). Ver qué hay en cada una, añadir, renombrar, mover de zona y borrar. |

### Lector real

La pantalla **Escanear** usa la cámara trasera del móvil con [ZXing](https://github.com/zxing-js/browser):

- **QR etiqueta UE**: lee la URL de EPREL (`https://eprel.ec.europa.eu/qr/<nº>`) y busca por nº EPREL.
- **Código de barras**: EAN-13, EAN-8, UPC y Code 128; busca por EAN.
- Si el neumático ya está en el almacén abre su ficha; si no, abre **Neumático nuevo** con el código
  rellenado. Al escribir la medida propone ubicación: donde ya hay neumáticos de esa medida (mejor de la misma
  marca), si no donde hay otros de la misma llanta, y si no la última usada. Se puede escribir cualquier otra;
  si no existe se crea en la zona que se elija.

La cámara sólo funciona en **HTTPS** (o `localhost`).

Detalles del lector:
- En Chrome Android usa el detector nativo del navegador; en iPhone, ZXing.
- Elige la cámara trasera principal (la gran angular no enfoca de cerca), con enfoque continuo, zoom inicial 1,5× y linterna si el móvil lo permite. Tocar la imagen vuelve a enfocar y hay botón para cambiar de cámara.
- Algunas etiquetas llevan dos QR: en modo QR sólo acepta el de EPREL (`eprel.ec.europa.eu/qr/…`).

### Datos de EPREL

Al leer el QR se consulta `https://eprel.ec.europa.eu/api/product/<nº>` (pública, sin clave) y se rellenan
marca, modelo, medida, carga, velocidad y etiqueta.

**EPREL no manda cabeceras CORS**, así que el navegador bloquea la llamada directa ("No se pudo consultar EPREL").
Los proxies públicos tampoco sirven ya (`corsproxy.io` pide clave de pago desde 2025, `allorigins` no responde).
La solución es la **API propia** de la carpeta [`api/`](api/README.md) (Cloudflare Worker gratuito), publicada en
`https://almacen-neumaticos-api.almacen-neumaticos-api.workers.dev` y configurada por defecto en
`src/app/core/config.ts`. Las respuestas se guardan en el móvil.

### Vista de PC y datos compartidos

- En pantallas de 1024 px o más la app cambia a **diseño de escritorio**: barra lateral y **Panel de gestión**
  (`#/gestion`) con el inventario completo en tabla (filtros, orden por columna, +/− stock, cambiar de ubicación,
  exportar a Excel), resumen, unidades por zona y últimos movimientos.
- Con la API propia configurada (**Ubicaciones → Servidor**), el almacén se guarda en la base de datos (Cloudflare D1)
  y lo comparten todos los móviles y el PC. Ver [api/README.md](api/README.md) para desplegarla gratis.

### Recuento

1. **Cargar listado**: `.xlsx`, `.xls`, `.csv` o el `.json` del ERP. Detecta solo las columnas
   (`DESCRIPCION`, `CANTIDAD_CALCULADA`, `CODIGO_ERP`, `PRECIO_COSTE`… o `Artículo`, `Stock`, `Ref.`…) y se pueden cambiar.
2. **Contar**: al escanear el QR de la etiqueta busca la línea por medida + marca (+ carga/velocidad).
   Si hay dudas o es un código de barras desconocido pregunta una vez y lo recuerda.
3. **Diferencias**: filtros *Diferencias*, *Sin contar* y *No en listado*; valor de la diferencia con el precio de coste.
4. **Exportar**: Excel con sistema/contado/diferencia, o el mismo JSON con `CANTIDAD_RECONTADA` relleno.

### Datos

El estado vive en `AlmacenService` (signals) y se guarda en el propio dispositivo (`localStorage`),
así que sobrevive a recargas. En **Ubicaciones → Datos del almacén** puedes empezar con el almacén vacío
o volver a cargar los datos de ejemplo. Códigos de ejemplo: `500000`, `3528704567891`, `5452000654321`.

## Arrancar

```bash
npm install
npm start        # http://localhost:4200
npm run build    # salida en dist/ubicacion-neumaticos/browser
```

## Estructura

```
src/app/
  core/        modelos, datos mock y AlmacenService (estado + reglas)
  shared/      cabecera, navegación inferior, iconos, estilos de página
  pages/       escanear · resultado · buscar · ubicaciones (lazy loaded)
```

- Componentes standalone, `OnPush`, signals e `input()`; el `:id` de la ruta entra por `withComponentInputBinding()`.
- Router con hash (`withHashLocation`) para que funcione en GitHub Pages sin configuración extra.
- Fuente Barlow empaquetada con `@fontsource/barlow` (funciona sin conexión).

## Despliegue en GitHub Pages

El workflow `.github/workflows/pages.yml` compila y publica en cada push a `main`.
Para activarlo: **Settings → Pages → Source: GitHub Actions**.

## Siguientes pasos

- Guardar cada movimiento por separado en la base de datos (ahora se guarda el almacén entero con versión).
- PWA instalable para las PDAs / móviles del almacén.
