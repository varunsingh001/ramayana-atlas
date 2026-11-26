// Minimal requestAnimationFrame tween. Honours prefers-reduced-motion (animations complete instantly).

export const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Tween {
  cancel(): void;
  /** Resolves when the tween finishes or is cancelled. */
  done: Promise<void>;
}

export const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const linear = (t: number): number => t;

export function tween(ms: number, onUpdate: (t: number) => void, ease = easeInOut): Tween {
  let raf = 0, cancelled = false;
  let resolve!: () => void;
  const done = new Promise<void>(r => (resolve = r));
  const dur = reducedMotion ? 0 : ms;
  const start = performance.now();
  const step = (now: number) => {
    if (cancelled) return;
    const t = dur <= 0 ? 1 : Math.min(1, (now - start) / dur);
    onUpdate(ease(t));
    if (t < 1) raf = requestAnimationFrame(step);
    else resolve();
  };
  raf = requestAnimationFrame(step);
  return {
    cancel() { cancelled = true; cancelAnimationFrame(raf); resolve(); },
    done,
  };
}

export function wait(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, reducedMotion ? 0 : ms));
}
