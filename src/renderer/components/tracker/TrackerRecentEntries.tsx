import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Clock, History, Search, X } from 'lucide-react';
import {
  formatSignedEuro,
  getEntryDate,
  getEntryEffectiveAmount,
  isManualEntry,
  isPendingBet,
  parseIsoDate,
  resolveBookmakerSourceId,
  type TrackerAggregates,
} from '../../../shared/profitTracker';
import type { TrackedBet } from '../../../shared/types';
import { BookmakerIcon } from '../BookmakerIcon';

interface TrackerRecentEntriesProps {
  aggregates: TrackerAggregates;
  selectedDate: string;
  onSelectEntry: (entry: TrackedBet) => void;
}

const MONTH_SHORT_FMT = new Intl.DateTimeFormat('it-IT', { month: 'short' });
const FULL_DATE_FMT = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export const TrackerRecentEntries: React.FC<TrackerRecentEntriesProps> = React.memo(
  ({ aggregates, selectedDate, onSelectEntry }) => {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [search, setSearch] = useState('');

    useEffect(() => {
      if (!dialogOpen) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          setDialogOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [dialogOpen]);

    useEffect(() => {
      if (!dialogOpen) {
        setSearch('');
      }
    }, [dialogOpen]);

    const rows = useMemo(
      () =>
        aggregates.sortedBets.map((entry) => {
          const iso = getEntryDate(entry);
          const dt = parseIsoDate(iso);
          return {
            entry,
            iso,
            day: dt.getDate(),
            monthShort: MONTH_SHORT_FMT.format(dt).replace(/\.$/, ''),
            titleDate: FULL_DATE_FMT.format(dt),
          };
        }),
      [aggregates.sortedBets]
    );

    const filteredRows = useMemo(() => {
      const q = search.trim().toLowerCase();
      if (!q) return rows;
      return rows.filter(({ entry, iso }) => {
        const hay = `${iso} ${entry.eventName} ${entry.bookmakerName} ${entry.selectionLabel} ${
          entry.notes ?? ''
        }`.toLowerCase();
        return hay.includes(q);
      });
    }, [rows, search]);

    const latestPreview = useMemo(() => {
      const latest = rows[0];
      if (!latest) return 'Ancora nessun movimento registrato';
      const { entry, day, monthShort } = latest;
      const amount = getEntryEffectiveAmount(entry);
      const label = isManualEntry(entry)
        ? entry.bookmakerName || entry.notes || (amount < 0 ? 'Perdita' : 'Guadagno')
        : entry.eventName;
      return `Ultimo: ${day} ${monthShort} · ${label} (${formatSignedEuro(amount)})`;
    }, [rows]);

    return (
      <>
        {/* Banner cliccabile per aprire il dialog della cronologia */}
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          data-testid="tracker-recent-entries"
          aria-haspopup="dialog"
          aria-expanded={dialogOpen}
          className="glass-panel group flex w-full items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition hover:border-brand-400/50 hover:bg-slate-900/70"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-400/30 bg-brand-400/10 text-brand-300 transition group-hover:border-brand-400/60 group-hover:bg-brand-400/20">
              <History className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Cronologia
                </p>
                <span className="rounded-md border border-slate-800 bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-brand-300">
                  {aggregates.totalCount}
                </span>
              </div>
              <h2 className="font-display text-sm font-bold text-white transition group-hover:text-brand-200">
                Ultimi movimenti
              </h2>
              <p className="truncate text-[11px] text-slate-400">{latestPreview}</p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition group-hover:border-brand-400/45 group-hover:text-brand-200">
            Apri
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>

        {/* Dialog modale Cronologia */}
        <AnimatePresence>
          {dialogOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setDialogOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="tracker-history-dialog-title"
              data-testid="tracker-history-dialog"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
            >
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.17, ease: 'easeOut' }}
                className="relative flex max-h-[82vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-brand-400/35 bg-[var(--bg-modal-solid)] shadow-2xl"
              >
                {/* Header Dialog */}
                <header className="flex items-start justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-brand-300">
                      Cronologia · {aggregates.totalCount} movimenti
                    </p>
                    <h2
                      id="tracker-history-dialog-title"
                      className="mt-0.5 font-display text-base font-bold text-white"
                    >
                      Ultimi movimenti registrati
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDialogOpen(false)}
                    aria-label="Chiudi cronologia"
                    title="Chiudi (Esc)"
                    className="rounded-xl border border-slate-800 bg-slate-900/80 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </header>

                {/* Barra di ricerca rapida */}
                {rows.length > 0 && (
                  <div className="border-b border-slate-800/70 px-5 py-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filtra per bookmaker, nota, evento o data..."
                        className="h-9 w-full rounded-xl border border-slate-800 bg-slate-950/90 pl-8 pr-8 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => setSearch('')}
                          aria-label="Cancella filtro cronologia"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Elenco movimenti */}
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3.5">
                  {rows.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      Ancora nessun movimento registrato.
                    </p>
                  ) : filteredRows.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      Nessun movimento corrisponde alla ricerca.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {filteredRows.map(({ entry, iso, day, monthShort, titleDate }) => {
                        const manual = isManualEntry(entry);
                        const pending = isPendingBet(entry);
                        const amount = getEntryEffectiveAmount(entry);
                        const isSelected = iso === selectedDate;
                        const bookieSourceId = resolveBookmakerSourceId(entry.bookmakerName);

                        const primaryLabel = manual
                          ? entry.bookmakerName || (amount < 0 ? 'Perdita' : 'Guadagno')
                          : entry.eventName;
                        const secondaryLabel = manual
                          ? entry.notes
                          : [entry.bookmakerName, entry.selectionLabel || entry.notes]
                              .filter(Boolean)
                              .join(' · ');

                        return (
                          <li key={entry.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectEntry(entry);
                                setDialogOpen(false);
                              }}
                              title={`Vai al ${titleDate}`}
                              className={`group flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                                isSelected
                                  ? 'border-brand-400/45 bg-brand-400/10'
                                  : 'border-slate-800/70 bg-slate-950/55 hover:border-slate-700 hover:bg-slate-900/80'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 leading-none"
                              >
                                <span className="font-mono text-xs font-extrabold tabular-nums text-white">
                                  {day}
                                </span>
                                <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                  {monthShort}
                                </span>
                              </span>

                              <span className="flex min-w-0 flex-1 flex-col">
                                <span className="flex items-center gap-1.5">
                                  {bookieSourceId && (
                                    <BookmakerIcon
                                      sourceId={bookieSourceId}
                                      size={15}
                                      className="shrink-0"
                                    />
                                  )}
                                  <span className="truncate text-xs font-semibold text-white group-hover:text-brand-200">
                                    {primaryLabel}
                                  </span>
                                  {pending && (
                                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                                      <Clock className="h-2.5 w-2.5" />
                                      In corso
                                    </span>
                                  )}
                                </span>
                                {secondaryLabel && (
                                  <span className="truncate text-[11px] text-slate-400">
                                    {secondaryLabel}
                                  </span>
                                )}
                              </span>

                              <span
                                className={`shrink-0 font-mono text-xs font-extrabold tabular-nums ${
                                  pending
                                    ? 'text-amber-300'
                                    : amount > 0
                                    ? 'text-emerald-400'
                                    : amount < 0
                                    ? 'text-rose-400'
                                    : 'text-slate-300'
                                }`}
                              >
                                {formatSignedEuro(amount)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }
);
