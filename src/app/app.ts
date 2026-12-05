import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { CONSULTA_ESCRITORIO, esEscritorio } from './app.routes';
import { SyncService } from './core/sync.service';
import { NavInferior } from './shared/nav-inferior';
import { NavLateral } from './shared/nav-lateral';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, NavInferior, NavLateral],
  template: `
    @if (escritorio()) {
      <div class="escritorio">
        <app-nav-lateral />
        <div class="contenido" [class.ancho]="ruta().ancho">
          <div class="hoja"><router-outlet /></div>
        </div>
      </div>
    } @else {
      <div class="marco">
        <router-outlet />
        @if (!ruta().sinNav) {
          <app-nav-inferior />
        }
      </div>
    }
  `,
  styles: `
    .marco {
      max-width: 480px;
      margin: 0 auto;
      height: 100dvh;
      display: flex;
      flex-direction: column;
      background: var(--fondo);
      box-shadow: 0 0 40px rgb(15 22 56 / 0.15);
      overflow: hidden;
    }
    .escritorio { height: 100dvh; display: flex; }
    .contenido { flex: 1; min-width: 0; display: flex; justify-content: center; padding: 24px; overflow: hidden; }
    /* Las pantallas pensadas para móvil se ven como una columna centrada */
    .hoja {
      width: 100%; max-width: 560px; display: flex; flex-direction: column; min-height: 0;
      background: var(--fondo); border-radius: 14px; overflow: hidden; box-shadow: 0 6px 30px rgb(15 22 56 / 0.12);
    }
    .contenido.ancho { padding: 0; }
    .contenido.ancho .hoja { max-width: none; border-radius: 0; box-shadow: none; }
  `,
})
export class App {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Arranca la sincronización con el servidor (si está configurado). */
  private readonly sync = inject(SyncService);

  protected readonly escritorio = signal(esEscritorio());

  /** data de la ruta activa: sinNav oculta la barra inferior; ancho usa todo el ancho en el PC. */
  protected readonly ruta = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => {
        let r = this.route;
        while (r.firstChild) r = r.firstChild;
        return { sinNav: !!r.snapshot.data['sinNav'], ancho: !!r.snapshot.data['ancho'] };
      }),
    ),
    { initialValue: { sinNav: false, ancho: false } },
  );

  constructor() {
    matchMedia(CONSULTA_ESCRITORIO).addEventListener('change', (e) => this.escritorio.set(e.matches));
  }
}
