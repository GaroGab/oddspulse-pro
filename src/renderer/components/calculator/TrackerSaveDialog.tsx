import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, CheckCircle2, Clock, X } from 'lucide-react';
import { resolveBookmakerSourceId } from '../../../shared/profitTracker';
import type { BetMode } from '../../../shared/types';
import { formatEuro, formatPct, ratingTone } from '../../utils/format';
import { BookmakerIcon } from '../BookmakerIcon';

interface TrackerSaveDialogProps {
  open: boolean;
  calcType: 'punta-banca' | 'punta-punta';
  mode: BetMode;
  modeLabel: string;
  summaryLine: string;
  expectedProfit: number;
  rating: number;
  trackerStatus: 'pending' | 'settled';
  trackerBookmaker: string;
  trackerDate: string;
  customLabel: string;
  defaultAutoLabel: string;
  bookmakerSuggestions: readonly string[];
  onChangeStatus: (status: 'pending' | 'settled') => void;
  onChangeBookmaker: (value: string) => void;
  onChangeDate: (value: string) => void;
  onChangeLabel: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

const QUICK_BOOKMAKERS = ['SNAI', 'Sisal', 'Bet365', 'Eurobet', 'Lottomatica', 'Betflag'] as const;

export const TrackerSaveDialog: React.FC<TrackerSaveDialogProps> = ({
  open,
  calcType,
  mode,
  modeLabel,
  summaryLine,
  expectedProfit,
  rating,
  trackerStatus,
  trackerBookmaker,
  trackerDate,
  customLabel,
  defaultAutoLabel,
  bookmakerSuggestions,
  onChangeStatus,
  onChangeBookmaker,
  onChangeDate,
  onChangeLabel,
  onConfirm,
  onClose,
}) => {
  const [rendered, setRendered] = useState(open);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bookmakerInputRef = useRef<HTMLInputElement>(null);
  const pressedOutsideRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;

  // Keep content mounted briefly on close so native top-layer CSS exit transition plays cleanly
  useEffect(() => {
    if (open) {
      setRendered(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setRendered(false);
    }, 190);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Synchronize native <dialog> top-layer modal state
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open in top layer
        }
        window.requestAnimationFrame(() => {
          bookmakerInputRef.current?.focus();
        });
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for runtimes without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = dialog.open && isOutside(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && dialog.open && isOutside(e)) {
        pressedOutsideRef.current = false;
        onClose();
        return;
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  const matchedBookmakerId = useMemo(
    () => resolveBookmakerSourceId(trackerBookmaker),
    [trackerBookmaker]
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tracker-save-dialog-title"
      data-testid="tracker-save-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (openRef.current) onClose();
      }}
      style={{ '--calc-modal-max-w': '540px' } as React.CSSProperties}
      className="calc-modal-dialog focus:outline-none"
    >
      {rendered && (
        <div className="relative flex max-h-[calc(100dvh-3.5rem)] w-full flex-col overflow-hidden rounded-2xl border border-brand-400/35 bg-[var(--bg-modal-solid)] shadow-[0_24px_80px_rgba(0,0,0,0.88),0_0_40px_-14px_rgb(var(--brand-400)/0.3)]">
          <div className="aurora-bar h-[2px] w-full shrink-0" />

          <header className="flex items-start justify-between gap-3 border-b border-slate-800/80 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-400/35 bg-brand-400/15 text-brand-300">
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    id="tracker-save-dialog-title"
                    className="font-display text-base font-bold text-white"
                  >
                    Dettagli per il Profit Tracker
                  </h1>
                  <span className="rounded-md border border-brand-400/35 bg-brand-400/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-brand-200">
                    {calcType === 'punta-punta' ? 'Punta-Punta' : 'Punta-Banca'} · {modeLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Completa i dettagli opzionali prima di registrare l&apos;importo nel tracker.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi finestra dettagli Profit Tracker"
              data-testid="tracker-dialog-close"
              className="shrink-0 rounded-xl border border-slate-800 bg-slate-900/80 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            className="modal-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4"
          >
            {/* Operation Summary Preview */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Riepilogo importo da salvare
                </div>
                <div className="mt-0.5 truncate font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {summaryLine}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3 border-l border-slate-800 pl-3">
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Profitto
                  </div>
                  <div
                    className={`font-mono text-sm font-extrabold tabular-nums ${
                      expectedProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatEuro(expectedProfit, true)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Rating
                  </div>
                  <div
                    className={`font-mono text-sm font-extrabold tabular-nums ${ratingTone(
                      rating,
                      mode
                    )}`}
                  >
                    {formatPct(rating)}
                  </div>
                </div>
              </div>
            </div>

            {/* Status Radio Group */}
            <fieldset className="space-y-1.5">
              <legend className="text-[11px] font-semibold text-slate-300">
                Stato operazione
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="relative">
                  <input
                    id="tracker-dialog-status-pending"
                    type="radio"
                    name="tracker-status"
                    value="pending"
                    checked={trackerStatus === 'pending'}
                    onChange={() => onChangeStatus('pending')}
                    data-testid="tracker-dialog-status-pending"
                    className="visually-hidden peer"
                  />
                  <label
                    htmlFor="tracker-dialog-status-pending"
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-300 ${
                      trackerStatus === 'pending'
                        ? 'border-amber-400/55 bg-amber-500/15 text-amber-100'
                        : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Clock
                      className={`h-4 w-4 shrink-0 ${
                        trackerStatus === 'pending' ? 'text-amber-300' : 'text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold">In Corso</span>
                      <span className="block text-[10px] text-slate-400">
                        In attesa del risultato finale
                      </span>
                    </span>
                  </label>
                </div>

                <div className="relative">
                  <input
                    id="tracker-dialog-status-settled"
                    type="radio"
                    name="tracker-status"
                    value="settled"
                    checked={trackerStatus === 'settled'}
                    onChange={() => onChangeStatus('settled')}
                    data-testid="tracker-dialog-status-settled"
                    className="visually-hidden peer"
                  />
                  <label
                    htmlFor="tracker-dialog-status-settled"
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-300 ${
                      trackerStatus === 'settled'
                        ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100'
                        : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        trackerStatus === 'settled' ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold">Già Conclusa</span>
                      <span className="block text-[10px] text-slate-400">
                        Contabilizzata subito nel P&amp;L
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </fieldset>

            {/* Bookmaker & Date */}
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="tracker-dialog-bookmaker"
                    className="block text-[11px] font-semibold text-slate-300"
                  >
                    Bookmaker <span className="font-normal text-slate-500">(opzionale)</span>
                  </label>
                  <div className="relative mt-1 flex items-center">
                    {matchedBookmakerId && (
                      <span className="pointer-events-none absolute left-2.5 flex items-center">
                        <BookmakerIcon sourceId={matchedBookmakerId} size={16} />
                      </span>
                    )}
                    <input
                      ref={bookmakerInputRef}
                      id="tracker-dialog-bookmaker"
                      name="bookmaker"
                      type="text"
                      autoFocus
                      list="calc-tracker-bookmakers-list"
                      maxLength={60}
                      autoComplete="off"
                      value={trackerBookmaker}
                      onChange={(e) => onChangeBookmaker(e.target.value)}
                      placeholder="Es. SNAI, Sisal, Bet365..."
                      data-testid="tracker-dialog-bookmaker"
                      className={`h-9 w-full rounded-xl border border-slate-800 bg-slate-950/90 pr-3 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none ${
                        matchedBookmakerId ? 'pl-8' : 'pl-3'
                      }`}
                    />
                  </div>
                  <datalist id="calc-tracker-bookmakers-list">
                    {bookmakerSuggestions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="tracker-dialog-date"
                    className="block text-[11px] font-semibold text-slate-300"
                  >
                    Data calendario
                  </label>
                  <input
                    id="tracker-dialog-date"
                    name="date"
                    type="date"
                    value={trackerDate}
                    onChange={(e) => onChangeDate(e.target.value)}
                    data-testid="tracker-dialog-date"
                    className="mt-1 h-9 w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 font-mono text-xs tabular-nums text-white [color-scheme:dark] focus:border-brand-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* 1-click quick bookmaker chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-medium text-slate-500">Rapidi:</span>
                {QUICK_BOOKMAKERS.map((b) => {
                  const isSelected = trackerBookmaker.trim().toLowerCase() === b.toLowerCase();
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => onChangeBookmaker(isSelected ? '' : b)}
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition ${
                        isSelected
                          ? 'border-brand-400/50 bg-brand-400/20 text-brand-200'
                          : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Label / Event */}
            <div>
              <label
                htmlFor="tracker-dialog-label"
                className="block text-[11px] font-semibold text-slate-300"
              >
                Etichetta / Evento <span className="font-normal text-slate-500">(opzionale)</span>
              </label>
              <input
                id="tracker-dialog-label"
                name="label"
                type="text"
                maxLength={140}
                autoComplete="off"
                aria-describedby="tracker-dialog-label-hint"
                value={customLabel}
                onChange={(e) => onChangeLabel(e.target.value)}
                placeholder="Es. Promo Benvenuto Sisal, Freebet 20€, Rimborso Casinò..."
                data-testid="tracker-dialog-label"
                className="mt-1 h-9 w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
              />
              <p id="tracker-dialog-label-hint" className="mt-1 text-[10px] text-slate-400">
                Se lasciato vuoto verrà salvato come{' '}
                <span className="font-medium text-slate-300">«{defaultAutoLabel}»</span>.
              </p>
            </div>

            <footer className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-800/80 pt-3.5">
              <button
                type="button"
                onClick={onClose}
                data-testid="tracker-dialog-cancel"
                className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                Annulla
              </button>
              <button
                type="submit"
                data-testid="tracker-dialog-confirm"
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-300 to-accent-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-glow transition hover:brightness-110"
              >
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                Salva nel Tracker Profitti
              </button>
            </footer>
          </form>
        </div>
      )}
    </dialog>
  );
};
