import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { betModeLabelIt } from '../../../shared/ratingWatch';
import {
  formatSignedEuro,
  getEntryDate,
  getEntryEffectiveAmount,
  isManualEntry,
  isPendingBet,
  parseIsoDate,
  resolveBookmakerSourceId,
  round2,
  type TrackerAggregates,
} from '../../../shared/profitTracker';
import {
  SOURCE_CATALOG,
  THEME_CATALOG,
  type ThemeId,
  type TrackedBet,
  type TrackedBetStatus,
} from '../../../shared/types';
import { formatEuro, formatOdds, formatPct } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { BookmakerIcon } from '../BookmakerIcon';
import { CustomSelect } from '../CustomSelect';
import { SpotlightCard } from '../MotionPrimitives';
import { SlidingPillTrack } from '../SlidingPillTrack';

type LedgerFilter = 'all' | 'manual' | 'bet' | 'pending' | 'settled';

interface TrackerLedgerAnalyticsProps {
  aggregates: TrackerAggregates;
  theme: ThemeId;
  initialFilter?: LedgerFilter;
  onJumpToDate: (iso: string) => void;
  onEdit: (entry: TrackedBet) => void;
  onUpdateStatus: (id: string, status: TrackedBetStatus, realizedProfit: number) => void;
  onDelete: (entry: TrackedBet) => Promise<void>;
}

const SHORT_DATE_FMT = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: '2-digit',
});

export const TrackerLedgerAnalytics: React.FC<TrackerLedgerAnalyticsProps> = React.memo(
  ({
    aggregates,
    theme,
    initialFilter = 'all',
    onJumpToDate,
    onEdit,
    onUpdateStatus,
    onDelete,
  }) => {
    const themeMeta = THEME_CATALOG.find((t) => t.id === theme) ?? THEME_CATALOG[0];
    const [filter, setFilter] = useState<LedgerFilter>(initialFilter);
    const [search, setSearch] = useState('');
    const [confirmingId, setConfirmingId] = useState<string | null>(null);

    const counts = useMemo(() => {
      let manualCount = 0;
      let betCount = 0;
      let totalStake = 0;
      let ratingSum = 0;
      let ratedCount = 0;

      for (const b of aggregates.sortedBets) {
        if (isManualEntry(b)) {
          manualCount++;
        } else {
          betCount++;
          totalStake += b.stake;
          if (b.rating > 0) {
            ratingSum += b.rating;
            ratedCount++;
          }
        }
      }

      return {
        manualCount,
        betCount,
        totalStake: round2(totalStake),
        avgRating: ratedCount > 0 ? ratingSum / ratedCount : 0,
      };
    }, [aggregates.sortedBets]);

    const filteredBets = useMemo(() => {
      const q = search.trim().toLowerCase();
      return aggregates.sortedBets.filter((b) => {
        if (filter === 'manual' && !isManualEntry(b)) return false;
        if (filter === 'bet' && isManualEntry(b)) return false;
        if (filter === 'pending' && !isPendingBet(b)) return false;
        if (filter === 'settled' && isPendingBet(b)) return false;
        if (q) {
          const hay = `${getEntryDate(b)} ${b.eventName} ${b.selectionLabel} ${b.bookmakerName} ${
            b.exchangeName
          } ${b.league} ${b.notes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }, [aggregates.sortedBets, filter, search]);

    const equityCurve = useMemo(() => {
      const chrono = [...aggregates.settledBets].reverse();
      let cum = 0;
      return chrono.map((b, i) => {
        cum = round2(cum + b.realizedProfit);
        const iso = getEntryDate(b);
        return {
          idx: SHORT_DATE_FMT.format(parseIsoDate(iso)),
          step: `#${i + 1}`,
          label: isManualEntry(b)
            ? [b.bookmakerName, b.notes].filter(Boolean).join(' · ') || 'Movimento'
            : b.eventName,
          profitto: cum,
        };
      });
    }, [aggregates.settledBets]);

    const byBookmaker = useMemo(() => {
      const map = new Map<string, number>();
      for (const b of aggregates.settledBets) {
        const rawName = b.bookmakerName.trim();
        let key = rawName || 'Generico / Altri';
        if (rawName) {
          const sourceId = resolveBookmakerSourceId(rawName);
          const catalogEntry = sourceId
            ? SOURCE_CATALOG.find((s) => s.id === sourceId)
            : undefined;
          if (catalogEntry) {
            key = catalogEntry.shortName || catalogEntry.name;
          }
        }
        map.set(key, round2((map.get(key) ?? 0) + b.realizedProfit));
      }
      return Array.from(map.entries())
        .map(([name, profitto]) => ({ name, profitto }))
        .sort((a, b) => Math.abs(b.profitto) - Math.abs(a.profitto))
        .slice(0, 10);
    }, [aggregates.settledBets]);

    return (
      <div className="flex flex-col gap-4" data-testid="tracker-ledger-analytics">
        {/* Mini KPI operativi complementari */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SpotlightCard className="rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>In Corso (Atteso)</span>
              <Clock className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <AnimatedNumber
              value={aggregates.pendingExpectedTotal}
              flashOnChange
              formatter={(v) => formatSignedEuro(v)}
              className="mt-1 block font-display text-xl font-extrabold tabular-nums text-amber-300"
            />
            <div className="mt-0.5 text-[10px] text-slate-500">
              {aggregates.pendingCount} operazioni aperte
            </div>
          </SpotlightCard>

          <SpotlightCard className="rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Rating Medio Giocate</span>
              <TrendingUp className="h-3.5 w-3.5 text-accent-400" />
            </div>
            <AnimatedNumber
              value={counts.avgRating}
              flashOnChange
              formatter={(v) => (v > 0 ? formatPct(v) : '--')}
              className="mt-1 block font-display text-xl font-extrabold tabular-nums text-white"
            />
            <div className="mt-0.5 text-[10px] text-slate-500">
              {counts.betCount} da Oddsmatcher / Calc
            </div>
          </SpotlightCard>

          <SpotlightCard className="rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Volume Puntato</span>
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <AnimatedNumber
              value={counts.totalStake}
              flashOnChange
              formatter={(v) => formatEuro(v)}
              className="mt-1 block font-display text-xl font-extrabold tabular-nums text-white"
            />
            <div className="mt-0.5 text-[10px] text-slate-500">
              Stake cumulato su eventi tracciati
            </div>
          </SpotlightCard>

          <SpotlightCard className="rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Archivio Completo</span>
              <BarChart3 className="h-3.5 w-3.5 text-brand-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-xl font-extrabold tabular-nums text-white">
                {aggregates.totalCount}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {aggregates.settledCount} conclusi
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              {counts.manualCount} manuali · {counts.betCount} eventi
            </div>
          </SpotlightCard>
        </div>

        {/* Grafici Recharts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-4 lg:col-span-7">
            <h3 className="mb-3 font-display text-sm font-bold text-white">
              Curva Profitto Cumulativo (€)
            </h3>
            <div className="h-52 w-full">
              {equityCurve.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Registra un movimento concluso o salva una giocata per vedere la curva profitti.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equityCurve}>
                    <defs>
                      <linearGradient id="trackerProfitGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={themeMeta.primaryHex} stopOpacity={0.45} />
                        <stop offset="95%" stopColor={themeMeta.primaryHex} stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="idx" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <ReferenceLine y={0} stroke="rgba(148,163,184,0.35)" strokeDasharray="4 4" />
                    <Tooltip
                      formatter={(val: number) => [formatSignedEuro(val), 'Cumulativo']}
                      labelFormatter={(label, payload) => {
                        const row = payload?.[0]?.payload as { label?: string } | undefined;
                        return row?.label ? `${label} — ${row.label}` : String(label);
                      }}
                      contentStyle={{
                        backgroundColor: themeMeta.bgHex,
                        border: `1px solid ${themeMeta.primaryHex}66`,
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="profitto"
                      stroke={themeMeta.primaryHex}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#trackerProfitGrad)"
                      animationDuration={450}
                      animationEasing="ease-out"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 lg:col-span-5">
            <h3 className="mb-3 font-display text-sm font-bold text-white">
              Profitto per Bookmaker / Categoria (€)
            </h3>
            <div className="h-52 w-full">
              {byBookmaker.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Nessun movimento concluso ancora registrato.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byBookmaker}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <ReferenceLine y={0} stroke="rgba(148,163,184,0.35)" />
                    <Tooltip
                      formatter={(val: number) => [formatSignedEuro(val), 'Netto']}
                      contentStyle={{
                        backgroundColor: themeMeta.bgHex,
                        border: `1px solid ${themeMeta.secondaryHex}66`,
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="profitto" radius={[6, 6, 0, 0]} animationDuration={450}>
                      {byBookmaker.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.profitto >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Registro completo unificato */}
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/80 px-4 py-3">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Registro Completo Movimenti &amp; Operazioni
              </h3>
              <span className="text-[11px] text-slate-400">
                Salvataggio atomico su disco con backup automatici giornalieri
              </span>
            </div>

            {aggregates.totalCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <SlidingPillTrack
                  activeKey={filter}
                  measureDep={`${aggregates.totalCount}_${counts.manualCount}_${counts.betCount}_${aggregates.pendingCount}`}
                  pillClassName="rounded-lg bg-slate-800 shadow-inner"
                  className="flex flex-wrap items-center rounded-xl border border-slate-800 bg-slate-950/80 p-0.5"
                >
                  {(
                    [
                      { id: 'all', label: `Tutti (${aggregates.totalCount})` },
                      { id: 'manual', label: `Manuali (${counts.manualCount})` },
                      { id: 'bet', label: `Eventi/Calc (${counts.betCount})` },
                      { id: 'pending', label: `In Corso (${aggregates.pendingCount})` },
                      { id: 'settled', label: `Conclusi (${aggregates.settledCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-pill-key={f.id}
                      onClick={() => setFilter(f.id)}
                      className={`relative z-10 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        filter === f.id ? 'text-brand-200' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </SlidingPillTrack>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cerca evento, book o nota..."
                    className="w-52 rounded-xl border border-slate-800 bg-slate-950/90 py-1 pl-8 pr-7 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Cancella ricerca registro"
                      onClick={() => setSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 transition hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {aggregates.totalCount === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
              <CheckCircle2 className="h-8 w-8 text-slate-600" />
              <div className="text-sm font-semibold text-slate-300">
                Nessun movimento registrato
              </div>
              <p className="text-xs text-slate-500">
                Aggiungi un movimento manuale oppure salva un&apos;operazione dall&apos;Oddsmatcher,
                Multiodds, Dutcher o Calcolatore.
              </p>
            </div>
          ) : filteredBets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
              <Search className="h-7 w-7 text-slate-600" />
              <div className="text-xs font-semibold text-slate-300">
                Nessun movimento corrisponde ai filtri attuali
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/70 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Data</th>
                    <th className="px-4 py-2.5">Origine / Tipo</th>
                    <th className="px-4 py-2.5">Descrizione &amp; Dettagli</th>
                    <th className="px-4 py-2.5">Bookmaker / Quote</th>
                    <th className="px-4 py-2.5 text-right">Puntata / Banca</th>
                    <th className="px-4 py-2.5 text-right">Esito (€)</th>
                    <th className="px-4 py-2.5">Stato</th>
                    <th className="px-4 py-2.5 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredBets.map((b) => {
                    const manual = isManualEntry(b);
                    const pending = isPendingBet(b);
                    const iso = getEntryDate(b);
                    const amount = getEntryEffectiveAmount(b);
                    const bookieSourceId = resolveBookmakerSourceId(b.bookmakerName);

                    return (
                      <tr key={b.id} className="hover:bg-slate-800/30">
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => onJumpToDate(iso)}
                            title="Mostra questo giorno nel Calendario"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2 py-1 font-mono text-[11px] text-slate-300 transition hover:border-brand-400/50 hover:text-brand-200"
                          >
                            <Calendar className="h-3 w-3 text-slate-500" />
                            {iso}
                          </button>
                        </td>

                        <td className="whitespace-nowrap px-4 py-2.5">
                          {manual ? (
                            <span className="rounded bg-brand-400/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-200">
                              Manuale
                            </span>
                          ) : (
                            <div className="flex items-center gap-1">
                              <span className="rounded bg-accent-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-200">
                                {b.type}
                              </span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                                {betModeLabelIt(b.mode)}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="max-w-[260px] px-4 py-2.5">
                          <div className="truncate font-semibold text-white">
                            {manual ? b.notes || b.bookmakerName || (amount < 0 ? 'Perdita' : 'Guadagno') : b.eventName}
                          </div>
                          {!manual && (b.selectionLabel || b.notes) && (
                            <div className="truncate text-[10px] text-brand-300">
                              {b.selectionLabel || b.notes}
                            </div>
                          )}
                        </td>

                        <td className="max-w-[220px] px-4 py-2.5 text-[11px] text-slate-300">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {bookieSourceId && (
                              <BookmakerIcon
                                sourceId={bookieSourceId}
                                size={16}
                                className="shrink-0"
                              />
                            )}
                            <span className="min-w-0 truncate">
                              {manual
                                ? b.bookmakerName || '—'
                                : `${b.bookmakerName}${
                                    b.backOdds > 0 ? ` @${formatOdds(b.backOdds)}` : ''
                                  }${
                                    b.exchangeName
                                      ? ` / ${b.exchangeName}${
                                          b.layOdds > 0 ? ` @${formatOdds(b.layOdds)}` : ''
                                        }`
                                      : ''
                                  }`}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[11px]">
                          {manual || b.stake <= 0 ? (
                            <span className="text-slate-600">—</span>
                          ) : (
                            <>
                              <div className="text-white">{formatEuro(b.stake)}</div>
                              {b.layStake > 0 && (
                                <div className="text-slate-400">Banca: {formatEuro(b.layStake)}</div>
                              )}
                            </>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                          <span
                            className={
                              pending
                                ? 'text-amber-300'
                                : amount > 0
                                ? 'text-emerald-400'
                                : amount < 0
                                ? 'text-rose-400'
                                : 'text-slate-300'
                            }
                          >
                            {formatSignedEuro(amount)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-2.5">
                          {manual ? (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              Registrato
                            </span>
                          ) : (
                            <CustomSelect<TrackedBetStatus>
                              size="sm"
                              className="w-36"
                              minMenuWidth={170}
                              value={b.status}
                              onChange={(val) => {
                                const profit =
                                  b.status === 'pending' && val !== 'pending'
                                    ? b.realizedProfit !== 0
                                      ? b.realizedProfit
                                      : b.expectedProfit
                                    : b.realizedProfit;
                                onUpdateStatus(b.id, val, profit);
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
                                {
                                  value: 'refunded',
                                  label: 'Rimborsata',
                                  dotColor: 'bg-violet-400',
                                },
                              ]}
                            />
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          {confirmingId === b.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void onDelete(b).then(() => setConfirmingId(null));
                                }}
                                className="rounded-lg bg-rose-500 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-400"
                              >
                                Elimina
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmingId(null)}
                                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-slate-300"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEdit(b)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-brand-200"
                                title="Modifica movimento"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmingId(b.id)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                                title="Elimina movimento"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }
);
