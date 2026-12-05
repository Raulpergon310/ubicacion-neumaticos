import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlmacenService, SIN_ZONA, medida } from '../../core/almacen.service';
import { SyncService } from '../../core/sync.service';
import { Cabecera } from '../../shared/cabecera';
import { Servidor } from '../../shared/servidor';

type Edicion =
  | { tipo: 'nueva-ubicacion'; codigo: string; zona: string }
  | { tipo: 'editar-ubicacion'; original: string; codigo: string; zona: string }
  | { tipo: 'nueva-zona'; nombre: string }
  | { tipo: 'renombrar-zona'; original: string; nombre: string };

@Component({
  selector: 'app-ubicaciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Cabecera, Servidor],
  templateUrl: './ubicaciones.html',
  styleUrls: ['../../shared/pagina.css', './ubicaciones.css'],
})
export class Ubicaciones {
  protected readonly almacen = inject(AlmacenService);
  protected readonly sync = inject(SyncService);
  protected readonly medida = medida;
  protected readonly SIN_ZONA = SIN_ZONA;

  protected readonly zona = signal(this.almacen.zonasVisibles()[0] ?? SIN_ZONA);
  protected readonly abierta = signal<string | null>(null);
  protected readonly texto = signal('');
  protected readonly edicion = signal<Edicion | null>(null);
  protected readonly error = signal('');
  protected readonly confirmar = signal<'vaciar' | 'ejemplo' | null>(null);
  protected readonly todasZonas = computed(() => [...this.almacen.zonas(), SIN_ZONA]);

  /** Ubicaciones de la zona elegida con lo que contienen */
  protected readonly lista = computed(() => {
    const t = this.texto().trim().toUpperCase();
    const fuente = t
      ? this.almacen.ubicaciones().filter((u) => u.codigo.includes(t))
      : this.almacen.ubicacionesDeZona(this.zona());
    return fuente
      .map((u) => {
        const contenido = this.almacen.contenido(u.codigo).filter((n) => n.stock > 0);
        return {
          ...u,
          contenido,
          referencias: contenido.length,
          unidades: contenido.reduce((s, n) => s + n.stock, 0),
        };
      })
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  });

  protected readonly resumenZona = computed(() => {
    const l = this.lista();
    return { ubicaciones: l.length, unidades: l.reduce((s, u) => s + u.unidades, 0) };
  });

  elegirZona(z: string): void {
    this.zona.set(z);
    this.abierta.set(null);
    this.texto.set('');
  }

  alternar(codigo: string): void {
    this.abierta.update((a) => (a === codigo ? null : codigo));
  }

  // ---------- edición ----------

  nuevaUbicacion(): void {
    this.error.set('');
    this.edicion.set({ tipo: 'nueva-ubicacion', codigo: '', zona: this.zona() });
  }

  editarUbicacion(codigo: string, zona: string): void {
    this.error.set('');
    this.edicion.set({ tipo: 'editar-ubicacion', original: codigo, codigo, zona });
  }

  nuevaZona(): void {
    this.error.set('');
    this.edicion.set({ tipo: 'nueva-zona', nombre: '' });
  }

  renombrarZona(): void {
    this.error.set('');
    this.edicion.set({ tipo: 'renombrar-zona', original: this.zona(), nombre: this.zona() });
  }

  cambiar(campo: 'codigo' | 'zona' | 'nombre', valor: string): void {
    const e = this.edicion();
    if (e) this.edicion.set({ ...e, [campo]: valor } as Edicion);
  }

  guardarEdicion(): void {
    const e = this.edicion();
    if (!e) return;
    let err: string | null = null;
    switch (e.tipo) {
      case 'nueva-ubicacion':
        err = this.almacen.crearUbicacion(e.codigo, e.zona);
        if (!err) this.zona.set(e.zona);
        break;
      case 'editar-ubicacion':
        err = this.almacen.editarUbicacion(e.original, e.codigo, e.zona);
        if (!err) this.zona.set(e.zona);
        break;
      case 'nueva-zona':
        err = this.almacen.crearZona(e.nombre);
        if (!err) this.zona.set(e.nombre.trim());
        break;
      case 'renombrar-zona':
        err = this.almacen.renombrarZona(e.original, e.nombre);
        if (!err) this.zona.set(e.nombre.trim());
        break;
    }
    if (err) {
      this.error.set(err);
      return;
    }
    this.error.set('');
    // Al añadir ubicaciones el formulario se queda abierto para meter varias seguidas
    this.edicion.set(e.tipo === 'nueva-ubicacion' ? { tipo: 'nueva-ubicacion', codigo: '', zona: e.zona } : null);
  }

  borrarUbicacion(codigo: string): void {
    const err = this.almacen.borrarUbicacion(codigo);
    if (err) this.error.set(err);
    else this.abierta.set(null);
  }

  borrarZona(): void {
    const err = this.almacen.borrarZona(this.zona());
    if (err) {
      this.error.set(err);
      return;
    }
    this.zona.set(this.almacen.zonasVisibles()[0] ?? SIN_ZONA);
  }

  aplicar(): void {
    if (this.confirmar() === 'vaciar') this.almacen.vaciar();
    if (this.confirmar() === 'ejemplo') this.almacen.restablecer();
    this.confirmar.set(null);
    this.zona.set(this.almacen.zonasVisibles()[0] ?? SIN_ZONA);
  }
}
