import { Injectable, computed, effect, signal } from '@angular/core';
import { claveTamano, mismaMarca, normalizarMarca, parsearMedida, parsearTamano } from './codigos';
import { DatosEprel } from './eprel.service';

/** Una línea del listado del ERP / Excel con lo que dice el sistema y lo que se ha contado. */
export interface LineaRecuento {
  id: string;
  codigo: string;
  descripcion: string;
  sistema: number;
  contado: number;
  precio?: number;
  /** Datos sacados de la descripción para poder cruzar con lo escaneado */
  tamano?: string;
  marca?: string;
  carga?: number;
  velocidad?: string;
  /** Índice de la fila en el archivo original (para exportar en el mismo formato) */
  fila: number;
  /** Añadida durante el recuento: estaba en la estantería pero no en el listado */
  sobrante?: boolean;
}

export interface Columnas {
  descripcion: string;
  cantidad: string;
  codigo?: string;
  precio?: string;
  recontada?: string;
}

export interface Importacion {
  nombre: string;
  formato: 'json' | 'tabla';
  cabeceras: string[];
  filas: Record<string, unknown>[];
  columnas: Columnas | null;
}

interface Estado {
  nombre: string;
  formato: 'json' | 'tabla';
  columnas: Columnas;
  filas: Record<string, unknown>[];
  lineas: LineaRecuento[];
  /** código leído (EAN / nº EPREL) → id de línea, para no preguntar dos veces */
  vinculos: Record<string, string>;
  inicio: string;
}

export type ResultadoCruce =
  | { tipo: 'una'; linea: LineaRecuento }
  | { tipo: 'varias'; candidatas: LineaRecuento[] }
  | { tipo: 'ninguna' };

const CLAVE = 'recuento/v1';

@Injectable({ providedIn: 'root' })
export class RecuentoService {
  private readonly estado = signal<Estado | null>(leer());

  readonly activo = computed(() => !!this.estado());
  readonly nombre = computed(() => this.estado()?.nombre ?? '');
  readonly formato = computed(() => this.estado()?.formato ?? 'tabla');
  readonly lineas = computed(() => this.estado()?.lineas ?? []);

  readonly resumen = computed(() => {
    const l = this.lineas();
    const listado = l.filter((x) => !x.sobrante);
    const conDif = l.filter((x) => x.contado !== x.sistema);
    const valor = conDif.reduce((s, x) => s + (x.contado - x.sistema) * (x.precio ?? 0), 0);
    return {
      referencias: listado.length,
      sistema: listado.reduce((s, x) => s + x.sistema, 0),
      contado: l.reduce((s, x) => s + x.contado, 0),
      diferencias: conDif.length,
      faltan: conDif.filter((x) => x.contado < x.sistema).reduce((s, x) => s + x.sistema - x.contado, 0),
      sobran: conDif.filter((x) => x.contado > x.sistema).reduce((s, x) => s + x.contado - x.sistema, 0),
      sinContar: listado.filter((x) => x.contado === 0 && x.sistema > 0).length,
      valor: l.some((x) => x.precio) ? valor : null,
    };
  });

  constructor() {
    effect(() => {
      const e = this.estado();
      try {
        if (e) localStorage.setItem(CLAVE, JSON.stringify(e));
        else localStorage.removeItem(CLAVE);
      } catch {
        /* sin espacio */
      }
    });
  }

  // ---------- importar ----------

  /** Lee un .xlsx / .xls / .csv / .json y propone qué columna es cada cosa. */
  async leerArchivo(archivo: File): Promise<Importacion> {
    const nombre = archivo.name;
    if (/\.json$/i.test(nombre) || archivo.type === 'application/json') {
      const datos = JSON.parse(await archivo.text());
      const filas = buscarArray(datos);
      if (!filas.length) throw new Error('El JSON no tiene ninguna lista de artículos');
      const cabeceras = [...new Set(filas.flatMap((f) => Object.keys(f)))];
      return { nombre, formato: 'json', cabeceras, filas, columnas: detectarColumnas(cabeceras, filas) };
    }

    const XLSX = await import('xlsx');
    const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
    // Primera hoja con datos reconocibles
    for (const hoja of libro.SheetNames) {
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[hoja], { header: 1, defval: '', raw: true });
      const filaCab = matriz.findIndex((fila, i) => i < 30 && detectarColumnas(fila.map(String), []) !== null);
      const idx = filaCab >= 0 ? filaCab : 0;
      const cabeceras = (matriz[idx] ?? []).map((c, i) => String(c).trim() || `Columna ${i + 1}`);
      const filas = matriz
        .slice(idx + 1)
        .filter((f) => f.some((c) => String(c).trim() !== ''))
        .map((f) => Object.fromEntries(cabeceras.map((c, i) => [c, f[i] ?? ''])));
      if (filas.length) return { nombre, formato: 'tabla', cabeceras, filas, columnas: detectarColumnas(cabeceras, filas) };
    }
    throw new Error('No hay datos en el archivo');
  }

  /** Empieza un recuento nuevo con el archivo y las columnas elegidas. */
  empezar(imp: Importacion, columnas: Columnas): number {
    const lineas: LineaRecuento[] = [];
    imp.filas.forEach((f, i) => {
      const descripcion = String(f[columnas.descripcion] ?? '').trim();
      if (!descripcion) return;
      const sistema = aNumero(f[columnas.cantidad]) ?? 0;
      lineas.push({
        id: `l${i}`,
        fila: i,
        codigo: columnas.codigo ? String(f[columnas.codigo] ?? '').trim() : '',
        descripcion,
        sistema,
        contado: 0,
        precio: columnas.precio ? aNumero(f[columnas.precio]) : undefined,
        ...analizarDescripcion(descripcion),
      });
    });
    this.estado.set({
      nombre: imp.nombre,
      formato: imp.formato,
      columnas,
      filas: imp.filas,
      lineas,
      vinculos: {},
      inicio: new Date().toISOString(),
    });
    return lineas.length;
  }

  descartar(): void {
    this.estado.set(null);
  }

  // ---------- contar ----------

  sumar(id: string, n: number): void {
    this.actualizar((e) => ({
      ...e,
      lineas: e.lineas.map((l) => (l.id === id ? { ...l, contado: Math.max(0, l.contado + n) } : l)),
    }));
  }

  fijar(id: string, valor: number): void {
    this.actualizar((e) => ({
      ...e,
      lineas: e.lineas.map((l) => (l.id === id ? { ...l, contado: Math.max(0, Math.round(valor) || 0) } : l)),
    }));
  }

  /** Línea ya vinculada a este código (si se escaneó antes). */
  vinculada(codigo: string): LineaRecuento | undefined {
    const e = this.estado();
    const id = e?.vinculos[codigo];
    return id ? e?.lineas.find((l) => l.id === id) : undefined;
  }

  vincular(codigo: string, id: string): void {
    if (!codigo) return;
    this.actualizar((e) => ({ ...e, vinculos: { ...e.vinculos, [codigo]: id } }));
  }

  /** Busca a qué línea del listado corresponde un neumático (por medida, marca, carga y velocidad). */
  cruzar(d: Pick<DatosEprel, 'anchoPerfil' | 'llanta' | 'c' | 'marca' | 'indiceCarga' | 'codigoVelocidad'>): ResultadoCruce {
    const clave = claveTamano({ anchoPerfil: d.anchoPerfil, llanta: d.llanta, c: d.c });
    const claveSinC = claveTamano({ anchoPerfil: d.anchoPerfil, llanta: d.llanta, c: false });
    let c = this.lineas().filter((l) => l.tamano === clave || (d.c && l.tamano === claveSinC));
    if (!c.length) return { tipo: 'ninguna' };
    const porMarca = d.marca ? c.filter((l) => l.marca && mismaMarca(l.marca, d.marca)) : [];
    if (porMarca.length) c = porMarca;
    else if (d.marca && c.some((l) => l.marca)) return { tipo: 'varias', candidatas: c };
    if (c.length > 1) {
      const porCarga = c.filter((l) => l.carga === d.indiceCarga && (!l.velocidad || l.velocidad === d.codigoVelocidad));
      if (porCarga.length) c = porCarga;
    }
    return c.length === 1 ? { tipo: 'una', linea: c[0] } : { tipo: 'varias', candidatas: c };
  }

  /** Añade un neumático que no estaba en el listado. */
  anadirSobrante(descripcion: string, codigo?: string): LineaRecuento {
    const linea: LineaRecuento = {
      id: `s${Date.now()}`,
      fila: -1,
      codigo: '',
      descripcion,
      sistema: 0,
      contado: 1,
      sobrante: true,
      ...analizarDescripcion(descripcion),
    };
    this.actualizar((e) => ({
      ...e,
      lineas: [...e.lineas, linea],
      vinculos: codigo ? { ...e.vinculos, [codigo]: linea.id } : e.vinculos,
    }));
    return linea;
  }

  // ---------- exportar ----------

  /** Excel con todas las líneas y la diferencia, listo para enviar o revisar. */
  async exportarExcel(): Promise<void> {
    const e = this.estado();
    if (!e) return;
    const XLSX = await import('xlsx');
    const hayPrecio = e.lineas.some((l) => l.precio !== undefined);
    const filas = [...e.lineas]
      .sort((a, b) => Number(!!a.sobrante) - Number(!!b.sobrante))
      .map((l) => ({
        Código: l.codigo,
        Descripción: l.descripcion,
        Sistema: l.sistema,
        Contado: l.contado,
        Diferencia: l.contado - l.sistema,
        ...(hayPrecio ? { 'Precio coste': l.precio ?? '', 'Valor diferencia': l.precio ? +((l.contado - l.sistema) * l.precio).toFixed(2) : '' } : {}),
        Estado: l.sobrante ? 'No está en el listado' : l.contado === l.sistema ? 'OK' : l.contado < l.sistema ? 'Faltan' : 'Sobran',
      }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    hoja['!cols'] = [{ wch: 16 }, { wch: 42 }, { wch: 9 }, { wch: 9 }, { wch: 11 }, { wch: 12 }, { wch: 15 }, { wch: 20 }];
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Recuento');
    XLSX.writeFile(libro, `Recuento ${fechaArchivo()}.xlsx`);
  }

  /** Mismo JSON que vino del ERP con la cantidad recontada rellena (para volver a importarlo). */
  exportarJson(): void {
    const e = this.estado();
    if (!e) return;
    const campo = e.columnas.recontada ?? 'CANTIDAD_RECONTADA';
    const porFila = new Map(e.lineas.filter((l) => l.fila >= 0).map((l) => [l.fila, l.contado]));
    const filas = e.filas.map((f, i) => ({ ...f, [campo]: porFila.get(i) ?? f[campo] ?? 0 }));
    const sobrantes = e.lineas
      .filter((l) => l.sobrante)
      .map((l) => ({ [e.columnas.descripcion]: l.descripcion, [e.columnas.cantidad]: 0, [campo]: l.contado, NO_EN_LISTADO: true }));
    descargar(JSON.stringify([...filas, ...sobrantes], null, 2), `Recuento ${fechaArchivo()}.json`, 'application/json');
  }

  private actualizar(fn: (e: Estado) => Estado): void {
    const e = this.estado();
    if (e) this.estado.set(fn(e));
  }
}

// ---------- utilidades ----------

/** Saca medida, marca, carga y velocidad de "155/70X13 NEXEN NBLUE HD+ 75T". */
export function analizarDescripcion(desc: string): Pick<LineaRecuento, 'tamano' | 'marca' | 'carga' | 'velocidad'> {
  const tam = parsearTamano(desc);
  if (!tam) return {};
  const med = parsearMedida(desc);
  const resto = desc.toUpperCase().slice(tam.fin).replace(/^[\s\-.,]+/, '');
  // La marca es la primera palabra que no es parte de la medida ni la carga/velocidad
  const palabra = resto
    .split(/[\s.,]+/)
    .find((p) => p.length > 1 && /^[A-Z][A-Z0-9-]*$/.test(p) && !/^(XL|RF|ZR|TL|C|M\+S)$/.test(p) && !/^\d/.test(p));
  return {
    tamano: claveTamano(tam),
    marca: palabra ? normalizarMarca(palabra) : undefined,
    carga: med?.indiceCarga,
    velocidad: med?.codigoVelocidad,
  };
}

function normalizarCabecera(c: string): string {
  return c.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');
}

/** Adivina las columnas por el nombre (y por el contenido si hace falta). */
export function detectarColumnas(cabeceras: string[], filas: Record<string, unknown>[]): Columnas | null {
  const n = cabeceras.map((c) => ({ original: c, norm: normalizarCabecera(String(c)) }));
  const buscar = (...patrones: RegExp[]) => {
    for (const p of patrones) {
      const hit = n.find((c) => p.test(c.norm));
      if (hit) return hit.original;
    }
    return undefined;
  };
  let descripcion = buscar(/^DESCRIPCION/, /DESCRIP/, /DENOMINACION/, /^MEDIDA/, /^PRODUCTO/, /^NOMBRE/, /^ARTICULO$/);
  const cantidad = buscar(
    /CANTIDADCALCULADA/, /CANTIDADSISTEMA/, /CANTIDADTEORICA/, /^STOCK/, /EXISTENCIA/, /^CANTIDAD$/, /^UNIDADES/, /^UDS/, /^CANT/,
  );
  const codigo = buscar(/^CODIGOERP$/, /^CODIGO$/, /^REFERENCIA/, /^REF$/, /^CODIGOARTICULO$/, /^COD/);
  const precio = buscar(/PRECIOCOSTE/, /^COSTE/, /^PRECIO/, /^PVP/);
  const recontada = buscar(/RECONTAD/, /^CONTADO/, /^CONTEO/);

  // Sin cabecera clara de descripción: la columna cuyo contenido parece una medida de neumático
  if (!descripcion && filas.length) {
    descripcion = cabeceras.find((c) => filas.slice(0, 20).filter((f) => parsearTamano(String(f[c] ?? ''))).length >= 3);
  }
  if (!descripcion || !cantidad) return null;
  return { descripcion, cantidad, codigo, precio, recontada };
}

function buscarArray(datos: unknown): Record<string, unknown>[] {
  if (Array.isArray(datos)) {
    if (datos.length && datos.every((x) => x && typeof x === 'object' && !Array.isArray(x))) return datos as Record<string, unknown>[];
    for (const x of datos) {
      const r = buscarArray(x);
      if (r.length) return r;
    }
    return [];
  }
  if (datos && typeof datos === 'object') {
    // El array más largo dentro del objeto
    let mejor: Record<string, unknown>[] = [];
    for (const v of Object.values(datos)) {
      const r = buscarArray(v);
      if (r.length > mejor.length) mejor = r;
    }
    return mejor;
  }
  return [];
}

function aNumero(v: unknown): number | undefined {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/\s/g, '');
  if (!s) return undefined;
  // "1.234,56" o "1234,56" o "1234.56"
  const limpio = /,\d{1,}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  const num = Number(limpio);
  return Number.isNaN(num) ? undefined : num;
}

function fechaArchivo(): string {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`;
}

function descargar(contenido: string, nombre: string, tipo: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function leer(): Estado | null {
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Estado) : null;
  } catch {
    return null;
  }
}
