import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AlmacenService, SIN_ZONA, normalizarCodigo } from '../../core/almacen.service';
import { SelectorUbicacion } from '../../shared/selector-ubicacion';
import { Icono } from '../../shared/icono';
import { urlEprel } from '../../core/codigos';

const NOMBRE_TEMPORADA = { verano: 'Verano', invierno: 'Invierno', todo: 'Todo tiempo' } as const;

@Component({
  selector: 'app-resultado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icono, SelectorUbicacion],
  templateUrl: './resultado.html',
  styleUrls: ['../../shared/pagina.css', './resultado.css'],
})
export class Resultado {
  private readonly almacen = inject(AlmacenService);
  private readonly router = inject(Router);

  /** Viene del parámetro de ruta :id (withComponentInputBinding). */
  readonly id = input.required<string>();
  /** ?nuevo=1 cuando venimos de dar de alta */
  readonly nuevo = input<string>();

  protected readonly n = computed(() => this.almacen.porId(this.id()));
  protected readonly zona = computed(() => {
    const n = this.n();
    return n ? this.almacen.zonaDe(n.hueco) : '';
  });
  /** Otras referencias con stock en la misma ubicación */
  protected readonly vecinos = computed(() => {
    const n = this.n();
    if (!n) return [];
    return this.almacen.contenido(n.hueco).filter((x) => x.id !== n.id && x.stock > 0);
  });
  /** Mover de ubicación */
  protected readonly moviendo = signal(false);
  protected readonly destino = signal('');
  protected readonly zonaDestino = signal(this.almacen.zonas()[0] ?? SIN_ZONA);
  protected readonly viejo = computed(() => {
    const n = this.n();
    return !!n && this.almacen.esViejo(n);
  });
  protected readonly temporada = computed(() => {
    const n = this.n();
    return n ? NOMBRE_TEMPORADA[n.temporada] : '';
  });
  protected readonly kg = computed(() => this.almacen.kg(this.n()?.indiceCarga ?? 0));
  protected readonly kmh = computed(() => this.almacen.kmh(this.n()?.codigoVelocidad ?? ''));

  /** Una lectura = una unidad; evita que un doble toque la cuente dos veces */
  protected readonly hecho = signal(false);
  protected readonly urlEprel = urlEprel;

  empezarMover(): void {
    this.destino.set('');
    this.moviendo.set(true);
  }

  confirmarMover(): void {
    const n = this.n();
    const destino = normalizarCodigo(this.destino());
    if (!n || !destino) return;
    this.almacen.mover(n.id, destino, this.zonaDestino());
    this.moviendo.set(false);
  }

  guardar(): void {
    if (this.hecho()) return;
    this.hecho.set(true);
    this.almacen.registrar(this.id(), 1);
    this.router.navigate(['/escanear']);
  }

  darSalida(): void {
    if (this.hecho()) return;
    this.hecho.set(true);
    this.almacen.registrar(this.id(), -1);
    this.router.navigate(['/escanear']);
  }
}
