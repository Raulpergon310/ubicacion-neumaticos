import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AlmacenService, medida } from '../../core/almacen.service';
import { interpretarCodigo } from '../../core/codigos';
import { DatosEprel, EprelService } from '../../core/eprel.service';
import { Columnas, Importacion, LineaRecuento, RecuentoService, analizarDescripcion } from '../../core/recuento.service';
import { Cabecera } from '../../shared/cabecera';
import { Icono } from '../../shared/icono';
import { Lector } from '../../shared/lector';

type Filtro = 'todas' | 'diferencias' | 'sin-contar' | 'sobrantes';

interface Eleccion {
  codigo: string;
  titulo: string;
  detalle: string;
  candidatas: LineaRecuento[];
  /** Texto para crear la línea si no está en el listado */
  descripcionNueva: string;
}

@Component({
  selector: 'app-recuento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Cabecera, Icono, Lector],
  templateUrl: './recuento.html',
  styleUrls: ['../../shared/pagina.css', './recuento.css'],
})
export class Recuento {
  protected readonly recuento = inject(RecuentoService);
  private readonly eprel = inject(EprelService);
  private readonly almacen = inject(AlmacenService);

  // ----- importación -----
  protected readonly importacion = signal<Importacion | null>(null);
  protected readonly columnas = signal<Columnas | null>(null);
  protected readonly errorImport = signal('');
  protected readonly cargandoArchivo = signal(false);
  protected readonly vistaPrevia = computed(() => {
    const imp = this.importacion();
    const col = this.columnas();
    if (!imp || !col?.descripcion) return [];
    return imp.filas.slice(0, 4).map((f) => {
      const d = String(f[col.descripcion] ?? '');
      return { descripcion: d, cantidad: f[col.cantidad], ...analizarDescripcion(d) };
    });
  });
  protected readonly reconocidas = computed(() => {
    const imp = this.importacion();
    const col = this.columnas();
    if (!imp || !col?.descripcion) return 0;
    return imp.filas.filter((f) => analizarDescripcion(String(f[col.descripcion] ?? '')).tamano).length;
  });

  // ----- recuento -----
  /** El usuario quiere escanear (botón) */
  protected readonly escaneo = signal(false);
  /** Pausa momentánea mientras se procesa una lectura o se elige línea */
  private readonly pausa = signal(false);
  /** Se acaba de contar una lectura: el escáner espera a «Leer siguiente» */
  protected readonly esperandoSiguiente = signal(false);
  protected readonly camara = computed(() => this.escaneo() && !this.pausa());
  protected readonly filtro = signal<Filtro>('todas');
  protected readonly texto = signal('');
  protected readonly mensaje = signal<{ texto: string; tipo: 'ok' | 'aviso' | 'error' } | null>(null);
  protected readonly procesando = signal(false);
  protected readonly eleccion = signal<Eleccion | null>(null);
  protected readonly busquedaEleccion = signal('');
  protected readonly ultima = signal<string | null>(null);
  protected readonly confirmarDescartar = signal(false);

  protected readonly contadores = computed(() => {
    const l = this.recuento.lineas();
    return {
      todas: l.length,
      diferencias: l.filter((x) => x.contado !== x.sistema).length,
      'sin-contar': l.filter((x) => !x.sobrante && x.contado === 0 && x.sistema > 0).length,
      sobrantes: l.filter((x) => x.sobrante).length,
    };
  });

  protected readonly visibles = computed(() => {
    const t = normalizar(this.texto());
    return this.recuento
      .lineas()
      .filter((l) => {
        switch (this.filtro()) {
          case 'diferencias': return l.contado !== l.sistema;
          case 'sin-contar': return !l.sobrante && l.contado === 0 && l.sistema > 0;
          case 'sobrantes': return !!l.sobrante;
          default: return true;
        }
      })
      .filter((l) => !t || normalizar(`${l.descripcion} ${l.codigo} ${l.tamano ?? ''}`).includes(t));
  });

  protected readonly opcionesEleccion = computed(() => {
    const e = this.eleccion();
    if (!e) return [];
    const t = normalizar(this.busquedaEleccion());
    if (!t) return e.candidatas.length ? e.candidatas : this.recuento.lineas().slice(0, 30);
    return this.recuento.lineas().filter((l) => normalizar(`${l.descripcion} ${l.codigo} ${l.tamano ?? ''}`).includes(t)).slice(0, 40);
  });

  protected readonly filtros: { id: Filtro; nombre: string }[] = [
    { id: 'todas', nombre: 'Todas' },
    { id: 'diferencias', nombre: 'Diferencias' },
    { id: 'sin-contar', nombre: 'Sin contar' },
    { id: 'sobrantes', nombre: 'No en listado' },
  ];

  private temporizadorMensaje?: ReturnType<typeof setTimeout>;

  // ---------- importar ----------

  alternarEscaneo(): void {
    this.pausa.set(false);
    this.esperandoSiguiente.set(false);
    this.escaneo.update((v) => !v);
  }

  async elegirArchivo(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    this.errorImport.set('');
    this.cargandoArchivo.set(true);
    try {
      const imp = await this.recuento.leerArchivo(archivo);
      this.importacion.set(imp);
      this.columnas.set(imp.columnas ?? { descripcion: '', cantidad: '' });
    } catch (e) {
      this.errorImport.set(e instanceof Error ? e.message : 'No se pudo leer el archivo');
    } finally {
      this.cargandoArchivo.set(false);
    }
  }

  cambiarColumna(campo: keyof Columnas, valor: string): void {
    const c = this.columnas();
    if (!c) return;
    this.columnas.set({ ...c, [campo]: valor || undefined } as Columnas);
  }

  empezar(): void {
    const imp = this.importacion();
    const col = this.columnas();
    if (!imp || !col?.descripcion || !col.cantidad) return;
    const n = this.recuento.empezar(imp, col);
    this.importacion.set(null);
    this.avisar(`${n} referencias cargadas. ¡A contar!`, 'ok');
  }

  descartar(): void {
    this.recuento.descartar();
    this.confirmarDescartar.set(false);
    this.escaneo.set(false);
  }

  // ---------- contar ----------

  async leido(bruto: string): Promise<void> {
    this.pausa.set(true);
    const c = interpretarCodigo(bruto);
    const codigo = c.valor;

    const vinculada = this.recuento.vinculada(codigo);
    if (vinculada) return this.contar(vinculada, codigo);

    if (c.tipo === 'eprel') {
      this.procesando.set(true);
      const r = await this.eprel.consultar(codigo);
      this.procesando.set(false);
      if (r.ok) return this.cruzar(r.datos, codigo);
      return this.preguntar({
        codigo,
        titulo: r.motivo === 'no-existe' ? `EPREL ${codigo} no existe` : 'No se pudo consultar EPREL',
        detalle: 'Elige a qué línea corresponde. Me acordaré para los siguientes.',
        candidatas: [],
        descripcionNueva: `EPREL ${codigo}`,
      });
    }

    // Código de barras: si ya lo tenemos en el almacén sabemos qué medida es
    const enAlmacen = this.almacen.buscarPorCodigo(codigo);
    if (enAlmacen) {
      return this.cruzar(
        { ...enAlmacen, c: !!enAlmacen.c, xl: !!enAlmacen.xl },
        codigo,
        `${medida(enAlmacen)} · ${enAlmacen.marca} ${enAlmacen.modelo}`.trim(),
      );
    }
    this.preguntar({
      codigo,
      titulo: `Código ${codigo}`,
      detalle: 'Código de barras nuevo. Elige a qué línea corresponde y lo recordaré. (El QR de la etiqueta UE se reconoce solo.)',
      candidatas: [],
      descripcionNueva: `EAN ${codigo}`,
    });
  }

  private cruzar(d: Pick<DatosEprel, 'anchoPerfil' | 'llanta' | 'c' | 'marca' | 'indiceCarga' | 'codigoVelocidad' | 'xl'> & { modelo?: string }, codigo: string, nombre?: string): void {
    const texto = nombre ?? `${medida(d)} · ${d.marca} ${d.modelo ?? ''}`.trim();
    const res = this.recuento.cruzar(d);
    if (res.tipo === 'una') {
      this.recuento.vincular(codigo, res.linea.id);
      return this.contar(res.linea, codigo);
    }
    this.preguntar({
      codigo,
      titulo: texto,
      detalle: res.tipo === 'varias' ? 'Hay varias líneas con esta medida. ¿Cuál es?' : 'Esta medida y marca no están en el listado.',
      candidatas: res.tipo === 'varias' ? res.candidatas : [],
      descripcionNueva: texto,
    });
  }

  private contar(linea: LineaRecuento, codigo?: string): void {
    this.recuento.sumar(linea.id, 1);
    const ahora = this.recuento.lineas().find((l) => l.id === linea.id) ?? linea;
    if (codigo) this.recuento.vincular(codigo, linea.id);
    this.ultima.set(linea.id);
    this.avisar(`+1 ${ahora.descripcion} → ${ahora.contado} de ${ahora.sistema}`, ahora.contado > ahora.sistema ? 'aviso' : 'ok');
    this.reanudar(true);
  }

  private preguntar(e: Eleccion): void {
    navigator.vibrate?.([60, 60, 60]);
    this.busquedaEleccion.set('');
    this.eleccion.set(e);
  }

  elegir(linea: LineaRecuento): void {
    const e = this.eleccion();
    this.eleccion.set(null);
    this.contar(linea, e?.codigo);
  }

  anadirSobrante(): void {
    const e = this.eleccion();
    if (!e) return;
    this.eleccion.set(null);
    const l = this.recuento.anadirSobrante(e.descripcionNueva, e.codigo);
    this.ultima.set(l.id);
    this.avisar(`Añadido como "no está en el listado": ${l.descripcion}`, 'aviso');
    this.reanudar(true);
  }

  cancelarEleccion(): void {
    this.eleccion.set(null);
    this.reanudar();
  }

  sumar(l: LineaRecuento, n: number): void {
    this.recuento.sumar(l.id, n);
    this.ultima.set(l.id);
  }

  /**
   * Cada lectura cuenta una sola unidad: tras contar, el escáner queda parado hasta pulsar «Leer siguiente».
   * (Antes se reanudaba solo y, si la etiqueta seguía delante, el mismo neumático se contaba otra vez.)
   * Si no se ha contado nada (cancelar, sobrante), se sigue leyendo.
   */
  private reanudar(contado = false): void {
    if (contado) {
      this.esperandoSiguiente.set(true);
      return;
    }
    if (!this.eleccion()) this.pausa.set(false);
  }

  leerSiguiente(): void {
    this.esperandoSiguiente.set(false);
    this.pausa.set(false);
  }

  private avisar(texto: string, tipo: 'ok' | 'aviso' | 'error'): void {
    this.mensaje.set({ texto, tipo });
    clearTimeout(this.temporizadorMensaje);
    this.temporizadorMensaje = setTimeout(() => this.mensaje.set(null), 3500);
  }

  estado(l: LineaRecuento): 'ok' | 'faltan' | 'sobran' | 'pendiente' {
    if (l.contado === l.sistema) return 'ok';
    if (l.contado === 0 && !l.sobrante) return 'pendiente';
    return l.contado < l.sistema ? 'faltan' : 'sobran';
  }

  exportarExcel(): void {
    void this.recuento.exportarExcel();
  }

  exportarJson(): void {
    this.recuento.exportarJson();
  }
}

function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '');
}
