import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { NavInferior } from './shared/nav-inferior';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, NavInferior],
  template: `
    <div class="marco">
      <router-outlet />
      @if (mostrarNav()) {
        <app-nav-inferior />
      }
    </div>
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
  `,
})
export class App {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Las rutas con data.sinNav (p. ej. el resultado) ocultan la barra inferior. */
  protected readonly mostrarNav = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => {
        let r = this.route;
        while (r.firstChild) r = r.firstChild;
        return !r.snapshot.data['sinNav'];
      }),
    ),
    { initialValue: true },
  );
}
