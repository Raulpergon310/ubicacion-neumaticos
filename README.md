# Almacén de neumáticos · prototipo

Primer prototipo en **Angular 22** de la app móvil para ubicar neumáticos en el almacén.
Implementa las cuatro pantallas del diseño:

| Ruta | Pantalla | Qué hace |
|---|---|---|
| `#/escanear` | Escanear | Elige QR de etiqueta UE o código de barras, simula una lectura o busca un EAN / nº EPREL a mano. Muestra los últimos movimientos. |
| `#/neumatico/:id` | Neumático identificado | Ficha con datos de la etiqueta europea, hueco asignado según las reglas de colocación, stock y botones para **guardar** (entrada) o **dar salida**. |
| `#/buscar` | Buscar | Búsqueda libre por medida, marca, modelo o EAN con filtro por temporada. Avisa de neumáticos con DOT de más de 5 años. |
| `#/ubicaciones` | Ubicaciones | Mapa de huecos por pasillo (lleno / con hueco / vacío), detalle del hueco seleccionado y reglas de colocación. |

Los datos son de ejemplo (`src/app/core/datos-mock.ts`) y viven en memoria en `AlmacenService`
con signals: al recargar la página se reinician. Códigos para probar: `500000`, `3528704567891`, `5452000654321`.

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

- Lector real de QR / EAN con la cámara (p. ej. `BarcodeDetector` o `@zxing/browser`).
- Consulta a la API de EPREL para rellenar la ficha a partir del QR.
- Backend y persistencia del stock y los movimientos.
- PWA instalable para las PDAs / móviles del almacén.
