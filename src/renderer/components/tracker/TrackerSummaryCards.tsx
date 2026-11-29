import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  Clock,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  formatSignedEuro,
  getMonthlySeries,
  getMonthStats,
  getMonthTotal,
  getYearTotal,
  parseIsoDate,
  pluralIt,
  round2,
  shiftMonth,
  type MonthRef,
  type TrackerAggregates,
} from '../../../shared/profitTracker';
import { AnimatedNumber } from '../AnimatedNumber';
import { SpotlightCard } from '../MotionPrimitives';

interface TrackerSummaryCardsProps {
  aggregates: TrackerAggregates;
  year: number;
  month: number; // 0-based
  onSelectMonth: (ref: MonthRef) => void;
}

const MONTH_FULL_FMT = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
const MONTH_SHORT_YEAR_FMT = new Intl.DateTimeFormat('it-IT', { month: 'short', year: 'numeric' });
const MONTH_ONLY_FMT = new Intl.DateTimeFormat('it-IT', { month: 'long' });
const MONTH_SHORT_FMT = new Intl.DateTimeFormat('it-IT', { month: 'short' });
const FIRST_DATE_FMT = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

export const TrackerSummaryCards: React.FC<TrackerSummaryCardsProps> = React.memo(
  ({ aggregates, year, month, onSelectMonth }) => {
    const monthLabel = useMemo(
      () => capitalize(MONTH_FULL_FMT.format(new Date(year, month, 1))),
      [year, month]
    );

    const prevMonth = useMemo(() => shiftMonth(year, month, -1), [year, month]);
    const prevMonthLabel = useMemo(
      () => capitalize(MONTH_SHORT_YEAR_FMT.format(new Date(prevMonth.year, prevMonth.month, 1))),
      [prevMonth.year, prevMonth.month]
    );

    const monthTotal = useMemo(
      () => getMonthTotal(aggregates, year, month),
      [aggregates, year, month]
    );
    const monthDelta = useMemo(
      () => round2(monthTotal - getMonthTotal(aggregates, prevMonth.year, prevMonth.month)),
      [aggregates, monthTotal, prevMonth.year, prevMonth.month]
    );
    const monthStats = useMemo(
      () => getMonthStats(aggregates, year, month),
      [aggregates, year, month]
    );

    const yearTotal = useMemo(() => getYearTotal(aggregates, year), [aggregates, year]);
    const yearDelta = useMemo(
      () => round2(yearTotal - getYearTotal(aggregates, year - 1)),
      [aggregates, yearTotal, year]
    );

    const series = useMemo(() => getMonthlySeries(aggregates, year), [aggregates, year]);
    const activeMonths = useMemo(() => series.filter((v) => v !== 0).length, [series]);
    const yearAverage = useMemo(
      () => (activeMonths > 0 ? round2(yearTotal / activeMonths) : 0),
      [yearTotal, activeMonths]
    );

    const bars = useMemo(() => {
      const maxAbs = Math.max(0, ...series.map((v) => Math.abs(v)));
      return series.map((value, index) => {
        const dt = new Date(year, index, 1);
        return {
          index,
          value,
          label: capitalize(MONTH_ONLY_FMT.format(dt)),
          short: capitalize(MONTH_SHORT_FMT.format(dt).replace(/\.$/, '')),
          height:
            maxAbs > 0 && value !== 0
              ? Math.max(10, Math.round((Math.abs(value) / maxAbs) * 100))
              : 0,
        };
      });
    }, [series, year]);

    const firstDateLabel = useMemo(() => {
      if (!aggregates.firstDate) return null;
      return FIRST_DATE_FMT.format(parseIsoDate(aggregates.firstDate));
    }, [aggregates.firstDate]);

    const bestMonthLabel = useMemo(() => {
      if (!aggregates.bestMonth) return null;
      return capitalize(
        MONTH_FULL_FMT.format(new Date(aggregates.bestMonth.year, aggregates.bestMonth.month, 1))
      );
    }, [aggregates.bestMonth]);

    const valueTone = (val: number) =>
      val > 0 ? 'text-emerald-400' : val < 0 ? 'text-rose-400' : 'text-white';

    return (
      <section
        aria-label="Riepilogo guadagni"
        className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.95fr)_minmax(0,1fr)]"
      >
        {/* 1. Guadagno mensile */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SpotlightCard className="relative h-full rounded-2xl p-4">
            <div className="aurora-bar absolute inset-x-0 top-0 h-[2px] opacity-85" />
            <div className="flex h-full flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Guadagno mensile
                  </p>
                  <h2 className="mt-0.5 font-display text-sm font-bold text-white">{monthLabel}</h2>
                </div>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-brand-400/30 bg-brand-400/10 text-brand-300">
                  <CalendarRange className="h-4 w-4" />
                </div>
              </div>

              <AnimatedNumber
                value={monthTotal}
                flashOnChange
                formatter={(v) => formatSignedEuro(v)}
                className={`block font-display text-2xl font-extrabold tracking-tight tabular-nums ${valueTone(
                  monthTotal
                )}`}
              />

              <div className="mt-auto flex flex-col gap-1 pt-1 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                    monthDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {monthDelta >= 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {formatSignedEuro(monthDelta)}{' '}
                  <span className="font-sans font-normal text-slate-400">vs {prevMonthLabel}</span>
                </span>
                <span className="text-slate-400">
                  {pluralIt(monthStats.settledCount, 'movimento', 'movimenti')} ·{' '}
                  {pluralIt(monthStats.activeDays, 'giorno attivo', 'giorni attivi')}
                  {monthStats.pendingCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-300">
                      · {monthStats.pendingCount} in corso
                    </span>
                  )}
                </span>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>

        {/* 2. Guadagno annuale + grafico 12 mesi interattivo */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 }}
          className="md:col-span-2 md:order-3 xl:order-2 xl:col-span-1"
        >
          <SpotlightCard className="relative h-full rounded-2xl p-4">
            <div className="aurora-bar absolute inset-x-0 top-0 h-[2px] opacity-90" />
            <div className="grid h-full grid-cols-1 gap-4 sm:grid-cols-[minmax(190px,1fr)_minmax(0,1.55fr)]">
              <div className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Guadagno annuale
                    </p>
                    <h2 className="mt-0.5 font-display text-sm font-bold tabular-nums text-white">
                      {year}
                    </h2>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-accent-400/30 bg-accent-500/15 text-accent-300 sm:hidden">
                    <Sparkles className="h-4 w-4" />
                  </div>
                </div>

                <AnimatedNumber
                  value={yearTotal}
                  flashOnChange
                  formatter={(v) => formatSignedEuro(v)}
                  className={`block font-display text-2xl font-extrabold tracking-tight tabular-nums ${valueTone(
                    yearTotal
                  )}`}
                />

                <div className="mt-auto flex flex-col gap-1 pt-1 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                      yearDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {yearDelta >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {formatSignedEuro(yearDelta)}{' '}
                    <span className="font-sans font-normal text-slate-400">vs {year - 1}</span>
                  </span>
                  <span className="text-slate-400">
                    Media mensile{' '}
                    <strong className="font-mono font-semibold text-slate-200 tabular-nums">
                      {formatSignedEuro(yearAverage)}
                    </strong>{' '}
                    · {pluralIt(activeMonths, 'mese attivo', 'mesi attivi')}
                  </span>
                </div>
              </div>

              {/* Barre interattive 12 mesi */}
              <div className="flex flex-col justify-end">
                <div
                  role="group"
                  aria-label={`Andamento mensile ${year}`}
                  className="grid h-full min-h-[108px] grid-cols-12 items-end gap-1.5"
                >
                  {bars.map((bar) => {
                    const isActive = bar.index === month;
                    const isLoss = bar.value < 0;
                    const isEmpty = bar.value === 0;
                    return (
                      <button
                        key={bar.index}
                        type="button"
                        onClick={() => onSelectMonth({ year, month: bar.index })}
                        title={`${bar.label} ${year}: ${formatSignedEuro(bar.value)}`}
                        aria-label={`Vai a ${bar.label} ${year}, ${formatSignedEuro(bar.value)}`}
                        data-testid={`tracker-year-bar-${bar.index}`}
                        className="group flex h-full flex-col items-center gap-1.5 focus:outline-none"
                      >
                        <span
                          className={`flex w-full flex-1 items-end overflow-hidden rounded-md border transition ${
                            isActive
                              ? 'border-brand-400/80 bg-slate-900/90 shadow-glow'
                              : 'border-slate-800/80 bg-slate-950/70 group-hover:border-slate-600'
                          }`}
                        >
                          <span
                            style={{ height: `${bar.height}%` }}
                            className={`block w-full rounded-t-[4px] transition-all duration-300 ${
                              isEmpty
                                ? 'bg-transparent'
                                : isLoss
                                ? isActive
                                  ? 'bg-gradient-to-t from-rose-600 to-rose-400 opacity-100'
                                  : 'bg-gradient-to-t from-rose-600/80 to-rose-400/90 opacity-60 group-hover:opacity-90'
                                : isActive
                                ? 'bg-gradient-to-t from-emerald-600 to-emerald-400 opacity-100'
                                : 'bg-gradient-to-t from-emerald-600/80 to-emerald-400/90 opacity-60 group-hover:opacity-90'
                            }`}
                          />
                        </span>
                        <span
                          className={`text-[10px] leading-none transition ${
                            isActive
                              ? 'font-bold text-brand-200'
                              : 'font-medium text-slate-500 group-hover:text-slate-300'
                          }`}
                        >
                          {bar.short}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>

        {/* 3. Totale complessivo */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="md:order-2 xl:order-3"
        >
          <SpotlightCard className="relative h-full rounded-2xl p-4">
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-slate-700 via-slate-400/70 to-slate-700" />
            <div className="flex h-full flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Totale complessivo
                  </p>
                  <h2 className="mt-0.5 font-display text-sm font-bold text-white">
                    Dall&apos;inizio
                  </h2>
                </div>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-300">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>

              <AnimatedNumber
                value={aggregates.overallTotal}
                flashOnChange
                formatter={(v) => formatSignedEuro(v)}
                className={`block font-display text-2xl font-extrabold tracking-tight tabular-nums ${valueTone(
                  aggregates.overallTotal
                )}`}
              />

              <div className="mt-auto flex flex-col gap-1 pt-1 text-[11px] text-slate-400">
                {firstDateLabel ? (
                  <span>
                    {pluralIt(aggregates.settledCount, 'movimento', 'movimenti')} dal{' '}
                    <span className="text-slate-200">{firstDateLabel}</span>
                  </span>
                ) : (
                  <span>
                    Nessun movimento concluso: usa &quot;Nuovo movimento&quot; o salva dal
                    Calcolatore.
                  </span>
                )}

                {aggregates.bestMonth && bestMonthLabel && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectMonth({
                        year: aggregates.bestMonth!.year,
                        month: aggregates.bestMonth!.month,
                      })
                    }
                    className="inline-flex items-center gap-1 text-left transition hover:text-brand-200"
                    title="Vai al mese migliore nel calendario"
                  >
                    <Trophy className="h-3 w-3 shrink-0 text-amber-400" />
                    <span className="truncate">
                      Mese migliore:{' '}
                      <strong className="font-semibold text-slate-200">{bestMonthLabel}</strong> (
                      <span className="font-mono text-emerald-400">
                        {formatSignedEuro(aggregates.bestMonth.value)}
                      </span>
                      )
                    </span>
                  </button>
                )}

                {aggregates.pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>
                      In corso: {aggregates.pendingCount} (Atteso{' '}
                      <strong className="font-mono">
                        {formatSignedEuro(aggregates.pendingExpectedTotal)}
                      </strong>
                      )
                    </span>
                  </span>
                )}
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      </section>
    );
  }
);
