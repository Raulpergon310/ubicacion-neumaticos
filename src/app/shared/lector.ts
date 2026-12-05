import {
  ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, signal, untracked, viewChild,
} from '@angular/core';
import type { IScannerControls } from '@zxing/browser';
import { esQrEprel } from '../core/codigos';

/** qr: sólo QR de la etiqueta UE (EPREL) · ean: códigos de barras · todo: cualquiera de los dos */
export type ModoLector = 'qr' | 'ean' | 'todo';
type Estado = 'apagado' | 'iniciando' | 'leyendo' | 'error';

const CLAVE_CAMARA = 'lector/camara';
const FORMATOS_BARRAS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

/** Capacidades extra de la cámara (Chrome Android) que no están en los tipos de TS. */
interface CapacidadesExtra extends MediaTrackCapabilities {
  zoom?: { min: number; max: number; step: number };
  torch?: boolean;
  focusMode?: string[];
}

interface DetectorNativo {
  detect(fuente: CanvasImageSource): Promise<{ rawValue: string; format: string }[]>;
}

/**
 * Lector de QR (etiqueta UE) y códigos de barras con la cámara trasera.
 * - Usa el detector nativo del navegador cuando existe (Chrome Android: rápido y lee varios códigos a la vez).
 * - Si no, ZXing (Safari iOS).
 * - Elige la cámara principal (no la gran angular, que no enfoca de cerca), enfoque continuo, zoom y linterna.
 * - En modo QR ignora los QR que no son de EPREL (hay etiquetas con dos QR).
 */
@Component({
  selector: 'app-lector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="visor" [class.activo]="estado() === 'leyendo'" (click)="enfocar($event)">
      <video #video muted playsinline autoplay [hidden]="estado() !== 'leyendo'"></video>
      @if (estado() !== 'leyendo') {
        <div class="rueda" aria-hidden="true"></div>
      }
      <div class="esquinas" [class.ean]="modo() === 'ean'" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      @if (estado() === 'leyendo') {
        <div class="laser" aria-hidden="true"></div>
        <div class="controles" (click)="$event.stopPropagation()">
          @if (hayLinterna()) {
            <button type="button" [attr.aria-pressed]="linterna()" (click)="alternarLinterna()" aria-label="Linterna">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h6l-1 7h4l-8 13 2-9H8z"/></svg>
            </button>
          }
          @if (camaras().length > 1) {
            <button type="button" (click)="cambiarCamara()" aria-label="Cambiar de cámara">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3l2-3h8l2 3h3v13H3z"/><path d="m15 13-3 3-3-3M9 11l3-3 3 3"/></svg>
              <span>{{ indiceCamara() + 1 }}/{{ camaras().length }}</span>
            </button>
          }
        </div>
        @if (zoomRango(); as z) {
          <label class="zoom" (click)="$event.stopPropagation()">
            <span>{{ zoom().toFixed(1) }}×</span>
            <input type="range" [min]="z.min" [max]="z.max" [step]="z.step" [value]="zoom()"
              (input)="cambiarZoom(+$any($event.target).value)" aria-label="Zoom" />
          </label>
        }
      }
      <p class="ayuda" aria-live="polite">
        @if (aviso()) {
          {{ aviso() }}
        } @else {
          @switch (estado()) {
            @case ('leyendo') { {{ textoAyuda() }} }
            @case ('iniciando') { Abriendo la cámara… }
            @case ('error') { {{ error() }} }
            @default { Cámara apagada }
          }
        }
      </p>
    </div>
  `,
  styles: `
    :host { display: block; flex: none; }
    .visor {
      position: relative; height: 280px; border-radius: 16px; overflow: hidden;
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
    .esquinas { position: absolute; inset: 15% 22%; z-index: 1; pointer-events: none; transition: inset 0.2s; }
    .esquinas.ean { inset: 30% 8%; }
    .esquinas i { position: absolute; width: 34px; height: 34px; border: 4px solid var(--rojo); }
    .esquinas i:nth-child(1) { left: 0; top: 0; border-right: 0; border-bottom: 0; border-radius: 6px 0 0 0; }
    .esquinas i:nth-child(2) { right: 0; top: 0; border-left: 0; border-bottom: 0; border-radius: 0 6px 0 0; }
    .esquinas i:nth-child(3) { left: 0; bottom: 0; border-right: 0; border-top: 0; border-radius: 0 0 0 6px; }
    .esquinas i:nth-child(4) { right: 0; bottom: 0; border-left: 0; border-top: 0; border-radius: 0 0 6px 0; }
    .laser {
      position: absolute; left: 18%; right: 18%; height: 2px; z-index: 1; pointer-events: none;
      background: #ff4b57; box-shadow: 0 0 12px #ff4b57;
      animation: barrido 2.4s ease-in-out infinite;
    }
    @keyframes barrido { 0%, 100% { top: 18%; } 50% { top: 78%; } }
    @media (prefers-reduced-motion: reduce) { .laser { animation: none; top: 50%; } }
    .controles { position: absolute; top: 10px; right: 10px; z-index: 3; display: flex; gap: 8px; }
    .controles button {
      height: 40px; min-width: 40px; padding: 0 10px; border-radius: 999px; border: 0;
      display: inline-flex; align-items: center; justify-content: center; gap: 4px;
      background: rgb(15 22 56 / 0.7); color: var(--blanco); font-size: 13px; font-weight: 700;
    }
    .controles button[aria-pressed='true'] { background: #ffd34d; color: var(--azul-oscuro); }
    .zoom {
      position: absolute; left: 12px; right: 12px; bottom: 42px; z-index: 3;
      display: flex; align-items: center; gap: 8px; color: var(--blanco); font-size: 13px; font-weight: 700;
    }
    .zoom input { flex: 1; accent-color: var(--rojo); }
    .ayuda {
      position: absolute; left: 12px; right: 12px; bottom: 12px; margin: 0; z-index: 2;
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
  protected readonly aviso = signal('');
  protected readonly camaras = signal<MediaDeviceInfo[]>([]);
  protected readonly indiceCamara = signal(0);
  protected readonly hayLinterna = signal(false);
  protected readonly linterna = signal(false);
  protected readonly zoomRango = signal<{ min: number; max: number; step: number } | null>(null);
  protected readonly zoom = signal(1);

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private stream?: MediaStream;
  private zxing?: IScannerControls;
  private temporizador?: ReturnType<typeof setTimeout>;
  private temporizadorAviso?: ReturnType<typeof setTimeout>;
  private generacion = 0;
  private ultimaBarra?: { texto: string; t: number };

  constructor() {
    effect(() => {
      const modo = this.modo();
      const on = this.encendido();
      this.video();
      // untracked: arrancar/parar leen y escriben señales que no deben re-disparar el efecto
      untracked(() => (on ? void this.arrancar(modo) : this.parar()));
    });
  }

  ngOnDestroy(): void {
    this.parar();
  }

  protected textoAyuda(): string {
    switch (this.modo()) {
      case 'qr': return 'Apunta al QR de la etiqueta europea';
      case 'ean': return 'Apunta al código de barras';
      default: return 'Apunta al QR de la etiqueta o al código de barras';
    }
  }

  // ---------- arranque ----------

  private async arrancar(modo: ModoLector, deviceId?: string): Promise<void> {
    this.parar();
    const gen = ++this.generacion;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.fallo('La cámara necesita una conexión segura (https)');
      return;
    }

    this.estado.set('iniciando');
    try {
      const elegido = deviceId ?? localStorage.getItem(CLAVE_CAMARA) ?? undefined;
      let stream = await this.abrir(elegido);
      if (gen !== this.generacion) return detener(stream);

      // Ya hay permiso: ahora vemos todas las cámaras traseras y elegimos la principal.
      const traseras = await this.camarasTraseras();
      this.camaras.set(traseras);
      const actual = stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (!deviceId && !elegido && traseras.length > 1) {
        const principal = elegirPrincipal(traseras);
        if (principal && principal.deviceId !== actual) {
          detener(stream);
          stream = await this.abrir(principal.deviceId);
          if (gen !== this.generacion) return detener(stream);
        }
      }
      const usado = stream.getVideoTracks()[0]?.getSettings().deviceId;
      this.indiceCamara.set(Math.max(0, traseras.findIndex((c) => c.deviceId === usado)));

      this.stream = stream;
      await this.configurarPista(stream.getVideoTracks()[0]);
      await this.empezarLectura(stream, modo, gen);
      if (gen !== this.generacion) return;
      this.estado.set('leyendo');
    } catch (e) {
      if (gen !== this.generacion) return;
      if (deviceId === undefined && localStorage.getItem(CLAVE_CAMARA)) {
        // La cámara guardada ya no existe: probamos otra vez sin preferencia
        localStorage.removeItem(CLAVE_CAMARA);
        return this.arrancar(modo);
      }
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

  private abrir(deviceId?: string): Promise<MediaStream> {
    const video: MediaTrackConstraints = {
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
    };
    return navigator.mediaDevices.getUserMedia({ audio: false, video });
  }

  private async camarasTraseras(): Promise<MediaDeviceInfo[]> {
    const todas = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const traseras = todas.filter((d) => /back|rear|tras|environment|posterior|externa/i.test(d.label));
    return traseras.length ? traseras : todas;
  }

  /** Enfoque continuo, zoom inicial y linterna si la cámara lo permite. */
  private async configurarPista(pista?: MediaStreamTrack): Promise<void> {
    this.hayLinterna.set(false);
    this.linterna.set(false);
    this.zoomRango.set(null);
    if (!pista?.getCapabilities) return;
    const cap = pista.getCapabilities() as CapacidadesExtra;
    const avanzado: Record<string, unknown>[] = [];
    if (cap.focusMode?.includes('continuous')) avanzado.push({ focusMode: 'continuous' });
    if (cap.zoom && cap.zoom.max > cap.zoom.min) {
      this.zoomRango.set(cap.zoom);
      // Un poco de zoom ayuda a no acercar tanto el móvil (de cerca muchas cámaras no enfocan)
      const inicial = Math.min(cap.zoom.max, Math.max(cap.zoom.min, 1.5));
      this.zoom.set(inicial);
      avanzado.push({ zoom: inicial });
    }
    this.hayLinterna.set(!!cap.torch);
    if (avanzado.length) {
      try {
        await pista.applyConstraints({ advanced: avanzado } as MediaTrackConstraints);
      } catch {
        /* no pasa nada si alguna no se aplica */
      }
    }
  }

  // ---------- lectura ----------

  private async empezarLectura(stream: MediaStream, modo: ModoLector, gen: number): Promise<void> {
    const video = this.video().nativeElement;
    const nativo = await crearDetectorNativo(modo);

    if (nativo) {
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const bucle = async () => {
        if (gen !== this.generacion) return;
        try {
          if (video.readyState >= 2) {
            const res = await nativo.detect(video);
            if (gen !== this.generacion) return;
            // Si hay varios códigos en la imagen, preferimos el QR de EPREL
            const ordenados = [...res].sort((a, b) => peso(b.rawValue, b.format) - peso(a.rawValue, a.format));
            for (const r of ordenados) if (this.probar(r.rawValue, r.format === 'qr_code' ? 'qr' : 'barras', modo)) return;
          }
        } catch {
          /* fotograma no válido, seguimos */
        }
        this.temporizador = setTimeout(bucle, 90);
      };
      void bucle();
      return;
    }

    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'),
      import('@zxing/library'),
    ]);
    if (gen !== this.generacion) return;
    const qr = [BarcodeFormat.QR_CODE];
    const barras = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128];
    const hints = new Map<unknown, unknown>([
      [DecodeHintType.POSSIBLE_FORMATS, modo === 'qr' ? qr : modo === 'ean' ? barras : [...qr, ...barras]],
      [DecodeHintType.TRY_HARDER, true],
    ]);
    const lector = new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 100 });
    this.zxing = await lector.decodeFromStream(stream, video, (r) => {
      if (!r || gen !== this.generacion) return;
      this.probar(r.getText(), r.getBarcodeFormat() === BarcodeFormat.QR_CODE ? 'qr' : 'barras', modo);
    });
  }

  /** Decide si el código leído vale para este modo. Devuelve true si lo acepta. */
  private probar(texto: string, tipo: 'qr' | 'barras', modo: ModoLector): boolean {
    const esEprel = tipo === 'qr' && esQrEprel(texto);
    const valido = modo === 'qr' ? esEprel : modo === 'ean' ? tipo === 'barras' : esEprel || tipo === 'barras';
    if (!valido) {
      if (tipo === 'qr' && !esEprel) this.avisar('Ese QR no es el de la etiqueta UE. Apunta al QR junto a «ENERG».');
      return false;
    }
    // Un código de barras con brillos o arrugado puede leerse mal y aun así cuadrar el dígito de control
    // (probado con una etiqueta Sailun: 8848116037129 salió como 808446037129). Se acepta sólo si sale
    // igual dos veces seguidas. El QR lleva corrección de errores y se acepta a la primera.
    if (tipo === 'barras') {
      const ahora = Date.now();
      const repetido = this.ultimaBarra?.texto === texto && ahora - this.ultimaBarra.t < 2500;
      this.ultimaBarra = { texto, t: ahora };
      if (!repetido) return false;
    }
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(80);
    this.parar();
    this.leido.emit(texto);
    return true;
  }

  // ---------- controles ----------

  protected cambiarCamara(): void {
    const lista = this.camaras();
    if (lista.length < 2) return;
    const siguiente = lista[(this.indiceCamara() + 1) % lista.length];
    localStorage.setItem(CLAVE_CAMARA, siguiente.deviceId);
    void this.arrancar(this.modo(), siguiente.deviceId);
  }

  protected async alternarLinterna(): Promise<void> {
    const pista = this.stream?.getVideoTracks()[0];
    if (!pista) return;
    const on = !this.linterna();
    try {
      await pista.applyConstraints({ advanced: [{ torch: on } as Record<string, unknown>] } as MediaTrackConstraints);
      this.linterna.set(on);
    } catch {
      this.hayLinterna.set(false);
    }
  }

  protected async cambiarZoom(valor: number): Promise<void> {
    this.zoom.set(valor);
    const pista = this.stream?.getVideoTracks()[0];
    try {
      await pista?.applyConstraints({ advanced: [{ zoom: valor } as Record<string, unknown>] } as MediaTrackConstraints);
    } catch {
      /* ignorar */
    }
  }

  /** Tocar la imagen fuerza un nuevo enfoque (donde el navegador lo permite). */
  protected async enfocar(ev: MouseEvent): Promise<void> {
    const pista = this.stream?.getVideoTracks()[0];
    if (!pista?.getCapabilities) return;
    const cap = pista.getCapabilities() as CapacidadesExtra;
    if (!cap.focusMode?.length) return;
    const caja = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    const punto = { x: (ev.clientX - caja.left) / caja.width, y: (ev.clientY - caja.top) / caja.height };
    try {
      const modo = cap.focusMode.includes('single-shot') ? 'single-shot' : 'continuous';
      await pista.applyConstraints({ advanced: [{ focusMode: modo, pointsOfInterest: [punto] } as Record<string, unknown>] } as MediaTrackConstraints);
      if (modo === 'single-shot' && cap.focusMode.includes('continuous')) {
        setTimeout(() => void pista.applyConstraints({ advanced: [{ focusMode: 'continuous' } as Record<string, unknown>] } as MediaTrackConstraints).catch(() => undefined), 1500);
      }
      this.avisar('Enfocando…', 900);
    } catch {
      /* ignorar */
    }
  }

  // ---------- utilidades ----------

  private avisar(texto: string, ms = 2200): void {
    if (this.aviso() === texto) return;
    this.aviso.set(texto);
    clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => this.aviso.set(''), ms);
  }

  private parar(): void {
    this.generacion++;
    clearTimeout(this.temporizador);
    this.zxing?.stop();
    this.zxing = undefined;
    if (this.stream) detener(this.stream);
    this.stream = undefined;
    const v = this.video().nativeElement;
    v.srcObject = null;
    this.linterna.set(false);
    if (this.estado() !== 'error') this.estado.set('apagado');
  }

  private fallo(mensaje: string): void {
    this.error.set(mensaje);
    this.estado.set('error');
  }
}

function detener(stream: MediaStream): void {
  stream.getTracks().forEach((t) => t.stop());
}

/**
 * En Android las cámaras traseras suelen llamarse "camera2 0, facing back" (principal),
 * "camera2 2, facing back" (gran angular)... La principal es la de número más bajo.
 */
function elegirPrincipal(traseras: MediaDeviceInfo[]): MediaDeviceInfo | undefined {
  const numero = (d: MediaDeviceInfo) => Number(d.label.match(/camera2?\s*(\d+)/i)?.[1] ?? NaN);
  const conNumero = traseras.filter((d) => !Number.isNaN(numero(d)));
  if (conNumero.length) return [...conNumero].sort((a, b) => numero(a) - numero(b))[0];
  return traseras.find((d) => !/ultra|wide|gran angular|tele/i.test(d.label)) ?? traseras[0];
}

function peso(texto: string, formato: string): number {
  if (formato === 'qr_code' && esQrEprel(texto)) return 2;
  return formato === 'qr_code' ? 0 : 1;
}

async function crearDetectorNativo(modo: ModoLector): Promise<DetectorNativo | null> {
  const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): DetectorNativo; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (!BD) return null;
  try {
    const soportados = await BD.getSupportedFormats();
    const deseados = modo === 'qr' ? ['qr_code'] : modo === 'ean' ? FORMATOS_BARRAS : ['qr_code', ...FORMATOS_BARRAS];
    const formatos = deseados.filter((f) => soportados.includes(f));
    if (!formatos.length || (modo !== 'ean' && !formatos.includes('qr_code'))) return null;
    return new BD({ formats: formatos });
  } catch {
    return null;
  }
}
