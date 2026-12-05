import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type NombreIcono = 'escanear' | 'buscar' | 'ubicaciones' | 'atras' | 'check' | 'pin' | 'qr' | 'recuento' | 'panel';

/** Iconos SVG de trazo, heredan el color con currentColor. */
@Component({
  selector: 'app-icono',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', style: 'display:inline-flex' },
  template: `
    <svg [attr.width]="tam()" [attr.height]="tam()" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      [attr.stroke-width]="grosor()" stroke-linecap="round" stroke-linejoin="round">
      @switch (nombre()) {
        @case ('escanear') {
          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10" />
        }
        @case ('buscar') { <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /> }
        @case ('ubicaciones') {
          <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" />
        }
        @case ('panel') { <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" /> }
        @case ('atras') { <path d="m15 18-6-6 6-6" /> }
        @case ('check') { <path d="M20 6 9 17l-5-5" /> }
        @case ('pin') {
          <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
        }
        @case ('recuento') {
          <rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6" />
        }
        @case ('qr') {
          <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" />
        }
      }
    </svg>
  `,
})
export class Icono {
  readonly nombre = input.required<NombreIcono>();
  readonly tam = input(24);
  readonly grosor = input(2);
}
