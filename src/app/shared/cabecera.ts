import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-cabecera',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <span class="sup">Almacén de neumáticos</span>
      <h1>{{ titulo() }}</h1>
    </header>
  `,
  styles: `
    header {
      background: var(--azul);
      color: var(--blanco);
      padding: 20px 20px 18px;
      padding-top: max(20px, env(safe-area-inset-top));
      display: flex;
      flex-direction: column;
      gap: 4px;
      border-bottom: 4px solid var(--rojo);
    }
    .sup {
      font-size: 13px; font-weight: 600; letter-spacing: 0.12em;
      text-transform: uppercase; color: #c9cfe6;
    }
    h1 { margin: 0; font-size: 28px; font-weight: 800; line-height: 1.1; }
  `,
})
export class Cabecera {
  readonly titulo = input.required<string>();
}
