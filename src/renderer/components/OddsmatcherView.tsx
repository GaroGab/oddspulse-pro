import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  BellPlus,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Filter,
  Flame,
  Gift,
  LayoutGrid,
  Layers,
  Lock,
  Radar,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  countEventsByLocalDate,
  formatScrapeDateWindowLabel,
  needsFutureDateScrape,
  parseTimestampMs,
  resolveScrapeDateWindow,
} from '../../shared/dateRange';
import { calculateSingleMatch } from '../../shared/math';
import {
  formatAggregatorSourceTooltip,
  formatSuspectStaleTooltip,
} from '../../shared/quoteReliability';
import {
  buildPaginationItems,
  computePaginationWindow,
  ODDSMATCHER_DEFAULT_PAGE_SIZE,
  ODDSMATCHER_PAGE_SIZE_OPTIONS,
} from '../../shared/pagination';
import {
  buildCompetitionOptions,
  formatFittingListSummary,
  getTopCompetitionValues,
  inferSportFromLeague,
  isRowSurebet,
  matchesWatchLeagues,
} from '../../shared/ratingWatch';
import {
  type BetMode,
  type MarketType,
  type OddsmatcherRow,
  type ScrapeSnapshot,
  type SourceId,
  type SportKey,
  type TableDensity,
} from '../../shared/types';
import {
  formatEuro,
  formatEventTime,
  formatExchangeShortName,
  formatOdds,
  formatPct,
  formatQuoteAge,
  ratingTone,
  sportLabel,
} from '../utils/format';
import { AnimatedNumber } from './AnimatedNumber';
import { AutoScrapePausedState } from './AutoScrapePausedState';
import { SpotlightCard } from './MotionPrimitives';
import { NumericInput } from './NumericInput';
import { BookmakerIcon } from './BookmakerIcon';
import { ConnectionAlert } from './ConnectionAlert';
import { CustomMultiSelect, CustomSelect } from './CustomSelect';
import {
  DateRangeCalendar,
  EMPTY_DATE_RANGE,
  matchesDateRange,
  type DateRangeValue,
} from './DateRangeCalendar';
import { SlidingPillTrack } from './SlidingPillTrack';
import { QuickPresetsMenu, type QuickPresetItem } from './QuickPresetsMenu';
import {
  buildBookmakerSourceOptions,
  buildExchangeSourceOptions,
  SourceMultiSelect,
  type SourceOption,
} from './SourceSelect';

interface OddsmatcherViewProps {
  snapshot: ScrapeSnapshot;
  enabledSources?: Partial<Record<SourceId, boolean>>;
  isBrowserOnline: boolean;
  autoScrapeActive?: boolean;
  mode: BetMode;
  stake: number;
  tableDensity: TableDensity;
  showKpis: boolean;
  lockedRowIds: string[];
  onChangeMode: (m: BetMode) => void;
  onChangeStake: (s: number) => void;
  onSelectRow: (row: OddsmatcherRow) => void;
  onToggleLockMulti: (row: OddsmatcherRow) => void;
  onCreateRatingWatch?: (row: OddsmatcherRow) => void;
  onToggleKpis: () => void;
  onDateRangeFilterChange?: (
    next: DateRangeValue,
    opts?: { pendingEnd?: boolean; force?: boolean }
  ) => void;
  onRetryScrape: () => void;
  onRestartAutoScrape?: () => void;
  onOpenScrapers: () => void;
}

type SortKey = 'rating' | 'profit' | 'backOdds' | 'layOdds' | 'liquidity' | 'startTime';

export const OddsmatcherView: React.FC<OddsmatcherViewProps> = React.memo(({
  snapshot,
  enabledSources,
  isBrowserOnline,
  autoScrapeActive = true,
  mode,
  stake,
  tableDensity,
  showKpis,
  lockedRowIds,
  onChangeMode,
  onChangeStake,
  onSelectRow,
  onToggleLockMulti,
  onCreateRatingWatch,
  onToggleKpis,
  onDateRangeFilterChange,
  onRetryScrape,
  onRestartAutoScrape,
  onOpenScrapers,
}) => {
  const [search, setSearch] = useState('');
  const [sport, setSport] = useState<SportKey | 'ALL'>('ALL');
  const [leagues, setLeagues] = useState<string[]>([]);
  const [market, setMarket] = useState<MarketType | 'ALL'>('ALL');
  const [bookmakers, setBookmakers] = useState<string[]>([]);
  const [exchanges, setExchanges] = useState<string[]>([]);
  const [minBack, setMinBack] = useState<number>(1.15);
  const [maxBack, setMaxBack] = useState<number>(15);
  const [minRating, setMinRating] = useState<number>(0);
  const [minLiquidity, setMinLiquidity] = useState<number>(5);
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [onlySurebets, setOnlySurebets] = useState(false);
  const [noSurebets, setNoSurebets] = useState(false);
  const [hideSuspectStale, setHideSuspectStale] = useState(false);
  const [onlyDirectSources, setOnlyDirectSources] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [sortBy, setSortBy] = useState<SortKey>('rating');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [pageSize, setPageSize] = useState<number>(ODDSMATCHER_DEFAULT_PAGE_SIZE);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [verifyingRowIds, setVerifyingRowIds] = useState<Record<string, boolean>>({});
  const [sortAnnouncement, setSortAnnouncement] = useState<string>('');

  // Quick "/" shortcut focuses search input cleanly when not typing in a field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Compattezza dinamica della tabella in base alle schede aperte:
  // 0 = default iniziale (né Riepilogo né Filtri), 1 = una scheda aperta, 2 = Riepilogo + Filtri
  const openPanelsCount = (showKpis ? 1 : 0) + (showFilters ? 1 : 0);
  const tableLayout = useMemo(() => {
    if (openPanelsCount === 0) {
      return {
        thPad: 'py-3',
        rowPad:
          tableDensity === 'compact' ? 'py-1.5' : tableDensity === 'spacious' ? 'py-3.5' : 'py-2.5',
        logoSize:
          tableDensity === 'compact' ? 22 : tableDensity === 'spacious' ? 30 : 26,
        cellLeading: '',
        timeText: 'text-xs',
        subGap: 'mt-0.5',
        marketSubGap: '',
        sportBadge: 'px-1.5 py-0.5',
        surebetBadge: 'rounded-lg px-2 py-1 text-xs',
        ratingText: 'text-sm',
        oddsCellPx: 'px-3',
        oddsGap: 'gap-2.5',
        oddsBadge: 'rounded-md px-2 py-0.5 text-xs',
        oddsArrow: 'h-3 w-3',
        oddsSubGap: 'mt-1',
        liqBarGap: 'mt-1',
        calcBtn: 'rounded-lg px-2 py-1 text-[11px]',
        iconBtn: 'h-7 w-7 rounded-lg',
      };
    }

    if (openPanelsCount === 1) {
      return {
        thPad: 'py-2',
        rowPad:
          tableDensity === 'compact' ? 'py-1' : tableDensity === 'spacious' ? 'py-2.5' : 'py-1.5',
        logoSize:
          tableDensity === 'compact' ? 20 : tableDensity === 'spacious' ? 26 : 22,
        cellLeading: 'leading-tight',
        timeText: 'text-[11px]',
        subGap: 'mt-px',
        marketSubGap: 'mt-px',
        sportBadge: 'px-1 py-px',
        surebetBadge: 'rounded-md px-1.5 py-0.5 text-xs',
        ratingText: 'text-[13px]',
        oddsCellPx: 'px-2.5',
        oddsGap: 'gap-2',
        oddsBadge: 'rounded px-1.5 py-px text-[11px]',
        oddsArrow: 'h-2.5 w-2.5',
        oddsSubGap: 'mt-px',
        liqBarGap: 'mt-0.5',
        calcBtn: 'h-6 rounded-md px-2 text-[11px]',
        iconBtn: 'h-6 w-6 rounded-md',
      };
    }

    return {
      thPad: 'py-1.5',
      rowPad:
        tableDensity === 'compact' ? 'py-0.5' : tableDensity === 'spacious' ? 'py-2' : 'py-1',
      logoSize:
        tableDensity === 'compact' ? 18 : tableDensity === 'spacious' ? 24 : 20,
      cellLeading: 'leading-tight',
      timeText: 'text-[11px]',
      subGap: 'mt-0',
      marketSubGap: 'mt-0',
      sportBadge: 'px-1 py-0',
      surebetBadge: 'rounded-md px-1.5 py-px text-[11px]',
      ratingText: 'text-xs',
      oddsCellPx: 'px-2.5',
      oddsGap: 'gap-1.5',
      oddsBadge: 'rounded px-1.5 py-0 text-[11px]',
      oddsArrow: 'h-2.5 w-2.5',
      oddsSubGap: 'mt-0',
      liqBarGap: 'mt-0.5',
      calcBtn: 'h-6 rounded-md px-2 text-[11px]',
      iconBtn: 'h-6 w-6 rounded-md',
    };
  }, [openPanelsCount, tableDensity]);
  const { rowPad, logoSize } = tableLayout;

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const handleQuickVerifyRow = async (row: OddsmatcherRow) => {
    const api = window.oddspulse?.verifyRowQuotes;
    if (!api || verifyingRowIds[row.id]) return;
    setVerifyingRowIds((prev) => ({ ...prev, [row.id]: true }));
    try {
      await api({
        rowId: row.id,
        eventKey: row.eventKey,
        sport: row.sport,
        eventName: row.eventName,
        homeTeam: row.homeTeam,
        awayTeam: row.awayTeam,
        startTime: row.startTime,
        marketType: row.marketType,
        selectionKey: row.selectionKey,
        bookmakerId: row.bookmakerId,
        bookmakerName: row.bookmakerName,
        bookmakerEventId: row.bookmakerEventId,
        bookmakerMarketId: row.bookmakerMarketId,
        bookmakerMetadata: row.bookmakerMetadata,
        bookmakerSwapped: row.bookmakerSwapped,
        previousBackOdds: row.backOdds,
        exchangeId: row.exchangeId,
        exchangeName: row.exchangeName,
        exchangeEventId: row.exchangeEventId,
        exchangeMarketId: row.exchangeMarketId,
        exchangeMetadata: row.exchangeMetadata,
        exchangeSwapped: row.exchangeSwapped,
        previousLayOdds: row.layOdds,
        previousLiquidity: row.liquidity,
      });
    } catch {
      // Ignore single-row quick verify network errors
    } finally {
      setVerifyingRowIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const lockedSet = useMemo(() => new Set(lockedRowIds), [lockedRowIds]);

  const competitionOptions = useMemo(
    () => buildCompetitionOptions(snapshot.rows, sport === 'ALL' ? undefined : sport, leagues),
    [snapshot.rows, sport, leagues]
  );

  const topCompetitionsForSport = useMemo(() => getTopCompetitionValues(sport), [sport]);

  const isTopCompetitionsActive = useMemo(() => {
    if (topCompetitionsForSport.length === 0) return false;
    if (leagues.length !== topCompetitionsForSport.length) return false;
    const selected = new Set(leagues);
    return topCompetitionsForSport.every((comp) => selected.has(comp));
  }, [leagues, topCompetitionsForSport]);

  // Prune selected competitions that belong to another sport when switching sport tab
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

  const bookmakerOptions = useMemo<SourceOption[]>(
    () =>
      buildBookmakerSourceOptions(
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

  const exchangeOptions = useMemo<SourceOption[]>(
    () =>
      buildExchangeSourceOptions(
        {
          sources: snapshot.sources,
        },
        enabledSources
      ),
    [snapshot.sources, enabledSources]
  );

  // Prune any previously selected bookmaker/exchange if it later enters error state
  useEffect(() => {
    const disabledBookIds = new Set(bookmakerOptions.filter((o) => o.disabled).map((o) => o.id));
    if (disabledBookIds.size > 0) {
      setBookmakers((prev) => {
        const next = prev.filter((id) => !disabledBookIds.has(id));
        return next.length === prev.length ? prev : next;
      });
    }
    const disabledExIds = new Set(exchangeOptions.filter((o) => o.disabled).map((o) => o.id));
    if (disabledExIds.size > 0) {
      setExchanges((prev) => {
        const next = prev.filter((id) => !disabledExIds.has(id));
        return next.length === prev.length ? prev : next;
      });
    }
  }, [bookmakerOptions, exchangeOptions]);

  // Live event density map per local calendar day (YYYY-MM-DD) for calendar day dots
  const eventDateCounts = useMemo(
    () => countEventsByLocalDate(snapshot.rows),
    [snapshot.rows]
  );

  const enriched = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const nowMs = Date.now();
    const bookmakerSet = bookmakers.length > 0 ? new Set(bookmakers) : null;
    const exchangeSet = exchanges.length > 0 ? new Set(exchanges) : null;

    const list: Array<{
      row: OddsmatcherRow;
      rating: number;
      profit: number;
      layStake: number;
      liability: number;
    }> = [];

    for (const row of snapshot.rows) {
      if (sport !== 'ALL' && row.sport !== sport) continue;
      if (leagues.length > 0 && !matchesWatchLeagues(leagues, row.league, row.sport)) continue;
      if (market !== 'ALL' && row.marketType !== market) continue;
      if (bookmakerSet && !bookmakerSet.has(row.bookmakerId)) continue;
      if (exchangeSet && !exchangeSet.has(row.exchangeId)) continue;
      if (row.backOdds < minBack || row.backOdds > maxBack) continue;
      if (row.liquidity < minLiquidity) continue;
      if (onlySurebets && !isRowSurebet(row)) continue;
      if (noSurebets && isRowSurebet(row)) continue;
      if (onlyDirectSources && row.bookmakerIsAggregator) continue;
      if (hideSuspectStale && row.bookmakerSuspectStale) continue;

      if (!matchesDateRange(row.startTime, dateRange, nowMs)) continue;

      if (q) {
        const hay = `${row.eventName} ${row.league} ${row.selectionLabel} ${row.bookmakerName}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      const calc = calculateSingleMatch({
        mode,
        stake,
        backOdds: row.backOdds,
        layOdds: row.layOdds,
        commission: row.commission,
        refundAmount: stake,
        refundRetention: 70,
      });

      if (calc.rating < minRating) continue;

      list.push({
        row,
        rating: calc.rating,
        profit: calc.expectedProfit,
        layStake: calc.layStake,
        liability: calc.liability,
      });
    }

    const mult = sortDir === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      switch (sortBy) {
        case 'rating':
          return (a.rating - b.rating) * mult;
        case 'profit':
          return (a.profit - b.profit) * mult;
        case 'backOdds':
          return (a.row.backOdds - b.row.backOdds) * mult;
        case 'layOdds':
          return (a.row.layOdds - b.row.layOdds) * mult;
        case 'liquidity':
          return (a.row.liquidity - b.row.liquidity) * mult;
        case 'startTime':
          return (
            (parseTimestampMs(a.row.startTime) - parseTimestampMs(b.row.startTime)) * mult
          );
      }
    });

    return list;
  }, [
    snapshot.rows,
    deferredSearch,
    sport,
    leagues,
    market,
    bookmakers,
    exchanges,
    minBack,
    maxBack,
    minRating,
    minLiquidity,
    dateRange,
    onlySurebets,
    noSurebets,
    hideSuspectStale,
    onlyDirectSources,
    mode,
    stake,
    sortBy,
    sortDir,
  ]);

  const suspectStaleCount = useMemo(
    () => snapshot.rows.reduce((acc, r) => acc + (r.bookmakerSuspectStale ? 1 : 0), 0),
    [snapshot.rows]
  );

  const SORT_LABELS: Record<SortKey, string> = {
    startTime: 'Data/Ora',
    rating: 'Rating',
    backOdds: 'Quota Punta',
    layOdds: 'Quota Banca',
    liquidity: 'Liquidità',
    profit: 'Esito',
  };

  const toggleSort = (key: SortKey) => {
    const nextDir: 'asc' | 'desc' =
      sortBy === key ? (sortDir === 'desc' ? 'asc' : 'desc') : key === 'startTime' ? 'asc' : 'desc';
    setSortBy(key);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Ordinato per ${SORT_LABELS[key]}, ${nextDir === 'asc' ? 'crescente' : 'decrescente'}`
    );
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortBy !== key) return <ArrowUpDown className="h-3 w-3 opacity-45" aria-hidden="true" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3 w-3 text-brand-300" aria-hidden="true" />
    ) : (
      <ArrowUp className="h-3 w-3 text-brand-300" aria-hidden="true" />
    );
  };

  const getAriaSort = (key: SortKey): 'ascending' | 'descending' | undefined =>
    sortBy === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined;

  const bestRow = enriched[0];
  const avgTopLiq = useMemo(() => {
    const top = enriched.slice(0, 20);
    if (top.length === 0) return 0;
    return top.reduce((s, x) => s + x.row.liquidity, 0) / top.length;
  }, [enriched]);

  const pagination = useMemo(
    () => computePaginationWindow(enriched.length, currentPage, pageSize),
    [enriched.length, currentPage, pageSize]
  );

  // Evita di rimanere oltre l'ultima pagina se un aggiornamento live riduce i risultati
  useEffect(() => {
    if (currentPage > pagination.totalPages) {
      setCurrentPage(pagination.totalPages);
    }
  }, [currentPage, pagination.totalPages]);

  // Riporta alla prima pagina quando cambiano filtri, ordinamento, modalità o righe per pagina
  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    sport,
    leagues,
    market,
    bookmakers,
    exchanges,
    minBack,
    maxBack,
    minRating,
    minLiquidity,
    dateRange,
    onlySurebets,
    noSurebets,
    hideSuspectStale,
    onlyDirectSources,
    mode,
    sortBy,
    sortDir,
    pageSize,
  ]);

  const paginationItems = useMemo(
    () => buildPaginationItems(pagination.currentPage, pagination.totalPages, 1),
    [pagination.currentPage, pagination.totalPages]
  );

  const visibleRows = useMemo(
    () => enriched.slice(pagination.startIndex, pagination.endIndex),
    [enriched, pagination.startIndex, pagination.endIndex]
  );

  const goToPage = (page: number) => {
    const next = Math.min(Math.max(1, page), pagination.totalPages);
    setCurrentPage(next);
    tableScrollRef.current?.scrollTo({ top: 0 });
  };

  const hasConnectionIssue =
    !isBrowserOnline ||
    snapshot.connection.health === 'offline' ||
    (snapshot.rows.length === 0 &&
      !snapshot.stats.isRunning &&
      (snapshot.connection.failedSourcesCount > 0 ||
        (snapshot.stats.lastCompletedAt !== null &&
          snapshot.connection.exchangesOnlineCount === 0)));

  const noSourcesEnabled = snapshot.connection.enabledSourcesCount === 0;

  const handleDateRangeChange = (next: DateRangeValue, meta?: { pendingEnd?: boolean }) => {
    setDateRange(next);
    onDateRangeFilterChange?.(next, meta);
  };

  const isFutureDateSelected = useMemo(() => needsFutureDateScrape(dateRange), [dateRange]);
  const selectedDateWindow = useMemo(() => resolveScrapeDateWindow(dateRange), [dateRange]);
  const selectedDateLabel = selectedDateWindow
    ? formatScrapeDateWindowLabel(selectedDateWindow)
    : null;
  const isDateRangeScraping = Boolean(snapshot.stats.isDateRangeScraping);

  const resetAllFilters = () => {
    onChangeMode('normal');
    setSport('ALL');
    setLeagues([]);
    setMarket('ALL');
    setBookmakers([]);
    setExchanges([]);
    setMinBack(1.15);
    setMaxBack(15);
    setMinRating(0);
    setMinLiquidity(5);
    handleDateRangeChange(EMPTY_DATE_RANGE);
    setOnlySurebets(false);
    setNoSurebets(false);
    setHideSuspectStale(false);
    setOnlyDirectSources(false);
    setSearch('');
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onClear: () => void }> = [];

    if (leagues.length > 0) {
      chips.push({
        id: 'leagues',
        label: formatFittingListSummary(leagues, 26),
        onClear: () => setLeagues([]),
      });
    }

    if (market !== 'ALL') {
      const marketShort: Record<MarketType, string> = {
        '1X2': '1X2',
        OVER_UNDER_25: 'U/O 2.5',
        BTTS: 'Goal/NoGoal',
        H2H: 'Testa a Testa',
      };
      chips.push({
        id: 'market',
        label: marketShort[market] ?? market,
        onClear: () => setMarket('ALL'),
      });
    }

    if (bookmakers.length > 0) {
      const firstName =
        bookmakerOptions.find((b) => b.id === bookmakers[0])?.name ?? bookmakers[0];
      chips.push({
        id: 'bookmakers',
        label:
          bookmakers.length === 1
            ? firstName
            : `${firstName} +${bookmakers.length - 1}`,
        onClear: () => setBookmakers([]),
      });
    }

    if (exchanges.length > 0) {
      const firstName =
        exchangeOptions.find((e) => e.id === exchanges[0])?.name ?? exchanges[0];
      chips.push({
        id: 'exchanges',
        label:
          exchanges.length === 1
            ? firstName
            : `${firstName} +${exchanges.length - 1}`,
        onClear: () => setExchanges([]),
      });
    }

    if (Math.abs(minBack - 1.15) > 0.005 || Math.abs(maxBack - 15) > 0.005) {
      chips.push({
        id: 'odds',
        label: `Q ${minBack}–${maxBack}`,
        onClear: () => {
          setMinBack(1.15);
          setMaxBack(15);
        },
      });
    }

    if (minRating > 0) {
      chips.push({
        id: 'rating',
        label: `Rating ≥${minRating}%`,
        onClear: () => setMinRating(0),
      });
    }

    if (Math.abs(minLiquidity - 5) > 0.005) {
      chips.push({
        id: 'liquidity',
        label: `Liq ≥€${minLiquidity}`,
        onClear: () => setMinLiquidity(5),
      });
    }

    if (dateRange.mode !== 'all') {
      const fmtDay = (iso: string | null) =>
        iso ? iso.slice(5).split('-').reverse().join('/') : '';
      const dateLabel =
        dateRange.mode === 'hours'
          ? `Entro ${dateRange.hours}h`
          : dateRange.startDate && dateRange.endDate && dateRange.startDate === dateRange.endDate
          ? fmtDay(dateRange.startDate)
          : `${fmtDay(dateRange.startDate)}–${fmtDay(dateRange.endDate)}`;
      chips.push({
        id: 'date',
        label: dateLabel,
        onClear: () => handleDateRangeChange(EMPTY_DATE_RANGE),
      });
    }

    if (onlySurebets) {
      chips.push({
        id: 'surebet',
        label: 'Solo Surebet',
        onClear: () => setOnlySurebets(false),
      });
    }

    if (noSurebets) {
      chips.push({
        id: 'noSurebet',
        label: 'No Surebet',
        onClear: () => setNoSurebets(false),
      });
    }

    if (hideSuspectStale) {
      chips.push({
        id: 'hideSuspectStale',
        label: 'No Quote Sospette',
        onClear: () => setHideSuspectStale(false),
      });
    }

    if (onlyDirectSources) {
      chips.push({
        id: 'onlyDirectSources',
        label: 'Solo Fonti Dirette',
        onClear: () => setOnlyDirectSources(false),
      });
    }

    return chips;
  }, [
    leagues,
    market,
    bookmakers,
    bookmakerOptions,
    exchanges,
    exchangeOptions,
    minBack,
    maxBack,
    minRating,
    minLiquidity,
    dateRange,
    onlySurebets,
    noSurebets,
    hideSuspectStale,
    onlyDirectSources,
  ]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Collapsible KPI Hero Row */}
      <div
        data-testid="oddsmatcher-kpi-wrapper"
        className={`grid transition-[grid-template-rows,opacity,margin-bottom] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showKpis ? 'mb-3 grid-rows-[1fr] opacity-100' : 'mb-0 grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden -mx-0.5 px-0.5">
          <div className="grid grid-cols-2 gap-3 pt-1 pb-1 lg:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.02 }}
        >
          <SpotlightCard
            interactive={Boolean(bestRow)}
            onClick={() => bestRow && onSelectRow(bestRow.row)}
            className="h-full rounded-2xl p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="truncate text-[11px] font-medium text-slate-400">
                Miglior Rating ({mode.toUpperCase()})
              </span>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-400/15 text-brand-300">
                <Sparkles className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <AnimatedNumber
                value={bestRow?.rating ?? 0}
                flashOnChange
                formatter={(v) => formatPct(v)}
                className="font-display text-2xl font-bold text-white"
              />
              {bestRow && (
                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                  @{formatOdds(bestRow.row.backOdds)}
                </span>
              )}
            </div>
            {bestRow ? (
              <div className="mt-0.5 truncate text-[11px] font-medium text-brand-300">
                {bestRow.row.eventName}
              </div>
            ) : (
              <div className="mt-0.5 text-[11px] text-slate-500">In attesa di quote live</div>
            )}
          </SpotlightCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
        >
          <SpotlightCard className="h-full rounded-2xl p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">Match Punta/Banca</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-500/15 text-accent-300">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <AnimatedNumber
                value={enriched.length}
                flashOnChange
                formatter={(v) => Math.round(v).toLocaleString('it-IT')}
                className="font-display text-2xl font-bold text-white"
              />
              <span className="text-[11px] text-slate-500">
                su {snapshot.rows.length.toLocaleString('it-IT')} live
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
              <div
                style={{
                  width: `${
                    snapshot.rows.length > 0
                      ? Math.max(4, Math.min(100, (enriched.length / snapshot.rows.length) * 100))
                      : 0
                  }%`,
                  transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="h-full rounded-full bg-gradient-to-r from-accent-400 to-brand-300"
              />
            </div>
          </SpotlightCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <SpotlightCard
            interactive
            onClick={() =>
              setOnlySurebets((v) => {
                const next = !v;
                if (next) setNoSurebets(false);
                return next;
              })
            }
            className={`h-full rounded-2xl p-3.5 ${
              onlySurebets ? 'border-brand-400/60 bg-brand-500/10 shadow-glow' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">Surebet (&ge; 100%)</span>
              <div
                className={`relative flex h-7 w-7 items-center justify-center rounded-lg ${
                  snapshot.stats.surebetsCount > 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800/80 text-slate-400'
                }`}
              >
                {snapshot.stats.surebetsCount > 0 && (
                  <span className="absolute inset-0 animate-ping rounded-lg bg-emerald-400/20" />
                )}
                <Flame className="relative h-4 w-4" />
              </div>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <AnimatedNumber
                value={snapshot.stats.surebetsCount}
                flashOnChange
                formatter={(v) => String(Math.round(v))}
                className="font-display text-2xl font-bold text-emerald-300"
              />
              <span className="text-[11px] text-slate-400">
                {onlySurebets ? 'Filtro Surebet attivo' : 'Clicca per filtrare'}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
              <div
                style={{
                  width: `${
                    snapshot.stats.surebetsCount > 0
                      ? Math.min(100, Math.max(18, snapshot.stats.surebetsCount * 14))
                      : 0
                  }%`,
                  transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-brand-300"
              />
            </div>
          </SpotlightCard>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14 }}
        >
          <SpotlightCard className="h-full rounded-2xl p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">Liquidità Media Top 20</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                <Radar className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <AnimatedNumber
                value={avgTopLiq}
                flashOnChange
                formatter={(v) => formatEuro(v)}
                className="font-display text-2xl font-bold text-white"
              />
              <span className="text-[11px] text-slate-400">Exchange</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
              <div
                style={{
                  width: `${
                    avgTopLiq > 0
                      ? Math.max(10, Math.min(100, (avgTopLiq / Math.max(100, stake * 4)) * 100))
                      : 0
                  }%`,
                  transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
              />
            </div>
          </SpotlightCard>
        </motion.div>
          </div>
        </div>
      </div>

      {/* Control & Filter Panel */}
      <search aria-label="Filtri Oddsmatcher" className="glass-panel relative z-30 mb-2.5 block rounded-2xl p-2.5">
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {/* Mode + Stake quick selector */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:flex-nowrap">
            <SlidingPillTrack
              activeKey={mode}
              pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400"
              className="flex rounded-xl border border-slate-800 bg-slate-950/85 p-0.5"
            >
              {(
                [
                  { id: 'normal', label: 'Normale' },
                  { id: 'snr', label: 'Freebet SNR' },
                  { id: 'sr', label: 'Bonus SR' },
                  { id: 'rf', label: 'Rimborso RF' },
                ] as Array<{ id: BetMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-pill-key={m.id}
                  onClick={() => onChangeMode(m.id)}
                  className={`relative z-10 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition xl:px-2.5 xl:text-xs ${
                    mode === m.id ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </SlidingPillTrack>

            <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/85 px-2.5 py-1 transition-colors focus-within:border-brand-400/65">
              <span className="whitespace-nowrap text-[11px] font-medium text-slate-400">Puntata €</span>
              <NumericInput
                min={1}
                value={stake}
                onChange={onChangeStake}
                placeholder="50"
                aria-label="Puntata euro"
                className="w-12 bg-transparent font-mono text-xs font-bold text-brand-200 focus:outline-none"
              />
              <div className="hidden items-center gap-1 border-l border-slate-800 pl-1.5 2xl:flex">
                {[25, 50, 100].map((presetStake) => (
                  <button
                    key={presetStake}
                    type="button"
                    onClick={() => onChangeStake(presetStake)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
                      Math.abs(stake - presetStake) < 0.01
                        ? 'bg-brand-400/20 text-brand-200'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    €{presetStake}
                  </button>
                ))}
              </div>
            </div>

            {/* Sport Pills */}
            <SlidingPillTrack
              activeKey={sport}
              pillClassName="rounded-lg bg-slate-800 shadow-inner"
              className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-950/85 p-0.5"
            >
              {(
                [
                  { id: 'ALL', label: 'Tutti' },
                  { id: 'football', label: 'Calcio' },
                  { id: 'tennis', label: 'Tennis' },
                  { id: 'basketball', label: 'Basket' },
                ] as Array<{ id: SportKey | 'ALL'; label: string }>
              ).map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  data-pill-key={sp.id}
                  onClick={() => setSport(sp.id)}
                  className={`relative z-10 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-medium transition xl:text-xs ${
                    sport === sp.id ? 'text-brand-300' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </SlidingPillTrack>
          </div>

          {/* Search & Toggle Filters (sempre allineati sulla destra nella stessa riga) */}
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5">
            <div className="relative min-w-[120px] max-w-[230px] flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Cerca squadra, lega o esito"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca squadra, lega... (/)"
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/85 py-1 pl-7 pr-6 text-xs text-white placeholder-slate-500 transition focus:border-brand-400/70 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Cancella testo ricerca"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition hover:text-white"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="button"
              data-testid="toggle-kpi-cards"
              onClick={onToggleKpis}
              title={showKpis ? 'Nascondi schede riepilogo KPI' : 'Mostra schede riepilogo KPI'}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 xl:text-xs ${
                showKpis
                  ? 'border-brand-400/40 bg-brand-500/10 text-brand-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Riepilogo
            </button>
            <button
              type="button"
              data-testid="om-toggle-filters"
              onClick={() => setShowFilters((v) => !v)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 xl:text-xs ${
                showFilters
                  ? 'border-brand-400/40 bg-brand-500/10 text-brand-200'
                  : activeFilterChips.length > 0
                  ? 'border-brand-400/50 bg-brand-500/15 text-brand-100 shadow-[0_0_14px_-4px_rgb(var(--brand-400)/0.45)] hover:border-brand-400/70 hover:bg-brand-500/20'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <Filter
                className={`h-3.5 w-3.5 ${
                  activeFilterChips.length > 0 ? 'text-brand-300' : ''
                }`}
              />
              <span>Filtri</span>
              {activeFilterChips.length > 0 && (
                <span className="rounded-full bg-brand-400/25 px-1.5 py-px font-mono text-[10px] font-bold text-brand-200">
                  {activeFilterChips.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Compact Active Filters Strip when banner is closed */}
        <AnimatePresence initial={false}>
          {!showFilters && activeFilterChips.length > 0 && (
            <motion.div
              key="om-collapsed-filters-bar"
              data-testid="om-collapsed-filters-bar"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Filtri attivi:
                  </span>
                  {activeFilterChips.map((chip) => (
                    <span
                      key={chip.id}
                      data-testid={`om-filter-chip-${chip.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-brand-400/30 bg-brand-500/10 px-2 py-0.5 text-[10px] font-semibold text-brand-200"
                    >
                      <span className="max-w-[220px] truncate">{chip.label}</span>
                      <button
                        type="button"
                        onClick={chip.onClear}
                        aria-label={`Rimuovi filtro ${chip.label}`}
                        className="rounded-full p-0.5 text-brand-300/75 transition hover:bg-brand-400/20 hover:text-white"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="om-collapsed-reset-filters"
                  onClick={resetAllFilters}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset Filtri
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Advanced Filter Row (smooth slide-down and slide-up) */}
        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div
              key="om-filters-drawer"
              data-testid="om-filters-drawer"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 space-y-2 border-t border-slate-800/80 pt-2.5">
            {/* Compact Filter Toolbar: Preset Rapidi popover trigger + No Surebet ON/OFF + Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <QuickPresetsMenu
                data-testid="om-quick-presets-btn"
                menuTestId="om-quick-presets-menu"
                menuTitle="Preset Rapidi Matched Betting"
                activeCount={
                  (isTopCompetitionsActive ? 1 : 0) +
                  (onlySurebets ? 1 : 0) +
                  (onlyDirectSources ? 1 : 0)
                }
                items={[
                  {
                    id: 'qualifier',
                    label: 'Qualificante (≥95%)',
                    description: 'Normale · Rating ≥95% · Quota 1.50–5.00 · Liq ≥25€',
                    tone: 'brand',
                    icon: <Target className="h-3 w-3" />,
                    active:
                      mode === 'normal' &&
                      !onlySurebets &&
                      Math.abs(minBack - 1.5) < 0.005 &&
                      Math.abs(maxBack - 5.0) < 0.005 &&
                      Math.abs(minRating - 95) < 0.005 &&
                      Math.abs(minLiquidity - 25) < 0.005,
                    onSelect: () => {
                      onChangeMode('normal');
                      setMinBack(1.5);
                      setMaxBack(5.0);
                      setMinRating(95);
                      setMinLiquidity(25);
                      setOnlySurebets(false);
                    },
                  },
                  {
                    id: 'snr',
                    label: 'Freebet SNR (Q ≥ 4.0)',
                    description: 'Freebet SNR · Rating ≥65% · Quota 4.00–12.00 · Liq ≥20€',
                    tone: 'accent',
                    icon: <Gift className="h-3 w-3" />,
                    active:
                      mode === 'snr' &&
                      !onlySurebets &&
                      Math.abs(minBack - 4.0) < 0.005 &&
                      Math.abs(maxBack - 12.0) < 0.005 &&
                      Math.abs(minRating - 65) < 0.005 &&
                      Math.abs(minLiquidity - 20) < 0.005,
                    onSelect: () => {
                      onChangeMode('snr');
                      setMinBack(4.0);
                      setMaxBack(12.0);
                      setMinRating(65);
                      setMinLiquidity(20);
                      setOnlySurebets(false);
                    },
                  },
                  {
                    id: 'surebet',
                    label: 'Solo Surebet (≥100%)',
                    description: 'Normale · Solo Surebet ≥100% · Quota 1.10–20.00 · Liq ≥10€',
                    tone: 'emerald',
                    icon: <Flame className="h-3 w-3" />,
                    active: onlySurebets,
                    onSelect: () => {
                      onChangeMode('normal');
                      setMinBack(1.1);
                      setMaxBack(20);
                      setMinRating(100);
                      setMinLiquidity(10);
                      setOnlySurebets(true);
                      setNoSurebets(false);
                    },
                  },
                  {
                    id: 'high-liquidity',
                    label: 'Alta Liquidità (≥100€)',
                    description: 'Filtra solo mercati Exchange con almeno 100€ disponibili',
                    tone: 'amber',
                    icon: <Coins className="h-3 w-3" />,
                    active: !onlySurebets && minLiquidity >= 100,
                    onSelect: () => {
                      setMinLiquidity(100);
                      setOnlySurebets(false);
                    },
                  },
                  {
                    id: 'top-competitions',
                    label: 'Top Competizioni',
                    description: 'Serie A/B, Premier, LaLiga, Bundesliga, UEFA, ATP/WTA, NBA',
                    tone: 'sky',
                    icon: <Trophy className="h-3 w-3" />,
                    active: isTopCompetitionsActive,
                    onSelect: () => {
                      setLeagues(isTopCompetitionsActive ? [] : topCompetitionsForSport);
                    },
                  },
                  {
                    id: 'direct-sources-only',
                    label: 'Solo Fonti Dirette',
                    description: 'Esclude i bookmaker letti tramite feed aggregatore esterno (zero ritardo B2B)',
                    tone: 'emerald',
                    icon: <ShieldCheck className="h-3 w-3" />,
                    active: onlyDirectSources,
                    onSelect: () => {
                      setOnlyDirectSources((v) => !v);
                    },
                  },
                ] satisfies QuickPresetItem[]}
                onReset={resetAllFilters}
                resetLabel="Reset tutti i filtri"
              />

              <button
                type="button"
                data-testid="om-no-surebet-toggle"
                aria-pressed={noSurebets}
                onClick={() =>
                  setNoSurebets((v) => {
                    const next = !v;
                    if (next) setOnlySurebets(false);
                    return next;
                  })
                }
                title="Esclude automaticamente tutte le surebet recuperate (Rating Normale ≥ 100%)"
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  noSurebets
                    ? 'border-rose-400/60 bg-rose-500/15 text-rose-100 shadow-[0_0_12px_-4px_rgba(244,63,94,0.45)]'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <Ban aria-hidden="true" className={`h-3.5 w-3.5 ${noSurebets ? 'text-rose-300' : 'text-slate-400'}`} />
                <span>No Surebet</span>
                <span
                  aria-hidden="true"
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                    noSurebets
                      ? 'bg-rose-400/25 text-rose-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {noSurebets ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-testid="om-hide-stale-toggle"
                aria-pressed={hideSuspectStale}
                onClick={() => setHideSuspectStale((v) => !v)}
                title="No Quote Sospette • Nasconde le quote da feed aggregatore (es. SNAI, Sisal, GoldBet) fuori mercato rispetto alle fonti dirette live, probabili cali quota già avvenuti sul sito"
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  hideSuspectStale
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-100 shadow-[0_0_12px_-4px_rgba(245,158,11,0.45)]'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <ShieldAlert
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${hideSuspectStale ? 'text-amber-300' : 'text-slate-400'}`}
                />
                <span>No Quote Sospette</span>
                {suspectStaleCount > 0 && !hideSuspectStale && (
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-amber-500/20 px-1.5 py-px font-mono text-[9px] font-bold text-amber-300"
                  >
                    {suspectStaleCount}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                    hideSuspectStale
                      ? 'bg-amber-400/25 text-amber-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {hideSuspectStale ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-testid="om-only-direct-toggle"
                aria-pressed={onlyDirectSources}
                onClick={() => setOnlyDirectSources((v) => !v)}
                title="Solo Fonti Dirette • Mostra esclusivamente i bookmaker interrogati direttamente in tempo reale (es. PokerStars, Gioco Digitale, 888sport, LeoVegas, NetBet, Stanleybet, Betfair SB, Pinnacle)"
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  onlyDirectSources
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100 shadow-[0_0_12px_-4px_rgba(16,185,129,0.45)]'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <ShieldCheck
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${onlyDirectSources ? 'text-emerald-300' : 'text-slate-400'}`}
                />
                <span>Solo Dirette</span>
                <span
                  aria-hidden="true"
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${
                    onlyDirectSources
                      ? 'bg-emerald-400/25 text-emerald-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {onlyDirectSources ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-testid="om-reset-filters-btn"
                onClick={resetAllFilters}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[10px] font-medium text-slate-400 transition hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filtri
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 2xl:grid-cols-8">
            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-500">
                Competizioni ({leagues.length === 0 ? 'Tutte' : leagues.length})
              </label>
              <CustomMultiSelect<string>
                data-testid="om-league-select"
                values={leagues}
                allLabel="Tutte le competizioni"
                minMenuWidth={240}
                options={competitionOptions}
                onChange={setLeagues}
              />
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-500">Mercato</label>
              <CustomSelect<MarketType | 'ALL'>
                data-testid="om-market-select"
                className="mt-1"
                value={market}
                minMenuWidth={185}
                onChange={setMarket}
                options={[
                  { value: 'ALL', label: 'Tutti i mercati' },
                  { value: '1X2', label: 'Esito Finale 1X2' },
                  { value: 'OVER_UNDER_25', label: 'Under/Over 2.5' },
                  { value: 'BTTS', label: 'Goal / NoGoal' },
                  { value: 'H2H', label: 'Testa a Testa' },
                ]}
              />
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-500">Bookmaker</label>
              <SourceMultiSelect
                data-testid="om-bookmaker-select"
                values={bookmakers}
                allLabel="Tutti i Bookmaker"
                searchPlaceholder="Cerca bookmaker per nome..."
                options={bookmakerOptions}
                onChange={setBookmakers}
              />
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-wider text-slate-500">Exchange</label>
              <SourceMultiSelect
                data-testid="om-exchange-select"
                values={exchanges}
                allLabel="Tutti gli Exchange"
                options={exchangeOptions}
                onChange={setExchanges}
              />
            </div>

            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Quota Punta (Min / Max)
              </label>
              <div className="mt-1 flex items-center gap-1">
                <input
                  type="number"
                  aria-label="Quota punta minima"
                  step={0.1}
                  min={1.01}
                  value={minBack}
                  onChange={(e) => setMinBack(parseFloat(e.target.value) || 1.01)}
                  className="w-1/2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
                />
                <input
                  type="number"
                  aria-label="Quota punta massima"
                  step={0.5}
                  min={1.05}
                  value={maxBack}
                  onChange={(e) => setMaxBack(parseFloat(e.target.value) || 50)}
                  className="w-1/2 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="om-min-rating" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Rating Min (%)
              </label>
              <input
                id="om-min-rating"
                type="number"
                step={1}
                value={minRating}
                onChange={(e) => setMinRating(parseFloat(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="om-min-liq" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Liquidità Min (€)
              </label>
              <input
                id="om-min-liq"
                type="number"
                step={5}
                min={0}
                value={minLiquidity}
                onChange={(e) => setMinLiquidity(parseFloat(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Data / Periodo
              </label>
              <DateRangeCalendar
                value={dateRange}
                onChange={handleDateRangeChange}
                eventDateCounts={eventDateCounts}
                isScraping={isDateRangeScraping && isFutureDateSelected}
              />
            </div>
            </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </search>

      {/* Main Live Odds Table */}
      <div
        style={{ contain: 'layout style' }}
        className="glass-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl"
      >
        {isDateRangeScraping && isFutureDateSelected && enriched.length > 0 && (
          <div
            data-testid="oddsmatcher-date-scrape-banner"
            className="flex items-center justify-between gap-2 border-b border-brand-400/25 bg-brand-500/10 px-4 py-2 text-xs text-brand-200"
          >
            <div className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-300" />
              <span>
                Ricerca competizioni e quote aggiuntive per il periodo{' '}
                <strong className="font-mono text-white">{selectedDateLabel}</strong> in corso...
              </span>
            </div>
            <span className="font-mono text-[11px] text-brand-300/90">
              {enriched.length} quote già disponibili
            </span>
          </div>
        )}
        <div
          ref={tableScrollRef}
          role="region"
          aria-label="Tabella quote live Oddsmatcher"
          tabIndex={0}
          className="table-scroll-region flex-1 overflow-auto"
        >
          <div role="status" aria-live="polite" className="visually-hidden">
            {sortAnnouncement}
          </div>
          {enriched.length === 0 && isDateRangeScraping && isFutureDateSelected ? (
            <div
              data-testid="oddsmatcher-date-scrape-loading"
              className="flex h-full flex-col items-center justify-center gap-4 p-10 text-center"
            >
              <div className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400/30" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-400/40 bg-brand-500/15 text-brand-300 shadow-glow">
                  <Radar className="h-6 w-6 animate-spin" />
                </div>
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Ricerca Quote Future in Corso...
                </h3>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  Scansione di Exchange e Bookmaker per trovare le competizioni e le quote nel periodo{' '}
                  <strong className="font-mono text-brand-200">{selectedDateLabel}</strong>.
                </p>
              </div>
            </div>
          ) : snapshot.rows.length === 0 &&
          (snapshot.stats.isRunning ||
            (autoScrapeActive &&
              snapshot.connection.health === 'idle' &&
              snapshot.connection.failedSourcesCount === 0 &&
              isBrowserOnline)) ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-10 text-center">
              <div className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400/30" />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-400/40 bg-brand-500/15 text-brand-300 shadow-glow">
                  <Radar className="h-6 w-6 animate-spin" />
                </div>
              </div>
              <h3 className="font-display text-base font-bold text-white">
                Scraping Quote Live in Corso...
              </h3>
              <div className="flex flex-wrap justify-center gap-2">
                {snapshot.sources
                  .filter((s) => s.enabled)
                  .map((s) => (
                    <span
                      key={s.id}
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        s.state === 'ok'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : s.state === 'scraping'
                          ? 'border-brand-400/40 bg-brand-500/10 text-brand-200'
                          : 'border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.state === 'ok'
                            ? 'bg-emerald-400'
                            : s.state === 'scraping'
                            ? 'animate-ping bg-brand-400'
                            : 'bg-slate-600'
                        }`}
                      />
                      {s.shortName} {s.marketsCount > 0 && `(${s.marketsCount})`}
                    </span>
                  ))}
              </div>
            </div>
          ) : snapshot.rows.length === 0 && hasConnectionIssue ? (
            <ConnectionAlert
              snapshot={snapshot}
              isBrowserOnline={isBrowserOnline}
              variant="empty"
              onRetry={onRetryScrape}
              onOpenScrapers={onOpenScrapers}
            />
          ) : snapshot.rows.length === 0 && noSourcesEnabled ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
              <Radar className="h-8 w-8 text-amber-400" />
              <div className="text-sm font-semibold text-slate-200">
                Nessuna fonte di scraping attiva
              </div>
              <p className="max-w-md text-xs text-slate-400">
                Attiva almeno un bookmaker e un exchange nella sezione Motore Scraping per confrontare le quote.
              </p>
              <button
                onClick={onOpenScrapers}
                className="rounded-xl border border-brand-400/40 bg-brand-500/15 px-4 py-2 text-xs font-bold text-brand-200 hover:bg-brand-500/25"
              >
                Apri Motore Scraping
              </button>
            </div>
          ) : snapshot.rows.length === 0 && !autoScrapeActive ? (
            <AutoScrapePausedState
              data-testid="oddsmatcher-paused-empty"
              onRetryScrape={onRetryScrape}
              onRestartAutoScrape={onRestartAutoScrape}
            />
          ) : snapshot.rows.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
              <Radar className="h-8 w-8 text-slate-500" />
              <div className="text-sm font-semibold text-slate-200">
                Nessuna quota abbinata trovata nell&apos;ultimo ciclo
              </div>
              <p className="max-w-md text-xs text-slate-400">
                Verifica le fonti abilitate o avvia una nuova scansione per aggiornare i mercati disponibili.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRetryScrape}
                  className="flex items-center gap-1.5 rounded-xl border border-brand-400/40 bg-brand-500/15 px-4 py-2 text-xs font-bold text-brand-200 hover:bg-brand-500/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Scansiona Ora
                </button>
                <button
                  type="button"
                  onClick={onOpenScrapers}
                  className="rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-slate-300 hover:border-brand-400/40 hover:text-white"
                >
                  Apri Motore Scraping
                </button>
              </div>
            </div>
          ) : enriched.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2.5 p-10 text-center">
              <Search className="h-8 w-8 text-slate-600" />
              <div className="text-sm font-semibold text-slate-300">
                Nessun match corrisponde ai filtri attuali
              </div>
              <p className="max-w-md text-xs text-slate-500">
                {isFutureDateSelected ? (
                  <>
                    Nessuna quota abbinata trovata per il periodo{' '}
                    <strong className="font-mono text-slate-300">{selectedDateLabel}</strong> con i filtri correnti.
                    Puoi rilanciare la scansione sul periodo o allargare i filtri (alcuni bookmaker/exchange pubblicano le quote fino a 7–14 giorni prima).
                  </>
                ) : (
                  <>
                    Ci sono <strong className="text-slate-300">{snapshot.rows.length}</strong> quote live disponibili: prova ad abbassare la liquidità minima, allargare le quote o ripristinare i filtri.
                  </>
                )}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                {isFutureDateSelected && onDateRangeFilterChange && (
                  <button
                    type="button"
                    data-testid="oddsmatcher-rescan-date-btn"
                    onClick={() => onDateRangeFilterChange(dateRange, { force: true })}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Riscansiona periodo {selectedDateLabel}
                  </button>
                )}
                <button
                  onClick={resetAllFilters}
                  className="rounded-xl border border-brand-400/40 bg-brand-500/15 px-4 py-1.5 text-xs font-bold text-brand-200 transition hover:bg-brand-500/25"
                >
                  Ripristina tutti i filtri
                </button>
              </div>
            </div>
          ) : (
            <table
              data-testid="oddsmatcher-table"
              data-compact-level={openPanelsCount}
              className="w-full min-w-[1040px] border-collapse text-left text-xs"
            >
              <caption className="visually-hidden">
                Quote live abbinate Bookmaker contro Exchange
              </caption>
              <thead className="sticky-thead sticky top-0 z-20 border-b border-slate-800/90">
                <tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <th
                    scope="col"
                    aria-sort={getAriaSort('startTime')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad}`}
                  >
                    <button
                      type="button"
                      data-no-press="true"
                      aria-description="Ordinabile"
                      onClick={() => toggleSort('startTime')}
                      className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
                        sortBy === 'startTime' ? 'text-brand-300' : ''
                      }`}
                    >
                      Data/Ora {renderSortIcon('startTime')}
                    </button>
                  </th>
                  <th scope="col" className={`whitespace-nowrap px-2.5 ${tableLayout.thPad}`}>
                    Evento &amp; Campionato
                  </th>
                  <th scope="col" className={`whitespace-nowrap px-2.5 ${tableLayout.thPad}`}>
                    Mercato / Esito
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('rating')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    <button
                      type="button"
                      data-no-press="true"
                      aria-description="Ordinabile"
                      onClick={() => toggleSort('rating')}
                      className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
                        sortBy === 'rating' ? 'text-brand-300' : ''
                      }`}
                    >
                      Rating {renderSortIcon('rating')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('backOdds')}
                    className={`min-w-[132px] whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    <button
                      type="button"
                      data-no-press="true"
                      aria-description="Ordinabile"
                      onClick={() => toggleSort('backOdds')}
                      className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
                        sortBy === 'backOdds' ? 'text-brand-300' : ''
                      }`}
                    >
                      Punta (Book) {renderSortIcon('backOdds')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('layOdds')}
                    className={`min-w-[172px] whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    <button
                      type="button"
                      data-no-press="true"
                      aria-description="Ordinabile"
                      onClick={() => toggleSort('layOdds')}
                      className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
                        sortBy === 'layOdds' ? 'text-brand-300' : ''
                      }`}
                    >
                      Banca (Exch) {renderSortIcon('layOdds')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('liquidity')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    <button
                      type="button"
                      data-no-press="true"
                      aria-description="Ordinabile"
                      onClick={() => toggleSort('liquidity')}
                      className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
                        sortBy === 'liquidity' ? 'text-brand-300' : ''
                      }`}
                    >
                      Liquidità {renderSortIcon('liquidity')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('profit')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    <button
                      type="button"
                      data-no-press="true"
                      aria-description="Ordinabile"
                      onClick={() => toggleSort('profit')}
                      className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
                        sortBy === 'profit' ? 'text-brand-300' : ''
                      }`}
                    >
                      Esito (€) {renderSortIcon('profit')}
                    </button>
                  </th>
                  <th scope="col" className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-center`}>
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55">
                {visibleRows.map(({ row, rating, profit, layStake }) => {
                  const tm = formatEventTime(row.startTime);
                  const isLocked = lockedSet.has(row.id);
                  const freshness = formatQuoteAge(row.updatedAt, nowTick);
                  const bkAge = formatQuoteAge(row.bookmakerScrapedAt ?? row.updatedAt, nowTick);
                  const exAge = formatQuoteAge(row.exchangeScrapedAt ?? row.updatedAt, nowTick);
                  const isRowVerifying = Boolean(verifyingRowIds[row.id]);
                  const liqRatio =
                    layStake > 0 ? Math.min(1, row.liquidity / (layStake * 2)) : 1;
                  const liqEnough = row.liquidity >= layStake;
                  const freshnessTitle = `${row.bookmakerName}: ${bkAge.label}${
                    row.bookmakerCacheAgeSec && row.bookmakerCacheAgeSec >= 60
                      ? ` (cache feed ~${Math.round(row.bookmakerCacheAgeSec / 60)}m)`
                      : row.bookmakerIsAggregator
                      ? ' (feed ADM)'
                      : ' (diretto)'
                  } • ${row.exchangeName}: ${exAge.label}`;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectRow(row)}
                      className={`oddsmatcher-row table-row-interactive group cursor-pointer ${
                        isLocked
                          ? 'bg-accent-500/[0.08] hover:bg-accent-500/[0.14]'
                          : row.isSurebet && mode === 'normal'
                          ? 'bg-brand-500/[0.045] hover:bg-brand-500/[0.1]'
                          : 'hover:bg-brand-500/[0.07]'
                      }`}
                    >
                      <td className={`whitespace-nowrap px-2.5 ${tableLayout.cellLeading} ${rowPad}`}>
                        <div className={`font-mono ${tableLayout.timeText} font-semibold text-slate-200`}>
                          {tm.date} <span className="text-brand-300">{tm.time}</span>
                        </div>
                        <div className={`${tableLayout.subGap} flex items-center gap-1.5 text-[10px] text-slate-500`}>
                          <span>{tm.relative}</span>
                          <span
                            title={freshnessTitle}
                            data-testid="om-row-freshness"
                            className={`inline-flex items-center gap-1 rounded px-1 py-px font-mono text-[9px] font-semibold ${
                              freshness.tone === 'fresh'
                                ? 'bg-emerald-500/10 text-emerald-300'
                                : freshness.tone === 'aging'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                freshness.tone === 'fresh'
                                  ? 'bg-emerald-400'
                                  : freshness.tone === 'aging'
                                  ? 'bg-amber-400'
                                  : 'bg-rose-400'
                              }`}
                            />
                            {freshness.label}
                          </span>
                        </div>
                      </td>

                      <td className={`max-w-[205px] px-2.5 ${tableLayout.cellLeading} ${rowPad}`}>
                        <div className="truncate font-semibold text-slate-100 group-hover:text-brand-200">
                          {row.eventName}
                        </div>
                        <div className={`${tableLayout.subGap} flex items-center gap-1.5 text-[10px] text-slate-500`}>
                          <span className={`rounded bg-slate-800/90 ${tableLayout.sportBadge} text-[9px] font-semibold uppercase text-slate-300`}>
                            {sportLabel(row.sport)}
                          </span>
                          <span className="truncate">{row.league}</span>
                        </div>
                      </td>

                      <td className={`max-w-[160px] px-2.5 ${tableLayout.cellLeading} ${rowPad}`}>
                        <div className="truncate font-semibold text-white">{row.selectionLabel}</div>
                        <div className={`${tableLayout.marketSubGap} truncate text-[10px] text-slate-400`}>{row.marketLabel}</div>
                      </td>

                      <td className={`whitespace-nowrap px-2.5 ${rowPad} text-right`}>
                        {row.isSurebet && mode === 'normal' ? (
                          <span className={`surebet-badge inline-flex items-center gap-1 font-mono font-extrabold text-emerald-300 ${tableLayout.surebetBadge}`}>
                            {formatPct(rating)}
                          </span>
                        ) : (
                          <span
                            className={`font-mono ${tableLayout.ratingText} font-bold tabular-nums ${ratingTone(
                              rating,
                              mode
                            )}`}
                          >
                            {formatPct(rating)}
                          </span>
                        )}
                      </td>

                      <td
                        className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${tableLayout.cellLeading} ${rowPad} text-right ${
                          row.backDelta === 'up'
                            ? 'odds-flash-up'
                            : row.backDelta === 'down'
                            ? 'odds-flash-down'
                            : ''
                        }`}
                      >
                        <div className={`flex w-full min-w-0 items-center justify-end ${tableLayout.oddsGap}`}>
                          <div className="flex min-w-0 flex-1 flex-col items-end overflow-hidden">
                            <span
                              data-testid={row.bookmakerSuspectStale ? 'om-suspect-stale-badge' : undefined}
                              data-tooltip-tone={row.bookmakerSuspectStale ? 'warning' : undefined}
                              title={
                                row.bookmakerSuspectStale
                                  ? formatSuspectStaleTooltip({
                                      bookmakerName: row.bookmakerName,
                                      backOdds: row.backOdds,
                                      consensusOdds: row.bookmakerConsensusOdds,
                                    })
                                  : undefined
                              }
                              className={`inline-flex items-center gap-1 font-mono font-bold ${
                                row.bookmakerSuspectStale
                                  ? 'border border-amber-400/55 bg-amber-500/15 text-amber-200'
                                  : 'border border-blue-500/35 bg-blue-500/15 text-blue-200'
                              } ${tableLayout.oddsBadge}`}
                            >
                              {row.bookmakerSuspectStale && (
                                <AlertTriangle
                                  aria-hidden="true"
                                  className={`${tableLayout.oddsArrow} shrink-0 text-amber-400`}
                                />
                              )}
                              {row.backDelta === 'up' && <ArrowUp aria-hidden="true" className={`${tableLayout.oddsArrow} text-emerald-400`} />}
                              {row.backDelta === 'down' && <ArrowDown aria-hidden="true" className={`${tableLayout.oddsArrow} text-rose-400`} />}
                              {formatOdds(row.backOdds)}
                            </span>
                            <div className={`${tableLayout.oddsSubGap} flex max-w-full min-w-0 items-center justify-end gap-1`}>
                              {row.bookmakerIsAggregator && (
                                <span
                                  data-tooltip-tone={row.bookmakerSuspectStale ? 'warning' : undefined}
                                  title={
                                    row.bookmakerSuspectStale
                                      ? formatSuspectStaleTooltip({
                                          bookmakerName: row.bookmakerName,
                                          backOdds: row.backOdds,
                                          consensusOdds: row.bookmakerConsensusOdds,
                                        })
                                      : formatAggregatorSourceTooltip(row.bookmakerName)
                                  }
                                  className={`shrink-0 rounded px-1 py-px font-mono text-[8px] font-bold uppercase leading-none tracking-wide ${
                                    row.bookmakerSuspectStale
                                      ? 'border border-amber-400/45 bg-amber-500/20 text-amber-200'
                                      : 'border border-slate-700/80 bg-slate-800/85 text-slate-400'
                                  }`}
                                >
                                  Feed
                                </span>
                              )}
                              <span
                                title={row.bookmakerName}
                                className="min-w-0 truncate text-[10px] font-medium text-slate-300"
                              >
                                {row.bookmakerName}
                              </span>
                            </div>
                          </div>
                          <BookmakerIcon
                            sourceId={row.bookmakerId}
                            size={logoSize}
                            className="shrink-0 rounded-md"
                          />
                        </div>
                      </td>

                      <td
                        className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${tableLayout.cellLeading} ${rowPad} text-right ${
                          row.layDelta === 'up'
                            ? 'odds-flash-up'
                            : row.layDelta === 'down'
                            ? 'odds-flash-down'
                            : ''
                        }`}
                      >
                        <div className={`flex w-full min-w-0 items-center justify-end ${tableLayout.oddsGap}`}>
                          <div className="flex min-w-0 flex-1 flex-col items-end overflow-hidden">
                            <span className={`inline-flex items-center gap-1 border border-rose-500/35 bg-rose-500/15 font-mono font-bold text-rose-200 ${tableLayout.oddsBadge}`}>
                              {row.layDelta === 'up' && <ArrowUp className={`${tableLayout.oddsArrow} text-rose-400`} />}
                              {row.layDelta === 'down' && <ArrowDown className={`${tableLayout.oddsArrow} text-emerald-400`} />}
                              {formatOdds(row.layOdds)}
                            </span>
                            <span
                              title={`${row.exchangeName} (${(row.commission * 100).toFixed(1)}%)`}
                              className={`${tableLayout.oddsSubGap} max-w-full truncate text-[10px] font-medium text-slate-300`}
                            >
                              {formatExchangeShortName(row.exchangeName)} ({(row.commission * 100).toFixed(1)}%)
                            </span>
                          </div>
                          <BookmakerIcon
                            sourceId={row.exchangeId}
                            size={logoSize}
                            className="shrink-0 rounded-md"
                          />
                        </div>
                      </td>

                      <td className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${tableLayout.cellLeading} ${rowPad} text-right font-mono text-xs text-slate-300 tabular-nums`}>
                        <div
                          className="inline-flex flex-col items-end"
                          title={
                            liqEnough
                              ? `Copertura immediata sufficiente (bancata richiesta ${formatEuro(layStake)})`
                              : `Liquidità inferiore alla bancata richiesta (${formatEuro(layStake)})`
                          }
                        >
                          <span className={!liqEnough && row.liquidity > 0 ? 'text-amber-300 font-semibold' : ''}>
                            {formatEuro(row.liquidity)}
                          </span>
                          <span className={`${tableLayout.liqBarGap} h-1 w-12 overflow-hidden rounded-full bg-slate-800/90`}>
                            <span
                              style={{ width: `${Math.max(12, Math.round(liqRatio * 100))}%` }}
                              className={`block h-full rounded-full ${
                                !liqEnough
                                  ? 'bg-rose-400'
                                  : liqRatio >= 0.75
                                  ? 'bg-emerald-400'
                                  : 'bg-amber-400'
                              }`}
                            />
                          </span>
                        </div>
                      </td>

                      <td className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${rowPad} text-right`}>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            profit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatEuro(profit, true)}
                        </span>
                      </td>

                      <td
                        className={`whitespace-nowrap px-2 ${rowPad} text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectRow(row)}
                            className={`flex items-center gap-1 border border-brand-400/35 bg-brand-500/15 font-semibold text-brand-200 transition hover:bg-brand-400 hover:text-slate-950 active:scale-95 ${tableLayout.calcBtn}`}
                            title="Apri Calcolatore Punta-Banca (verifica live automatica)"
                          >
                            <Calculator className="h-3 w-3" aria-hidden="true" />
                            Calcola
                          </button>
                          <button
                            type="button"
                            data-testid="om-verify-row-btn"
                            aria-label={`Verifica quote live per ${row.eventName}`}
                            disabled={isRowVerifying}
                            onClick={() => void handleQuickVerifyRow(row)}
                            className={`flex items-center justify-center border border-slate-700/80 bg-slate-900/80 text-slate-300 transition hover:border-emerald-400/50 hover:text-emerald-300 active:scale-90 disabled:opacity-50 ${tableLayout.iconBtn}`}
                            title="Verifica subito le quote live di questa riga su bookmaker ed exchange"
                          >
                            <RefreshCw
                              aria-hidden="true"
                              className={`h-3 w-3 ${isRowVerifying ? 'animate-spin text-brand-300' : ''}`}
                            />
                          </button>
                          {onCreateRatingWatch && (
                            <button
                              type="button"
                              data-testid="om-watch-row-btn"
                              aria-label={`Monitora rating per ${row.eventName} in Radar Rating`}
                              onClick={() => onCreateRatingWatch(row)}
                              className={`flex items-center justify-center border border-slate-700/80 bg-slate-900/80 text-slate-300 transition hover:border-brand-400/50 hover:text-brand-300 active:scale-90 ${tableLayout.iconBtn}`}
                              title="Monitora rating di questo evento in Radar Rating"
                            >
                              <BellPlus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-pressed={isLocked}
                            aria-label={
                              isLocked
                                ? `Rimuovi ${row.eventName} da Multiodds`
                                : `Blocca ${row.eventName} in Multiodds`
                            }
                            onClick={() => onToggleLockMulti(row)}
                            className={`flex items-center justify-center border transition active:scale-90 ${tableLayout.iconBtn} ${
                              isLocked
                                ? 'border-accent-400 bg-accent-500/30 text-accent-100 shadow-glow-accent'
                                : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-accent-400/50 hover:text-accent-300'
                            }`}
                            title={
                              isLocked
                                ? 'Rimuovi blocco Multiodds'
                                : 'Blocca questo evento nel generatore Multiodds'
                            }
                          >
                            {isLocked ? (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Layers className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer / Pagination (compatto) */}
        {enriched.length > 0 && (
          <div
            data-testid="oddsmatcher-pagination"
            className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-950/85 px-3 py-1 text-[11px]"
          >
            {/* Left: range summary + page size selector */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-slate-400">
                Mostrando{' '}
                <strong className="font-mono text-white tabular-nums">
                  {pagination.rangeStart.toLocaleString('it-IT')}–
                  {pagination.rangeEnd.toLocaleString('it-IT')}
                </strong>{' '}
                di{' '}
                <strong className="font-mono text-brand-300 tabular-nums">
                  {pagination.totalItems.toLocaleString('it-IT')}
                </strong>{' '}
                {pagination.totalItems === 1 ? 'evento' : 'eventi'}
              </span>

              <div className="flex items-center gap-1 border-l border-slate-800 pl-2.5">
                <span className="text-[10px] text-slate-500">Per pagina:</span>
                <div
                  role="group"
                  aria-label="Eventi per pagina"
                  className="inline-flex items-center rounded-md border border-slate-800 bg-slate-900/80 p-px"
                >
                  {ODDSMATCHER_PAGE_SIZE_OPTIONS.map((size) => (
                    <button
                      key={size}
                      type="button"
                      data-testid={`om-page-size-${size}`}
                      onClick={() => {
                        setPageSize(size);
                        setCurrentPage(1);
                        tableScrollRef.current?.scrollTo({ top: 0 });
                      }}
                      className={`rounded px-1.5 py-px font-mono text-[10px] font-semibold transition ${
                        pageSize === size
                          ? 'bg-brand-500/20 text-brand-200 shadow-inner'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: page navigation controls */}
            <div className="flex items-center gap-1">
              <span className="mr-1 hidden font-mono text-[10px] text-slate-500 sm:inline tabular-nums">
                Pag. {pagination.currentPage}/{pagination.totalPages}
              </span>

              <button
                type="button"
                data-testid="om-page-first"
                disabled={pagination.currentPage <= 1}
                onClick={() => goToPage(1)}
                title="Prima pagina"
                aria-label="Prima pagina"
                className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-800 bg-slate-900/90 text-slate-300 transition hover:border-brand-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronsLeft className="h-3 w-3" />
              </button>

              <button
                type="button"
                data-testid="om-page-prev"
                disabled={pagination.currentPage <= 1}
                onClick={() => goToPage(pagination.currentPage - 1)}
                title="Pagina precedente"
                aria-label="Pagina precedente"
                className="flex h-6 items-center gap-0.5 rounded-md border border-slate-800 bg-slate-900/90 px-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-brand-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft className="h-3 w-3" />
                <span className="hidden md:inline">Prec</span>
              </button>

              <nav
                aria-label="Selezione pagina"
                className="flex items-center gap-1"
              >
                {paginationItems.map((item) =>
                  typeof item === 'number' ? (
                    <button
                      key={item}
                      type="button"
                      data-testid={`om-page-${item}`}
                      aria-current={item === pagination.currentPage ? 'page' : undefined}
                      onClick={() => goToPage(item)}
                      className={`flex h-6 min-w-[24px] items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-semibold tabular-nums transition ${
                        item === pagination.currentPage
                          ? 'border-brand-400/60 bg-brand-500/20 text-brand-100 shadow-[0_0_10px_-3px_rgb(var(--brand-400)/0.6)]'
                          : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      {item}
                    </button>
                  ) : (
                    <span
                      key={item}
                      aria-hidden="true"
                      className="flex h-6 w-4 items-center justify-center font-mono text-[11px] text-slate-500"
                    >
                      …
                    </span>
                  )
                )}
              </nav>

              <button
                type="button"
                data-testid="om-page-next"
                disabled={pagination.currentPage >= pagination.totalPages}
                onClick={() => goToPage(pagination.currentPage + 1)}
                title="Pagina successiva"
                aria-label="Pagina successiva"
                className="flex h-6 items-center gap-0.5 rounded-md border border-slate-800 bg-slate-900/90 px-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-brand-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span className="hidden md:inline">Succ</span>
                <ChevronRight className="h-3 w-3" />
              </button>

              <button
                type="button"
                data-testid="om-page-last"
                disabled={pagination.currentPage >= pagination.totalPages}
                onClick={() => goToPage(pagination.totalPages)}
                title="Ultima pagina"
                aria-label="Ultima pagina"
                className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-800 bg-slate-900/90 text-slate-300 transition hover:border-brand-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronsRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
