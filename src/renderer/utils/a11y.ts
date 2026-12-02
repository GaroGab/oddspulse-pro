import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Manages accessible dialog focus lifecycle:
 * - Captures previously focused element before the dialog opens
 * - Moves focus into the dialog (preferring `initialFocusRef` or first focusable child)
 * - Traps Tab / Shift+Tab cleanly inside the dialog while open
 * - Restores focus to the triggering control on close
 */
export function useDialogFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  initialFocusRef?: RefObject<HTMLElement | null>
): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const active = document.activeElement;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;

    const focusTimer = window.setTimeout(() => {
      const preferred = initialFocusRef?.current;
      if (preferred && typeof preferred.focus === 'function') {
        preferred.focus();
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        container.focus();
      }
    }, 25);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);

      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!current || !container.contains(current) || current === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!current || !container.contains(current) || current === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        window.requestAnimationFrame(() => {
          try {
            prev.focus({ preventScroll: true });
          } catch {
            prev.focus();
          }
        });
      }
    };
  }, [open, containerRef, initialFocusRef]);
}

/**
 * Computes the CSS custom property `--slider-progress` for `.pulse-slider`
 * so WebKit/Blink range inputs display a live filled track matching the thumb position.
 */
export function getSliderProgressStyle(value: number, min: number, max: number): CSSProperties {
  const span = max - min;
  const pct = span > 0 ? Math.max(0, Math.min(100, ((value - min) / span) * 100)) : 0;
  return { '--slider-progress': `${pct.toFixed(2)}%` } as CSSProperties;
}

/**
 * Detects macOS so keyboard shortcut badges display `⌘K` on macOS and `Ctrl K` on Windows/Linux.
 */
export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}
