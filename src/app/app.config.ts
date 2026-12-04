import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash location: así funciona tal cual en GitHub Pages sin reescrituras de servidor.
    provideRouter(routes, withComponentInputBinding(), withHashLocation()),
  ],
};
