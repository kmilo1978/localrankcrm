/**
 * Sonido de alerta con Web Audio (sin archivos). Los navegadores bloquean el audio hasta que la
 * persona toca la pantalla al menos una vez: installAudioUnlock() lo "desbloquea" en el primer
 * toque/tecla, y playChime() devuelve false si todavía está bloqueado para poder avisar en pantalla.
 */

let ctx: AudioContext | null = null;
let installed = false;

type AudioCtor = typeof AudioContext;

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const Ctor: AudioCtor | undefined =
    window.AudioContext || (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

/** Crea/reanuda el contexto de audio. Debe llamarse dentro de un gesto del usuario. */
export function unlockAudio(): boolean {
  const c = getCtx();
  if (!c) return false;
  if (c.state === "suspended") void c.resume().catch(() => {});
  return c.state === "running";
}

export function installAudioUnlock(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const handler = () => {
    unlockAudio();
  };
  for (const evt of ["pointerdown", "touchstart", "keydown"] as const) {
    window.addEventListener(evt, handler, { passive: true });
  }
}

export function isAudioReady(): boolean {
  return !!ctx && ctx.state === "running";
}

/** Campana de 3 notas (La - Re - La). Devuelve false si el navegador aún bloquea el audio. */
export function playChime(): boolean {
  const c = getCtx();
  if (!c) return false;
  if (c.state === "suspended") void c.resume().catch(() => {});
  if (c.state !== "running") return false;
  const notes = [880, 1174.66, 880];
  notes.forEach((freq, i) => {
    const t = c.currentTime + i * 0.24;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.58);
  });
  return true;
}

/** Vibración corta en celulares compatibles. */
export function vibrate(): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate([220, 110, 220]);
  } catch {
    // no soportado
  }
}
