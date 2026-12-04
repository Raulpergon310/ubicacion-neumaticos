import {
  ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, signal, untracked, viewChild,
} from '@angular/core';
import type { IScannerControls } from '@zxing/browser';

export type ModoLector = 'qr' | 'ean';
type Estado = 'apagado' | 'iniciando' | 'leyendo' | 'error';

/**
 * Lector de QR (etiqueta UE) y códigos de barras (EAN) con la cámara trasera.
 * Usa ZXing, que funciona en Chrome Android y Safari iOS (requiere HTTPS).
 */
@Component({
  selector: 'app-lector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="visor" [class.activo]="estado() === 'leyendo'">
      <video #video muted playsinline autoplay [hidden]="estado() !== 'leyendo'"></video>
      @if (estado() !== 'leyendo') {
        <div class="rueda" aria-hidden="true"></div>
      }
      <div class="esquinas" [class.ean]="modo() === 'ean'" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      @if (estado() === 'leyendo') {
        <div class="laser" aria-hidden="true"></div>
      }
      <p class="ayuda" aria-live="polite">
        @switch (estado()) {
          @case ('leyendo') { {{ modo() === 'qr' ? 'Apunta al QR de la etiqueta europea' : 'Apunta al código de barras de la etiqueta' }} }
          @case ('iniciando') { Abriendo la cámara… }
          @case ('error') { {{ error() }} }
          @default { Cámara apagada }
        }
      </p>
    </div>
  `,
  styles: `
    :host { display: block; flex: none; }
    .visor {
      position: relative; height: 256px; border-radius: 16px; overflow: hidden;
      background: radial-gradient(circle at 50% 45%, #2a3770 0%, var(--azul-oscuro) 70%);
    }
    video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .visor.activo::after {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(to bottom, transparent 70%, rgb(15 22 56 / 0.75));
    }
    .rueda {
      position: absolute; left: 50%; top: 50%; width: 160px; height: 160px;
      transform: translate(-50%, -50%); border-radius: 50%;
      border: 22px solid #1b1f2e; box-shadow: inset 0 0 0 14px #2b3042;
    }
    .esquinas { position: absolute; inset: 15%; z-index: 1; transition: inset 0.2s; }
    .esquinas.ean { inset: 30% 8%; }
    .esquinas i { position: absolute; width: 34px; height: 34px; border: 4px solid var(--rojo); }
    .esquinas i:nth-child(1) { left: 0; top: 0; border-right: 0; border-bottom: 0; border-radius: 6px 0 0 0; }
    .esquinas i:nth-child(2) { right: 0; top: 0; border-left: 0; border-bottom: 0; border-radius: 0 6px 0 0; }
    .esquinas i:nth-child(3) { left: 0; bottom: 0; border-right: 0; border-top: 0; border-radius: 0 0 0 6px; }
    .esquinas i:nth-child(4) { right: 0; bottom: 0; border-left: 0; border-top: 0; border-radius: 0 0 6px 0; }
    .laser {
      position: absolute; left: 18%; right: 18%; height: 2px; z-index: 1;
      background: #ff4b57; box-shadow: 0 0 12px #ff4b57;
      animation: barrido 2.4s ease-in-out infinite;
    }
    @keyframes barrido { 0%, 100% { top: 18%; } 50% { top: 78%; } }
    @media (prefers-reduced-motion: reduce) { .laser { animation: none; top: 50%; } }
    .ayuda {
      position: absolute; left: 12px; right: 12px; bottom: 14px; margin: 0; z-index: 2;
      text-align: center; color: var(--blanco); font-size: 15px; font-weight: 500;
    }
  `,
})
export class Lector implements OnDestroy {
  readonly modo = input<ModoLector>('qr');
  readonly encendido = input(true);
  readonly leido = output<string>();

  protected readonly estado = signal<Estado>('apagado');
  protected readonly error = signal('');
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  private controles?: IScannerControls;
  private generacion = 0;

  constructor() {
    // Arranca / para / reconfigura cuando cambian las entradas.
    effect(() => {
      const modo = this.modo();
      const on = this.encendido();
      this.video();
      // untracked: arrancar/parar leen y escriben `estado`, que no debe re-disparar el efecto
      untracked(() => (on ? void this.arrancar(modo) : this.parar()));
    });
  }

  ngOnDestroy(): void {
    this.parar();
  }

  private async arrancar(modo: ModoLector): Promise<void> {
    this.parar();
    const gen = ++this.generacion;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.fallo('La cámara necesita una conexión segura (https)');
      return;
    }

    this.estado.set('iniciando');
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import('@zxing/browser'),
        import('@zxing/library'),
      ]);
      if (gen !== this.generacion) return;

      const formatos =
        modo === 'qr'
          ? [BarcodeFormat.QR_CODE]
          : [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128];
      const hints = new Map<unknown, unknown>([
        [DecodeHintType.POSSIBLE_FORMATS, formatos],
        [DecodeHintType.TRY_HARDER, true],
      ]);
      const lector = new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 120 });

      const controles = await lector.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        this.video().nativeElement,
        (resultado) => {
          if (!resultado || gen !== this.generacion) return;
          const texto = resultado.getText();
          if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(80);
          this.parar();
          this.leido.emit(texto);
        },
      );
      if (gen !== this.generacion) {
        controles.stop();
        return;
      }
      this.controles = controles;
      this.estado.set('leyendo');
    } catch (e) {
      if (gen !== this.generacion) return;
      const nombre = (e as { name?: string })?.name;
      this.fallo(
        nombre === 'NotAllowedError'
          ? 'Permiso de cámara denegado. Actívalo en los ajustes del navegador.'
          : nombre === 'NotFoundError' || nombre === 'OverconstrainedError'
            ? 'No se ha encontrado ninguna cámara'
            : nombre === 'NotReadableError'
              ? 'La cámara está en uso por otra app'
              : 'No se pudo abrir la cámara',
      );
    }
  }

  private parar(): void {
    this.generacion++;
    this.controles?.stop();
    this.controles = undefined;
    if (this.estado() !== 'error') this.estado.set('apagado');
  }

  private fallo(mensaje: string): void {
    this.error.set(mensaje);
    this.estado.set('error');
  }
}
