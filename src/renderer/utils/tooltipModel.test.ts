import { describe, expect, it } from 'vitest';
import {
  computeTooltipPosition,
  detectTooltipTone,
  isTooltipRedundantWithAccessibleName,
  parseTooltipContent,
  shouldScrollHideTooltip,
} from './tooltipModel';

function makeMockElement(opts?: {
  attrs?: Record<string, string>;
  textContent?: string;
  matchesDisabled?: boolean;
}): Element {
  const attrs = new Map<string, string>(Object.entries(opts?.attrs ?? {}));
  return {
    getAttribute: (name: string) => (attrs.has(name) ? attrs.get(name)! : null),
    hasAttribute: (name: string) => attrs.has(name),
    textContent: opts?.textContent ?? '',
    matches: (selector: string) => Boolean(opts?.matchesDisabled && selector === ':disabled'),
  } as unknown as Element;
}

describe('parseTooltipContent', () => {
  it('extracts trailing keyboard shortcut pills without mangling long parenthetical hints', () => {
    expect(
      parseTooltipContent('Apri ricerca rapida partite, sezioni e comandi (Ctrl+K)')
    ).toEqual({
      headline: null,
      body: 'Apri ricerca rapida partite, sezioni e comandi',
      shortcut: 'Ctrl+K',
    });

    expect(parseTooltipContent('Chiudi (Esc)')).toEqual({
      headline: null,
      body: 'Chiudi',
      shortcut: 'Esc',
    });

    expect(
      parseTooltipContent(
        'Seleziona almeno un filtro (evento, periodo/date, sport, competizione, bookmaker, exchange, mercato o esito)'
      )
    ).toEqual({
      headline: null,
      body: 'Seleziona almeno un filtro (evento, periodo/date, sport, competizione, bookmaker, exchange, mercato o esito)',
      shortcut: null,
    });
  });

  it('splits concise two-part headline and detail tooltips cleanly', () => {
    expect(
      parseTooltipContent('Fonti attive: 12/14 • Clicca per aprire Motore Scraping')
    ).toEqual({
      headline: 'Fonti attive: 12/14',
      body: 'Clicca per aprire Motore Scraping',
      shortcut: null,
    });

    expect(
      parseTooltipContent(
        'Modalità Matched Betting attiva — Clicca per passare a Value Betting'
      )
    ).toEqual({
      headline: 'Modalità Matched Betting attiva',
      body: 'Clicca per passare a Value Betting',
      shortcut: null,
    });
  });

  it('keeps multi-separator stats as a single body string', () => {
    const raw = 'Conservativo: +€400 · Realistico: +€550 · Ottimale: +€700';
    expect(parseTooltipContent(raw)).toEqual({
      headline: null,
      body: raw,
      shortcut: null,
    });
  });
});

describe('detectTooltipTone', () => {
  it('prioritizes explicit data-tooltip-tone attribute', () => {
    const el = makeMockElement({ attrs: { 'data-tooltip-tone': 'warning', disabled: '' } });
    expect(detectTooltipTone(el, 'Qualsiasi testo')).toBe('warning');
  });

  it('detects disabled controls as disabled tone', () => {
    const el = makeMockElement({ attrs: { disabled: '' } });
    expect(
      detectTooltipTone(
        el,
        'Seleziona almeno un filtro (evento, periodo/date, sport, competizione)'
      )
    ).toBe('disabled');
  });

  it('detects destructive and warning semantics from copy', () => {
    const el = makeMockElement();
    expect(detectTooltipTone(el, 'Elimina tracking')).toBe('danger');
    expect(detectTooltipTone(el, 'HTTP 503 - Servizio temporaneamente non disponibile')).toBe(
      'danger'
    );
    expect(detectTooltipTone(el, 'Liquidità €12,00 < bancata €50,00')).toBe('warning');
    expect(detectTooltipTone(el, 'Avvia subito nuovo ciclo di scraping live')).toBe('default');
  });
});

describe('isTooltipRedundantWithAccessibleName', () => {
  it('returns true when tooltip text matches aria-label or visible text content', () => {
    const iconBtn = makeMockElement({ attrs: { 'aria-label': 'Chiudi' } });
    expect(isTooltipRedundantWithAccessibleName(iconBtn, 'Chiudi')).toBe(true);
    expect(isTooltipRedundantWithAccessibleName(iconBtn, 'Chiudi finestra')).toBe(false);

    const textBtn = makeMockElement({ textContent: '  Bet365  ' });
    expect(isTooltipRedundantWithAccessibleName(textBtn, 'Bet365')).toBe(true);
  });
});

describe('computeTooltipPosition', () => {
  const viewport = { width: 1280, height: 800 };

  it('places tooltip above trigger by default when there is enough room', () => {
    const pos = computeTooltipPosition(
      { left: 500, top: 300, right: 660, bottom: 336, width: 160, height: 36 },
      { width: 240, height: 48 },
      viewport
    );
    expect(pos.placement).toBe('top');
    expect(pos.top).toBe(300 - 10 - 48);
    expect(pos.left).toBe(580 - 120);
    expect(pos.arrowX).toBe(120);
  });

  it('automatically flips to bottom near top TitleBar edge and tracks arrow near right corner', () => {
    const pos = computeTooltipPosition(
      { left: 1244, top: 6, right: 1272, bottom: 34, width: 28, height: 28 },
      { width: 160, height: 36 },
      viewport
    );
    expect(pos.placement).toBe('bottom');
    expect(pos.top).toBe(34 + 10);
    expect(pos.left).toBe(1110);
    expect(pos.arrowX).toBe(144);
  });

  it('honors preferred placement and flips to opposite side on collision', () => {
    const pos = computeTooltipPosition(
      { left: 12, top: 400, right: 52, bottom: 440, width: 40, height: 40 },
      { width: 200, height: 44 },
      viewport,
      { preferredPlacement: 'left' }
    );
    expect(pos.placement).toBe('right');
    expect(pos.left).toBe(52 + 10);
  });
});

describe('shouldScrollHideTooltip', () => {
  it('ignores scroll events from unrelated sibling containers like auto-scrolling marquees', () => {
    const trigger = makeMockElement();
    const tooltip = makeMockElement();
    const unrelatedMarquee = {
      contains: () => false,
    } as unknown as EventTarget;

    expect(
      shouldScrollHideTooltip(unrelatedMarquee, trigger, tooltip, {
        win: {} as EventTarget,
        doc: {} as EventTarget,
        docEl: {} as EventTarget,
        body: {} as EventTarget,
      })
    ).toBe(false);
  });

  it('hides tooltip when a scrollable ancestor of the active trigger scrolls', () => {
    const trigger = makeMockElement();
    const tooltip = makeMockElement();
    const tableScrollParent = {
      contains: (node: Node | null) => node === (trigger as unknown as Node),
    } as unknown as EventTarget;

    expect(
      shouldScrollHideTooltip(tableScrollParent, trigger, tooltip, {
        win: {} as EventTarget,
        doc: {} as EventTarget,
        docEl: {} as EventTarget,
        body: {} as EventTarget,
      })
    ).toBe(true);
  });

  it('hides tooltip on document/window scroll and ignores scrolling inside the tooltip itself', () => {
    const trigger = makeMockElement();
    const win = {} as EventTarget;
    const tooltipInner = makeMockElement();
    const tooltip = {
      contains: (node: Node | null) => node === (tooltipInner as unknown as Node),
    } as unknown as Element;

    expect(shouldScrollHideTooltip(win, trigger, tooltip, { win })).toBe(true);
    expect(shouldScrollHideTooltip(tooltip, trigger, tooltip, { win })).toBe(false);
    expect(shouldScrollHideTooltip(tooltipInner, trigger, tooltip, { win })).toBe(false);
  });
});
