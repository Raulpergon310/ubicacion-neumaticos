# Almacén de neumáticos · prototipo

**Abrir en el móvil:** https://raulpergon310.github.io/ubicacion-neumaticos/

Primer prototipo en **Angular 22** de la app móvil para ubicar neumáticos en el almacén.
Implementa las cuatro pantallas del diseño:

| Ruta | Pantalla | Qué hace |
|---|---|---|
| `#/escanear` | Escanear | Elige QR de etiqueta UE o código de barras, simula una lectura o busca un EAN / nº EPREL a mano. Muestra los últimos movimientos. |
| `#/alta` | Neumático nuevo | Alta de un código que no está en el almacén, con hueco asignado automáticamente. |
| `#/neumatico/:id` | Neumático identificado | Ficha con datos de la etiqueta europea, hueco asignado según las reglas de colocación, stock y botones para **guardar** (entrada) o **dar salida**. |
| `#/buscar` | Buscar | Búsqueda libre por medida, marca, modelo o EAN con filtro por temporada. Avisa de neumáticos con DOT de más de 5 años. |
| `#/ubicaciones` | Ubicaciones | Mapa de huecos por pasillo (lleno / con hueco / vacío), detalle del hueco seleccionado y reglas de colocación. |

### Lector real

La pantalla **Escanear** usa la cámara trasera del móvil con [ZXing](https://github.com/zxing-js/browser):

- **QR etiqueta UE**: lee la URL de EPREL (`https://eprel.ec.europa.eu/qr/<nº>`) y busca por nº EPREL.
- **Código de barras**: EAN-13, EAN-8, UPC y Code 128; busca por EAN.
- Si el neumático ya está en el almacén abre su ficha; si no, abre **Neumático nuevo** con el código
  rellenado. Al escribir la medida (`205/55 R16 91V`) asigna hueco automáticamente: pasillo según la
  llanta y el hueco libre más cercano a otros de la misma medida.

La cámara sólo funciona en **HTTPS** (o `localhost`).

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

- Consulta a la API de EPREL para rellenar la ficha a partir del QR.
- Backend para compartir el stock entre varios móviles (ahora cada dispositivo guarda el suyo).
- PWA instalable para las PDAs / móviles del almacén.
