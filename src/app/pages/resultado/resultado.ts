import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AlmacenService, describirHueco } from '../../core/almacen.service';
import { Icono } from '../../shared/icono';
import { urlEprel } from '../../core/codigos';

const NOMBRE_TEMPORADA = { verano: 'Verano', invierno: 'Invierno', todo: 'Todo tiempo' } as const;

@Component({
  selector: 'app-resultado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icono],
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
  protected readonly regla = computed(() => {
    const n = this.n();
    return n ? this.almacen.reglaPara(n.llanta) : undefined;
  });
  /** Otras referencias de la misma medida en el mismo pasillo */
  protected readonly vecinos = computed(() => {
    const n = this.n();
    if (!n) return 0;
    return this.almacen
      .neumaticos()
      .filter((x) => x.id !== n.id && x.anchoPerfil === n.anchoPerfil && x.llanta === n.llanta && x.hueco[0] === n.hueco[0]).length;
  });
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

  protected readonly cantidad = signal(4);
  protected readonly describirHueco = describirHueco;
  protected readonly urlEprel = urlEprel;

  menos(): void {
    this.cantidad.update((c) => Math.max(1, c - 1));
  }

  mas(): void {
    this.cantidad.update((c) => c + 1);
  }

  guardar(): void {
    this.almacen.registrar(this.id(), this.cantidad());
    this.router.navigate(['/escanear']);
  }

  darSalida(): void {
    this.almacen.registrar(this.id(), -this.cantidad());
    this.router.navigate(['/escanear']);
  }
}
