import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Coins,
  Filter,
  LayoutGrid,
  Radar,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { countEventsByLocalDate } from '../../../shared/dateRange';
import {
  buildCompetitionOptions,
  getTopCompetitionValues,
  inferSportFromLeague,
} from '../../../shared/ratingWatch';
import type {
  AppSettings,
  DevigMethod,
  MarketType,
  ScrapeSnapshot,
  SourceId,
  SportKey,
  StealthRoundingStep,
  TableDensity,
  ValueBenchmarkMode,
} from '../../../shared/types';
import { DEVIG_METHODS } from '../../../shared/valueBettingMath';
import {
  findValueBets,
  type ValueBetCandidate,
  type ValueBetSortKey,
} from '../../../shared/valueBettingMatcher';
import type { ValueBetInput } from '../../../shared/valueTracker';
import {
  formatEuro,
  formatEventTime,
  formatOdds,
  formatQuoteAge,
  sportLabel,
} from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { AutoScrapePausedState } from '../AutoScrapePausedState';
import { BookmakerIcon } from '../BookmakerIcon';
import { ConnectionAlert } from '../ConnectionAlert';
import { CustomMultiSelect, CustomSelect } from '../CustomSelect';
import {
  DateRangeCalendar,
  EMPTY_DATE_RANGE,
  type DateRangeValue,
} from '../DateRangeCalendar';
import { SpotlightCard } from '../MotionPrimitives';
import { NumericInput } from '../NumericInput';
import { QuickPresetsMenu, type QuickPresetItem } from '../QuickPresetsMenu';
import { SlidingPillTrack } from '../SlidingPillTrack';
import {
  buildBookmakerSourceOptions,
  SourceMultiSelect,
  type SourceOption,
} from '../SourceSelect';
import { ValueBetDrawer } from './ValueBetDrawer';

interface ValueScannerViewProps {
  snapshot: ScrapeSnapshot;
  settings: AppSettings;
  isBrowserOnline: boolean;
  autoScrapeActive: boolean;
  tableDensity: TableDensity;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveValueBet: (bet: ValueBetInput) => Promise<void> | void;
  onDateRangeFilterChange?: (
    next: DateRangeValue,
    opts?: { pendingEnd?: boolean; force?: boolean }
  ) => void;
  onRetryScrape: () => void;
  onRestartAutoScrape: () => void;
  onOpenScrapers: () => void;
  onOpenGuides: () => void;
}

const BENCHMARK_OPTIONS: Array<{ value: ValueBenchmarkMode; label: string; badge?: string }> = [
  { value: 'sharp_blend', label: 'Sharp Blend (Pinnacle + Exchange)', badge: 'PRO' },
  { value: 'pinnacle', label: 'Solo Pinnacle Sharp', badge: 'SHARP' },
  { value: 'exchange', label: 'Solo Exchange (Order Book)', badge: 'EX' },
  { value: 'market_consensus', label: 'Consenso di Mercato (Multi-Book)', badge: 'WOC' },
];

const DEVIG_OPTIONS = DEVIG_METHODS.map((m) => ({
  value: m.id as DevigMethod,
  label: `${m.shortLabel} — ${m.id === 'shin' ? 'Consigliato' : m.id === 'power' ? 'Esponenziale' : m.id === 'odds_ratio' ? 'Cheung' : m.id === 'multiplicative' ? 'Lineare' : 'Uniforme'}`,
}));

const STEALTH_OPTIONS: Array<{ value: StealthRoundingStep; label: string }> = [
  { value: 0, label: 'Esatto (€0.01)' },
  { value: 1, label: 'Stealth €1' },
  { value: 5, label: 'Stealth €5' },
  { value: 10, label: 'Stealth €10' },
];

export const ValueScannerView: React.FC<ValueScannerViewProps> = React.memo(
  ({
    snapshot,
    settings,
    isBrowserOnline,
    autoScrapeActive,
    tableDensity,
    onUpdateSettings,
    onSaveValueBet,
    onDateRangeFilterChange,
    onRetryScrape,
    onRestartAutoScrape,
    onOpenScrapers,
    onOpenGuides,
  }) => {
    const rowPad =
      tableDensity === 'compact' ? 'py-1.5' : tableDensity === 'spacious' ? 'py-3.5' : 'py-2.5';
    const logoSize = tableDensity === 'compact' ? 22 : tableDensity === 'spacious' ? 28 : 25;

    const [search, setSearch] = useState('');
    const [sport, setSport] = useState<SportKey | 'ALL'>('ALL');
    const [leagues, setLeagues] = useState<string[]>([]);
    const [market, setMarket] = useState<MarketType | 'ALL'>('ALL');
    const [softBookmakers, setSoftBookmakers] = useState<string[]>([]);
    const [minOdds, setMinOdds] = useState<number>(1.35);
    const [maxOdds, setMaxOdds] = useState<number>(4.5);
    const [minEvPct, setMinEvPct] = useState<number>(settings.valueMinEvPct ?? 2);
    const [maxEvPct, setMaxEvPct] = useState<number>(settings.valueMaxEvPct ?? 18);
    const [minExchangeLiquidity, setMinExchangeLiquidity] = useState<number>(15);
    const [excludeLimitedBooks, setExcludeLimitedBooks] = useState<boolean>(true);
    const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
    const [showFilters, setShowFilters] = useState<boolean>(true);
    const [showKpis, setShowKpis] = useState<boolean>(true);
    const [sortBy, setSortBy] = useState<ValueBetSortKey>('evPct');
    const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
    const [pageSize, setPageSize] = useState<number>(60);
    const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
    const [nowTick, setNowTick] = useState(() => Date.now());
    const [sortAnnouncement, setSortAnnouncement] = useState('');
    const searchInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      const id = setInterval(() => setNowTick(Date.now()), 5000);
      return () => clearInterval(id);
    }, []);

    useEffect(() => {
      const onSlashKey = (e: KeyboardEvent) => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setShowFilters(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      };
      window.addEventListener('keydown', onSlashKey);
      return () => window.removeEventListener('keydown', onSlashKey);
    }, []);

    // Keep sport/leagues synchronized
    useEffect(() => {
      if (sport === 'ALL') return;
      setLeagues((prev) => {
        const next = prev.filter((lg) => {
          const inferred = inferSportFromLeague(lg);
          return !inferred || inferred === sport;
        });
        return next.length === prev.length ? prev : next;
      });
    }, [sport]);

    const deferredSearch = useDeferredValue(search);
    // Bucket time at 30s intervals for Value scanner recomputation while keeping 5s nowTick for age badges
    const scanNowBucket = Math.floor(nowTick / 30_000) * 30_000;

    const bookmakerOptions = useMemo<SourceOption[]>(() => {
      const all = buildBookmakerSourceOptions(
        {
          sources: snapshot.sources,
          rows: snapshot.rows,
          backMarketGroups: snapshot.backMarketGroups,
          dutcherRows: snapshot.dutcherRows,
        },
        settings.enabledSources
      );
      return all.filter((o) => o.id !== 'pinnacle');
    }, [
      snapshot.sources,
      snapshot.rows,
      snapshot.backMarketGroups,
      snapshot.dutcherRows,
      settings.enabledSources,
    ]);

    const competitionOptions = useMemo(() => {
      const sourceEvents =
        snapshot.backMarketGroups && snapshot.backMarketGroups.length > 0
          ? snapshot.backMarketGroups
          : snapshot.rows;
      return buildCompetitionOptions(sourceEvents, sport === 'ALL' ? undefined : sport, leagues);
    }, [snapshot.backMarketGroups, snapshot.rows, sport, leagues]);

    const topCompetitionsForSport = useMemo(() => getTopCompetitionValues(sport), [sport]);
    const isTopCompetitionsActive = useMemo(() => {
      if (topCompetitionsForSport.length === 0 || leagues.length !== topCompetitionsForSport.length) {
        return false;
      }
      const set = new Set(leagues);
      return topCompetitionsForSport.every((c) => set.has(c));
    }, [leagues, topCompetitionsForSport]);

    const eventDateCounts = useMemo(() => {
      const list =
        snapshot.backMarketGroups && snapshot.backMarketGroups.length > 0
          ? snapshot.backMarketGroups
          : snapshot.rows;
      return countEventsByLocalDate(list, true);
    }, [snapshot.backMarketGroups, snapshot.rows]);

    const limitedBookmakerIds = useMemo(() => {
      const health = settings.valueBookmakerHealth ?? {};
      const set = new Set<string>();
      for (const [key, entry] of Object.entries(health)) {
        if (entry?.status === 'limited') set.add(key.toLowerCase());
      }
      return set;
    }, [settings.valueBookmakerHealth]);

    const scanResult = useMemo(() => {
      const raw = findValueBets(
        {
          backMarketGroups: snapshot.backMarketGroups,
          rows: snapshot.rows,
          dutcherRows: snapshot.dutcherRows,
        },
        {
          benchmarkMode: settings.valueDefaultBenchmark || 'sharp_blend',
          devigMethod: settings.valueDefaultDevig || 'shin',
          bankroll: settings.valueBankroll || 1000,
          kellyFraction: settings.valueKellyFraction || 0.25,
          maxStakePct: settings.valueMaxStakePct || 3,
          stealthRounding: settings.valueStealthRounding ?? 5,
          sport,
          leagues,
          market,
          softBookmakers,
          minOdds,
          maxOdds,
          minEvPct,
          maxEvPct,
          minBookmakers: settings.valueMinBookmakers || 4,
          minExchangeLiquidity,
          maxExchangeSpreadPct: 4.5,
          excludeSharpAsSoft: true,
          dateRange,
          search: deferredSearch,
          sortBy,
          sortDir,
          nowMs: scanNowBucket,
        }
      );

      if (!excludeLimitedBooks || limitedBookmakerIds.size === 0) return raw;
      const filteredRows = raw.rows.filter(
        (r) =>
          !limitedBookmakerIds.has(r.bookmakerId.toLowerCase()) &&
          !limitedBookmakerIds.has(r.bookmakerName.toLowerCase())
      );
      let highConfidenceCount = 0;
      let bestEvPct = 0;
      for (let i = 0; i < filteredRows.length; i++) {
        const c = filteredRows[i];
        if (c.confidenceTier === 'high') highConfidenceCount++;
        if (i === 0 || c.evPct > bestEvPct) bestEvPct = c.evPct;
      }
      return {
        rows: filteredRows,
        stats: {
          ...raw.stats,
          totalOpportunities: filteredRows.length,
          highConfidenceCount,
          bestEvPct,
        },
      };
    }, [
      snapshot.backMarketGroups,
      snapshot.rows,
      snapshot.dutcherRows,
      settings.valueDefaultBenchmark,
      settings.valueDefaultDevig,
      settings.valueBankroll,
      settings.valueKellyFraction,
      settings.valueMaxStakePct,
      settings.valueStealthRounding,
      settings.valueMinBookmakers,
      sport,
      leagues,
      market,
      softBookmakers,
      minOdds,
      maxOdds,
      minEvPct,
      maxEvPct,
      minExchangeLiquidity,
      excludeLimitedBooks,
      limitedBookmakerIds,
      dateRange,
      deferredSearch,
      sortBy,
      sortDir,
      scanNowBucket,
    ]);

    const selectedCandidate = useMemo(
      () =>
        selectedCandidateId
          ? scanResult.rows.find((r) => r.id === selectedCandidateId) ?? null
          : null,
      [selectedCandidateId, scanResult.rows]
    );

    const SORT_COL_LABELS: Record<ValueBetSortKey, string> = {
      startTime: 'Data ed Evento',
      softOdds: 'Quota Soft',
      evPct: 'Edge EV%',
      kellyStake: 'Stake Kelly',
      expectedProfit: 'EV Atteso',
      confidence: 'Confidenza',
    };

    const handleSort = (key: ValueBetSortKey) => {
      const nextDir: 'asc' | 'desc' =
        sortBy === key
          ? sortDir === 'desc'
            ? 'asc'
            : 'desc'
          : key === 'startTime'
          ? 'asc'
          : 'desc';
      setSortBy(key);
      setSortDir(nextDir);
      setSortAnnouncement(
        `Tabella ordinata per ${SORT_COL_LABELS[key]}, ordine ${
          nextDir === 'asc' ? 'crescente' : 'decrescente'
        }.`
      );
    };

    const getAriaSort = (col: ValueBetSortKey): 'ascending' | 'descending' | 'none' =>
      sortBy !== col ? 'none' : sortDir === 'asc' ? 'ascending' : 'descending';

    const handleResetFilters = () => {
      setSearch('');
      setSport('ALL');
      setLeagues([]);
      setMarket('ALL');
      setSoftBookmakers([]);
      setMinOdds(1.35);
      setMaxOdds(4.5);
      setMinEvPct(2);
      setMaxEvPct(18);
      setMinExchangeLiquidity(15);
      setDateRange(EMPTY_DATE_RANGE);
      onDateRangeFilterChange?.(EMPTY_DATE_RANGE);
    };

    const presets = useMemo<QuickPresetItem[]>(
      () => [
        {
          id: 'adm_safe',
          label: 'ADM Safe (2–12% EV · Quote 1.45–3.50)',
          description: 'Profilo bilanciato anti-varianza e anti-palp ideale sui bookmaker italiani ADM',
          icon: <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />,
          onSelect: () => {
            onUpdateSettings({
              valueDefaultBenchmark: 'sharp_blend',
              valueDefaultDevig: 'shin',
              valueKellyFraction: 0.25,
              valueStealthRounding: 5,
            });
            setMinEvPct(2);
            setMaxEvPct(12);
            setMinOdds(1.45);
            setMaxOdds(3.5);
            setDateRange({ mode: 'hours', hours: 24, startDate: null, endDate: null });
            onDateRangeFilterChange?.({ mode: 'hours', hours: 24, startDate: null, endDate: null });
          },
        },
        {
          id: 'pinnacle_pure',
          label: 'Pinnacle Sharp Pure (Shin · EV ≥ 2.5%)',
          description: 'Solo eventi coperti direttamente da Pinnacle con devigging Shin',
          icon: <Target className="h-3.5 w-3.5 text-sky-300" />,
          onSelect: () => {
            onUpdateSettings({
              valueDefaultBenchmark: 'pinnacle',
              valueDefaultDevig: 'shin',
            });
            setMinEvPct(2.5);
            setMaxEvPct(18);
            setMinOdds(1.3);
            setMaxOdds(6);
          },
        },
        {
          id: 'top_leagues',
          label: 'Top Campionati Stealth (Anti-Gubbing)',
          description: 'Solo Serie A, Premier, Liga, Bundesliga, Ligue 1 e coppe europee',
          icon: <Trophy className="h-3.5 w-3.5 text-brand-300" />,
          onSelect: () => {
            setSport('football');
            setLeagues(getTopCompetitionValues('football'));
            setMinEvPct(1.5);
            setMaxEvPct(12);
            setMinOdds(1.4);
            setMaxOdds(3.8);
          },
        },
        {
          id: 'consensus_wide',
          label: 'Consenso Multi-Book (Copertura Massima)',
          description: 'Sfrutta la media ponderata di 4+ bookmaker anche su eventi senza Pinnacle',
          icon: <Sparkles className="h-3.5 w-3.5 text-violet-300" />,
          onSelect: () => {
            onUpdateSettings({
              valueDefaultBenchmark: 'market_consensus',
              valueDefaultDevig: 'odds_ratio',
            });
            setMinEvPct(2.5);
            setMaxEvPct(15);
          },
        },
      ],
      [onUpdateSettings, onDateRangeFilterChange]
    );

    const visibleRows = scanResult.rows.slice(0, pageSize);
    const hasNoDataYet =
      (snapshot.backMarketGroups?.length ?? 0) === 0 && snapshot.rows.length === 0;
    const isOffline = !isBrowserOnline || snapshot.connection.health === 'offline';

    const SortIcon = ({ col }: { col: ValueBetSortKey }) =>
      sortBy !== col ? (
        <ArrowUpDown className="h-3 w-3 opacity-40" />
      ) : sortDir === 'desc' ? (
        <ArrowDown className="h-3 w-3 text-emerald-300" />
      ) : (
        <ArrowUp className="h-3 w-3 text-emerald-300" />
      );

    return (
      <div
        data-testid="value-scanner-view"
        className="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      >
        {/* Top Action & Value Parameter Bar */}
        <header className="glass-panel shrink-0 flex flex-col gap-2.5 rounded-2xl px-4 py-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-gradient-to-br from-emerald-500/25 to-teal-500/20 text-emerald-300 shadow-[0_0_20px_-6px_rgba(16,185,129,0.55)]">
              <Target className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-display text-base font-bold text-white">
                  Scanner Value Betting +EV
                </h1>
                <span className="shrink-0 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  LIVE
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">
                Confronto in tempo reale quote Soft vs Fair Odds No-Vig ({scanResult.stats.totalMarketsAnalyzed} mercati analizzati · {scanResult.stats.pinnacleMarketsCount} Pinnacle · {scanResult.stats.exchangeMarketsCount} Exchange)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {/* Dedicated Value Bankroll quick edit */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-1">
              <Coins className="h-3.5 w-3.5 text-emerald-300" />
              <span className="text-[10px] font-semibold uppercase text-slate-400">Bankroll VB</span>
              <NumericInput
                value={settings.valueBankroll || 1000}
                min={50}
                max={1000000}
                allowDecimal={false}
                onChange={(v) => onUpdateSettings({ valueBankroll: Math.max(50, v) })}
                data-testid="vb-scanner-bankroll"
                className="w-20 bg-transparent text-right font-mono text-xs font-bold text-emerald-200 focus:outline-none"
              />
              <span className="font-mono text-[10px] text-slate-500">€</span>
            </div>

            {/* Kelly Multiplier quick selector */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/90 px-2 py-1">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Kelly</span>
              {[0.2, 0.25, 0.33, 0.5].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onUpdateSettings({ valueKellyFraction: k })}
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                    Math.abs((settings.valueKellyFraction || 0.25) - k) < 0.01
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {k}x
                </button>
              ))}
            </div>

            <QuickPresetsMenu
              items={presets}
              onReset={handleResetFilters}
              buttonLabel="Preset +EV"
              menuTitle="Preset Rapidi Value Betting"
            />

            <button
              type="button"
              onClick={onOpenGuides}
              className="flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/12 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/22"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Guide +EV</span>
            </button>

            <button
              type="button"
              aria-pressed={showKpis}
              aria-label="Mostra o nascondi scheda KPI"
              onClick={() => setShowKpis((v) => !v)}
              title="Mostra/nascondi KPI"
              className={`rounded-lg border p-1.5 transition ${
                showKpis
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              aria-pressed={showFilters}
              onClick={() => setShowFilters((v) => !v)}
              title="Mostra/nascondi filtri"
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                showFilters
                  ? 'border-brand-400/45 bg-brand-500/15 text-brand-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filtri</span>
            </button>
          </div>
        </header>

        {/* KPI Cards Row */}
        {showKpis && (
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <SpotlightCard className="glass-card rounded-xl px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Value Bet Trovate</span>
                <Target className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-black text-white">
                  <AnimatedNumber
                    value={scanResult.stats.totalOpportunities}
                    formatter={(v) => Math.round(v).toLocaleString('it-IT')}
                  />
                </span>
                <span className="font-mono text-[10px] font-semibold text-emerald-300">
                  {scanResult.stats.highConfidenceCount} alta confidenza
                </span>
              </div>
            </SpotlightCard>

            <SpotlightCard className="glass-card rounded-xl px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Miglior Edge (+EV%)</span>
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-black text-emerald-300">
                  <AnimatedNumber
                    value={scanResult.stats.bestEvPct}
                    formatter={(v) => `+${v.toFixed(2)}%`}
                  />
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Media Top 20: +{scanResult.stats.avgEvTop20.toFixed(2)}%
                </span>
              </div>
            </SpotlightCard>

            <SpotlightCard className="glass-card rounded-xl px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>EV Atteso Cumulativo</span>
                <Sparkles className="h-3.5 w-3.5 text-brand-300" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-black text-brand-200">
                  <AnimatedNumber
                    value={scanResult.stats.totalExpectedProfit}
                    formatter={(v) => formatEuro(v, true)}
                  />
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Stake tot. {formatEuro(scanResult.stats.totalRecommendedStake)}
                </span>
              </div>
            </SpotlightCard>

            <SpotlightCard className="glass-card rounded-xl px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Modello Sharp Attivo</span>
                <Radar className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="truncate font-display text-sm font-bold text-sky-200">
                  {settings.valueDefaultBenchmark === 'pinnacle'
                    ? 'Solo Pinnacle'
                    : settings.valueDefaultBenchmark === 'exchange'
                    ? 'Solo Exchange'
                    : settings.valueDefaultBenchmark === 'market_consensus'
                    ? 'Consenso Multi-Book'
                    : 'Pinnacle + Exchange'}
                </span>
                <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-300">
                  {settings.valueDefaultDevig || 'shin'}
                </span>
              </div>
            </SpotlightCard>
          </div>
        )}

        {/* Filter Bar */}
        {showFilters && (
          <search aria-label="Filtri Scanner Value Betting" className="glass-panel block space-y-2.5 rounded-2xl p-3">
            {/* Row 1: Sharp Benchmark, Devig, Stealth, Sport, Market, DateRange */}
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Benchmark Sharp
                </label>
                <CustomSelect
                  size="sm"
                  value={settings.valueDefaultBenchmark || 'sharp_blend'}
                  options={BENCHMARK_OPTIONS}
                  onChange={(v) => onUpdateSettings({ valueDefaultBenchmark: v })}
                  data-testid="vb-benchmark-select"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Modello Devigging
                </label>
                <CustomSelect
                  size="sm"
                  value={settings.valueDefaultDevig || 'shin'}
                  options={DEVIG_OPTIONS}
                  onChange={(v) => onUpdateSettings({ valueDefaultDevig: v })}
                  data-testid="vb-devig-select"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Arrotond. Stealth
                </label>
                <CustomSelect
                  size="sm"
                  value={settings.valueStealthRounding ?? 5}
                  options={STEALTH_OPTIONS}
                  onChange={(v) => onUpdateSettings({ valueStealthRounding: v })}
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Sport
                </label>
                <SlidingPillTrack
                  activeKey={sport}
                  className="grid grid-cols-4 rounded-lg border border-slate-800 bg-slate-950 p-0.5"
                  pillClassName="rounded-md bg-emerald-500/20 border border-emerald-400/40"
                >
                  {(
                    [
                      { k: 'ALL', l: 'Tutti' },
                      { k: 'football', l: 'Calcio' },
                      { k: 'tennis', l: 'Tennis' },
                      { k: 'basketball', l: 'Basket' },
                    ] as const
                  ).map((sp) => (
                    <button
                      key={sp.k}
                      type="button"
                      data-pill-key={sp.k}
                      onClick={() => setSport(sp.k)}
                      className={`relative z-10 rounded-md py-1 text-[10px] font-bold transition-colors ${
                        sport === sp.k ? 'text-emerald-200' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sp.l}
                    </button>
                  ))}
                </SlidingPillTrack>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Mercato
                </label>
                <CustomSelect
                  size="sm"
                  value={market}
                  options={[
                    { value: 'ALL', label: 'Tutti i mercati' },
                    { value: '1X2', label: 'Esito Finale 1X2' },
                    { value: 'OVER_UNDER_25', label: 'Under / Over 2.5' },
                    { value: 'BTTS', label: 'Goal / NoGoal' },
                    { value: 'H2H', label: 'Testa a Testa (H2H)' },
                  ]}
                  onChange={(v) => setMarket(v as MarketType | 'ALL')}
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Periodo Eventi
                </label>
                <DateRangeCalendar
                  value={dateRange}
                  eventDateCounts={eventDateCounts}
                  isScraping={Boolean(snapshot.stats.isDateRangeScraping)}
                  onChange={(next, meta) => {
                    setDateRange(next);
                    onDateRangeFilterChange?.(next, meta);
                  }}
                />
              </div>
            </div>

            {/* Row 2: Search, Bookmakers, Competitions, EV Min/Max, Odds Min/Max, Reset */}
            <div className="flex flex-wrap items-end gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cerca evento, lega o book... (/)"
                  aria-label="Cerca squadra, campionato o bookmaker"
                  data-testid="vb-scanner-search"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-7 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Cancella ricerca"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="w-48">
                <SourceMultiSelect
                  values={softBookmakers}
                  options={bookmakerOptions}
                  allLabel="Tutti i Bookmaker Soft"
                  onChange={setSoftBookmakers}
                  data-testid="vb-soft-bookmakers-select"
                />
              </div>

              <div className="w-48">
                <CustomMultiSelect
                  values={leagues}
                  options={competitionOptions}
                  allLabel="Tutte le competizioni"
                  searchable
                  searchPlaceholder="Cerca campionato..."
                  className=""
                  onChange={setLeagues}
                />
              </div>

              {topCompetitionsForSport.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setLeagues(isTopCompetitionsActive ? [] : topCompetitionsForSport)
                  }
                  title="Filtra sui campionati principali per maggiore liquidità e minore rischio limitazioni"
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    isTopCompetitionsActive
                      ? 'border-brand-400/50 bg-brand-500/18 text-brand-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <Trophy className="h-3 w-3" />
                  <span>Top</span>
                </button>
              )}

              {/* EV% Min - Max */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px]">
                <span className="font-semibold text-emerald-300">EV%</span>
                <NumericInput
                  value={minEvPct}
                  min={0}
                  max={50}
                  onChange={setMinEvPct}
                  className="w-11 bg-transparent text-center font-mono text-xs font-bold text-white focus:outline-none"
                />
                <span className="text-slate-600">–</span>
                <NumericInput
                  value={maxEvPct}
                  min={1}
                  max={60}
                  onChange={setMaxEvPct}
                  className="w-11 bg-transparent text-center font-mono text-xs font-bold text-white focus:outline-none"
                />
              </div>

              {/* Odds Min - Max */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px]">
                <span className="font-semibold text-slate-400">Quota</span>
                <NumericInput
                  value={minOdds}
                  min={1.05}
                  max={50}
                  onChange={setMinOdds}
                  className="w-11 bg-transparent text-center font-mono text-xs font-bold text-white focus:outline-none"
                />
                <span className="text-slate-600">–</span>
                <NumericInput
                  value={maxOdds}
                  min={1.1}
                  max={100}
                  onChange={setMaxOdds}
                  className="w-11 bg-transparent text-center font-mono text-xs font-bold text-white focus:outline-none"
                />
              </div>

              {limitedBookmakerIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExcludeLimitedBooks((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    excludeLimitedBooks
                      ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Nascondi limitati ({limitedBookmakerIds.size})
                </button>
              )}

              <button
                type="button"
                onClick={handleResetFilters}
                title="Ripristina filtri predefiniti"
                className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition hover:border-slate-700 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </search>
        )}

        {/* Main Table Container */}
        <div className="glass-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
          {hasNoDataYet && !snapshot.stats.isRunning ? (
            !autoScrapeActive ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <AutoScrapePausedState
                  onRestartAutoScrape={onRestartAutoScrape}
                  onRetryScrape={onRetryScrape}
                />
              </div>
            ) : isOffline ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <ConnectionAlert
                  snapshot={snapshot}
                  isBrowserOnline={isBrowserOnline}
                  variant="empty"
                  onRetry={onRetryScrape}
                  onOpenScrapers={onOpenScrapers}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <Target className="h-10 w-10 text-emerald-400/70" />
                <div className="text-sm font-bold text-white">
                  Nessuna quota caricata nello snapshot corrente
                </div>
                <p className="max-w-md text-xs text-slate-400">
                  Avvia una scansione live dal Motore Scraping condiviso per confrontare Pinnacle, Exchange e bookmaker italiani ADM.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onRetryScrape}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Avvia Scansione Quote
                  </button>
                  <button
                    type="button"
                    onClick={onOpenScrapers}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:text-white"
                  >
                    Configura Fonti
                  </button>
                </div>
              </div>
            )
          ) : scanResult.rows.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <Sparkles className="h-9 w-9 text-slate-500" />
              <div className="text-sm font-bold text-white">
                Nessuna Value Bet soddisfa i filtri correnti
              </div>
              <p className="max-w-md text-xs text-slate-400">
                Prova ad abbassare l’EV minimo (es. 1.0–1.5%), ampliare il range quote, oppure passare al benchmark &ldquo;Consenso di Mercato&rdquo; se Pinnacle non quota questi eventi.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  Ripristina Filtri
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ valueDefaultBenchmark: 'market_consensus' })}
                  className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                >
                  Prova Consenso Multi-Book
                </button>
              </div>
            </div>
          ) : (
            <div
              role="region"
              aria-label="Tabella opportunità Value Betting"
              tabIndex={0}
              className="table-scroll-region min-h-0 flex-1 overflow-auto focus:outline-none"
            >
              <div role="status" aria-live="polite" className="visually-hidden">
                {sortAnnouncement}
              </div>
              <table className="w-full min-w-[1040px] border-collapse text-left">
                <caption className="visually-hidden">
                  Opportunità Value Betting ordinate per colonna selezionata
                </caption>
                <thead className="sticky-thead sticky top-0 z-20 border-b border-slate-800 bg-[var(--bg-thead)] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th scope="col" aria-sort={getAriaSort('startTime')} className="px-3 py-2.5">
                      <button
                        type="button"
                        data-no-press="true"
                        aria-description="Ordinabile"
                        onClick={() => handleSort('startTime')}
                        className="flex items-center gap-1 hover:text-white"
                      >
                        Data / Evento <SortIcon col="startTime" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-2.5">Mercato &amp; Esito</th>
                    <th scope="col" className="px-3 py-2.5">Bookmaker Soft</th>
                    <th scope="col" aria-sort={getAriaSort('softOdds')} className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        data-no-press="true"
                        aria-description="Ordinabile"
                        onClick={() => handleSort('softOdds')}
                        className="ml-auto flex items-center gap-1 hover:text-white"
                      >
                        Soft / Fair <SortIcon col="softOdds" />
                      </button>
                    </th>
                    <th scope="col" aria-sort={getAriaSort('evPct')} className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        data-no-press="true"
                        aria-description="Ordinabile"
                        onClick={() => handleSort('evPct')}
                        className="ml-auto flex items-center gap-1 hover:text-white"
                      >
                        Edge (+EV%) <SortIcon col="evPct" />
                      </button>
                    </th>
                    <th scope="col" aria-sort={getAriaSort('kellyStake')} className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        data-no-press="true"
                        aria-description="Ordinabile"
                        onClick={() => handleSort('kellyStake')}
                        className="ml-auto flex items-center gap-1 hover:text-white"
                      >
                        Stake Kelly <SortIcon col="kellyStake" />
                      </button>
                    </th>
                    <th scope="col" aria-sort={getAriaSort('expectedProfit')} className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        data-no-press="true"
                        aria-description="Ordinabile"
                        onClick={() => handleSort('expectedProfit')}
                        className="ml-auto flex items-center gap-1 hover:text-white"
                      >
                        EV Atteso <SortIcon col="expectedProfit" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-2.5">Benchmark Sharp</th>
                    <th scope="col" aria-sort={getAriaSort('confidence')} className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        data-no-press="true"
                        aria-description="Ordinabile"
                        onClick={() => handleSort('confidence')}
                        className="mx-auto flex items-center gap-1 hover:text-white"
                      >
                        Conf. <SortIcon col="confidence" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">Azione</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs">
                  {visibleRows.map((row) => {
                    const dt = formatEventTime(row.startTime);
                    const age = formatQuoteAge(row.updatedAt, nowTick);
                    return (
                      <tr
                        key={row.id}
                        data-testid="vb-scanner-row"
                        onClick={() => setSelectedCandidateId(row.id)}
                        className="table-row-interactive cursor-pointer transition-colors hover:bg-emerald-500/[0.06]"
                      >
                        {/* Event & Kickoff */}
                        <td className={`px-3 ${rowPad} max-w-[230px]`}>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                            <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-slate-300">
                              {dt.date} {dt.time}
                            </span>
                            <span className="shrink-0 text-slate-600">•</span>
                            <span className="min-w-0 truncate">{row.league}</span>
                          </div>
                          <div className="mt-0.5 truncate font-semibold text-white">
                            {row.eventName}
                          </div>
                        </td>

                        {/* Market & Selection */}
                        <td className={`px-3 ${rowPad} max-w-[170px]`}>
                          <div className="truncate font-semibold text-emerald-200">
                            {row.selectionLabel}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {row.marketLabel} · {sportLabel(row.sport)}
                          </div>
                        </td>

                        {/* Soft Bookmaker */}
                        <td className={`px-3 ${rowPad} max-w-[160px]`}>
                          <div className="flex min-w-0 items-center gap-2">
                            <BookmakerIcon
                              sourceId={row.bookmakerId}
                              size={logoSize}
                              className="shrink-0 rounded-md"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-slate-100">
                                {row.bookmakerName}
                              </div>
                              <div className="font-mono text-[10px] text-slate-500">
                                {age.label}
                                {row.bookmakerIsAggregator ? ' · aggr' : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Soft Odds vs Fair Odds */}
                        <td className={`px-3 ${rowPad} text-right font-mono`}>
                          <div className="text-sm font-extrabold text-white">
                            @{formatOdds(row.softOdds)}
                          </div>
                          <div className="text-[10px] text-sky-300">
                            Fair @{row.fairOdds.toFixed(2)} ({row.trueProbPct.toFixed(1)}%)
                          </div>
                        </td>

                        {/* EV% */}
                        <td className={`px-3 ${rowPad} text-right font-mono`}>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-black ${
                              row.isPossiblePalpError
                                ? 'border-rose-400/50 bg-rose-500/18 text-rose-200'
                                : row.evPct >= 6
                                ? 'border-emerald-400/55 bg-emerald-500/22 text-emerald-200'
                                : row.evPct >= 3
                                ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                                : 'border-sky-400/35 bg-sky-500/12 text-sky-300'
                            }`}
                          >
                            {row.isPossiblePalpError && <AlertTriangle className="h-3 w-3" />}
                            +{row.evPct.toFixed(2)}%
                          </span>
                        </td>

                        {/* Kelly Stake */}
                        <td className={`px-3 ${rowPad} text-right font-mono`}>
                          <div className="font-bold text-white">
                            {formatEuro(row.recommendedStake)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {row.appliedStakePct.toFixed(2)}% BR{row.wasCapped ? ' · CAP' : ''}
                          </div>
                        </td>

                        {/* Expected Profit */}
                        <td className={`px-3 ${rowPad} text-right font-mono`}>
                          <span className="font-bold text-brand-200">
                            {formatEuro(row.expectedProfit, true)}
                          </span>
                        </td>

                        {/* Benchmark Info */}
                        <td className={`px-3 ${rowPad} max-w-[165px]`}>
                          <div className="truncate text-[11px] font-semibold text-sky-200">
                            {row.benchmark.label}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            {row.benchmark.bookmakersInMarket} book · vig{' '}
                            {row.benchmark.overroundPct.toFixed(1)}%
                          </div>
                        </td>

                        {/* Confidence Score */}
                        <td className={`px-3 ${rowPad} text-center font-mono`}>
                          <span
                            className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                              row.confidenceTier === 'high'
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                : row.confidenceTier === 'medium'
                                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                            }`}
                          >
                            {row.confidenceScore}
                          </span>
                        </td>

                        {/* Action */}
                        <td className={`px-3 ${rowPad} text-right`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCandidateId(row.id);
                            }}
                            className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                          >
                            Analizza
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {scanResult.rows.length > pageSize && (
                <div className="flex justify-center border-t border-slate-800/80 py-3">
                  <button
                    type="button"
                    onClick={() => setPageSize((p) => p + 60)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400/50 hover:text-emerald-200"
                  >
                    Mostra altre {Math.min(60, scanResult.rows.length - pageSize)} opportunità (
                    {visibleRows.length}/{scanResult.rows.length})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Slide-over Detail & Execution Drawer */}
        <ValueBetDrawer
          candidate={selectedCandidate}
          bankroll={settings.valueBankroll || 1000}
          kellyFraction={settings.valueKellyFraction || 0.25}
          maxStakePct={settings.valueMaxStakePct || 3}
          stealthRounding={settings.valueStealthRounding ?? 5}
          drawerWidth={settings.drawerWidth || 640}
          soundEnabled={settings.soundEnabled}
          onClose={() => setSelectedCandidateId(null)}
          onSaveValueBet={onSaveValueBet}
        />
      </div>
    );
  }
);
