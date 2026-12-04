import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AlmacenService, medida } from '../../core/almacen.service';
import { Cabecera } from '../../shared/cabecera';
import { Icono } from '../../shared/icono';

type Modo = 'qr' | 'ean';

@Component({
  selector: 'app-escanear',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Cabecera, Icono],
  templateUrl: './escanear.html',
  styleUrls: ['../../shared/pagina.css', './escanear.css'],
})
export class Escanear {
  private readonly almacen = inject(AlmacenService);
  private readonly router = inject(Router);

  protected readonly modos: { id: Modo; nombre: string }[] = [
    { id: 'qr', nombre: 'QR etiqueta UE' },
    { id: 'ean', nombre: 'Código de barras' },
  ];
  protected readonly modo = signal<Modo>('qr');
  protected readonly ayuda = computed(() =>
    this.modo() === 'qr' ? 'Apunta al QR de la etiqueta europea' : 'Apunta al código de barras de la etiqueta',
  );

  protected readonly codigo = signal('');
  protected readonly error = signal('');
  protected readonly movimientos = this.almacen.ultimosMovimientos;
  protected readonly medida = medida;

  simular(): void {
    const n = this.almacen.simularLectura();
    this.router.navigate(['/neumatico', n.id]);
  }

  buscarCodigo(): void {
    const n = this.almacen.buscarPorCodigo(this.codigo());
    if (n) {
      this.error.set('');
      this.router.navigate(['/neumatico', n.id]);
    } else {
      this.error.set(this.codigo().trim() ? 'No hay ningún neumático con ese código' : 'Escribe un EAN o nº EPREL');
    }
  }
}
