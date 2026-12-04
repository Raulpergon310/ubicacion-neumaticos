import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlmacenService, medida } from '../../core/almacen.service';
import { Temporada } from '../../core/models';
import { Cabecera } from '../../shared/cabecera';
import { Icono } from '../../shared/icono';

type Filtro = 'todas' | Temporada;

@Component({
  selector: 'app-buscar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Cabecera, Icono],
  templateUrl: './buscar.html',
  styleUrls: ['../../shared/pagina.css', './buscar.css'],
})
export class Buscar {
  private readonly almacen = inject(AlmacenService);

  protected readonly texto = signal('205/55 R16');
  protected readonly filtro = signal<Filtro>('todas');
  protected readonly filtros: { id: Filtro; nombre: string }[] = [
    { id: 'todas', nombre: 'Todas' },
    { id: 'verano', nombre: 'Verano' },
    { id: 'invierno', nombre: 'Invierno' },
    { id: 'todo', nombre: 'Todo tiempo' },
  ];

  protected readonly resultados = computed(() =>
    this.almacen
      .buscar(this.texto())
      .filter((n) => this.filtro() === 'todas' || n.temporada === this.filtro())
      .map((n) => ({ ...n, medidaTexto: medida(n), viejo: this.almacen.esViejo(n) }))
      // Ordenado por hueco para recorrer el pasillo en orden
      .sort((a, b) => a.hueco.localeCompare(b.hueco)),
  );

  protected readonly resumen = computed(() => {
    const lista = this.resultados();
    const uds = lista.reduce((s, n) => s + n.stock, 0);
    const pasillos = [...new Set(lista.map((n) => n.hueco[0]))].sort();
    const donde = pasillos.length === 1 ? ` en el pasillo ${pasillos[0]}` : pasillos.length ? ` en los pasillos ${pasillos.join(', ')}` : '';
    return `${lista.length} referencia${lista.length === 1 ? '' : 's'} · ${uds} unidades${donde}`;
  });
}
