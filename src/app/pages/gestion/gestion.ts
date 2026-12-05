import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlmacenService, SIN_ZONA, medida } from '../../core/almacen.service';
import { Neumatico, Temporada } from '../../core/models';
import { Servidor } from '../../shared/servidor';

type Columna = 'medida' | 'marca' | 'temporada' | 'ean' | 'hueco' | 'zona' | 'dot' | 'stock';

const TEMPORADAS: Record<Temporada, string> = { verano: 'Verano', invierno: 'Invierno', todo: 'Todo tiempo' };

interface Fila extends Neumatico {
  medidaTexto: string;
  zona: string;
  viejo: boolean;
}

/** Panel para gestionar el almacén desde el PC: inventario completo, filtros, stock y movimientos. */
@Component({
  selector: 'app-gestion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Servidor],
  templateUrl: './gestion.html',
  styleUrl: './gestion.css',
})
export class Gestion {
  protected readonly almacen = inject(AlmacenService);
  protected readonly TEMPORADAS = TEMPORADAS;
  protected readonly temporadas = Object.entries(TEMPORADAS) as [Temporada, string][];

  protected readonly texto = signal('');
  protected readonly temporada = signal<Temporada | ''>('');
  protected readonly zona = signal('');
  protected readonly soloStock = signal(false);
  protected readonly orden = signal<{ col: Columna; asc: boolean }>({ col: 'hueco', asc: true });
  /** id del neumático cuya ubicación se está cambiando */
  protected readonly moviendo = signal<string | null>(null);
  protected readonly destino = signal('');

  protected readonly filas = computed<Fila[]>(() => {
    const { col, asc } = this.orden();
    const z = this.zona();
    const t = this.temporada();
    return this.almacen
      .buscar(this.texto())
      .map((n) => ({ ...n, medidaTexto: medida(n), zona: this.almacen.zonaDe(n.hueco), viejo: this.almacen.esViejo(n) }))
      .filter((n) => (!t || n.temporada === t) && (!z || n.zona === z) && (!this.soloStock() || n.stock > 0))
      .sort((a, b) => comparar(a, b, col) * (asc ? 1 : -1));
  });

  protected readonly totales = computed(() => {
    const lista = this.almacen.neumaticos();
    const ocupadas = new Set(lista.filter((n) => n.stock > 0).map((n) => n.hueco));
    return {
      referencias: lista.length,
      unidades: lista.reduce((s, n) => s + n.stock, 0),
      ocupadas: ocupadas.size,
      ubicaciones: this.almacen.ubicaciones().length,
      sinStock: lista.filter((n) => n.stock === 0).length,
      viejos: lista.filter((n) => n.stock > 0 && this.almacen.esViejo(n)).length,
    };
  });

  protected readonly porZona = computed(() => {
    const uds = new Map<string, number>();
    for (const n of this.almacen.neumaticos()) {
      const z = this.almacen.zonaDe(n.hueco);
      uds.set(z, (uds.get(z) ?? 0) + n.stock);
    }
    const max = Math.max(1, ...uds.values());
    return this.almacen.zonasVisibles().map((z) => ({ zona: z, uds: uds.get(z) ?? 0, pct: ((uds.get(z) ?? 0) / max) * 100 }));
  });

  protected readonly movimientos = computed(() =>
    this.almacen
      .movimientos()
      .slice(0, 25)
      .map((m) => ({ ...m, n: this.almacen.porId(m.neumaticoId) })),
  );

  protected readonly resumenFiltro = computed(() => {
    const f = this.filas();
    return `${f.length} referencia${f.length === 1 ? '' : 's'} · ${f.reduce((s, n) => s + n.stock, 0)} unidades`;
  });

  protected ordenar(col: Columna): void {
    this.orden.update((o) => ({ col, asc: o.col === col ? !o.asc : true }));
  }

  protected flecha(col: Columna): string {
    const o = this.orden();
    return o.col !== col ? '' : o.asc ? '▲' : '▼';
  }

  protected ariaSort(col: Columna): string {
    const o = this.orden();
    return o.col !== col ? 'none' : o.asc ? 'ascending' : 'descending';
  }

  /** Sólo se permite quitar: las entradas se hacen escaneando, una unidad por lectura. */
  protected cambiar(id: string, cantidad: -1): void {
    this.almacen.registrar(id, cantidad);
  }

  protected empezarMover(n: Fila): void {
    this.moviendo.set(n.id);
    this.destino.set(n.hueco);
  }

  protected confirmarMover(): void {
    const id = this.moviendo();
    const d = this.destino().trim();
    if (id && d) this.almacen.mover(id, d);
    this.moviendo.set(null);
  }

  protected limpiar(): void {
    this.texto.set('');
    this.temporada.set('');
    this.zona.set('');
    this.soloStock.set(false);
  }

  protected async exportar(): Promise<void> {
    const XLSX = await import('xlsx');
    const filas = this.filas().map((n) => ({
      Medida: n.medidaTexto,
      Marca: n.marca,
      Modelo: n.modelo,
      Temporada: TEMPORADAS[n.temporada],
      EAN: n.ean,
      EPREL: n.eprel,
      Ubicación: n.hueco,
      Zona: n.zona,
      DOT: n.dotAnio ?? '',
      Stock: n.stock,
    }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Inventario');
    XLSX.writeFile(libro, `Inventario ${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  protected readonly SIN_ZONA = SIN_ZONA;
}

function comparar(a: Fila, b: Fila, col: Columna): number {
  const opc = { numeric: true, sensitivity: 'base' } as const;
  switch (col) {
    case 'medida':
      return a.llanta - b.llanta || a.anchoPerfil.localeCompare(b.anchoPerfil, 'es', opc) || a.indiceCarga - b.indiceCarga;
    case 'marca':
      return `${a.marca} ${a.modelo}`.localeCompare(`${b.marca} ${b.modelo}`, 'es', opc);
    case 'temporada':
      return a.temporada.localeCompare(b.temporada);
    case 'ean':
      return a.ean.localeCompare(b.ean, 'es', opc);
    case 'hueco':
      return a.hueco.localeCompare(b.hueco, 'es', opc);
    case 'zona':
      return a.zona.localeCompare(b.zona, 'es', opc) || a.hueco.localeCompare(b.hueco, 'es', opc);
    case 'dot':
      return (a.dotAnio ?? 0) - (b.dotAnio ?? 0);
    case 'stock':
      return a.stock - b.stock;
  }
}
