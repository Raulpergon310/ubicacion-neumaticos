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
      // Ordenado por ubicación para recorrer el almacén en orden
      .sort((a, b) => a.hueco.localeCompare(b.hueco, 'es', { numeric: true })),
  );

  protected readonly resumen = computed(() => {
    const lista = this.resultados();
    const uds = lista.reduce((s, n) => s + n.stock, 0);
    const sitios = [...new Set(lista.filter((n) => n.stock > 0).map((n) => n.hueco))];
    const donde = sitios.length === 1 ? ` en ${sitios[0]}` : sitios.length > 1 && sitios.length <= 3 ? ` en ${sitios.join(', ')}` : sitios.length ? ` en ${sitios.length} ubicaciones` : '';
    return `${lista.length} referencia${lista.length === 1 ? '' : 's'} · ${uds} unidades${donde}`;
  });
}
