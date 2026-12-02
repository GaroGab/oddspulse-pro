import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, Lock } from 'lucide-react';
import {
  computeTooltipPosition,
  detectTooltipTone,
  isTooltipRedundantWithAccessibleName,
  normalizeTooltipText,
  parseTooltipContent,
  shouldScrollHideTooltip,
  type TooltipPlacement,
  type TooltipTone,
} from '../utils/tooltipModel';

const TOOLTIP_ID = 'op-modern-tooltip';
const SHOW_DELAY_MS = 220;
const FOCUS_SHOW_DELAY_MS = 140;
const WARM_WINDOW_MS = 450;
const HIDE_GRACE_MS = 110;

interface ActiveTooltipState {
  text: string;
  tone: TooltipTone;
  preferredPlacement: TooltipPlacement | null;
}

/**
 * Fallback cache of proactively stripped `title` attributes for non-React DOM nodes.
 * For React-managed elements, `readReactTitleProp` always reads the exact live React prop.
 */
const nativeTitleCache = new WeakMap<Element, string>();

/**
 * Reads React 18's live `title` prop directly when present on a host DOM node,
 * so stripping DOM `title` proactively never causes stale tooltips when React
 * later sets `title={undefined}` or updates `title` dynamically.
 */
function readReactTitleProp(el: Element): { found: boolean; value: string | undefined } {
  const keys = Object.keys(el);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key.startsWith('__reactProps$')) {
      const props = (el as unknown as Record<string, Record<string, unknown>>)[key];
      if (props && typeof props === 'object') {
        const raw = props.title;
        return {
          found: true,
          value: typeof raw === 'string' ? raw : undefined,
        };
      }
    }
  }
  return { found: false, value: undefined };
}

function isSkippableElement(el: Element): boolean {
  if (el.id === TOOLTIP_ID) return true;
  if (el.getAttribute('data-native-tooltip') === 'true') return true;
  const tag = el.tagName.toLowerCase();
  if (tag === 'title' || tag === 'html' || tag === 'body' || tag === 'head') return true;
  return false;
}

/**
 * Proactively strips the native `title` attribute from an element so Chromium
 * never schedules or paints an OS/native tooltip box before JS hover handlers run.
 */
function suppressNativeTitleAttribute(el: Element): boolean {
  if (isSkippableElement(el)) return false;
  if (!el.hasAttribute('title')) return false;
  const raw = el.getAttribute('title') ?? '';
  if (raw.trim().length > 0) {
    nativeTitleCache.set(el, raw);
  } else {
    nativeTitleCache.delete(el);
  }
  el.removeAttribute('title');
  return true;
}

function suppressNativeTitlesInSubtree(root: Node): void {
  if (!(root instanceof Element)) return;
  suppressNativeTitleAttribute(root);
  if (typeof root.querySelectorAll === 'function') {
    const titled = root.querySelectorAll('[title]');
    for (let i = 0; i < titled.length; i++) {
      suppressNativeTitleAttribute(titled[i]);
    }
  }
}

function getLiveTooltipText(el: Element): string {
  const explicit = el.getAttribute('data-tooltip');
  if (explicit) {
    const normalized = normalizeTooltipText(explicit);
    if (normalized) return normalized;
  }

  // If a title attribute was just added before MutationObserver flushed, grab and strip it immediately
  if (el.hasAttribute('title')) {
    const domTitle = el.getAttribute('title');
    suppressNativeTitleAttribute(el);
    if (domTitle) {
      const normalized = normalizeTooltipText(domTitle);
      if (normalized) return normalized;
    }
  }

  // For React-managed host elements, `__reactProps$.title` is always the ground-truth live value
  const reactProp = readReactTitleProp(el);
  if (reactProp.found) {
    return normalizeTooltipText(reactProp.value);
  }

  // Fallback for non-React DOM nodes
  return normalizeTooltipText(nativeTitleCache.get(el));
}

function getPreferredPlacement(el: Element): TooltipPlacement | null {
  const raw = el.getAttribute('data-tooltip-placement');
  if (raw === 'top' || raw === 'bottom' || raw === 'left' || raw === 'right') {
    return raw;
  }
  return null;
}

function findTooltipHostFromPoint(x: number, y: number): { el: Element; text: string } | null {
  const stack = document.elementsFromPoint(x, y);
  for (let i = 0; i < stack.length; i++) {
    const el = stack[i];
    if (el.id === TOOLTIP_ID) {
      return null;
    }
    if (isSkippableElement(el)) continue;
    const text = getLiveTooltipText(el);
    if (text) {
      return { el, text };
    }
  }
  return null;
}

function findTooltipHostFromElement(start: Element | null): { el: Element; text: string } | null {
  let curr: Element | null = start;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    if (!isSkippableElement(curr)) {
      const text = getLiveTooltipText(curr);
      if (text) {
        return { el: curr, text };
      }
    }
    curr = curr.parentElement;
  }
  return null;
}

function isPointInsideTooltip(x: number, y: number, tooltipEl: HTMLElement | null): boolean {
  if (!tooltipEl) return false;
  const rect = tooltipEl.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  return (
    x >= rect.left - 12 &&
    x <= rect.right + 12 &&
    y >= rect.top - 12 &&
    y <= rect.bottom + 12
  );
}

/**
 * Global Top-Layer Popover Tooltip Engine.
 * Proactively eliminates native OS `title="..."` tooltips across the entire DOM
 * and renders every `title` / `data-tooltip` (including on disabled buttons,
 * toolbar icons, modal actions, table cells, and keyboard-focused controls)
 * as a cohesive, theme-harmonized glassmorphic tooltip in the browser Top Layer.
 */
export const ModernTooltipLayer: React.FC = () => {
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<ActiveTooltipState | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const activeElRef = useRef<Element | null>(null);
  const activeMetaRef = useRef<{ text: string; tone: TooltipTone } | null>(null);
  const ownedAriaElRef = useRef<Element | null>(null);
  const activeObserverRef = useRef<MutationObserver | null>(null);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastVisibleTsRef = useRef<number>(0);
  const isOpenRef = useRef<boolean>(false);
  const pointerOverTooltipRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const clearOwnedAria = useCallback(() => {
    const el = ownedAriaElRef.current;
    ownedAriaElRef.current = null;
    if (el && el.isConnected && el.getAttribute('aria-describedby') === TOOLTIP_ID) {
      el.removeAttribute('aria-describedby');
    }
  }, []);

  const disconnectActiveObserver = useCallback(() => {
    if (activeObserverRef.current) {
      activeObserverRef.current.disconnect();
      activeObserverRef.current = null;
    }
  }, []);

  const hidePopoverDom = useCallback(() => {
    const el = tooltipRef.current;
    if (!el) return;
    if (typeof el.hidePopover === 'function') {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Ignore if already hidden
      }
    }
    el.removeAttribute('data-fallback-open');
  }, []);

  const showPopoverDom = useCallback(() => {
    const el = tooltipRef.current;
    if (!el) return;
    if (typeof el.showPopover === 'function') {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
        return;
      } catch {
        // Fall back cleanly if popover API throws
      }
    }
    el.setAttribute('data-fallback-open', 'true');
  }, []);

  const hideImmediately = useCallback(
    (preserveWarmWindow = true) => {
      clearTimers();
      disconnectActiveObserver();
      clearOwnedAria();
      if (isOpenRef.current && preserveWarmWindow) {
        lastVisibleTsRef.current = Date.now();
      }
      activeElRef.current = null;
      activeMetaRef.current = null;
      pointerOverTooltipRef.current = false;
      isOpenRef.current = false;
      setIsOpen(false);
      hidePopoverDom();
    },
    [clearTimers, disconnectActiveObserver, clearOwnedAria, hidePopoverDom]
  );

  const positionTooltip = useCallback(() => {
    const tooltipEl = tooltipRef.current;
    const triggerEl = activeElRef.current;
    if (!tooltipEl || !triggerEl || !triggerEl.isConnected) {
      return;
    }

    const triggerRect = triggerEl.getBoundingClientRect();
    if (triggerRect.width === 0 && triggerRect.height === 0) {
      hideImmediately(false);
      return;
    }

    const width = tooltipEl.offsetWidth || tooltipEl.getBoundingClientRect().width;
    const height = tooltipEl.offsetHeight || tooltipEl.getBoundingClientRect().height;
    if (width === 0 || height === 0) return;

    const pos = computeTooltipPosition(
      triggerRect,
      { width, height },
      { width: window.innerWidth, height: window.innerHeight },
      { preferredPlacement: getPreferredPlacement(triggerEl) }
    );

    tooltipEl.style.setProperty('--tt-x', `${pos.left}px`);
    tooltipEl.style.setProperty('--tt-y', `${pos.top}px`);
    tooltipEl.style.setProperty('--tt-arrow-x', `${pos.arrowX}px`);
    tooltipEl.style.setProperty('--tt-arrow-y', `${pos.arrowY}px`);
    tooltipEl.dataset.placement = pos.placement;
  }, [hideImmediately]);

  const openForElement = useCallback(
    (el: Element, initialText: string) => {
      if (!el.isConnected) {
        hideImmediately(false);
        return;
      }

      const liveText = getLiveTooltipText(el) || initialText;
      if (!liveText) {
        hideImmediately(false);
        return;
      }

      const tone = detectTooltipTone(el, liveText);
      const preferredPlacement = getPreferredPlacement(el);

      clearOwnedAria();
      if (
        !el.hasAttribute('aria-describedby') &&
        !isTooltipRedundantWithAccessibleName(el, liveText)
      ) {
        el.setAttribute('aria-describedby', TOOLTIP_ID);
        ownedAriaElRef.current = el;
      }

      activeElRef.current = el;
      activeMetaRef.current = { text: liveText, tone };
      isOpenRef.current = true;
      lastVisibleTsRef.current = Date.now();
      setActive((prev) => {
        if (
          prev &&
          prev.text === liveText &&
          prev.tone === tone &&
          prev.preferredPlacement === preferredPlacement
        ) {
          return prev;
        }
        return { text: liveText, tone, preferredPlacement };
      });
      setIsOpen(true);
    },
    [clearOwnedAria, hideImmediately]
  );

  const observeActiveElement = useCallback(
    (el: Element) => {
      disconnectActiveObserver();
      const observer = new MutationObserver(() => {
        if (!el.isConnected) {
          hideImmediately(false);
          return;
        }
        if (el.hasAttribute('title')) {
          suppressNativeTitleAttribute(el);
        }
        const liveText = getLiveTooltipText(el);
        if (!liveText) {
          hideImmediately(false);
          return;
        }
        const tone = detectTooltipTone(el, liveText);
        const preferredPlacement = getPreferredPlacement(el);
        activeMetaRef.current = { text: liveText, tone };
        setActive((prev) => {
          if (
            prev &&
            prev.text === liveText &&
            prev.tone === tone &&
            prev.preferredPlacement === preferredPlacement
          ) {
            return prev;
          }
          return { text: liveText, tone, preferredPlacement };
        });
      });

      observer.observe(el, {
        attributes: true,
        attributeFilter: [
          'title',
          'data-tooltip',
          'data-tooltip-tone',
          'data-tooltip-placement',
          'disabled',
          'aria-disabled',
        ],
      });
      activeObserverRef.current = observer;
    },
    [disconnectActiveObserver, hideImmediately]
  );

  const scheduleShow = useCallback(
    (el: Element, text: string, delayMs: number) => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }

      const tone = detectTooltipTone(el, text);

      if (activeElRef.current === el) {
        if (isOpenRef.current) {
          if (activeMetaRef.current?.text !== text || activeMetaRef.current?.tone !== tone) {
            openForElement(el, text);
          }
          return;
        }
        // Keep the existing countdown running on micro mouse movements inside the same trigger
        if (showTimerRef.current !== null) {
          return;
        }
      }

      activeElRef.current = el;
      observeActiveElement(el);

      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }

      const isWarm = isOpenRef.current || Date.now() - lastVisibleTsRef.current < WARM_WINDOW_MS;
      const effectiveDelay = isWarm ? 0 : delayMs;

      if (effectiveDelay === 0) {
        openForElement(el, text);
      } else {
        showTimerRef.current = window.setTimeout(() => {
          showTimerRef.current = null;
          if (activeElRef.current === el && el.isConnected) {
            openForElement(el, text);
          }
        }, effectiveDelay);
      }
    },
    [observeActiveElement, openForElement]
  );

  const scheduleHide = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }

    if (!isOpenRef.current) {
      disconnectActiveObserver();
      activeElRef.current = null;
      activeMetaRef.current = null;
      return;
    }

    if (hideTimerRef.current !== null) return;
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (!pointerOverTooltipRef.current) {
        hideImmediately(true);
      }
    }, HIDE_GRACE_MS);
  }, [disconnectActiveObserver, hideImmediately]);

  // Proactively strip all native `title` attributes across the entire document so
  // Chromium can never schedule or render a native OS tooltip on any element.
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;

    suppressNativeTitlesInSubtree(document.body);

    const rootObserver = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'attributes' && m.target instanceof Element) {
          if (suppressNativeTitleAttribute(m.target) && m.target === activeElRef.current) {
            const liveText = getLiveTooltipText(m.target);
            if (!liveText) {
              hideImmediately(false);
            } else if (isOpenRef.current) {
              openForElement(m.target, liveText);
            }
          }
        } else if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j++) {
            suppressNativeTitlesInSubtree(m.addedNodes[j]);
          }
        }
      }
    });

    rootObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['title'],
    });

    return () => {
      rootObserver.disconnect();
    };
  }, [hideImmediately, openForElement]);

  useLayoutEffect(() => {
    if (!isOpen || !active || !tooltipRef.current) return;
    showPopoverDom();
    positionTooltip();
  }, [isOpen, active, showPopoverDom, positionTooltip]);

  useEffect(() => {
    const handlePointerAt = (x: number, y: number) => {
      if (isOpenRef.current && isPointInsideTooltip(x, y, tooltipRef.current)) {
        const hitTarget = document.elementFromPoint(x, y);
        if (hitTarget && (hitTarget.id === TOOLTIP_ID || tooltipRef.current?.contains(hitTarget))) {
          pointerOverTooltipRef.current = true;
          if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
          }
          return;
        }
      }
      pointerOverTooltipRef.current = false;

      const found = findTooltipHostFromPoint(x, y);
      if (found) {
        scheduleShow(found.el, found.text, SHOW_DELAY_MS);
      } else if (activeElRef.current) {
        scheduleHide();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      handlePointerAt(e.clientX, e.clientY);
    };

    const handleMouseOver = (e: MouseEvent) => {
      handlePointerAt(e.clientX, e.clientY);
    };

    const handlePointerLeaveWindow = () => {
      pointerOverTooltipRef.current = false;
      hideImmediately(false);
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && tooltipRef.current?.contains(target)) {
        return;
      }
      hideImmediately(false);
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      let isFocusVisible = false;
      try {
        isFocusVisible = target.matches(':focus-visible');
      } catch {
        isFocusVisible = false;
      }
      if (!isFocusVisible) return;

      const found = findTooltipHostFromElement(target);
      if (found) {
        scheduleShow(found.el, found.text, FOCUS_SHOW_DELAY_MS);
      }
    };

    const handleFocusOut = () => {
      if (!pointerOverTooltipRef.current) {
        hideImmediately(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (isOpenRef.current || showTimerRef.current !== null)) {
        hideImmediately(false);
      }
    };

    const handleScroll = (e: Event) => {
      if (!isOpenRef.current && showTimerRef.current === null) return;
      if (shouldScrollHideTooltip(e.target, activeElRef.current, tooltipRef.current)) {
        hideImmediately(false);
      }
    };

    const handleResize = () => {
      if (isOpenRef.current) {
        positionTooltip();
      }
    };

    const handleBlurWindow = () => {
      hideImmediately(false);
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseover', handleMouseOver, { passive: true });
    document.addEventListener('pointerdown', handlePointerDown, { capture: true });
    document.addEventListener('focusin', handleFocusIn, { passive: true });
    document.addEventListener('focusout', handleFocusOut, { passive: true });
    document.addEventListener('keydown', handleKeyDown, { capture: true });
    document.documentElement.addEventListener('mouseleave', handlePointerLeaveWindow);
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('blur', handleBlurWindow);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.documentElement.removeEventListener('mouseleave', handlePointerLeaveWindow);
      window.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', handleBlurWindow);
      hideImmediately(false);
    };
  }, [scheduleShow, scheduleHide, hideImmediately, positionTooltip]);

  if (typeof document === 'undefined') return null;

  const parsed = active ? parseTooltipContent(active.text) : null;
  const tone: TooltipTone = active?.tone ?? 'default';

  const renderToneIcon = () => {
    if (tone === 'disabled') {
      return (
        <span className="op-modern-tooltip__icon" aria-hidden="true">
          <Lock className="h-3.5 w-3.5" strokeWidth={2.2} />
        </span>
      );
    }
    if (tone === 'warning') {
      return (
        <span className="op-modern-tooltip__icon" aria-hidden="true">
          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2.2} />
        </span>
      );
    }
    if (tone === 'danger') {
      return (
        <span className="op-modern-tooltip__icon" aria-hidden="true">
          <AlertCircle className="h-3.5 w-3.5" strokeWidth={2.2} />
        </span>
      );
    }
    return null;
  };

  return createPortal(
    <div
      ref={tooltipRef}
      id={TOOLTIP_ID}
      role="tooltip"
      data-testid="modern-tooltip"
      data-tone={tone}
      className="op-modern-tooltip"
      onPointerEnter={() => {
        pointerOverTooltipRef.current = true;
        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
      }}
      onPointerLeave={() => {
        pointerOverTooltipRef.current = false;
        scheduleHide();
      }}
      {...({ popover: 'manual' } as Record<string, string>)}
    >
      {parsed && parsed.body && (
        <div className="op-modern-tooltip__surface">
          {renderToneIcon()}
          <div className="op-modern-tooltip__content">
            {parsed.headline ? (
              <>
                <div className="op-modern-tooltip__row">
                  <span className="op-modern-tooltip__headline">{parsed.headline}</span>
                  {parsed.shortcut && (
                    <kbd className="op-modern-tooltip__kbd">{parsed.shortcut}</kbd>
                  )}
                </div>
                <span className="op-modern-tooltip__detail">{parsed.body}</span>
              </>
            ) : (
              <div className="op-modern-tooltip__row">
                <span className="op-modern-tooltip__body">{parsed.body}</span>
                {parsed.shortcut && (
                  <kbd className="op-modern-tooltip__kbd">{parsed.shortcut}</kbd>
                )}
              </div>
            )}
          </div>
          <span className="op-modern-tooltip__arrow" aria-hidden="true" />
        </div>
      )}
    </div>,
    document.body
  );
};
