import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icono, NombreIcono } from './icono';

@Component({
  selector: 'app-nav-inferior',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Icono],
  template: `
    <nav aria-label="Secciones">
      @for (s of secciones; track s.ruta) {
        <a [routerLink]="s.ruta" routerLinkActive="activa" ariaCurrentWhenActive="page">
          <app-icono [nombre]="s.icono" />{{ s.texto }}
        </a>
      }
    </nav>
  `,
  styles: `
    nav {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      background: var(--blanco);
      border-top: 1px solid var(--borde);
      min-height: 68px;
      padding-bottom: env(safe-area-inset-bottom);
    }
    a {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 2px; color: var(--texto-2); font-size: 13px; font-weight: 600;
    }
    a.activa { color: var(--rojo); font-weight: 700; }
  `,
})
export class NavInferior {
  readonly secciones: { ruta: string; texto: string; icono: NombreIcono }[] = [
    { ruta: '/escanear', texto: 'Escanear', icono: 'escanear' },
    { ruta: '/buscar', texto: 'Buscar', icono: 'buscar' },
    { ruta: '/recuento', texto: 'Recuento', icono: 'recuento' },
    { ruta: '/ubicaciones', texto: 'Ubicaciones', icono: 'ubicaciones' },
  ];
}
