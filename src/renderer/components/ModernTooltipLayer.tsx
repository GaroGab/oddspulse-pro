import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, Lock } from 'lucide-react';
import {
  computeTooltipPosition,
  detectTooltipTone,
  isTooltipRedundantWithAccessibleName,
  normalizeTooltipText,
  parseTooltipContent,
  type TooltipPlacement,
  type TooltipTone,
} from '../utils/tooltipModel';

const TOOLTIP_ID = 'op-modern-tooltip';
const SHOW_DELAY_MS = 240;
const FOCUS_SHOW_DELAY_MS = 140;
const WARM_WINDOW_MS = 450;
const HIDE_GRACE_MS = 110;

interface ActiveTooltipState {
  text: string;
  tone: TooltipTone;
  preferredPlacement: TooltipPlacement | null;
}

interface StashedTitle {
  el: Element;
  text: string;
}

/**
 * Reads React 18's live `title` prop directly when present on a host DOM node,
 * so we never resurrect a `title` attribute that React removed while hovered.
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
  if (tag === 'title' || tag === 'html' || tag === 'body') return true;
  return false;
}

function getLiveTooltipText(el: Element, stashed: StashedTitle | null): string {
  const explicit = el.getAttribute('data-tooltip');
  if (explicit) {
    const normalized = normalizeTooltipText(explicit);
    if (normalized) return normalized;
  }

  const domTitle = el.getAttribute('title');
  if (domTitle) {
    const normalized = normalizeTooltipText(domTitle);
    if (normalized) return normalized;
  }

  if (stashed && stashed.el === el) {
    const reactProp = readReactTitleProp(el);
    if (reactProp.found) {
      return normalizeTooltipText(reactProp.value);
    }
    return normalizeTooltipText(stashed.text);
  }

  return '';
}

function getPreferredPlacement(el: Element): TooltipPlacement | null {
  const raw = el.getAttribute('data-tooltip-placement');
  if (raw === 'top' || raw === 'bottom' || raw === 'left' || raw === 'right') {
    return raw;
  }
  return null;
}

function findTooltipHostFromPoint(
  x: number,
  y: number,
  stashed: StashedTitle | null
): { el: Element; text: string } | null {
  const stack = document.elementsFromPoint(x, y);
  for (let i = 0; i < stack.length; i++) {
    const el = stack[i];
    if (el.id === TOOLTIP_ID) {
      return null;
    }
    if (isSkippableElement(el)) continue;
    const text = getLiveTooltipText(el, stashed);
    if (text) {
      return { el, text };
    }
  }
  return null;
}

function findTooltipHostFromElement(
  start: Element | null,
  stashed: StashedTitle | null
): { el: Element; text: string } | null {
  let curr: Element | null = start;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    if (!isSkippableElement(curr)) {
      const text = getLiveTooltipText(curr, stashed);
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
 * Automatically upgrades every `title="..."` and `data-tooltip="..."` attribute
 * across the entire application (including disabled buttons, toolbar icons,
 * modal actions, table cells, and keyboard-focused controls) into a cohesive,
 * theme-harmonized glassmorphic tooltip in the browser Top Layer.
 */
export const ModernTooltipLayer: React.FC = () => {
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<ActiveTooltipState | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const activeElRef = useRef<Element | null>(null);
  const stashedRef = useRef<StashedTitle | null>(null);
  const ownedAriaElRef = useRef<Element | null>(null);
  const mutationObserverRef = useRef<MutationObserver | null>(null);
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

  const restoreStashedTitle = useCallback(() => {
    const stashed = stashedRef.current;
    stashedRef.current = null;
    if (!stashed || !stashed.el.isConnected) return;
    if (stashed.el.getAttribute('title') !== null) return;

    const reactProp = readReactTitleProp(stashed.el);
    if (reactProp.found) {
      if (reactProp.value && reactProp.value.trim().length > 0) {
        stashed.el.setAttribute('title', reactProp.value);
      }
      return;
    }

    stashed.el.setAttribute('title', stashed.text);
  }, []);

  const clearOwnedAria = useCallback(() => {
    const el = ownedAriaElRef.current;
    ownedAriaElRef.current = null;
    if (el && el.isConnected && el.getAttribute('aria-describedby') === TOOLTIP_ID) {
      el.removeAttribute('aria-describedby');
    }
  }, []);

  const disconnectObserver = useCallback(() => {
    if (mutationObserverRef.current) {
      mutationObserverRef.current.disconnect();
      mutationObserverRef.current = null;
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
      disconnectObserver();
      clearOwnedAria();
      restoreStashedTitle();
      if (isOpenRef.current && preserveWarmWindow) {
        lastVisibleTsRef.current = Date.now();
      }
      activeElRef.current = null;
      pointerOverTooltipRef.current = false;
      isOpenRef.current = false;
      setIsOpen(false);
      hidePopoverDom();
    },
    [clearTimers, disconnectObserver, clearOwnedAria, restoreStashedTitle, hidePopoverDom]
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

  const stashTitleForElement = useCallback(
    (el: Element) => {
      if (stashedRef.current && stashedRef.current.el !== el) {
        restoreStashedTitle();
      }
      const domTitle = el.getAttribute('title');
      if (domTitle !== null) {
        stashedRef.current = { el, text: domTitle };
        el.removeAttribute('title');
      }
    },
    [restoreStashedTitle]
  );

  const openForElement = useCallback(
    (el: Element, initialText: string) => {
      if (!el.isConnected) {
        hideImmediately(false);
        return;
      }

      const liveText = getLiveTooltipText(el, stashedRef.current) || initialText;
      if (!liveText) {
        hideImmediately(false);
        return;
      }

      stashTitleForElement(el);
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
      isOpenRef.current = true;
      lastVisibleTsRef.current = Date.now();
      setActive({ text: liveText, tone, preferredPlacement });
      setIsOpen(true);
    },
    [stashTitleForElement, clearOwnedAria, hideImmediately]
  );

  const observeActiveElement = useCallback(
    (el: Element) => {
      disconnectObserver();
      const observer = new MutationObserver(() => {
        if (!el.isConnected) {
          hideImmediately(false);
          return;
        }
        const domTitle = el.getAttribute('title');
        if (domTitle !== null) {
          stashedRef.current = { el, text: domTitle };
          el.removeAttribute('title');
        }
        const liveText = getLiveTooltipText(el, stashedRef.current);
        if (!liveText) {
          hideImmediately(false);
          return;
        }
        const tone = detectTooltipTone(el, liveText);
        const preferredPlacement = getPreferredPlacement(el);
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
      mutationObserverRef.current = observer;
    },
    [disconnectObserver, hideImmediately]
  );

  const scheduleShow = useCallback(
    (el: Element, text: string, delayMs: number) => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }

      stashTitleForElement(el);
      observeActiveElement(el);

      if (activeElRef.current === el && isOpenRef.current) {
        openForElement(el, text);
        return;
      }

      activeElRef.current = el;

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
    [stashTitleForElement, observeActiveElement, openForElement]
  );

  const scheduleHide = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }

    if (!isOpenRef.current) {
      disconnectObserver();
      restoreStashedTitle();
      activeElRef.current = null;
      return;
    }

    if (hideTimerRef.current !== null) return;
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (!pointerOverTooltipRef.current) {
        hideImmediately(true);
      }
    }, HIDE_GRACE_MS);
  }, [disconnectObserver, restoreStashedTitle, hideImmediately]);

  useLayoutEffect(() => {
    if (!isOpen || !active || !tooltipRef.current) return;
    showPopoverDom();
    positionTooltip();
  }, [isOpen, active, showPopoverDom, positionTooltip]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;

      if (isOpenRef.current && isPointInsideTooltip(e.clientX, e.clientY, tooltipRef.current)) {
        const hitTarget = document.elementFromPoint(e.clientX, e.clientY);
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

      const found = findTooltipHostFromPoint(e.clientX, e.clientY, stashedRef.current);
      if (found) {
        scheduleShow(found.el, found.text, SHOW_DELAY_MS);
      } else if (activeElRef.current || stashedRef.current) {
        scheduleHide();
      }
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

      const found = findTooltipHostFromElement(target, stashedRef.current);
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
      const target = e.target as Node | null;
      if (target && tooltipRef.current?.contains(target)) return;
      if (isOpenRef.current || showTimerRef.current !== null) {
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
