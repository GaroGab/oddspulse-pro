export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';
export type TooltipTone = 'default' | 'disabled' | 'warning' | 'danger';

export interface ParsedTooltipContent {
  headline: string | null;
  body: string;
  shortcut: string | null;
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface ViewportLike {
  width: number;
  height: number;
}

export interface ComputedTooltipPosition {
  placement: TooltipPlacement;
  left: number;
  top: number;
  arrowX: number;
  arrowY: number;
}

const TRAILING_SHORTCUT_RE =
  /\s*\(((?:(?:Ctrl|Cmd|Alt|Shift|⌘|⌥|⇧|⌃)\+[A-Za-z0-9]+)|Esc|Enter|Invio)\)\s*$/i;

const DANGER_TEXT_RE =
  /^(?:Elimina\b|Errore\b|HTTP\s+\d|Timeout\b|Impossibile\b|Non disponibile\b)|\b(?:errore di rete|connessione rifiutata|fallit[oa])\b/i;

const WARNING_TEXT_RE =
  /^(?:Liquidità(?=\s|$|:)|Attenzione\b|Avviso\b)|\b(?:cache CDN|scadut[oa]|non giocabili)\b/i;

export function normalizeTooltipText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim();
}

/**
 * Parses a plain tooltip string into optional structured parts:
 * - trailing keyboard shortcut pill (e.g. "(Ctrl+K)", "(⌘K)", "(Esc)")
 * - concise 2-part headline + detail split on " • " or " — "
 */
export function parseTooltipContent(raw: string): ParsedTooltipContent {
  const normalized = normalizeTooltipText(raw);
  if (!normalized) {
    return { headline: null, body: '', shortcut: null };
  }

  let working = normalized;
  let shortcut: string | null = null;

  const shortcutMatch = working.match(TRAILING_SHORTCUT_RE);
  if (shortcutMatch && shortcutMatch[1]) {
    const candidateBody = working.slice(0, shortcutMatch.index).trim();
    if (candidateBody.length > 0) {
      shortcut = shortcutMatch[1];
      working = candidateBody;
    }
  }

  for (const sep of [' • ', ' — ']) {
    const idx = working.indexOf(sep);
    if (idx > 0 && working.indexOf(sep, idx + sep.length) === -1) {
      const left = working.slice(0, idx).trim();
      const right = working.slice(idx + sep.length).trim();
      if (left.length >= 3 && left.length <= 48 && right.length >= 10) {
        return { headline: left, body: right, shortcut };
      }
    }
  }

  return { headline: null, body: working, shortcut };
}

/**
 * Infers a subtle semantic tone for the tooltip from explicit attribute,
 * disabled control state, or error/warning copy.
 */
export function detectTooltipTone(el: Element | null, text: string): TooltipTone {
  if (el) {
    const explicit = el.getAttribute('data-tooltip-tone');
    if (
      explicit === 'default' ||
      explicit === 'disabled' ||
      explicit === 'warning' ||
      explicit === 'danger'
    ) {
      return explicit;
    }

    const isDisabled =
      el.hasAttribute('disabled') ||
      el.getAttribute('aria-disabled') === 'true' ||
      (typeof el.matches === 'function' && safeMatches(el, ':disabled'));
    if (isDisabled) {
      return 'disabled';
    }
  }

  if (DANGER_TEXT_RE.test(text)) {
    return 'danger';
  }
  if (WARNING_TEXT_RE.test(text)) {
    return 'warning';
  }

  return 'default';
}

function safeMatches(el: Element, selector: string): boolean {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
}

export function isTooltipRedundantWithAccessibleName(
  el: Element,
  tooltipText: string
): boolean {
  const normalizedTooltip = normalizeTooltipText(tooltipText).toLowerCase();
  if (!normalizedTooltip) return true;

  const ariaLabel = normalizeTooltipText(el.getAttribute('aria-label')).toLowerCase();
  if (ariaLabel && ariaLabel === normalizedTooltip) {
    return true;
  }

  const textContent = normalizeTooltipText(el.textContent).toLowerCase();
  if (textContent && textContent === normalizedTooltip) {
    return true;
  }

  return false;
}

const OPPOSITE_PLACEMENT: Record<TooltipPlacement, TooltipPlacement> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

function getCandidatePlacements(preferred?: TooltipPlacement | null): TooltipPlacement[] {
  if (!preferred) {
    return ['top', 'bottom', 'right', 'left'];
  }
  const opposite = OPPOSITE_PLACEMENT[preferred];
  const rest = (['top', 'bottom', 'right', 'left'] as TooltipPlacement[]).filter(
    (p) => p !== preferred && p !== opposite
  );
  return [preferred, opposite, ...rest];
}

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes viewport-aware floating coordinates with automatic collision flipping
 * and clamped directional arrow tracking pointing directly at the trigger center.
 */
export function computeTooltipPosition(
  trigger: RectLike,
  tooltip: SizeLike,
  viewport: ViewportLike,
  options?: {
    preferredPlacement?: TooltipPlacement | null;
    gap?: number;
    margin?: number;
  }
): ComputedTooltipPosition {
  const gap = options?.gap ?? 10;
  const margin = options?.margin ?? 10;
  const tw = Math.max(1, tooltip.width);
  const th = Math.max(1, tooltip.height);
  const vw = Math.max(1, viewport.width);
  const vh = Math.max(1, viewport.height);

  const space: Record<TooltipPlacement, number> = {
    top: trigger.top - margin - gap,
    bottom: vh - trigger.bottom - margin - gap,
    left: trigger.left - margin - gap,
    right: vw - trigger.right - margin - gap,
  };

  const fits = (p: TooltipPlacement): boolean => {
    if (p === 'top' || p === 'bottom') return space[p] >= th;
    return space[p] >= tw;
  };

  const candidates = getCandidatePlacements(options?.preferredPlacement);
  let placement: TooltipPlacement = candidates[0];

  const firstFit = candidates.find(fits);
  if (firstFit) {
    placement = firstFit;
  } else {
    placement = candidates.reduce((best, curr) => {
      const bestRatio =
        best === 'top' || best === 'bottom' ? space[best] / th : space[best] / tw;
      const currRatio =
        curr === 'top' || curr === 'bottom' ? space[curr] / th : space[curr] / tw;
      return currRatio > bestRatio ? curr : best;
    }, candidates[0]);
  }

  const triggerCenterX = trigger.left + trigger.width / 2;
  const triggerCenterY = trigger.top + trigger.height / 2;

  let rawLeft = 0;
  let rawTop = 0;

  if (placement === 'top') {
    rawLeft = triggerCenterX - tw / 2;
    rawTop = trigger.top - gap - th;
  } else if (placement === 'bottom') {
    rawLeft = triggerCenterX - tw / 2;
    rawTop = trigger.bottom + gap;
  } else if (placement === 'left') {
    rawLeft = trigger.left - gap - tw;
    rawTop = triggerCenterY - th / 2;
  } else {
    rawLeft = trigger.right + gap;
    rawTop = triggerCenterY - th / 2;
  }

  const left = Math.round(clamp(rawLeft, margin, vw - margin - tw));
  const top = Math.round(clamp(rawTop, margin, vh - margin - th));

  const arrowPadX = Math.min(16, Math.max(10, tw * 0.2));
  const arrowPadY = Math.min(14, Math.max(10, th * 0.25));

  const arrowX = Math.round(clamp(triggerCenterX - left, arrowPadX, tw - arrowPadX));
  const arrowY = Math.round(clamp(triggerCenterY - top, arrowPadY, th - arrowPadY));

  return { placement, left, top, arrowX, arrowY };
}

/**
 * Determines whether a captured scroll event should dismiss the active tooltip.
 * Ignores scroll events from unrelated containers (e.g. auto-scrolling filter
 * marquees like WatchFiltersBanner or sibling panes) and from inside the
 * tooltip itself.
 */
export function shouldScrollHideTooltip(
  scrollTarget: EventTarget | null,
  activeTrigger: Element | null,
  tooltipEl: Element | null,
  rootRefs?: {
    win?: EventTarget | null;
    doc?: EventTarget | null;
    docEl?: EventTarget | null;
    body?: EventTarget | null;
  }
): boolean {
  if (!activeTrigger || !scrollTarget) return false;

  const isNodeLike = (v: unknown): v is { contains: (node: Node | null) => boolean } =>
    typeof v === 'object' && v !== null && typeof (v as Node).contains === 'function';

  if (tooltipEl && isNodeLike(tooltipEl) && scrollTarget !== tooltipEl) {
    // Check if scrolling inside the tooltip content
    try {
      if (tooltipEl.contains(scrollTarget as Node)) return false;
    } catch {
      // Ignore cross-type checks
    }
  }
  if (tooltipEl && scrollTarget === tooltipEl) return false;

  const win = rootRefs?.win ?? (typeof window !== 'undefined' ? window : null);
  const doc = rootRefs?.doc ?? (typeof document !== 'undefined' ? document : null);
  const docEl = rootRefs?.docEl ?? (typeof document !== 'undefined' ? document.documentElement : null);
  const body = rootRefs?.body ?? (typeof document !== 'undefined' ? document.body : null);

  if (
    scrollTarget === win ||
    scrollTarget === doc ||
    scrollTarget === docEl ||
    scrollTarget === body
  ) {
    return true;
  }

  if (isNodeLike(scrollTarget)) {
    try {
      return scrollTarget.contains(activeTrigger);
    } catch {
      return false;
    }
  }

  return false;
}
