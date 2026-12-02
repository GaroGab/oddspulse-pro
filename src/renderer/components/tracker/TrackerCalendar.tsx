import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import {
  buildCalendarCells,
  formatSignedEuro,
  getMonthTotal,
  parseIsoDate,
  shiftMonth,
  todayIso,
  type CalendarDayCell,
  type MonthRef,
  type TrackerAggregates,
} from '../../../shared/profitTracker';

interface TrackerCalendarProps {
  aggregates: TrackerAggregates;
  year: number;
  month: number; // 0-based
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onChangeMonth: (ref: MonthRef) => void;
}

const TITLE_FMT = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
const WEEKDAY_FMT = new Intl.DateTimeFormat('it-IT', { weekday: 'short' });
const MONTH_SHORT_FMT = new Intl.DateTimeFormat('it-IT', { month: 'short' });
const FULL_DAY_FMT = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

export const TrackerCalendar: React.FC<TrackerCalendarProps> = React.memo(
  ({ aggregates, year, month, selectedDate, onSelectDate, onChangeMonth }) => {
    const today = todayIso();
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerYear, setPickerYear] = useState(year);

    useEffect(() => {
      setPickerYear(year);
    }, [year]);

    useEffect(() => {
      if (!pickerOpen) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setPickerOpen(false);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [pickerOpen]);

    // Lun..Dom (il 1° gennaio 2024 era lunedì)
    const weekdays = useMemo(
      () =>
        Array.from({ length: 7 }, (_, i) =>
          WEEKDAY_FMT.format(new Date(2024, 0, 1 + i)).replace(/\.$/, '')
        ),
      []
    );

    const monthNames = useMemo(
      () =>
        Array.from({ length: 12 }, (_, m) =>
          capitalize(MONTH_SHORT_FMT.format(new Date(2024, m, 1)).replace(/\.$/, ''))
        ),
      []
    );

    const title = useMemo(
      () => capitalize(TITLE_FMT.format(new Date(year, month, 1))),
      [year, month]
    );

    const monthTotal = useMemo(
      () => getMonthTotal(aggregates, year, month),
      [aggregates, year, month]
    );

    const cells = useMemo(
      () => buildCalendarCells(aggregates, year, month),
      [aggregates, year, month]
    );

    const handleShift = (delta: number) => {
      onChangeMonth(shiftMonth(year, month, delta));
    };

    const handleGoToday = () => {
      const now = new Date();
      onChangeMonth({ year: now.getFullYear(), month: now.getMonth() });
      onSelectDate(today);
    };

    const handleSelectCell = (cell: CalendarDayCell) => {
      onSelectDate(cell.iso);
      if (!cell.inMonth) {
        const dt = parseIsoDate(cell.iso);
        onChangeMonth({ year: dt.getFullYear(), month: dt.getMonth() });
      }
    };

    const describeCell = (cell: CalendarDayCell): string => {
      const dayLabel = FULL_DAY_FMT.format(parseIsoDate(cell.iso));
      if (cell.totalCount === 0) return `${dayLabel}, nessun movimento`;
      const parts: string[] = [dayLabel];
      if (cell.settledCount > 0) {
        parts.push(
          `${cell.settledCount} ${
            cell.settledCount === 1 ? 'movimento' : 'movimenti'
          }, ${formatSignedEuro(cell.total)}`
        );
      }
      if (cell.pendingCount > 0) {
        parts.push(`${cell.pendingCount} in corso (${formatSignedEuro(cell.pendingExpected)})`);
      }
      return parts.join(' — ');
    };

    return (
      <section
        aria-label="Calendario dei movimenti"
        data-testid="tracker-calendar"
        className="glass-panel flex min-w-0 flex-col gap-2.5 rounded-2xl p-3"
      >
        {/* Header calendario */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleShift(-1)}
              aria-label="Mese precedente"
              title="Mese precedente"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/70 text-slate-300 transition hover:border-brand-400/50 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setPickerYear(year);
                  setPickerOpen((o) => !o);
                }}
                aria-expanded={pickerOpen}
                aria-haspopup="dialog"
                title="Scegli mese e anno"
                data-testid="tracker-month-picker-btn"
                className="inline-flex h-8 min-w-[172px] items-center justify-center gap-1.5 rounded-xl border border-transparent px-2.5 font-display text-sm font-bold text-white transition hover:border-slate-700/80 hover:bg-slate-900/70"
              >
                <span>{title}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    pickerOpen ? 'rotate-180 text-brand-300' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {pickerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPickerOpen(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      role="dialog"
                      aria-label="Seleziona mese e anno"
                      className="absolute left-1/2 top-[calc(100%+8px)] z-40 w-[276px] -translate-x-1/2 rounded-2xl border border-brand-400/35 bg-[var(--bg-modal-solid)] p-3.5 shadow-2xl"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setPickerYear((y) => y - 1)}
                          aria-label="Anno precedente"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80 text-slate-300 transition hover:border-brand-400/50 hover:text-white"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <strong className="font-display text-base font-bold tabular-nums text-white">
                          {pickerYear}
                        </strong>
                        <button
                          type="button"
                          onClick={() => setPickerYear((y) => y + 1)}
                          aria-label="Anno successivo"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80 text-slate-300 transition hover:border-brand-400/50 hover:text-white"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {monthNames.map((name, i) => {
                          const active = pickerYear === year && i === month;
                          return (
                            <button
                              key={name}
                              type="button"
                              onClick={() => {
                                onChangeMonth({ year: pickerYear, month: i });
                                setPickerOpen(false);
                              }}
                              className={`h-9 rounded-xl border text-xs font-semibold transition ${
                                active
                                  ? 'border-brand-300 bg-gradient-to-r from-brand-300 to-accent-400 font-bold text-slate-950 shadow-glow'
                                  : 'border-slate-800/80 bg-slate-900/70 text-slate-300 hover:border-brand-400/40 hover:text-white'
                              }`}
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => handleShift(1)}
              aria-label="Mese successivo"
              title="Mese successivo"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/70 text-slate-300 transition hover:border-brand-400/50 hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">Totale mese</span>
              <span
                className={`font-mono text-xs font-extrabold tabular-nums ${
                  monthTotal > 0
                    ? 'text-emerald-400'
                    : monthTotal < 0
                    ? 'text-rose-400'
                    : 'text-slate-200'
                }`}
              >
                {formatSignedEuro(monthTotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleGoToday}
              className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-brand-400/50 hover:text-brand-200"
            >
              Oggi
            </button>
          </div>
        </header>

        {/* Giorni della settimana */}
        <div className="grid grid-cols-7 gap-1" aria-hidden="true">
          {weekdays.map((wd) => (
            <span
              key={wd}
              className="text-center text-[10px] font-bold uppercase tracking-widest text-slate-500"
            >
              {wd}
            </span>
          ))}
        </div>

        {/* Griglia 42 giorni */}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const isToday = cell.iso === today;
            const isSelected = cell.iso === selectedDate;
            const isGain = cell.total > 0;
            const isLoss = cell.total < 0;
            const hasOnlyPending = cell.settledCount === 0 && cell.pendingCount > 0;

            const heatmapStyle: React.CSSProperties | undefined = isGain
              ? {
                  background: `linear-gradient(rgba(16, 185, 129, ${cell.intensity.toFixed(
                    3
                  )}), rgba(16, 185, 129, ${cell.intensity.toFixed(3)})), rgb(var(--ui-900) / 0.72)`,
                }
              : isLoss
              ? {
                  background: `linear-gradient(rgba(244, 63, 94, ${cell.intensity.toFixed(
                    3
                  )}), rgba(244, 63, 94, ${cell.intensity.toFixed(3)})), rgb(var(--ui-900) / 0.72)`,
                }
              : hasOnlyPending
              ? {
                  background:
                    'linear-gradient(rgba(245, 158, 11, 0.14), rgba(245, 158, 11, 0.14)), rgb(var(--ui-900) / 0.72)',
                }
              : undefined;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => handleSelectCell(cell)}
                style={heatmapStyle}
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={describeCell(cell)}
                data-testid={`tracker-day-${cell.iso}`}
                className={`group relative flex min-h-[46px] flex-col items-start justify-between rounded-lg border p-1 text-left transition duration-150 hover:-translate-y-[1px] ${
                  isSelected
                    ? 'border-brand-400 ring-2 ring-brand-400/30 shadow-glow'
                    : isGain
                    ? 'border-emerald-500/35 hover:border-emerald-400/65'
                    : isLoss
                    ? 'border-rose-500/35 hover:border-rose-400/65'
                    : hasOnlyPending
                    ? 'border-amber-400/40 hover:border-amber-400/65'
                    : 'border-slate-800/85 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900/60'
                } ${!cell.inMonth ? 'opacity-45 hover:opacity-80' : ''}`}
              >
                <div className="flex w-full items-start justify-between gap-1">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] tabular-nums ${
                      isToday
                        ? 'bg-gradient-to-br from-brand-300 to-accent-400 font-extrabold text-slate-950 shadow-glow'
                        : isSelected
                        ? 'font-bold text-brand-200'
                        : 'font-semibold text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    {cell.day}
                  </span>

                  {cell.totalCount > 0 && (
                    <span
                      title={
                        cell.pendingCount > 0
                          ? `${cell.settledCount} conclusi · ${cell.pendingCount} in corso`
                          : `${cell.totalCount} ${
                              cell.totalCount === 1 ? 'movimento' : 'movimenti'
                            }`
                      }
                      className={`inline-flex h-[15px] min-w-[15px] items-center justify-center gap-0.5 rounded-full border px-1 font-mono text-[9px] font-bold tabular-nums ${
                        cell.pendingCount > 0
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700/80 bg-slate-950/70 text-slate-300'
                      }`}
                    >
                      {cell.pendingCount > 0 && <Clock className="h-2 w-2" />}
                      {cell.totalCount}
                    </span>
                  )}
                </div>

                {cell.settledCount > 0 ? (
                  <span
                    className={`mt-auto w-full truncate font-mono text-[11px] font-extrabold tracking-tight tabular-nums ${
                      isGain
                        ? 'text-emerald-200'
                        : isLoss
                        ? 'text-rose-200'
                        : 'text-slate-300'
                    }`}
                  >
                    {formatSignedEuro(cell.total, false)}
                  </span>
                ) : cell.pendingCount > 0 ? (
                  <span className="mt-auto w-full truncate font-mono text-[10px] font-bold tracking-tight tabular-nums text-amber-300/90">
                    {formatSignedEuro(cell.pendingExpected, false)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Legenda */}
        <footer
          aria-hidden="true"
          className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-slate-800/80 pt-2 text-[10px] text-slate-400"
        >
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-[3px] bg-emerald-400" />
            Guadagno
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-[3px] bg-rose-400" />
            Perdita
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-[3px] bg-amber-400" />
            In Corso
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-full bg-brand-300" />
            Oggi
          </span>
          <span className="ml-auto text-[10px] text-slate-500">
            Colore più intenso = importo più alto nel mese
          </span>
        </footer>
      </section>
    );
  }
);
