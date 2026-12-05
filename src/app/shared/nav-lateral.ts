import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SyncService } from '../core/sync.service';
import { Icono, NombreIcono } from './icono';

/** Navegación del PC: barra lateral fija. */
@Component({
  selector: 'app-nav-lateral',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Icono],
  template: `
    <div class="marca">
      <span class="logo" aria-hidden="true"></span>
      <span>Almacén<br /><strong>de neumáticos</strong></span>
    </div>
    <nav aria-label="Secciones">
      @for (s of secciones; track s.ruta) {
        <a [routerLink]="s.ruta" routerLinkActive="activa" ariaCurrentWhenActive="page">
          <app-icono [nombre]="s.icono" [tam]="20" />{{ s.texto }}
        </a>
      }
    </nav>
    <p class="estado" [attr.data-e]="sync.estado()">
      <span class="punto"></span>{{ sync.activo() ? (sync.estado() === 'sincronizado' ? 'Datos compartidos' : 'Servidor: ' + sync.estado()) : 'Datos sólo en este PC' }}
    </p>
  `,
  styles: `
    :host {
      width: 232px; flex: none; display: flex; flex-direction: column; gap: 18px;
      background: var(--azul-oscuro); color: #c9cfe6; padding: 20px 14px;
    }
    .marca { display: flex; align-items: center; gap: 10px; padding: 0 8px; font-size: 14px; line-height: 1.15; }
    .marca strong { color: var(--blanco); font-size: 16px; }
    .logo { width: 34px; height: 34px; border-radius: 50%; border: 7px solid #2b3042; box-shadow: 0 0 0 3px var(--rojo); flex: none; }
    nav { display: flex; flex-direction: column; gap: 2px; }
    a {
      display: flex; align-items: center; gap: 10px; height: 42px; padding: 0 12px; border-radius: 9px;
      color: #c9cfe6; font-size: 15px; font-weight: 600;
    }
    a:hover { background: rgb(255 255 255 / 0.06); color: var(--blanco); }
    a.activa { background: var(--azul); color: var(--blanco); box-shadow: inset 3px 0 0 var(--rojo); }
    .estado { margin: auto 0 0; padding: 0 8px; display: flex; align-items: center; gap: 8px; font-size: 13px; }
    .punto { width: 9px; height: 9px; border-radius: 50%; background: var(--azul-medio); }
    [data-e='sincronizado'] .punto { background: #3fbf7f; }
    [data-e='error'] .punto, [data-e='clave'] .punto, [data-e='sin-conexion'] .punto { background: var(--rojo); }
  `,
})
export class NavLateral {
  protected readonly sync = inject(SyncService);
  readonly secciones: { ruta: string; texto: string; icono: NombreIcono }[] = [
    { ruta: '/gestion', texto: 'Panel de gestión', icono: 'panel' },
    { ruta: '/escanear', texto: 'Escanear', icono: 'escanear' },
    { ruta: '/buscar', texto: 'Buscar', icono: 'buscar' },
    { ruta: '/recuento', texto: 'Recuento', icono: 'recuento' },
    { ruta: '/ubicaciones', texto: 'Ubicaciones', icono: 'ubicaciones' },
  ];
}
