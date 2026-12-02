import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Search, Trophy, X } from 'lucide-react';

export const DROPDOWN_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function getDropdownMotionProps(openUpward: boolean) {
  return {
    initial: { opacity: 0, y: openUpward ? 6 : -6, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: openUpward ? 4 : -4, scale: 0.97 },
    transition: { duration: 0.16, ease: DROPDOWN_EASE },
  };
}

export interface PortalMenuCoords {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
  openUpward: boolean;
}

/**
 * Shared dropdown portal hook handling smart viewport positioning (auto-flip upward when near bottom),
 * outside click dismissal across trigger + portal menu, and Escape key closing.
 * Preserves last known coords while closing so Framer Motion exit transitions remain anchored.
 */
export function useDropdownPortal(minMenuWidth?: number, maxMenuHeight = 272) {
  const [open, setOpenState] = useState(false);
  const [coords, setCoords] = useState<PortalMenuCoords | null>(null);
  const openRef = useRef(false);
  openRef.current = open;
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const computeCoords = useCallback((): PortalMenuCoords | null => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, minMenuWidth ?? rect.width),
      window.innerWidth - 24
    );
    let left = rect.left;
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - 12 - width);
    }
    left = Math.max(12, left);

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 56; // leave breathing room below custom titlebar
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;

    if (openUpward) {
      return {
        left: Math.round(left),
        width: Math.round(width),
        bottom: Math.round(window.innerHeight - rect.top + 6),
        maxHeight: Math.min(maxMenuHeight, Math.max(140, Math.floor(spaceAbove))),
        openUpward: true,
      };
    }

    return {
      left: Math.round(left),
      width: Math.round(width),
      top: Math.round(rect.bottom + 6),
      maxHeight: Math.min(maxMenuHeight, Math.max(140, Math.floor(spaceBelow))),
      openUpward: false,
    };
  }, [minMenuWidth, maxMenuHeight]);

  const setOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(openRef.current) : next;
      if (resolved && !openRef.current) {
        const fresh = computeCoords();
        if (fresh) setCoords(fresh);
      }
      openRef.current = resolved;
      setOpenState(resolved);
    },
    [computeCoords]
  );

  useLayoutEffect(() => {
    if (!open) return;
    const fresh = computeCoords();
    if (fresh) setCoords(fresh);
  }, [open, computeCoords]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        const btn = triggerRef.current?.querySelector<HTMLButtonElement>('button');
        btn?.focus();
      }
    };

    const handleViewportChange = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      const fresh = computeCoords();
      if (fresh) setCoords(fresh);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, computeCoords, setOpen]);

  return { open, setOpen, coords, triggerRef, menuRef };
}

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  dotColor?: string;
}

interface CustomSelectProps<T extends string | number = string> {
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  minMenuWidth?: number;
  className?: string;
  triggerClassName?: string;
  'data-testid'?: string;
  'aria-label'?: string;
}

/**
 * Modern custom portal-backed dropdown matching SourceSelect's obsidian + gold aesthetic.
 * Replaces native OS `<select>` elements across the entire app for uniform styling.
 */
export function CustomSelect<T extends string | number = string>({
  value,
  options,
  onChange,
  disabled = false,
  size = 'md',
  minMenuWidth,
  className = '',
  triggerClassName = '',
  'data-testid': dataTestId,
  'aria-label': ariaLabel,
}: CustomSelectProps<T>) {
  const { open, setOpen, coords, triggerRef, menuRef } = useDropdownPortal(minMenuWidth);
  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options[selectedIdx] ?? options[0];
  const [highlightedIdx, setHighlightedIdx] = useState<number>(selectedIdx);

  useEffect(() => {
    if (open) {
      setHighlightedIdx(selectedIdx);
    }
  }, [open, selectedIdx]);

  useEffect(() => {
    if (!open || options.length === 0) return;
    const onMenuKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev - 1 + options.length) % options.length);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHighlightedIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHighlightedIdx(options.length - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const opt = options[highlightedIdx];
        if (opt) {
          onChange(opt.value);
          setOpen(false);
          triggerRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
        }
      }
    };
    document.addEventListener('keydown', onMenuKeyDown);
    return () => document.removeEventListener('keydown', onMenuKeyDown);
  }, [open, options, highlightedIdx, onChange, setOpen, triggerRef]);

  useEffect(() => {
    if (!open || !menuRef.current) return;
    const activeBtn = menuRef.current.querySelector<HTMLElement>(
      `[data-option-idx="${highlightedIdx}"]`
    );
    activeBtn?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightedIdx, menuRef]);

  const padCls = size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs';

  return (
    <div ref={triggerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        data-testid={dataTestId}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${padCls} ${
          open
            ? 'border-brand-400 bg-slate-950 text-white shadow-[0_0_16px_-6px_rgb(var(--brand-400)/0.45)]'
            : 'border-slate-700/80 bg-slate-950/90 text-slate-200 hover:border-slate-600 hover:text-white'
        } ${triggerClassName}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {selected?.dotColor && (
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${selected.dotColor}`} />
          )}
          {selected?.icon && <span className="shrink-0">{selected.icon}</span>}
          <span className="truncate font-medium">{selected?.label ?? ''}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-brand-300' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                key="custom-select-menu"
                ref={menuRef}
                role="listbox"
                aria-label={ariaLabel}
                data-testid={dataTestId ? `${dataTestId}-menu` : undefined}
                {...getDropdownMotionProps(coords.openUpward)}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: coords.width,
                  top: coords.top,
                  bottom: coords.bottom,
                  maxHeight: coords.maxHeight,
                  transformOrigin: coords.openUpward ? 'bottom center' : 'top center',
                }}
                className="modal-scroll scroll-shadow-y z-[999] overflow-y-auto rounded-xl border border-brand-400/35 bg-[var(--bg-modal-solid)] p-1 shadow-[0_18px_48px_rgba(0,0,0,0.9),0_0_24px_-10px_rgb(var(--brand-400)/0.28)]"
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-no-press="true"
                      data-option-idx={idx}
                      data-testid={dataTestId ? `${dataTestId}-opt-${String(opt.value)}` : undefined}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        isSelected
                          ? 'bg-brand-500/20 font-semibold text-brand-200'
                          : isHighlighted
                          ? 'bg-slate-800/85 text-white'
                          : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {opt.dotColor && (
                          <span className={`h-2 w-2 shrink-0 rounded-full ${opt.dotColor}`} />
                        )}
                        {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {opt.hint && (
                          <span className="font-mono text-[10px] text-slate-400">{opt.hint}</span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-brand-300" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

interface CustomMultiSelectProps<T extends string = string> {
  values: T[]; // [] means ALL selected
  options: Array<SelectOption<T>>;
  allLabel: string;
  onChange: (values: T[]) => void;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  minMenuWidth?: number;
  className?: string;
  'data-testid'?: string;
}

let sharedMeasureCtx: CanvasRenderingContext2D | null = null;

function measureTextWidthPx(text: string, font: string): number {
  if (typeof document === 'undefined') return text.length * 7;
  if (!sharedMeasureCtx) {
    sharedMeasureCtx = document.createElement('canvas').getContext('2d');
  }
  if (!sharedMeasureCtx) return text.length * 7;
  sharedMeasureCtx.font = font;
  return sharedMeasureCtx.measureText(text).width;
}

function computeFittingLabelsCount(labels: string[], containerEl: HTMLElement | null): number {
  const total = labels.length;
  if (total <= 1) return total;
  const availW = containerEl?.clientWidth ?? 0;
  if (availW <= 0) return 1;

  const cs = window.getComputedStyle(containerEl!);
  const fontSize = cs.fontSize || '12px';
  const fontFamily = cs.fontFamily || 'sans-serif';
  const labelFont = `600 ${fontSize} ${fontFamily}`;
  const badgeFont = `700 ${fontSize} ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

  const fullText = labels.join(', ');
  if (measureTextWidthPx(fullText, labelFont) <= availW - 4) {
    return total;
  }

  for (let k = total - 1; k >= 1; k--) {
    const prefix = labels.slice(0, k).join(', ');
    const suffix = `+${total - k}`;
    const needed =
      measureTextWidthPx(prefix, labelFont) + 6 + measureTextWidthPx(suffix, badgeFont);
    if (needed <= availW - 4) {
      return k;
    }
  }

  return 1;
}

/**
 * Multi-select portal dropdown with checkboxes, hints, quick "Tutte" / "Azzera" / "Fatto"
 * actions, matching SourceMultiSelect's exact layout and keyboard/outside-click behavior.
 * Dynamically fits as many selected item labels as possible in the trigger before the clear ('x')
 * button, truncating only overflowing ones with an incremental '+N' counter.
 */
export function CustomMultiSelect<T extends string = string>({
  values,
  options,
  allLabel,
  onChange,
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Cerca...',
  minMenuWidth = 232,
  className = 'mt-1',
  'data-testid': dataTestId,
}: CustomMultiSelectProps<T>) {
  const { open, setOpen, coords, triggerRef, menuRef } = useDropdownPortal(minMenuWidth, 340);
  const textWrapRef = useRef<HTMLSpanElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!open) setSearchQuery('');
  }, [open]);

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.hint && o.hint.toLowerCase().includes(q))
    );
  }, [searchable, options, searchQuery]);

  const selectedSet = useMemo(() => new Set<T>(values), [values]);
  const selectedOptions = useMemo(
    () => options.filter((o) => selectedSet.has(o.value)),
    [options, selectedSet]
  );

  const effectiveSelected = useMemo(() => {
    if (selectedOptions.length > 0 || values.length === 0) return selectedOptions;
    return values.map((v) => ({ value: v, label: String(v) }));
  }, [selectedOptions, values]);

  const selectedLabels = useMemo(
    () => effectiveSelected.map((o) => o.label),
    [effectiveSelected]
  );

  useLayoutEffect(() => {
    const el = textWrapRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      setContainerWidth((prev) => (prev === w ? prev : w));
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedLabels.length]);

  const visibleCount = useMemo(() => {
    void containerWidth;
    return computeFittingLabelsCount(selectedLabels, textWrapRef.current);
  }, [selectedLabels, containerWidth]);

  const visibleText = useMemo(
    () => selectedLabels.slice(0, Math.max(1, visibleCount)).join(', '),
    [selectedLabels, visibleCount]
  );
  const hiddenCount = Math.max(0, selectedLabels.length - Math.max(1, visibleCount));

  const valuesRef = useRef<T[]>(values);
  valuesRef.current = values;

  const toggleVal = (val: T) => {
    const cur = valuesRef.current;
    const next = cur.includes(val) ? cur.filter((v) => v !== val) : [...cur, val];
    valuesRef.current = next;
    onChange(next);
  };

  return (
    <div ref={triggerRef} className={`relative ${className}`}>
      <div
        className={`flex w-full items-center justify-between gap-1 rounded-lg border text-left text-xs transition ${
          disabled ? 'opacity-60' : ''
        } ${
          open
            ? 'border-brand-400 bg-slate-950 text-white shadow-[0_0_16px_-6px_rgb(var(--brand-400)/0.45)]'
            : effectiveSelected.length > 0
            ? 'border-brand-400/60 bg-brand-500/10 text-brand-100'
            : 'border-slate-700/80 bg-slate-950/90 text-slate-200 hover:border-slate-600'
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          data-testid={dataTestId}
          aria-expanded={open}
          title={selectedLabels.length > 0 ? selectedLabels.join(', ') : allLabel}
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left focus:outline-none disabled:cursor-not-allowed"
        >
          <Trophy
            className={`h-3.5 w-3.5 shrink-0 ${
              effectiveSelected.length > 0 ? 'text-brand-300' : 'text-slate-400'
            }`}
          />
          <span
            ref={textWrapRef}
            className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden"
          >
            {effectiveSelected.length === 0 ? (
              <span className="truncate text-slate-200">{allLabel}</span>
            ) : (
              <>
                <span className="truncate font-semibold text-white">{visibleText}</span>
                {hiddenCount > 0 && (
                  <span
                    data-testid={dataTestId ? `${dataTestId}-overflow-count` : undefined}
                    className="shrink-0 font-mono font-bold text-brand-300"
                  >
                    +{hiddenCount}
                  </span>
                )}
              </>
            )}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1 pr-2">
          {effectiveSelected.length > 0 && !disabled && (
            <button
              type="button"
              data-testid={dataTestId ? `${dataTestId}-clear` : undefined}
              aria-label="Azzera selezione"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-800 text-slate-400 transition hover:bg-rose-500/30 hover:text-rose-200"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            aria-label="Apri menu selezione"
            onClick={() => setOpen((v) => !v)}
            className="text-slate-400 focus:outline-none"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                open ? 'rotate-180 text-brand-300' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                key="custom-multi-select-menu"
                ref={menuRef}
                data-testid={dataTestId ? `${dataTestId}-menu` : undefined}
                {...getDropdownMotionProps(coords.openUpward)}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: coords.width,
                  top: coords.top,
                  bottom: coords.bottom,
                  maxHeight: coords.maxHeight,
                  transformOrigin: coords.openUpward ? 'bottom center' : 'top center',
                }}
                className="z-[999] flex flex-col overflow-hidden rounded-xl border border-brand-400/35 bg-[var(--bg-modal-solid)] shadow-[0_18px_48px_rgba(0,0,0,0.9),0_0_24px_-10px_rgb(var(--brand-400)/0.28)]"
              >
                {/* Header row: "Tutte" + Quick reset */}
                <div className="flex items-center justify-between gap-1 border-b border-slate-800/80 p-1">
                  <button
                    type="button"
                    data-testid={dataTestId ? `${dataTestId}-all` : undefined}
                    onClick={() => {
                      onChange([]);
                      setOpen(false);
                    }}
                    className={`flex flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      values.length === 0
                        ? 'bg-brand-500/20 font-semibold text-brand-200'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{allLabel}</span>
                    {values.length === 0 && (
                      <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-brand-300" />
                    )}
                  </button>

                  {values.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange([])}
                      className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/15"
                    >
                      Azzera ({values.length})
                    </button>
                  )}
                </div>

                {/* Optional Search Input */}
                {searchable && (
                  <div className="border-b border-slate-800/80 px-2 py-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        data-testid={dataTestId ? `${dataTestId}-search` : undefined}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1 pl-6 pr-6 text-[11px] text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Checkbox Options List */}
                <div
                  role="listbox"
                  aria-multiselectable="true"
                  className="modal-scroll scroll-shadow-y flex-1 overflow-y-auto p-1 space-y-0.5"
                >
                  {filteredOptions.length === 0 ? (
                    <div className="px-2 py-3 text-center text-[11px] text-slate-500">
                      Nessuna corrispondenza
                    </div>
                  ) : (
                    filteredOptions.map((opt) => {
                    const isSelected = selectedSet.has(opt.value);
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        data-testid={
                          dataTestId ? `${dataTestId}-opt-${String(opt.value)}` : undefined
                        }
                        onClick={() => toggleVal(opt.value)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                          isSelected
                            ? 'bg-brand-500/15 font-semibold text-brand-100'
                            : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              isSelected
                                ? 'border-brand-300 bg-brand-400 text-slate-950'
                                : 'border-slate-700 bg-slate-900/90 text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                          {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {opt.hint && (
                          <span className="shrink-0 font-mono text-[10px] text-slate-500">
                            {opt.hint}
                          </span>
                        )}
                      </button>
                    );
                  })
                  )}
                </div>

                {/* Compact Footer */}
                <div className="flex items-center justify-between border-t border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5">
                  <span className="font-mono text-[10px] text-slate-400">
                    {values.length === 0 ? (
                      <span>Tutte attive</span>
                    ) : (
                      <>
                        <strong className="text-brand-300">{values.length}</strong>{' '}
                        {values.length === 1 ? 'selezionata' : 'selezionate'}
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    data-testid={dataTestId ? `${dataTestId}-done` : undefined}
                    onClick={() => setOpen(false)}
                    className="rounded-md bg-gradient-to-r from-brand-300 to-accent-400 px-2.5 py-0.5 text-[10px] font-bold text-slate-950 hover:brightness-110"
                  >
                    Fatto
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
