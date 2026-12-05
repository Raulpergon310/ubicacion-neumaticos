import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SyncService } from '../core/sync.service';

/** Estado de la sincronización y formulario para la URL + clave de la API propia. */
@Component({
  selector: 'app-servidor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="cab">
      <span class="punto" [class]="sync.estado()"></span>
      <strong>{{ texto() }}</strong>
      @if (sync.activo()) {
        <button type="button" class="enlace" (click)="sync.refrescar()">Actualizar</button>
      }
    </div>
    @if (sync.aviso(); as a) {
      <p class="aviso" role="status">{{ a }}</p>
    }
    @if (editando()) {
      <form (ngSubmit)="guardar()">
        <label>URL de la API
          <input name="url" type="url" placeholder="https://almacen-neumaticos-api.….workers.dev" autocomplete="off"
            [ngModel]="url()" (ngModelChange)="url.set($event)" />
        </label>
        <label>Clave
          <input name="clave" type="password" autocomplete="off" [ngModel]="clave()" (ngModelChange)="clave.set($event)" />
        </label>
        <div class="botones">
          <button type="button" (click)="editando.set(false)">Cancelar</button>
          <button type="submit" class="si">Conectar</button>
        </div>
        <p class="nota">Al conectar por primera vez se carga lo que haya en el servidor; si está vacío se sube lo de este dispositivo.</p>
      </form>
    } @else {
      <button type="button" class="cambiar" (click)="abrir()">{{ sync.activo() ? 'Cambiar servidor' : 'Conectar a un servidor' }}</button>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; }
    .cab { display: flex; align-items: center; gap: 8px; font-size: 14px; }
    .cab strong { flex: 1; color: var(--texto); }
    .punto { width: 10px; height: 10px; border-radius: 50%; background: var(--azul-medio); flex: none; }
    .punto.sincronizado { background: var(--verde); }
    .punto.guardando, .punto.conectando { background: #c48a00; }
    .punto.error, .punto.clave, .punto.sin-conexion { background: var(--rojo); }
    .enlace { border: 0; background: none; color: var(--azul); font-weight: 700; font-size: 14px; text-decoration: underline; }
    .aviso { margin: 0; padding: 8px 10px; border-radius: 8px; background: #fff4d6; color: #6b4a00; font-size: 13px; font-weight: 600; }
    form { display: flex; flex-direction: column; gap: 8px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; color: var(--texto-2); }
    input { height: 42px; border: 1px solid var(--borde-input); border-radius: 10px; padding: 0 12px; font-size: 15px; background: var(--blanco); color: var(--texto); }
    .botones { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    button { height: 40px; padding: 0 14px; border-radius: 10px; font-size: 14px; font-weight: 700; border: 1px solid var(--borde-input); background: var(--blanco); color: var(--azul); }
    .si { background: var(--azul); border-color: var(--azul); color: var(--blanco); }
    .nota { margin: 0; font-size: 12px; color: var(--texto-2); }
  `,
})
export class Servidor {
  protected readonly sync = inject(SyncService);
  protected readonly editando = signal(false);
  protected readonly url = signal('');
  protected readonly clave = signal('');

  protected readonly texto = computed(() => {
    const hora = this.sync.ultima()?.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    switch (this.sync.estado()) {
      case 'local': return 'Sólo en este dispositivo';
      case 'conectando': return 'Conectando…';
      case 'guardando': return 'Guardando…';
      case 'sincronizado': return `Compartido · al día${hora ? ' (' + hora + ')' : ''}`;
      case 'sin-conexion': return 'Sin conexión con el servidor · se subirá al volver';
      case 'clave': return 'Clave incorrecta';
      case 'error': return 'Error del servidor';
    }
  });

  protected abrir(): void {
    const s = this.sync.servidor();
    this.url.set(s.url);
    this.clave.set(s.clave);
    this.editando.set(true);
  }

  protected async guardar(): Promise<void> {
    this.editando.set(false);
    await this.sync.configurar(this.url(), this.clave());
  }
}
