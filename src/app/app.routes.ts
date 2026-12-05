import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'escanear' },
  {
    path: 'escanear',
    title: 'Escanear · Almacén',
    loadComponent: () => import('./pages/escanear/escanear').then((m) => m.Escanear),
  },
  {
    path: 'neumatico/:id',
    title: 'Neumático identificado · Almacén',
    data: { sinNav: true },
    loadComponent: () => import('./pages/resultado/resultado').then((m) => m.Resultado),
  },
  {
    path: 'alta',
    title: 'Neumático nuevo · Almacén',
    data: { sinNav: true },
    loadComponent: () => import('./pages/alta/alta').then((m) => m.Alta),
  },
  {
    path: 'buscar',
    title: 'Buscar · Almacén',
    loadComponent: () => import('./pages/buscar/buscar').then((m) => m.Buscar),
  },
  {
    path: 'recuento',
    title: 'Recuento · Almacén',
    loadComponent: () => import('./pages/recuento/recuento').then((m) => m.Recuento),
  },
  {
    path: 'ubicaciones',
    title: 'Ubicaciones · Almacén',
    loadComponent: () => import('./pages/ubicaciones/ubicaciones').then((m) => m.Ubicaciones),
  },
  { path: '**', redirectTo: 'escanear' },
];
