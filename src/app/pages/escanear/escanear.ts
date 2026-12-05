import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AlmacenService } from '../../core/almacen.service';
import { interpretarCodigo } from '../../core/codigos';
import { Cabecera } from '../../shared/cabecera';
import { Icono } from '../../shared/icono';
import { Lector, ModoLector } from '../../shared/lector';

@Component({
  selector: 'app-escanear',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Cabecera, Icono, Lector],
  templateUrl: './escanear.html',
  styleUrls: ['../../shared/pagina.css', './escanear.css'],
})
export class Escanear {
  private readonly almacen = inject(AlmacenService);
  private readonly router = inject(Router);

  protected readonly modos: { id: ModoLector; nombre: string }[] = [
    { id: 'qr', nombre: 'QR etiqueta UE' },
    { id: 'ean', nombre: 'Código de barras' },
  ];
  protected readonly modo = signal<ModoLector>('qr');
  protected readonly camara = signal(true);

  protected readonly codigo = signal('');
  protected readonly error = signal('');
  protected readonly movimientos = this.almacen.ultimosMovimientos;

  /** Lo que llega del lector o de la caja de texto. */
  procesar(bruto: string): void {
    const c = interpretarCodigo(bruto);
    if (c.tipo === 'desconocido') {
      this.error.set(`Código no reconocido: «${c.valor.slice(0, 40)}»`);
      // Volvemos a encender para seguir leyendo
      this.camara.set(false);
      queueMicrotask(() => this.camara.set(true));
      return;
    }
    const n = this.almacen.buscarPorCodigo(c);
    if (n) {
      this.router.navigate(['/neumatico', n.id]);
    } else {
      // manual: el nº EPREL se ha escrito a mano (no viene del QR) y puede ser otro nº de la etiqueta
      const manual = c.tipo === 'eprel' && c.bruto === c.valor ? { manual: 1 } : {};
      this.router.navigate(['/alta'], { queryParams: { [c.tipo]: c.valor, ...manual } });
    }
  }

  buscarCodigo(): void {
    if (!this.codigo().trim()) {
      this.error.set('Escribe un EAN o nº EPREL');
      return;
    }
    this.procesar(this.codigo());
  }
}
