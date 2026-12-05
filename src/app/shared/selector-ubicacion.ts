import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AlmacenService, SIN_ZONA, Sugerencia, normalizarCodigo } from '../core/almacen.service';

let siguienteId = 0;

/**
 * Elegir ubicación: la sugerida con un toque, una existente (con autocompletado)
 * o una nueva escribiendo su código (entonces pide la zona).
 */
@Component({
  selector: 'app-selector-ubicacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    @if (sugerencia(); as s) {
      @if (normalizar(codigo()) !== s.codigo) {
        <button type="button" class="sugerida" (click)="codigo.set(s.codigo)">
          Usar <strong>{{ s.codigo }}</strong> <span>· {{ s.motivo }}</span>
        </button>
      }
    }
    <label [for]="idInput">Ubicación</label>
    <input [id]="idInput" [attr.list]="idLista" autocomplete="off" autocapitalize="characters" placeholder="A-753"
      [ngModel]="codigo()" (ngModelChange)="codigo.set($event)" [attr.aria-invalid]="invalido()" />
    <datalist [id]="idLista">
      @for (u of almacen.ubicaciones(); track u.codigo) {
        <option [value]="u.codigo">{{ u.zona }}</option>
      }
    </datalist>
    @if (codigoNormalizado()) {
      @if (existente(); as u) {
        <p class="nota">{{ u.zona }} · {{ ocupacion() }}@if (sugerencia()?.codigo === u.codigo) { · {{ sugerencia()!.motivo.toLowerCase() }} }</p>
      } @else {
        <div class="nueva">
          <span>Ubicación nueva. ¿En qué zona está?</span>
          <select [ngModel]="zona()" (ngModelChange)="zona.set($event)" aria-label="Zona de la ubicación nueva">
            @for (z of zonas(); track z) { <option [value]="z">{{ z }}</option> }
          </select>
        </div>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 6px; }
    label { font-size: 13px; font-weight: 600; color: var(--texto-2); }
    input { text-transform: uppercase; }
    input::placeholder { text-transform: none; }
    input, select {
      height: 46px; width: 100%; border: 1px solid var(--borde-input); border-radius: 10px;
      padding: 0 12px; font-size: 18px; font-weight: 800; color: var(--azul); background: var(--blanco);
    }
    select { font-size: 15px; font-weight: 600; color: var(--texto); }
    input[aria-invalid='true'] { border: 2px solid var(--rojo); }
    .sugerida {
      align-self: flex-start; min-height: 40px; padding: 6px 12px; border-radius: 999px;
      border: 2px dashed var(--rojo); background: #fff5f5; color: var(--rojo-oscuro);
      font-size: 14px; font-weight: 600; text-align: left;
    }
    .sugerida strong { font-weight: 800; }
    .sugerida span { color: var(--texto-2); }
    .nota { margin: 0; font-size: 13px; color: var(--texto-2); }
    .nueva {
      display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 10px;
      background: #fff4d6; color: #92400e; font-size: 13px; font-weight: 600;
    }
  `,
})
export class SelectorUbicacion {
  protected readonly almacen = inject(AlmacenService);

  readonly codigo = model('');
  readonly zona = model('');
  readonly sugerencia = input<Sugerencia | null>(null);
  readonly invalido = input(false);

  protected readonly idInput = `ubic-${++siguienteId}`;
  protected readonly idLista = `ubic-lista-${siguienteId}`;

  protected readonly codigoNormalizado = computed(() => normalizarCodigo(this.codigo()));
  protected readonly existente = computed(() => this.almacen.ubicacion(this.codigo()));
  protected readonly zonas = computed(() => [...this.almacen.zonas(), SIN_ZONA]);
  protected readonly ocupacion = computed(() => {
    const c = this.almacen.contenido(this.codigo()).filter((n) => n.stock > 0);
    if (!c.length) return 'vacía';
    const uds = c.reduce((s, n) => s + n.stock, 0);
    return `${c.length} referencia${c.length === 1 ? '' : 's'}, ${uds} uds`;
  });

  protected normalizar(c: string): string {
    return normalizarCodigo(c);
  }
}
