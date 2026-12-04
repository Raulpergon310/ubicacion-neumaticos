import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ALTURAS, AlmacenService, MODULOS, PLAZAS_POR_HUECO, codigoHueco, medida } from '../../core/almacen.service';
import { Pasillo } from '../../core/models';
import { Cabecera } from '../../shared/cabecera';
import { Icono } from '../../shared/icono';

type Nivel = 'vacio' | 'parcial' | 'lleno';

@Component({
  selector: 'app-ubicaciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Cabecera, Icono],
  templateUrl: './ubicaciones.html',
  styleUrls: ['../../shared/pagina.css', './ubicaciones.css'],
})
export class Ubicaciones {
  protected readonly almacen = inject(AlmacenService);

  protected readonly pasillo = signal<Pasillo>('B');
  protected readonly seleccion = signal('B-03-2');

  /** Rejilla del pasillo: altura 3 arriba, altura 1 abajo (como se ve la estantería). */
  protected readonly huecos = computed(() => {
    const p = this.pasillo();
    const lista: { codigo: string; corto: string; nivel: Nivel }[] = [];
    for (let altura = ALTURAS; altura >= 1; altura--) {
      for (let modulo = 1; modulo <= MODULOS; modulo++) {
        const codigo = codigoHueco(p, modulo, altura);
        const n = this.almacen.enHueco(codigo);
        const nivel: Nivel = !n || n.stock === 0 ? 'vacio' : n.stock >= PLAZAS_POR_HUECO ? 'lleno' : 'parcial';
        lista.push({ codigo, corto: codigo.slice(2), nivel });
      }
    }
    return lista;
  });

  protected readonly detalle = computed(() => {
    const n = this.almacen.enHueco(this.seleccion());
    if (!n) return { contenido: 'Sin asignar', detalle: 'Hueco libre para nuevas referencias', id: null };
    return {
      contenido: medida(n),
      detalle: `${n.marca} ${n.modelo} · ${n.stock} de ${PLAZAS_POR_HUECO} plazas`,
      id: n.id,
    };
  });

  elegirPasillo(p: Pasillo): void {
    this.pasillo.set(p);
    this.seleccion.set(`${p}-01-3`);
  }

  protected readonly confirmar = signal<'vaciar' | 'ejemplo' | null>(null);

  aplicar(): void {
    if (this.confirmar() === 'vaciar') this.almacen.vaciar();
    if (this.confirmar() === 'ejemplo') this.almacen.restablecer();
    this.confirmar.set(null);
  }

  imprimir(): void {
    window.print();
  }
}
