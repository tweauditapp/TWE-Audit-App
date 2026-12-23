// Light tactile feedback. navigator.vibrate works on most Android browsers; iOS Safari ignores it,
// so buttons also use a CSS :active press effect for feedback there.

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration is optional; never let it break a tap.
  }
}

export function hapticLight(): void {
  vibrate(10);
}

export function hapticSuccess(): void {
  vibrate([15, 40, 25]);
}

export function hapticWarning(): void {
  vibrate([30, 50, 30]);
}

let installed = false;

/** Adds a light vibration to taps on buttons, links and toggles across the app. */
export function installTapHaptics(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target as Element | null;
      const control = target?.closest?.('button, a[href], summary, [role="button"], input[type="checkbox"], input[type="radio"]');
      if (!control) return;
      if ((control as HTMLButtonElement).disabled || control.getAttribute('aria-disabled') === 'true') return;
      if (control.closest('[data-no-haptic]')) return;
      const label = (control.textContent || control.getAttribute('aria-label') || '').toLowerCase();
      if (/export|download|save|finalise|finalize|complete/.test(label)) hapticSuccess();
      else if (/delete|remove|archive|unlock/.test(label)) hapticWarning();
      else hapticLight();
    },
    { passive: true, capture: true },
  );
}
