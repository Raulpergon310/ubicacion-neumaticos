import { Routes } from '@angular/router';

export const CONSULTA_ESCRITORIO = '(min-width: 1024px)';
export const esEscritorio = () => typeof matchMedia !== 'undefined' && matchMedia(CONSULTA_ESCRITORIO).matches;

export const routes: Routes = [
  // En el PC se entra al panel de gestión; en el móvil, a escanear
  { path: '', pathMatch: 'full', redirectTo: () => (esEscritorio() ? 'gestion' : 'escanear') },
  {
    path: 'gestion',
    title: 'Panel de gestión · Almacén',
    data: { ancho: true },
    loadComponent: () => import('./pages/gestion/gestion').then((m) => m.Gestion),
  },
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
