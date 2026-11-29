import React, { useMemo } from 'react';
import { Clock, History } from 'lucide-react';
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
  limit?: number;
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
  ({ aggregates, limit = 8, selectedDate, onSelectEntry }) => {
    const rows = useMemo(
      () =>
        aggregates.sortedBets.slice(0, limit).map((entry) => {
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
      [aggregates.sortedBets, limit]
    );

    return (
      <section
        aria-labelledby="tracker-recent-title"
        data-testid="tracker-recent-entries"
        className="glass-panel flex flex-col gap-3 rounded-2xl p-4"
      >
        <header className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Cronologia
            </p>
            <h2 id="tracker-recent-title" className="font-display text-sm font-bold text-white">
              Ultimi movimenti
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] text-slate-400">
            <History className="h-3 w-3 text-brand-300" />
            {aggregates.totalCount}
          </span>
        </header>

        {rows.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Ancora nessun movimento registrato.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {rows.map(({ entry, iso, day, monthShort, titleDate }) => {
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
                    onClick={() => onSelectEntry(entry)}
                    title={`Vai al ${titleDate}`}
                    className={`group flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                      isSelected
                        ? 'border-brand-400/45 bg-brand-400/10'
                        : 'border-slate-800/70 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900/70'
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
      </section>
    );
  }
);
