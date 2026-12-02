import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  Globe,
  PowerOff,
  Search,
  X,
} from 'lucide-react';
import {
  buildBookmakerSourceOptions,
  buildExchangeSourceOptions,
  formatSourceErrorReason,
  SCRAPER_DISABLED_BOOKMAKER_REASON,
  SCRAPER_DISABLED_EXCHANGE_REASON,
  type SourceDisabledReasonKind,
  type SourceOption,
} from '../../shared/sourceOptions';
import { BookmakerIcon } from './BookmakerIcon';
import { getDropdownMotionProps, useDropdownPortal } from './CustomSelect';

export {
  buildBookmakerSourceOptions,
  buildExchangeSourceOptions,
  formatSourceErrorReason,
  SCRAPER_DISABLED_BOOKMAKER_REASON,
  SCRAPER_DISABLED_EXCHANGE_REASON,
  type SourceDisabledReasonKind,
  type SourceOption,
};

interface HoveredDisabledTooltip {
  name: string;
  kind: SourceDisabledReasonKind;
  reason: string;
  rect: DOMRect;
}

function getDisabledHoverMeta(opt: SourceOption): {
  kind: SourceDisabledReasonKind;
  reason: string;
} {
  const kind: SourceDisabledReasonKind = opt.disabledKind ?? 'error';
  const reason =
    opt.disabledReason ||
    (kind === 'scraper_disabled'
      ? SCRAPER_DISABLED_BOOKMAKER_REASON
      : 'Errore nel recupero delle quote');
  return { kind, reason };
}

const DisabledSourceTooltipPortal: React.FC<{ hovered: HoveredDisabledTooltip | null }> = ({
  hovered,
}) => {
  if (!hovered || typeof document === 'undefined') return null;
  const tooltipW = 264;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fitsRight = hovered.rect.right + 10 + tooltipW <= vw - 12;
  const left = fitsRight
    ? Math.round(hovered.rect.right + 10)
    : Math.max(12, Math.round(hovered.rect.left - tooltipW - 10));
  const rawTop = hovered.rect.top + hovered.rect.height / 2 - 38;
  const top = Math.max(12, Math.min(vh - 120, Math.round(rawTop)));
  const isScraperDisabled = hovered.kind === 'scraper_disabled';

  return createPortal(
    <div
      role="tooltip"
      data-testid="source-disabled-tooltip"
      data-disabled-kind={hovered.kind}
      style={{ position: 'fixed', left, top, width: tooltipW }}
      className={`pointer-events-none z-[1050] rounded-xl border bg-[var(--bg-modal-solid)] p-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.92)] ${
        isScraperDisabled ? 'border-amber-400/45' : 'border-rose-500/45'
      }`}
    >
      <div
        className={`flex items-center gap-1.5 text-[11px] font-bold ${
          isScraperDisabled ? 'text-amber-200' : 'text-rose-200'
        }`}
      >
        {isScraperDisabled ? (
          <PowerOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
        )}
        <span className="min-w-0 leading-snug">
          {isScraperDisabled
            ? `${hovered.name} disattivato nello scraper`
            : `${hovered.name} non disponibile`}
        </span>
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-slate-300">{hovered.reason}</p>
    </div>,
    document.body
  );
};

const DisabledSourceBadge: React.FC<{ kind: SourceDisabledReasonKind }> = ({ kind }) => {
  if (kind === 'scraper_disabled') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700/80 bg-slate-800/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-400">
        <PowerOff className="h-2.5 w-2.5" />
        DISATTIVATO
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-300">
      <AlertCircle className="h-2.5 w-2.5" />
      ERRORE
    </span>
  );
};

interface SourceSelectProps {
  value: string;
  options: SourceOption[];
  allLabel: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  minMenuWidth?: number;
  onChange: (value: string) => void;
  'data-testid'?: string;
}

/**
 * Portal-backed single-select dropdown with crisp Bookmaker/Exchange icons
 * both in the trigger and every dropdown row.
 */
export const SourceSelect: React.FC<SourceSelectProps> = ({
  value,
  options,
  allLabel,
  disabled = false,
  searchable = true,
  searchPlaceholder = 'Cerca per nome...',
  minMenuWidth = 210,
  onChange,
  'data-testid': dataTestId,
}) => {
  const { open, setOpen, coords, triggerRef, menuRef } = useDropdownPortal(minMenuWidth, 320);
  const selected = options.find((o) => o.id === value);
  const [hoveredDisabled, setHoveredDisabled] = useState<HoveredDisabledTooltip | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setHoveredDisabled(null);
      setSearchQuery('');
    } else if (searchable) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open, searchable]);

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q)
    );
  }, [searchable, options, searchQuery]);

  return (
    <div ref={triggerRef} className="relative mt-1">
      <button
        type="button"
        disabled={disabled}
        data-testid={dataTestId}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-60 ${
          open
            ? 'border-brand-400 bg-slate-950 text-white shadow-[0_0_16px_-6px_rgb(var(--brand-400)/0.45)]'
            : selected
            ? 'border-brand-400/50 bg-brand-500/10 text-brand-100'
            : 'border-slate-700/80 bg-slate-950/90 text-slate-200 hover:border-slate-600'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected ? (
            <>
              <BookmakerIcon sourceId={selected.id} size={18} />
              <span className="truncate font-medium text-white">{selected.name}</span>
            </>
          ) : (
            <>
              <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate text-slate-200">{allLabel}</span>
            </>
          )}
        </span>
        <ChevronDown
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
                key="source-select-menu"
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
                {/* "All" option */}
                <div className="border-b border-slate-800/80 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChange('ALL');
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      value === 'ALL'
                        ? 'bg-brand-500/20 font-semibold text-brand-200'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{allLabel}</span>
                    </span>
                    {value === 'ALL' && <Check className="h-3.5 w-3.5 shrink-0 text-brand-300" />}
                  </button>
                </div>

                {/* Optional Search Input */}
                {searchable && (
                  <div className="border-b border-slate-800/80 px-2 py-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        data-testid={dataTestId ? `${dataTestId}-search` : undefined}
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950 py-1 pl-6 pr-6 text-[11px] text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          aria-label="Azzera ricerca"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div
                  role="listbox"
                  className="modal-scroll scroll-shadow-y flex-1 overflow-y-auto p-1 space-y-0.5"
                  onScroll={() => {
                    if (hoveredDisabled) setHoveredDisabled(null);
                  }}
                >
                  {filteredOptions.length === 0 ? (
                    <div className="px-2 py-3 text-center text-[11px] text-slate-500">
                      Nessuna corrispondenza
                    </div>
                  ) : (
                    filteredOptions.map((opt) => {
                      const isSelected = value === opt.id && !opt.disabled;
                      const isOptDisabled = Boolean(opt.disabled);
                      const disabledMeta = isOptDisabled ? getDisabledHoverMeta(opt) : null;
                      const isScraperDisabled = disabledMeta?.kind === 'scraper_disabled';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-disabled={isOptDisabled || undefined}
                          data-disabled={isOptDisabled ? 'true' : undefined}
                          data-disabled-kind={disabledMeta?.kind}
                          data-testid={dataTestId ? `${dataTestId}-opt-${opt.id}` : undefined}
                          onClick={() => {
                            if (isOptDisabled) return;
                            onChange(opt.id);
                            setOpen(false);
                          }}
                          onMouseEnter={(e) => {
                            if (!disabledMeta) return;
                            setHoveredDisabled({
                              name: opt.name,
                              kind: disabledMeta.kind,
                              reason: disabledMeta.reason,
                              rect: e.currentTarget.getBoundingClientRect(),
                            });
                          }}
                          onMouseLeave={() => {
                            if (isOptDisabled) setHoveredDisabled(null);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                            isOptDisabled
                              ? isScraperDisabled
                                ? 'cursor-not-allowed bg-slate-900/55 text-slate-500 opacity-60 hover:bg-slate-800/45'
                                : 'cursor-not-allowed bg-rose-950/15 text-slate-500 opacity-55 hover:bg-rose-950/25'
                              : isSelected
                              ? 'bg-brand-500/20 font-semibold text-brand-200'
                              : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <BookmakerIcon
                              sourceId={opt.id}
                              size={22}
                              className={`rounded-[5px] ${isOptDisabled ? 'grayscale opacity-75' : ''}`}
                            />
                            <span className="truncate">{opt.name}</span>
                          </span>
                          {disabledMeta ? (
                            <DisabledSourceBadge kind={disabledMeta.kind} />
                          ) : (
                            isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-brand-300" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
      {open && <DisabledSourceTooltipPortal hovered={hoveredDisabled} />}
    </div>
  );
};

interface SourceMultiSelectProps {
  values: string[]; // [] means ALL selected
  options: SourceOption[];
  allLabel: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  minMenuWidth?: number;
  onChange: (values: string[]) => void;
  'data-testid'?: string;
}

/**
 * Multi-select source dropdown (Bookmaker / Exchange) with stacked icons in trigger,
 * searchable list, checkboxes, quick "Tutti" / "Azzera" / "Fatto" actions, and animated portal positioning.
 */
export const SourceMultiSelect: React.FC<SourceMultiSelectProps> = ({
  values,
  options,
  allLabel,
  disabled = false,
  searchable = true,
  searchPlaceholder = 'Cerca per nome...',
  minMenuWidth = 248,
  onChange,
  'data-testid': dataTestId,
}) => {
  const { open, setOpen, coords, triggerRef, menuRef } = useDropdownPortal(minMenuWidth, 340);
  const [hoveredDisabled, setHoveredDisabled] = useState<HoveredDisabledTooltip | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const multiSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setHoveredDisabled(null);
      setSearchQuery('');
    } else if (searchable) {
      const t = window.setTimeout(() => multiSearchInputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open, searchable]);

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q)
    );
  }, [searchable, options, searchQuery]);

  const selectedSet = useMemo(() => new Set(values), [values]);
  const selectedOptions = useMemo(
    () => options.filter((o) => selectedSet.has(o.id)),
    [options, selectedSet]
  );

  // Also handle cases where a locked ID isn't currently in filtered options list
  const effectiveSelected = useMemo(() => {
    if (selectedOptions.length > 0 || values.length === 0) return selectedOptions;
    return values.map((id) => ({ id, name: id }));
  }, [selectedOptions, values]);

  const toggleId = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(values.filter((v) => v !== id));
    } else {
      onChange([...values, id]);
    }
  };

  return (
    <div ref={triggerRef} className="relative mt-1">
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
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left focus:outline-none disabled:cursor-not-allowed"
        >
          {effectiveSelected.length === 0 ? (
            <>
              <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate text-slate-200">{allLabel}</span>
            </>
          ) : effectiveSelected.length === 1 ? (
            <>
              <BookmakerIcon sourceId={effectiveSelected[0].id} size={18} />
              <span className="truncate font-semibold text-white">
                {effectiveSelected[0].name}
              </span>
            </>
          ) : (
            <>
              <span className="flex shrink-0 items-center -space-x-1.5">
                {effectiveSelected.slice(0, 3).map((s) => (
                  <span
                    key={s.id}
                    className="rounded-md ring-1 ring-slate-950"
                  >
                    <BookmakerIcon sourceId={s.id} size={18} />
                  </span>
                ))}
              </span>
              <span className="truncate font-semibold text-white">
                <span className="font-mono text-brand-300">{effectiveSelected.length}</span>{' '}
                selez.
              </span>
            </>
          )}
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
                key="source-multi-select-menu"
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
                {/* Header row: "Tutti" + Quick reset */}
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
                    <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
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
                        ref={multiSearchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        data-testid={dataTestId ? `${dataTestId}-search` : undefined}
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950 py-1 pl-6 pr-6 text-[11px] text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          aria-label="Azzera ricerca"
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
                  onScroll={() => {
                    if (hoveredDisabled) setHoveredDisabled(null);
                  }}
                >
                  {filteredOptions.length === 0 ? (
                    <div className="px-2 py-3 text-center text-[11px] text-slate-500">
                      Nessuna corrispondenza
                    </div>
                  ) : (
                    filteredOptions.map((opt) => {
                      const isSelected = selectedSet.has(opt.id);
                      const isOptDisabled = Boolean(opt.disabled);
                      const disabledMeta = isOptDisabled ? getDisabledHoverMeta(opt) : null;
                      const isScraperDisabled = disabledMeta?.kind === 'scraper_disabled';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-disabled={(isOptDisabled && !isSelected) || undefined}
                          data-disabled={isOptDisabled ? 'true' : undefined}
                          data-disabled-kind={disabledMeta?.kind}
                          data-testid={dataTestId ? `${dataTestId}-opt-${opt.id}` : undefined}
                          onClick={() => {
                            if (isOptDisabled && !isSelected) return;
                            toggleId(opt.id);
                          }}
                          onMouseEnter={(e) => {
                            if (!disabledMeta) return;
                            setHoveredDisabled({
                              name: opt.name,
                              kind: disabledMeta.kind,
                              reason: disabledMeta.reason,
                              rect: e.currentTarget.getBoundingClientRect(),
                            });
                          }}
                          onMouseLeave={() => {
                            if (isOptDisabled) setHoveredDisabled(null);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                            isOptDisabled && !isSelected
                              ? isScraperDisabled
                                ? 'cursor-not-allowed bg-slate-900/55 text-slate-500 opacity-60 hover:bg-slate-800/45'
                                : 'cursor-not-allowed bg-rose-950/15 text-slate-500 opacity-55 hover:bg-rose-950/25'
                              : isSelected
                              ? 'bg-brand-500/15 font-semibold text-brand-100'
                              : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                                isSelected
                                  ? 'border-brand-300 bg-brand-400 text-slate-950'
                                  : isOptDisabled
                                  ? isScraperDisabled
                                    ? 'border-slate-700/90 bg-slate-900 text-slate-500'
                                    : 'border-rose-500/40 bg-rose-950/60 text-rose-400'
                                  : 'border-slate-700 bg-slate-900/90 text-transparent'
                              }`}
                            >
                              {isSelected ? (
                                <Check className="h-3 w-3 stroke-[3]" />
                              ) : isOptDisabled ? (
                                isScraperDisabled ? (
                                  <Ban className="h-3 w-3" />
                                ) : (
                                  <AlertCircle className="h-3 w-3" />
                                )
                              ) : (
                                <Check className="h-3 w-3 stroke-[3]" />
                              )}
                            </span>
                            <BookmakerIcon
                              sourceId={opt.id}
                              size={22}
                              className={`rounded-[5px] ${isOptDisabled ? 'grayscale opacity-75' : ''}`}
                            />
                            <span className="truncate">{opt.name}</span>
                          </span>
                          {disabledMeta && <DisabledSourceBadge kind={disabledMeta.kind} />}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Compact Footer when selections are active */}
                {values.length > 0 && (
                  <div className="flex items-center justify-between border-t border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5">
                    <span className="font-mono text-[10px] text-slate-400">
                      <strong className="text-brand-300">{values.length}</strong>{' '}
                      {values.length === 1 ? 'selezionato' : 'selezionati'}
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
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
      {open && <DisabledSourceTooltipPortal hovered={hoveredDisabled} />}
    </div>
  );
};
