import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Copy,
  Flame,
  Radar,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import type { DateRangeValue } from '../../shared/dateRange';
import { calculateDutcher } from '../../shared/math';
import { todayIso } from '../../shared/profitTracker';
import type { PuntaPuntaCandidateRow } from '../../shared/puntaPuntaMatcher';
import { getEnabledBookmakerOptions } from '../../shared/sourceOptions';
import type {
  BetMode,
  DutcherRow,
  MarketType,
  ScrapeSnapshot,
  SourceId,
  SportKey,
  TableDensity,
  TrackedBet,
} from '../../shared/types';
import { formatEuro, formatEventTime, formatOdds, formatPct, sportLabel } from '../utils/format';
import { playCopyTick } from '../utils/sound';
import { AnimatedNumber } from './AnimatedNumber';
import { AutoScrapePausedState } from './AutoScrapePausedState';
import { BookmakerIcon } from './BookmakerIcon';
import { ConnectionAlert } from './ConnectionAlert';
import { CustomSelect } from './CustomSelect';
import { DutcherInsufficientBookmakersNotice } from './DutcherInsufficientBookmakersNotice';
import { NumericInput } from './NumericInput';
import { PuntaPuntaDrawer } from './PuntaPuntaDrawer';
import { PuntaPuntaMatcher } from './PuntaPuntaMatcher';
import { SlidingPillTrack } from './SlidingPillTrack';

interface DutcherViewProps {
  snapshot: ScrapeSnapshot;
  enabledSources?: Partial<Record<SourceId, boolean>>;
  isBrowserOnline: boolean;
  autoScrapeActive?: boolean;
  soundEnabled: boolean;
  defaultStake?: number;
  tableDensity?: TableDensity;
  defaultShowKpis?: boolean;
  onSaveTrackedBet: (bet: Omit<TrackedBet, 'id' | 'createdAt'>) => void;
  onDateRangeFilterChange?: (
    next: DateRangeValue,
    opts?: { pendingEnd?: boolean; force?: boolean }
  ) => void;
  onRetryScrape: () => void;
  onRestartAutoScrape?: () => void;
  onOpenScrapers: () => void;
}

export const DutcherView: React.FC<DutcherViewProps> = ({
  snapshot,
  enabledSources,
  isBrowserOnline,
  autoScrapeActive = true,
  soundEnabled,
  defaultStake = 100,
  tableDensity = 'comfortable',
  defaultShowKpis = true,
  onSaveTrackedBet,
  onDateRangeFilterChange,
  onRetryScrape,
  onRestartAutoScrape,
  onOpenScrapers,
}) => {
  const [subTab, setSubTab] = useState<'auto' | 'matcher'>('auto');
  const [search, setSearch] = useState('');
  const [sport, setSport] = useState<SportKey | 'ALL'>('ALL');
  const [market, setMarket] = useState<MarketType | 'ALL'>('ALL');
  const [onlySurebets, setOnlySurebets] = useState(false);
  const [stake, setStake] = useState(defaultStake);
  const [anchorMode, setAnchorMode] = useState<'total' | 'leg0_normal' | 'leg0_snr'>('total');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // Punta-Punta Oddsmatcher sub-section state
  const [matcherMode, setMatcherMode] = useState<BetMode>('normal');
  const [matcherAnchorMode, setMatcherAnchorMode] = useState<'leg0' | 'total'>('leg0');
  const [matcherRefundAmount, setMatcherRefundAmount] = useState<number>(defaultStake);
  const [matcherRefundRetention, setMatcherRefundRetention] = useState<number>(70);
  const [showMatcherKpis, setShowMatcherKpis] = useState<boolean>(defaultShowKpis);
  const [selectedMatcherRow, setSelectedMatcherRow] = useState<PuntaPuntaCandidateRow | null>(null);

  const filtered = useMemo(() => {
    if (subTab !== 'auto') return [];
    const q = search.trim().toLowerCase();
    return snapshot.dutcherRows.filter((d) => {
      if (sport !== 'ALL' && d.sport !== sport) return false;
      if (market !== 'ALL' && d.marketType !== market) return false;
      if (onlySurebets && !d.isSurebet) return false;
      if (q) {
        const hay = `${d.eventName} ${d.league} ${d.legs.map((l) => l.bookmakerName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subTab, snapshot.dutcherRows, search, sport, market, onlySurebets]);

  const surebetsCount = useMemo(
    () => (subTab === 'auto' ? snapshot.dutcherRows.filter((d) => d.isSurebet).length : 0),
    [subTab, snapshot.dutcherRows]
  );

  const enabledBookmakers = useMemo(
    () =>
      getEnabledBookmakerOptions(
        {
          sources: snapshot.sources,
          rows: snapshot.rows,
          backMarketGroups: snapshot.backMarketGroups,
          dutcherRows: snapshot.dutcherRows,
        },
        enabledSources
      ),
    [
      snapshot.sources,
      snapshot.rows,
      snapshot.backMarketGroups,
      snapshot.dutcherRows,
      enabledSources,
    ]
  );
  const hasInsufficientBookmakers = enabledBookmakers.length < 2;
  const hasActiveFilters =
    sport !== 'ALL' || market !== 'ALL' || onlySurebets || search.trim().length > 0;

  const resetFilters = () => {
    setSport('ALL');
    setMarket('ALL');
    setOnlySurebets(false);
    setSearch('');
  };

  const handleCopy = async (id: string, val: number) => {
    try {
      await navigator.clipboard.writeText(val.toFixed(2));
      setCopiedId(id);
      if (soundEnabled) playCopyTick();
      setTimeout(() => setCopiedId(null), 1300);
    } catch {
      // Ignore
    }
  };

  const handleSave = (row: DutcherRow) => {
    const calc = calculateDutcher({ row, stake, anchorMode });
    onSaveTrackedBet({
      date: todayIso(),
      entryKind: 'bet',
      eventName: row.eventName,
      league: row.league,
      sport: row.sport,
      marketLabel: row.marketLabel,
      selectionLabel: row.legs.map((l) => `${l.selectionLabel} @${l.odds}`).join(' | '),
      type: 'dutcher',
      mode: anchorMode === 'leg0_snr' ? 'snr' : 'normal',
      bookmakerName: row.legs[0].bookmakerName,
      exchangeName: row.legs.slice(1).map((l) => l.bookmakerName).join(' + '),
      stake: calc.totalOutlay,
      backOdds: row.legs[0].odds,
      layOdds: row.legs[1]?.odds ?? 1,
      layStake: calc.stakes[1] ?? 0,
      liability: calc.totalOutlay,
      commission: 0,
      expectedProfit: calc.guaranteedProfit,
      rating: calc.rating,
      status: 'pending',
      realizedProfit: calc.guaranteedProfit,
      notes: `Dutcher ${row.legs.length}-way`,
    });
    setSavedIds((prev) => new Set(prev).add(row.id));
    if (soundEnabled) playCopyTick();
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden">
      {/* Top Header + Subtab Switcher */}
      <div className="glass-panel shrink-0 flex flex-col gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-300 to-accent-400 text-slate-950 shadow-glow">
              <Scale className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-base font-bold text-white">
                {subTab === 'auto'
                  ? 'Dutcher & Surebet Scanner (Bookmaker vs Bookmaker)'
                  : 'Oddsmatcher Punta-Punta (Confronto Manuale Bookmaker)'}
              </h1>
              <p className="text-[11px] text-slate-400">
                {subTab === 'auto'
                  ? 'Copertura a 2 o 3 esiti senza Exchange confrontando in tempo reale le quote migliori tra tutti i bookmaker.'
                  : 'Confronta qualsiasi bookmaker Punta 1 con le coperture migliori usando filtri e modalità dell\'Oddsmatcher.'}
              </p>
            </div>
          </div>

          <SlidingPillTrack
            activeKey={subTab}
            measureDep={snapshot.dutcherRows.length}
            pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400 shadow-glow"
            className="flex shrink-0 items-stretch gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-1"
          >
            <button
              type="button"
              data-pill-key="auto"
              data-testid="dutcher-subtab-auto"
              onClick={() => setSubTab('auto')}
              className={`relative z-10 inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                subTab === 'auto' ? 'text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="h-3.5 w-3.5 shrink-0" />
              Scanner Automatico
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  subTab === 'auto'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {snapshot.dutcherRows.length}
              </span>
            </button>
            <button
              type="button"
              data-pill-key="matcher"
              data-testid="dutcher-subtab-matcher"
              onClick={() => setSubTab('matcher')}
              className={`relative z-10 inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                subTab === 'matcher' ? 'text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Table2 className="h-3.5 w-3.5 shrink-0" />
              Oddsmatcher Punta-Punta
            </button>
          </SlidingPillTrack>
        </div>

        {subTab === 'auto' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
            <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setOnlySurebets((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              onlySurebets
                ? 'surebet-badge text-brand-100'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Surebet ({surebetsCount})
          </button>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs">
            <span className="text-slate-400">
              {anchorMode === 'total' ? 'Budget Totale €' : 'Puntata Esito 1 €'}
            </span>
            <NumericInput
              min={1}
              value={stake}
              onChange={setStake}
              placeholder="100"
              className="w-16 bg-transparent font-mono font-bold text-brand-200 focus:outline-none"
            />
          </div>

          <CustomSelect<'total' | 'leg0_normal' | 'leg0_snr'>
            data-testid="dutcher-anchor-select"
            className="w-52"
            value={anchorMode}
            minMenuWidth={210}
            onChange={setAnchorMode}
            triggerClassName="rounded-xl"
            options={[
              { value: 'total', label: 'Distribuisci Budget Totale' },
              { value: 'leg0_normal', label: 'Puntata Fissa su Esito 1' },
              { value: 'leg0_snr', label: 'Freebet SNR su Esito 1' },
            ]}
          />
            </div>
          </div>
        )}
      </div>

      {subTab === 'auto' ? (
        <>
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SlidingPillTrack
            activeKey={sport}
            pillClassName="rounded-lg bg-slate-800 shadow-inner"
            className="flex rounded-xl border border-slate-800 bg-slate-950/70 p-0.5"
          >
            {(
              [
                { id: 'ALL', label: 'Tutti' },
                { id: 'football', label: 'Calcio' },
                { id: 'tennis', label: 'Tennis' },
                { id: 'basketball', label: 'Basket' },
              ] as Array<{ id: SportKey | 'ALL'; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                data-pill-key={s.id}
                onClick={() => setSport(s.id)}
                className={`relative z-10 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  sport === s.id ? 'text-brand-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </SlidingPillTrack>

          <CustomSelect<MarketType | 'ALL'>
            data-testid="dutcher-market-select"
            className="w-48"
            value={market}
            minMenuWidth={210}
            onChange={setMarket}
            triggerClassName="rounded-xl"
            options={[
              { value: 'ALL', label: 'Tutti i mercati' },
              { value: '1X2', label: 'Esito Finale 1X2 (3-way)' },
              { value: 'OVER_UNDER_25', label: 'Under/Over 2.5 (2-way)' },
              { value: 'BTTS', label: 'Goal/NoGoal (2-way)' },
              { value: 'H2H', label: 'Testa a Testa (2-way)' },
            ]}
          />
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca evento o bookmaker..."
            className="w-60 rounded-xl border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-7 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              aria-label="Cancella ricerca"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 transition hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Dutcher Cards */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {snapshot.dutcherRows.length === 0 &&
        !snapshot.stats.isRunning &&
        (!isBrowserOnline || snapshot.connection.health === 'offline') ? (
          <div className="glass-panel h-full rounded-2xl">
            <ConnectionAlert
              snapshot={snapshot}
              isBrowserOnline={isBrowserOnline}
              variant="empty"
              onRetry={onRetryScrape}
              onOpenScrapers={onOpenScrapers}
            />
          </div>
        ) : snapshot.dutcherRows.length === 0 && hasInsufficientBookmakers ? (
          <div className="glass-panel h-full rounded-2xl">
            <DutcherInsufficientBookmakersNotice
              enabledBookmakers={enabledBookmakers}
              onOpenScrapers={onOpenScrapers}
            />
          </div>
        ) : snapshot.dutcherRows.length === 0 &&
          !snapshot.stats.isRunning &&
          snapshot.connection.failedSourcesCount > 0 ? (
          <div className="glass-panel h-full rounded-2xl">
            <ConnectionAlert
              snapshot={snapshot}
              isBrowserOnline={isBrowserOnline}
              variant="empty"
              onRetry={onRetryScrape}
              onOpenScrapers={onOpenScrapers}
            />
          </div>
        ) : snapshot.dutcherRows.length === 0 && !autoScrapeActive && !snapshot.stats.isRunning ? (
          <div className="glass-panel h-full rounded-2xl">
            <AutoScrapePausedState
              description="Riavvia l'aggiornamento automatico o esegui una scansione manuale per calcolare gli abbinamenti Dutcher."
              onRetryScrape={onRetryScrape}
              onRestartAutoScrape={onRestartAutoScrape}
            />
          </div>
        ) : snapshot.dutcherRows.length === 0 && snapshot.stats.isRunning ? (
          <div
            role="status"
            data-testid="dutcher-loading-state"
            className="glass-panel flex h-full min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-400/40 bg-brand-500/15 text-brand-300">
              <Radar aria-hidden="true" className="h-6 w-6 animate-spin" />
            </div>
            <h2 className="font-display text-sm font-bold text-white">
              Scansione quote bookmaker in corso...
            </h2>
            <p className="max-w-md text-xs text-slate-400">
              Sto confrontando le quote dei {enabledBookmakers.length} bookmaker attivi per individuare
              abbinamenti Dutcher e surebet.
            </p>
          </div>
        ) : snapshot.dutcherRows.length === 0 ? (
          <div
            role="status"
            data-testid="dutcher-no-matches-state"
            className="glass-panel flex h-full min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center"
          >
            <Scale aria-hidden="true" className="h-10 w-10 text-slate-600" />
            <h2 className="font-display text-sm font-bold text-slate-200">
              Nessun abbinamento Dutcher trovato al momento
            </h2>
            <p className="max-w-md text-xs text-slate-400">
              Nessun evento in comune tra i bookmaker attivi ha ancora generato una copertura completa.
              Avvia una nuova scansione oppure attiva altri bookmaker in Motore Scraping.
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onRetryScrape}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-brand-400/40 bg-brand-500/15 px-3.5 py-1.5 text-xs font-bold text-brand-200 transition hover:bg-brand-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                Scansiona Ora
              </button>
              <button
                type="button"
                onClick={onOpenScrapers}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/85 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-brand-400/50 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
              >
                <Radar aria-hidden="true" className="h-3.5 w-3.5 text-brand-300" />
                Gestisci Fonti
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div
            role="status"
            data-testid="dutcher-filtered-empty-state"
            className="glass-panel flex h-full min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center"
          >
            <Scale aria-hidden="true" className="h-9 w-9 text-slate-600" />
            <h2 className="font-display text-sm font-bold text-slate-200">
              Nessun abbinamento con i filtri selezionati
            </h2>
            <p className="max-w-md text-xs text-slate-400">
              {onlySurebets
                ? 'Non sono presenti Surebet (rating ≥ 100%) con i filtri attuali. Disattiva il filtro Surebet o amplia la ricerca.'
                : 'Prova a cambiare sport, mercato o testo di ricerca per visualizzare gli abbinamenti disponibili.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-brand-400/40 bg-brand-500/15 px-3.5 py-1.5 text-xs font-bold text-brand-200 transition hover:bg-brand-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                Ripristina filtri
              </button>
            )}
          </div>
        ) : filtered.slice(0, 60).map((row, idx) => {
          const calc = calculateDutcher({ row, stake, anchorMode });
          const isExpanded = expandedId === row.id || (expandedId === null && idx === 0);
          const tm = formatEventTime(row.startTime);
          const isSaved = savedIds.has(row.id);

          return (
            <motion.div
              key={row.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.02, 0.2) }}
              className={`glass-card overflow-hidden rounded-2xl border transition ${
                row.isSurebet
                  ? 'border-brand-400/45 shadow-[0_0_24px_-10px_rgb(var(--brand-400)/0.35)]'
                  : 'border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div
                onClick={() => setExpandedId(isExpanded ? '__none__' : row.id)}
                className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`flex h-11 min-w-[74px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 font-mono ${
                      row.isSurebet
                        ? 'surebet-badge text-brand-100'
                        : row.rating >= 97
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-900 text-amber-300'
                    }`}
                  >
                    <span className="text-sm font-extrabold">{formatPct(calc.rating)}</span>
                    <span className="text-[9px] uppercase opacity-75">
                      {row.isSurebet ? 'SUREBET' : `${row.legs.length}-WAY`}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{row.eventName}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                        {sportLabel(row.sport)}
                      </span>
                      <span className="text-[11px] text-slate-400">{row.league}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono text-brand-300">
                        {tm.date} {tm.time}
                      </span>
                      <span className="text-slate-600">•</span>
                      <span className="text-slate-300">{row.marketLabel}</span>
                      <span className="text-slate-600">•</span>
                      {row.legs.map((l) => (
                        <span
                          key={l.selectionKey}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px]"
                        >
                          <BookmakerIcon sourceId={l.bookmakerId} size={18} />
                          <span className="text-slate-300">{l.selectionLabel}:</span>{' '}
                          <strong className="text-brand-200">@{formatOdds(l.odds)}</strong>{' '}
                          <span style={{ color: l.bookmakerColor }}>({l.bookmakerName})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-slate-500">Profitto Garantito</div>
                    <AnimatedNumber
                      value={calc.guaranteedProfit}
                      formatter={(v) => formatEuro(v, true)}
                      className={`font-mono text-sm font-extrabold ${
                        calc.guaranteedProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    />
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 transition group-hover:border-slate-700">
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-brand-300' : ''
                      }`}
                    />
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden border-t border-slate-800/80 bg-black/35 p-4"
                  >
                    {/* Visual Stake & Implied Probability Split Bar */}
                    <div className="mb-3 rounded-xl border border-slate-800/80 bg-slate-950/75 p-2.5">
                      <div className="mb-1.5 flex items-center justify-between text-[10px]">
                        <span className="font-semibold uppercase tracking-wider text-slate-400">
                          Ripartizione Budget &amp; Probabilità Implicita
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            row.impliedProbSum <= 1 ? 'text-emerald-300' : 'text-brand-300'
                          }`}
                        >
                          Lavagna {(row.impliedProbSum * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-900 gap-0.5">
                        {row.legs.map((leg, idxLeg) => {
                          const share =
                            calc.totalOutlay > 0
                              ? Math.max(8, (calc.stakes[idxLeg] / calc.totalOutlay) * 100)
                              : 100 / row.legs.length;
                          return (
                            <div
                              key={`split-${leg.selectionKey}`}
                              style={{
                                width: `${share}%`,
                                backgroundColor: leg.bookmakerColor,
                                transition: 'width 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                              title={`${leg.selectionLabel} (${leg.bookmakerName}): ${formatEuro(calc.stakes[idxLeg])}`}
                              className="h-full first:rounded-l-full last:rounded-r-full opacity-85"
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {row.legs.map((leg, i) => {
                        const cid = `${row.id}_${i}`;
                        return (
                          <div
                            key={leg.selectionKey}
                            className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                                style={{
                                  backgroundColor: `${leg.bookmakerColor}28`,
                                  border: `1px solid ${leg.bookmakerColor}66`,
                                }}
                              >
                                <BookmakerIcon sourceId={leg.bookmakerId} size={22} className="rounded-[5px]" />
                                {leg.bookmakerName}
                              </span>
                              <span className="font-mono text-sm font-extrabold text-brand-300">
                                @{formatOdds(leg.odds)}
                              </span>
                            </div>

                            <div className="mt-2 text-xs font-semibold text-white">
                              {leg.selectionLabel}
                            </div>

                            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-slate-950/80 px-2.5 py-2">
                              <div>
                                <div className="text-[10px] text-slate-500">
                                  {anchorMode === 'leg0_snr' && i === 0
                                    ? 'Freebet SNR'
                                    : 'Puntata Esatta'}
                                </div>
                                <div className="font-mono text-base font-extrabold text-white">
                                  {formatEuro(calc.stakes[i])}
                                </div>
                              </div>
                              <button
                                onClick={() => void handleCopy(cid, calc.stakes[i])}
                                className="flex items-center gap-1 rounded-lg border border-brand-400/35 bg-brand-500/15 px-2 py-1 text-[10px] font-bold text-brand-200 hover:bg-brand-400 hover:text-slate-950"
                              >
                                {copiedId === cid ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                {copiedId === cid ? 'OK' : 'Copia'}
                              </button>
                            </div>

                            <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                              <span>Vincita: {formatEuro(calc.returns[i])}</span>
                              <span
                                className={`font-mono font-bold ${
                                  calc.profits[i] >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {formatEuro(calc.profits[i], true)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-800/60 pt-3 text-xs">
                      <span className="text-slate-400">
                        Esborso reale totale:{' '}
                        <strong className="font-mono text-white">{formatEuro(calc.totalOutlay)}</strong> •
                        Lavagna (Overround):{' '}
                        <strong className="font-mono text-brand-300">
                          {(row.impliedProbSum * 100).toFixed(2)}%
                        </strong>
                      </span>
                      <button
                        onClick={() => handleSave(row)}
                        disabled={isSaved}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          isSaved
                            ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                            : 'bg-gradient-to-r from-brand-300 to-accent-400 text-slate-950 hover:brightness-110'
                        }`}
                      >
                        {isSaved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                        {isSaved ? 'Salvato nel Tracker' : 'Salva nel Tracker'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <PuntaPuntaMatcher
            snapshot={snapshot}
            enabledSources={enabledSources}
            isBrowserOnline={isBrowserOnline}
            autoScrapeActive={autoScrapeActive}
            mode={matcherMode}
            stake={stake}
            anchorMode={matcherAnchorMode}
            refundAmount={matcherRefundAmount}
            refundRetention={matcherRefundRetention}
            tableDensity={tableDensity}
            showKpis={showMatcherKpis}
            onChangeMode={setMatcherMode}
            onChangeStake={setStake}
            onChangeAnchorMode={setMatcherAnchorMode}
            onChangeRefundAmount={setMatcherRefundAmount}
            onChangeRefundRetention={setMatcherRefundRetention}
            onSelectRow={setSelectedMatcherRow}
            onToggleKpis={() => setShowMatcherKpis((v) => !v)}
            onDateRangeFilterChange={onDateRangeFilterChange}
            onRetryScrape={onRetryScrape}
            onRestartAutoScrape={onRestartAutoScrape}
            onOpenScrapers={onOpenScrapers}
          />
        </div>
      )}

      <PuntaPuntaDrawer
        row={selectedMatcherRow}
        initialMode={matcherMode}
        initialStake={stake}
        initialAnchorMode={matcherAnchorMode}
        initialRefundAmount={matcherRefundAmount}
        initialRefundRetention={matcherRefundRetention}
        soundEnabled={soundEnabled}
        dutcherRows={snapshot.dutcherRows}
        onClose={() => setSelectedMatcherRow(null)}
        onSaveTrackedBet={onSaveTrackedBet}
      />
    </div>
  );
};
