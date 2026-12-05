import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AlmacenService, SIN_ZONA, normalizarCodigo } from '../../core/almacen.service';
import { parsearMedida, urlEprel } from '../../core/codigos';
import { DatosEprel, EprelService } from '../../core/eprel.service';
import { medida } from '../../core/almacen.service';
import { Temporada } from '../../core/models';
import { Icono } from '../../shared/icono';
import { SelectorUbicacion } from '../../shared/selector-ubicacion';

@Component({
  selector: 'app-alta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Icono, SelectorUbicacion],
  templateUrl: './alta.html',
  styleUrls: ['../../shared/pagina.css', './alta.css'],
})
export class Alta {
  private readonly almacen = inject(AlmacenService);
  private readonly router = inject(Router);
  private readonly eprelApi = inject(EprelService);

  /** Query params ?ean= / ?eprel= (withComponentInputBinding). */
  readonly ean = input<string>();
  readonly eprel = input<string>();
  /** '1' si el nº EPREL se escribió a mano en vez de leer el QR */
  readonly manual = input<string>();

  protected readonly f = {
    ean: signal(''),
    eprel: signal(''),
    marca: signal(''),
    modelo: signal(''),
    medida: signal(''),
    temporada: signal<Temporada>('verano'),
    dot: signal<number | null>(null),
    consumo: signal(''),
    mojado: signal(''),
    ruido: signal<number | null>(null),
    cantidad: signal(4),
  };

  protected readonly temporadas: { id: Temporada; nombre: string }[] = [
    { id: 'verano', nombre: 'Verano' },
    { id: 'invierno', nombre: 'Invierno' },
    { id: 'todo', nombre: 'Todo tiempo' },
  ];
  protected readonly clases = ['A', 'B', 'C', 'D', 'E'];

  protected readonly intentado = signal(false);
  /** Estado de la consulta a EPREL */
  protected readonly eprelEstado = signal<'nada' | 'cargando' | 'ok' | 'ok-manual' | 'no-existe' | 'no-neumatico' | 'sin-conexion' | 'sin-servidor'>('nada');
  /** El nº EPREL lo ha escrito alguien (no viene del QR): puede ser otro nº de la etiqueta */
  private eprelEscrito = false;
  private verificado = false;
  private iniciado = false;

  protected readonly medidaOk = computed(() => parsearMedida(this.f.medida()));
  protected readonly sugerencia = computed(() => {
    const m = this.medidaOk();
    return m ? this.almacen.ubicacionSugerida(m.anchoPerfil, m.llanta, this.f.marca()) : null;
  });
  /** Ubicación elegida (se rellena con la sugerida mientras no la toque el usuario) */
  protected readonly ubicacion = signal('');
  protected readonly zonaNueva = signal(this.almacen.zonas()[0] ?? SIN_ZONA);
  protected readonly hueco = computed(() => normalizarCodigo(this.ubicacion()));
  protected readonly zonaHueco = computed(() => (this.hueco() ? this.almacen.ubicacion(this.hueco())?.zona ?? this.zonaNueva() : ''));
  private ultimaSugerida = '';
  protected readonly linkEprel = computed(() => (this.f.eprel().trim() ? urlEprel(this.f.eprel().trim()) : null));

  protected readonly errores = computed(() => {
    const e: string[] = [];
    if (!this.f.ean().trim() && !this.f.eprel().trim()) e.push('Pon el EAN o el nº EPREL');
    if (!this.f.marca().trim()) e.push('Falta la marca');
    if (!this.medidaOk()) e.push('Medida no válida (ej. 205/55 R16 91V)');
    if (!this.hueco()) e.push('Elige la ubicación (ej. A-753)');
    if (this.f.cantidad() < 1) e.push('Cantidad mínima 1');
    return e;
  });

  constructor() {
    // Si cambia la sugerencia y el usuario no ha escrito otra cosa, la ponemos
    effect(() => {
      const s = this.sugerencia()?.codigo ?? '';
      untracked(() => {
        if (s && (!this.ubicacion() || this.hueco() === this.ultimaSugerida)) this.ubicacion.set(s);
        this.ultimaSugerida = s;
      });
    });
  }

  ngOnInit(): void {
    if (this.iniciado) return;
    this.iniciado = true;
    this.f.ean.set(this.ean() ?? '');
    this.f.eprel.set(this.eprel() ?? '');
    this.eprelEscrito = this.manual() === '1';
    if (this.f.eprel()) void this.consultarEprel();
  }

  /** Rellena el formulario con los datos oficiales de la etiqueta. */
  async consultarEprel(escritoEnCampo = false): Promise<void> {
    const n = this.f.eprel().trim();
    if (!n) return;
    if (escritoEnCampo) this.eprelEscrito = true;
    this.eprelEstado.set('cargando');
    const r = await this.eprelApi.consultar(n);
    if (!r.ok) {
      this.eprelEstado.set(
        r.motivo === 'formato' ? 'no-neumatico' : r.motivo === 'no-existe' || r.motivo === 'sin-servidor' ? r.motivo : 'sin-conexion',
      );
      return;
    }
    this.rellenar(r.datos);
    this.eprelEstado.set(this.eprelEscrito ? 'ok-manual' : 'ok');
  }

  private rellenar(d: DatosEprel): void {
    this.verificado = true;
    this.f.marca.set(capitalizar(d.marca));
    this.f.modelo.set(d.modelo);
    this.f.medida.set(medida(d));
    this.f.temporada.set(d.temporada);
    this.f.consumo.set(d.consumo ?? '');
    this.f.mojado.set(d.mojado ?? '');
    this.f.ruido.set(d.ruidoDb ?? null);
    // Algunos fabricantes ponen el EAN como identificador del modelo
    if (!this.f.ean() && /^\d{13}$/.test(d.identificador)) this.f.ean.set(d.identificador);
  }

  menos(): void {
    this.f.cantidad.update((c) => Math.max(1, c - 1));
  }

  mas(): void {
    this.f.cantidad.update((c) => c + 1);
  }

  guardar(): void {
    this.intentado.set(true);
    const m = this.medidaOk();
    const hueco = this.hueco();
    if (this.errores().length || !m || !hueco) return;
    const n = this.almacen.alta(
      {
        ean: this.f.ean().trim(),
        eprel: this.f.eprel().trim(),
        refFabricante: '',
        marca: this.f.marca().trim(),
        modelo: this.f.modelo().trim(),
        ...m,
        temporada: this.f.temporada(),
        dotAnio: this.f.dot() ?? undefined,
        consumo: this.f.consumo() || undefined,
        mojado: this.f.mojado() || undefined,
        ruidoDb: this.f.ruido() ?? undefined,
        cantidad: this.f.cantidad(),
        verificadoEprel: this.verificado,
      },
      hueco,
      this.zonaNueva(),
    );
    this.router.navigate(['/neumatico', n.id], { replaceUrl: true, queryParams: { nuevo: 1 } });
  }
}

function capitalizar(s: string): string {
  // "HANKOOK" -> "Hankook"; deja como están las marcas ya escritas con mayúsculas y minúsculas
  return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}
