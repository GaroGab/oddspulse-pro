import React, { useMemo, useState } from 'react';
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import { betModeLabelIt } from '../../../shared/ratingWatch';
import {
  formatSignedEuro,
  getEntryEffectiveAmount,
  isManualEntry,
  isPendingBet,
  parseIsoDate,
  resolveBookmakerSourceId,
  todayIso,
  type TrackerAggregates,
} from '../../../shared/profitTracker';
import type { TrackedBet, TrackedBetStatus } from '../../../shared/types';
import { formatEuro, formatOdds } from '../../utils/format';
import { BookmakerIcon } from '../BookmakerIcon';
import { CustomSelect } from '../CustomSelect';

interface TrackerDayPanelProps {
  aggregates: TrackerAggregates;
  date: string;
  onAdd: () => void;
  onEdit: (entry: TrackedBet) => void;
  onUpdateStatus: (id: string, status: TrackedBetStatus, realizedProfit: number) => void;
  onDelete: (entry: TrackedBet) => Promise<void>;
}

const DAY_TITLE_FMT = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

function betTypeLabel(type: TrackedBet['type']): string {
  switch (type) {
    case 'single':
      return 'Singola';
    case 'multipla':
      return 'Multipla';
    case 'dutcher':
      return 'Dutcher';
    default:
      return 'Manuale';
  }
}

export const TrackerDayPanel: React.FC<TrackerDayPanelProps> = React.memo(
  ({ aggregates, date, onAdd, onEdit, onUpdateStatus, onDelete }) => {
    const [confirmingId, setConfirmingId] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const entries = useMemo(() => aggregates.byDate.get(date) ?? [], [aggregates.byDate, date]);
    const dayTotal = aggregates.dailyTotals.get(date) ?? 0;
    const dayPendingTotal = aggregates.dailyPendingTotals.get(date) ?? 0;
    const dayPendingCount = aggregates.dailyPendingCounts.get(date) ?? 0;
    const isToday = date === todayIso();

    const dateLabel = useMemo(
      () => capitalize(DAY_TITLE_FMT.format(parseIsoDate(date))),
      [date]
    );

    const handleConfirmDelete = async (entry: TrackedBet) => {
      try {
        setDeleteError(null);
        await onDelete(entry);
        setConfirmingId(null);
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : 'Eliminazione non riuscita.');
      }
    };

    return (
      <section
        aria-labelledby="tracker-day-panel-title"
        data-testid="tracker-day-panel"
        className="glass-panel flex flex-col gap-2.5 rounded-2xl p-3.5"
      >
        <header className="flex items-start justify-between gap-2.5 border-b border-slate-800/80 pb-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-brand-300">
              {isToday ? 'Oggi' : 'Giorno selezionato'}
            </p>
            <h2
              id="tracker-day-panel-title"
              className="mt-0.5 truncate font-display text-sm font-bold text-white"
            >
              {dateLabel}
            </h2>
          </div>

          <div className="shrink-0 text-right">
            <div
              className={`font-mono text-base font-extrabold tabular-nums ${
                dayTotal > 0
                  ? 'text-emerald-400'
                  : dayTotal < 0
                  ? 'text-rose-400'
                  : 'text-slate-300'
              }`}
            >
              {formatSignedEuro(dayTotal)}
            </div>
            {dayPendingCount > 0 && (
              <div className="text-[10px] font-mono text-amber-300">
                Atteso: {formatSignedEuro(dayPendingTotal)}
              </div>
            )}
          </div>
        </header>

        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800/90 bg-slate-950/40 px-3 py-5 text-center text-xs text-slate-500">
            Nessun movimento in questa data.
          </p>
        ) : (
          <ul className="flex max-h-[260px] flex-col gap-2 overflow-y-auto pr-0.5">
            {entries.map((entry) => {
              const manual = isManualEntry(entry);
              const pending = isPendingBet(entry);
              const amount = getEntryEffectiveAmount(entry);
              const isLoss = amount < 0;
              const bookieSourceId = resolveBookmakerSourceId(entry.bookmakerName);

              return (
                <li
                  key={entry.id}
                  className={`rounded-xl border bg-slate-950/65 p-2.5 transition ${
                    pending
                      ? 'border-amber-400/35 border-l-[3px] border-l-amber-400'
                      : isLoss
                      ? 'border-slate-800/90 border-l-[3px] border-l-rose-500'
                      : 'border-slate-800/90 border-l-[3px] border-l-emerald-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`font-mono text-sm font-extrabold tabular-nums ${
                            pending
                              ? 'text-amber-300'
                              : isLoss
                              ? 'text-rose-400'
                              : amount > 0
                              ? 'text-emerald-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {formatSignedEuro(amount)}
                        </span>

                        {!manual && (
                          <>
                            <span className="rounded bg-accent-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-accent-200">
                              {betTypeLabel(entry.type)}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                              {betModeLabelIt(entry.mode)}
                            </span>
                          </>
                        )}

                        {pending && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            <Clock className="h-2.5 w-2.5" />
                            In Corso
                          </span>
                        )}
                      </div>

                      {manual ? (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                          {bookieSourceId && (
                            <BookmakerIcon sourceId={bookieSourceId} size={16} className="shrink-0" />
                          )}
                          <div className="min-w-0 truncate">
                            {entry.bookmakerName && (
                              <strong className="font-semibold text-white">
                                {entry.bookmakerName}
                              </strong>
                            )}
                            {entry.bookmakerName && entry.notes && (
                              <span className="text-slate-500"> · </span>
                            )}
                            {entry.notes && <span className="text-slate-300">{entry.notes}</span>}
                            {!entry.bookmakerName && !entry.notes && (
                              <span className="italic text-slate-500">
                                {isLoss ? 'Perdita' : 'Guadagno'}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 space-y-1">
                          <div className="flex items-center gap-1.5">
                            {bookieSourceId && (
                              <BookmakerIcon
                                sourceId={bookieSourceId}
                                size={16}
                                className="shrink-0"
                              />
                            )}
                            <span className="truncate text-xs font-semibold text-white">
                              {entry.eventName}
                            </span>
                          </div>
                          {entry.selectionLabel && (
                            <div className="truncate text-[11px] text-brand-300">
                              {entry.selectionLabel}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate-400">
                            {entry.bookmakerName && (
                              <span>
                                {entry.bookmakerName}
                                {entry.backOdds > 0 ? ` @${formatOdds(entry.backOdds)}` : ''}
                              </span>
                            )}
                            {entry.exchangeName && (
                              <span>
                                / {entry.exchangeName}
                                {entry.layOdds > 0 ? ` @${formatOdds(entry.layOdds)}` : ''}
                              </span>
                            )}
                            {entry.stake > 0 && <span>· Stake {formatEuro(entry.stake)}</span>}
                          </div>
                          {entry.notes && (
                            <div className="truncate text-[10px] text-slate-400">{entry.notes}</div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Azioni / Conferma eliminazione */}
                    {confirmingId === entry.id ? (
                      <div
                        role="group"
                        aria-label="Conferma eliminazione"
                        className="flex shrink-0 items-center gap-1"
                      >
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(entry)}
                          className="rounded-lg bg-rose-500/90 px-2 py-1 text-[11px] font-bold text-white transition hover:bg-rose-500"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setConfirmingId(null);
                          }}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 transition hover:text-white"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onEdit(entry)}
                          aria-label="Modifica movimento"
                          title="Modifica movimento"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-brand-200"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setConfirmingId(entry.id);
                          }}
                          aria-label="Elimina movimento"
                          title="Elimina movimento"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Selettore stato inline per operazioni da Eventi/Calcolatore */}
                  {!manual && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/70 pt-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Stato giocata
                      </span>
                      <CustomSelect<TrackedBetStatus>
                        size="sm"
                        className="w-40"
                        minMenuWidth={172}
                        value={entry.status}
                        onChange={(nextStatus) => {
                          const profit =
                            entry.status === 'pending' && nextStatus !== 'pending'
                              ? entry.realizedProfit !== 0
                                ? entry.realizedProfit
                                : entry.expectedProfit
                              : entry.realizedProfit;
                          onUpdateStatus(entry.id, nextStatus, profit);
                        }}
                        options={[
                          { value: 'pending', label: 'In Corso', dotColor: 'bg-amber-400' },
                          {
                            value: 'won_bookie',
                            label: 'Vinta Bookmaker',
                            dotColor: 'bg-emerald-400',
                          },
                          {
                            value: 'won_exchange',
                            label: 'Vinta Exchange',
                            dotColor: 'bg-sky-400',
                          },
                          { value: 'refunded', label: 'Rimborsata', dotColor: 'bg-violet-400' },
                        ]}
                      />
                    </div>
                  )}

                  {confirmingId === entry.id && deleteError && (
                    <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-400">
                      {deleteError}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <footer className="border-t border-slate-800/80 pt-3">
          <button
            type="button"
            onClick={onAdd}
            data-testid="tracker-day-add-btn"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-brand-400/50 hover:bg-brand-400/10 hover:text-brand-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Aggiungi movimento in questo giorno
          </button>
        </footer>
      </section>
    );
  }
);
