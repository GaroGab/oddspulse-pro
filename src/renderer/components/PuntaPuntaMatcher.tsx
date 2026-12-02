import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  Flame,
  LayoutGrid,
  Radar,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  countEventsByLocalDate,
  EMPTY_DATE_RANGE,
  formatScrapeDateWindowLabel,
  needsFutureDateScrape,
  resolveScrapeDateWindow,
  type DateRangeValue,
} from '../../shared/dateRange';
import type { PuntaPuntaCalcInput } from '../../shared/math';
import {
  buildPaginationItems,
  computePaginationWindow,
  ODDSMATCHER_DEFAULT_PAGE_SIZE,
  ODDSMATCHER_PAGE_SIZE_OPTIONS,
} from '../../shared/pagination';
import {
  extractBackMarketGroupsFromSnapshot,
  findPuntaPuntaMatches,
  type OutcomesFilterMode,
  type PuntaPuntaCandidateRow,
  type PuntaPuntaSortKey,
} from '../../shared/puntaPuntaMatcher';
import {
  buildCompetitionOptions,
  formatFittingListSummary,
  inferSportFromLeague,
} from '../../shared/ratingWatch';
import type {
  BetMode,
  MarketType,
  ScrapeSnapshot,
  SourceId,
  SportKey,
  TableDensity,
} from '../../shared/types';
import {
  formatEuro,
  formatEventTime,
  formatOdds,
  formatPct,
  ratingTone,
  sportLabel,
} from '../utils/format';
import { AnimatedNumber } from './AnimatedNumber';
import { AutoScrapePausedState } from './AutoScrapePausedState';
import { BookmakerIcon } from './BookmakerIcon';
import { ConnectionAlert } from './ConnectionAlert';
import { CustomMultiSelect, CustomSelect } from './CustomSelect';
import { DateRangeCalendar } from './DateRangeCalendar';
import { DutcherInsufficientBookmakersNotice } from './DutcherInsufficientBookmakersNotice';
import { SpotlightCard } from './MotionPrimitives';
import { NumericInput } from './NumericInput';
import { SlidingPillTrack } from './SlidingPillTrack';
import { buildBookmakerSourceOptions, SourceMultiSelect } from './SourceSelect';

interface PuntaPuntaMatcherProps {
  snapshot: ScrapeSnapshot;
  enabledSources?: Partial<Record<SourceId, boolean>>;
  isBrowserOnline: boolean;
  autoScrapeActive?: boolean;
  mode: BetMode;
  stake: number;
  anchorMode: NonNullable<PuntaPuntaCalcInput['anchorMode']>;
  refundAmount: number;
  refundRetention: number;
  tableDensity: TableDensity;
  showKpis: boolean;
  onChangeMode: (m: BetMode) => void;
  onChangeStake: (s: number) => void;
  onChangeAnchorMode: (a: NonNullable<PuntaPuntaCalcInput['anchorMode']>) => void;
  onChangeRefundAmount: (v: number) => void;
  onChangeRefundRetention: (v: number) => void;
  onSelectRow: (row: PuntaPuntaCandidateRow) => void;
  onToggleKpis: () => void;
  onDateRangeFilterChange?: (
    next: DateRangeValue,
    opts?: { pendingEnd?: boolean; force?: boolean }
  ) => void;
  onRetryScrape: () => void;
  onRestartAutoScrape?: () => void;
  onOpenScrapers: () => void;
}

const MARKET_OPTIONS: Array<{ value: MarketType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Tutti i mercati' },
  { value: '1X2', label: 'Esito Finale 1X2' },
  { value: 'OVER_UNDER_25', label: 'Under / Over 2.5' },
  { value: 'BTTS', label: 'Goal / NoGoal' },
  { value: 'H2H', label: 'Testa a Testa (2 esiti)' },
];

const OUTCOMES_MODE_OPTIONS: Array<{ value: OutcomesFilterMode; label: string; hint?: string }> = [
  { value: 'diverse_all', label: 'Bookmaker diversi (Tutti)', hint: 'Consigliato' },
  { value: 'diverse_2way', label: 'Solo 2 Esiti (Book diversi)', hint: '1v1 rapido' },
  { value: 'diverse_3way', label: 'Solo 3 Esiti 1X2', hint: 'Copertura doppia' },
  { value: 'any_bookie', label: 'Consenti stesso Bookmaker', hint: 'Anche interno' },
];

export const PuntaPuntaMatcher: React.FC<PuntaPuntaMatcherProps> = React.memo(({
  snapshot,
  enabledSources,
  isBrowserOnline,
  autoScrapeActive = true,
  mode,
  stake,
  anchorMode,
  refundAmount,
  refundRetention,
  tableDensity,
  showKpis,
  onChangeMode,
  onChangeStake,
  onChangeAnchorMode,
  onChangeRefundAmount,
  onChangeRefundRetention,
  onSelectRow,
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
  const [outcomesMode, setOutcomesMode] = useState<OutcomesFilterMode>('diverse_all');
  const [primaryBookmakers, setPrimaryBookmakers] = useState<string[]>([]);
  const [hedgeBookmakers, setHedgeBookmakers] = useState<string[]>([]);
  const [minBack, setMinBack] = useState<number>(1.15);
  const [maxBack, setMaxBack] = useState<number>(15);
  const [minRating, setMinRating] = useState<number>(0);
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [onlySurebets, setOnlySurebets] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [sortBy, setSortBy] = useState<PuntaPuntaSortKey>('rating');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [pageSize, setPageSize] = useState<number>(ODDSMATCHER_DEFAULT_PAGE_SIZE);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [heightCompactFloor, setHeightCompactFloor] = useState<0 | 1 | 2>(0);
  const [sortAnnouncement, setSortAnnouncement] = useState<string>('');
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  // Osserva l'altezza utile dell'area tabella per adattare la dimensione delle tuple allo spazio disponibile
  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateHeightFloor = (height: number) => {
      if (height <= 0) return;
      const nextFloor: 0 | 1 | 2 = height < 240 ? 2 : height < 360 ? 1 : 0;
      setHeightCompactFloor((prev) => (prev === nextFloor ? prev : nextFloor));
    };
    updateHeightFloor(el.clientHeight);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateHeightFloor(entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compattezza dinamica della tabella in base alle schede aperte e allo spazio verticale disponibile:
  // 0 = ampio spazio (né Riepilogo né Filtri), 1 = intermedio, 2 = compatto (spazio ridotto o entrambi i pannelli aperti)
  const openPanelsCount = (showKpis ? 1 : 0) + (showFilters ? 1 : 0);
  const compactLevel = Math.max(openPanelsCount, heightCompactFloor) as 0 | 1 | 2;
  const tableLayout = useMemo(() => {
    if (compactLevel === 0) {
      return {
        thPad: 'py-3',
        rowPad:
          tableDensity === 'compact' ? 'py-1.5' : tableDensity === 'spacious' ? 'py-3.5' : 'py-2.5',
        logoSize:
          tableDensity === 'compact' ? 22 : tableDensity === 'spacious' ? 30 : 26,
        hedgeLogoSize:
          tableDensity === 'compact' ? 18 : tableDensity === 'spacious' ? 22 : 20,
        cellLeading: '',
        timeText: 'text-xs',
        subGap: 'mt-0.5',
        marketSubGap: 'mt-0.5',
        sportBadge: 'px-1.5 py-0.5',
        outcomeBadge: 'px-1.5 py-0.5 text-[9px]',
        surebetBadge: 'rounded-lg px-2 py-1 text-xs',
        ratingText: 'text-sm',
        oddsCellPx: 'px-2.5',
        oddsGap: 'gap-2.5',
        oddsBadge: 'rounded-md px-2 py-0.5 text-xs',
        oddsSubGap: 'mt-1',
        hedgeWrapGap: 'gap-1',
        hedgeCardPad: 'px-2 py-1',
        hedgeTitleText: 'text-[11px]',
        hedgeSubText: 'text-[10px]',
        lavagnaBadge: 'rounded-md px-2 py-0.5 text-[11px]',
        profitText: 'text-xs',
        calcBtn: 'rounded-lg px-2 py-1 text-[11px]',
      };
    }

    if (compactLevel === 1) {
      return {
        thPad: 'py-2',
        rowPad:
          tableDensity === 'compact' ? 'py-1' : tableDensity === 'spacious' ? 'py-2.5' : 'py-1.5',
        logoSize:
          tableDensity === 'compact' ? 20 : tableDensity === 'spacious' ? 26 : 22,
        hedgeLogoSize:
          tableDensity === 'compact' ? 16 : tableDensity === 'spacious' ? 20 : 18,
        cellLeading: 'leading-tight',
        timeText: 'text-[11px]',
        subGap: 'mt-px',
        marketSubGap: 'mt-px',
        sportBadge: 'px-1 py-px',
        outcomeBadge: 'px-1 py-px text-[9px]',
        surebetBadge: 'rounded-md px-1.5 py-0.5 text-xs',
        ratingText: 'text-[13px]',
        oddsCellPx: 'px-2.5',
        oddsGap: 'gap-2',
        oddsBadge: 'rounded px-1.5 py-px text-[11px]',
        oddsSubGap: 'mt-px',
        hedgeWrapGap: 'gap-0.5',
        hedgeCardPad: 'px-1.5 py-0.5',
        hedgeTitleText: 'text-[11px]',
        hedgeSubText: 'text-[10px]',
        lavagnaBadge: 'rounded px-1.5 py-px text-[10px]',
        profitText: 'text-xs',
        calcBtn: 'h-6 rounded-md px-2 text-[11px]',
      };
    }

    return {
      thPad: 'py-1.5',
      rowPad:
        tableDensity === 'compact' ? 'py-0.5' : tableDensity === 'spacious' ? 'py-2' : 'py-1',
      logoSize:
        tableDensity === 'compact' ? 18 : tableDensity === 'spacious' ? 24 : 20,
      hedgeLogoSize:
        tableDensity === 'compact' ? 15 : tableDensity === 'spacious' ? 18 : 16,
      cellLeading: 'leading-tight',
      timeText: 'text-[11px]',
      subGap: 'mt-0',
      marketSubGap: 'mt-0',
      sportBadge: 'px-1 py-0',
      outcomeBadge: 'px-1 py-0 text-[8px]',
      surebetBadge: 'rounded-md px-1.5 py-px text-[11px]',
      ratingText: 'text-xs',
      oddsCellPx: 'px-2',
      oddsGap: 'gap-1.5',
      oddsBadge: 'rounded px-1.5 py-0 text-[11px]',
      oddsSubGap: 'mt-0',
      hedgeWrapGap: 'gap-0.5',
      hedgeCardPad: 'px-1.5 py-px',
      hedgeTitleText: 'text-[10px]',
      hedgeSubText: 'text-[9px]',
      lavagnaBadge: 'rounded px-1.5 py-0 text-[10px]',
      profitText: 'text-[11px]',
      calcBtn: 'h-6 rounded-md px-2 text-[11px]',
    };
  }, [compactLevel, tableDensity]);
  const { rowPad, logoSize, hedgeLogoSize } = tableLayout;

  const deferredSearch = useDeferredValue(search);

  const bookmakerOptions = useMemo(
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

  const enabledBookmakers = useMemo(
    () => bookmakerOptions.filter((opt) => opt.disabledKind !== 'scraper_disabled'),
    [bookmakerOptions]
  );

  // Prune any previously selected bookmaker if it enters error state
  useEffect(() => {
    const disabledIds = new Set(bookmakerOptions.filter((o) => o.disabled).map((o) => o.id));
    if (disabledIds.size === 0) return;
    setPrimaryBookmakers((prev) => {
      const next = prev.filter((id) => !disabledIds.has(id));
      return next.length === prev.length ? prev : next;
    });
    setHedgeBookmakers((prev) => {
      const next = prev.filter((id) => !disabledIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [bookmakerOptions]);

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

  const rawGroups = useMemo(
    () =>
      extractBackMarketGroupsFromSnapshot({
        backMarketGroups: snapshot.backMarketGroups,
        rows: snapshot.rows,
        dutcherRows: snapshot.dutcherRows,
      }),
    [snapshot.backMarketGroups, snapshot.rows, snapshot.dutcherRows]
  );

  const competitionOptions = useMemo(
    () => buildCompetitionOptions(rawGroups, sport === 'ALL' ? undefined : sport, leagues),
    [rawGroups, sport, leagues]
  );

  const eventDateCounts = useMemo(
    () => countEventsByLocalDate(rawGroups),
    [rawGroups]
  );

  const { rows: matchedRows, stats } = useMemo(
    () =>
      findPuntaPuntaMatches(
        {
          backMarketGroups: snapshot.backMarketGroups,
          rows: snapshot.rows,
          dutcherRows: snapshot.dutcherRows,
        },
        {
          mode,
          stake,
          anchorMode,
          refundAmount,
          refundRetention,
          sport,
          leagues,
          market,
          outcomesMode,
          primaryBookmakers,
          hedgeBookmakers,
          minBack,
          maxBack,
          minRating,
          onlySurebets,
          dateRange,
          search: deferredSearch,
          sortBy,
          sortDir,
        }
      ),
    [
      snapshot.backMarketGroups,
      snapshot.rows,
      snapshot.dutcherRows,
      mode,
      stake,
      anchorMode,
      refundAmount,
      refundRetention,
      sport,
      leagues,
      market,
      outcomesMode,
      primaryBookmakers,
      hedgeBookmakers,
      minBack,
      maxBack,
      minRating,
      onlySurebets,
      dateRange,
      deferredSearch,
      sortBy,
      sortDir,
    ]
  );

  const pagination = useMemo(
    () => computePaginationWindow(matchedRows.length, currentPage, pageSize),
    [matchedRows.length, currentPage, pageSize]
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
    outcomesMode,
    primaryBookmakers,
    hedgeBookmakers,
    minBack,
    maxBack,
    minRating,
    dateRange,
    onlySurebets,
    mode,
    anchorMode,
    sortBy,
    sortDir,
    pageSize,
  ]);

  const paginationItems = useMemo(
    () => buildPaginationItems(pagination.currentPage, pagination.totalPages, 1),
    [pagination.currentPage, pagination.totalPages]
  );

  const visibleRows = useMemo(
    () => matchedRows.slice(pagination.startIndex, pagination.endIndex),
    [matchedRows, pagination.startIndex, pagination.endIndex]
  );

  const goToPage = (page: number) => {
    const next = Math.min(Math.max(1, page), pagination.totalPages);
    setCurrentPage(next);
    tableScrollRef.current?.scrollTo({ top: 0 });
  };

  const SORT_LABELS: Record<PuntaPuntaSortKey, string> = {
    startTime: 'Data/Ora',
    rating: 'Rating',
    backOdds: 'Quota Punta 1',
    impliedProb: 'Lavagna',
    profit: 'Esito',
  };

  const handleSort = (col: PuntaPuntaSortKey) => {
    const nextDir: 'asc' | 'desc' =
      sortBy === col
        ? sortDir === 'desc'
          ? 'asc'
          : 'desc'
        : col === 'impliedProb' || col === 'startTime'
        ? 'asc'
        : 'desc';
    setSortBy(col);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Ordinato per ${SORT_LABELS[col]}, ${nextDir === 'asc' ? 'crescente' : 'decrescente'}`
    );
  };

  const renderSortIcon = (col: PuntaPuntaSortKey) => {
    if (sortBy !== col) return <ArrowUpDown className="h-3 w-3 opacity-45" aria-hidden="true" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3 w-3 text-brand-300" aria-hidden="true" />
    ) : (
      <ArrowUp className="h-3 w-3 text-brand-300" aria-hidden="true" />
    );
  };

  const getAriaSort = (col: PuntaPuntaSortKey): 'ascending' | 'descending' | undefined =>
    sortBy === col ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined;

  const sortHeader = (label: string, col: PuntaPuntaSortKey) => {
    const active = sortBy === col;
    return (
      <button
        type="button"
        data-no-press="true"
        aria-description="Ordinabile"
        onClick={() => handleSort(col)}
        className={`inline-flex min-h-[24px] items-center gap-1 uppercase tracking-wider transition hover:text-brand-300 ${
          active ? 'text-brand-300' : ''
        }`}
      >
        <span>{label}</span>
        {renderSortIcon(col)}
      </button>
    );
  };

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

  const applyPreset = (
    preset: 'qualifier' | 'snr' | 'surebet' | 'twoway' | 'reset'
  ) => {
    if (preset === 'reset') {
      onChangeMode('normal');
      setSport('ALL');
      setLeagues([]);
      setMarket('ALL');
      setOutcomesMode('diverse_all');
      setPrimaryBookmakers([]);
      setHedgeBookmakers([]);
      setMinBack(1.15);
      setMaxBack(15);
      setMinRating(0);
      handleDateRangeChange(EMPTY_DATE_RANGE);
      setOnlySurebets(false);
      setSearch('');
      setSortBy('rating');
      setSortDir('desc');
      return;
    }
    if (preset === 'qualifier') {
      onChangeMode('normal');
      setMinBack(1.5);
      setMaxBack(5);
      setMinRating(95);
      setOnlySurebets(false);
      setSortBy('rating');
      setSortDir('desc');
    } else if (preset === 'snr') {
      onChangeMode('snr');
      setMinBack(3.5);
      setMaxBack(12);
      setMinRating(60);
      setOnlySurebets(false);
      setSortBy('rating');
      setSortDir('desc');
    } else if (preset === 'surebet') {
      onChangeMode('normal');
      setMinBack(1.15);
      setMaxBack(15);
      setMinRating(100);
      setOnlySurebets(true);
      setSortBy('rating');
      setSortDir('desc');
    } else if (preset === 'twoway') {
      setOutcomesMode('diverse_2way');
      setOnlySurebets(false);
      setSortBy('rating');
      setSortDir('desc');
    }
  };

  const hasActiveFilters =
    search.trim().length > 0 ||
    sport !== 'ALL' ||
    leagues.length > 0 ||
    market !== 'ALL' ||
    outcomesMode !== 'diverse_all' ||
    primaryBookmakers.length > 0 ||
    hedgeBookmakers.length > 0 ||
    minBack !== 1.15 ||
    maxBack !== 15 ||
    minRating > 0 ||
    onlySurebets ||
    dateRange.mode !== 'all';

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

    if (outcomesMode !== 'diverse_all') {
      chips.push({
        id: 'outcomesMode',
        label:
          outcomesMode === 'diverse_2way'
            ? 'Solo 2 Esiti'
            : outcomesMode === 'diverse_3way'
            ? 'Solo 3 Esiti'
            : 'Anche stesso book',
        onClear: () => setOutcomesMode('diverse_all'),
      });
    }

    if (primaryBookmakers.length > 0) {
      const firstName =
        bookmakerOptions.find((b) => b.id === primaryBookmakers[0])?.name ?? primaryBookmakers[0];
      chips.push({
        id: 'primaryBookmakers',
        label:
          primaryBookmakers.length === 1
            ? `P1: ${firstName}`
            : `P1: ${firstName} +${primaryBookmakers.length - 1}`,
        onClear: () => setPrimaryBookmakers([]),
      });
    }

    if (hedgeBookmakers.length > 0) {
      const firstName =
        bookmakerOptions.find((b) => b.id === hedgeBookmakers[0])?.name ?? hedgeBookmakers[0];
      chips.push({
        id: 'hedgeBookmakers',
        label:
          hedgeBookmakers.length === 1
            ? `Cop: ${firstName}`
            : `Cop: ${firstName} +${hedgeBookmakers.length - 1}`,
        onClear: () => setHedgeBookmakers([]),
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

    return chips;
  }, [
    leagues,
    market,
    outcomesMode,
    primaryBookmakers,
    hedgeBookmakers,
    bookmakerOptions,
    minBack,
    maxBack,
    minRating,
    dateRange,
    onlySurebets,
  ]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Collapsible KPI Hero Cards */}
      <div
        data-testid="pp-kpi-wrapper"
        className={`grid shrink-0 transition-[grid-template-rows,opacity,margin-bottom] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showKpis ? 'mb-2.5 grid-rows-[1fr] opacity-100' : 'mb-0 grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden -mx-0.5 px-0.5">
          <div className="grid grid-cols-2 gap-3 pb-1 pt-0.5 lg:grid-cols-4">
            <SpotlightCard className="h-full rounded-2xl border-brand-400/30 bg-gradient-to-br from-brand-500/15 via-slate-900/90 to-slate-950 p-3.5">
              <div className="flex items-center justify-between">
                <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-brand-200/80">
                  Miglior Rating ({mode.toUpperCase()})
                </span>
                <Sparkles className="h-4 w-4 shrink-0 text-brand-400" />
              </div>
              <div
                className="mt-1.5 text-2xl font-extrabold tabular-nums text-brand-300"
                data-testid="pp-kpi-best-rating"
              >
                <AnimatedNumber
                  value={stats.bestRating}
                  flashOnChange
                  formatter={(v) => formatPct(v)}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Su {rawGroups.length} mercati multi-bookmaker
              </p>
            </SpotlightCard>

            <SpotlightCard className="h-full rounded-2xl p-3.5">
              <div className="flex items-center justify-between">
                <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Match Punta / Punta
                </span>
                <Scale className="h-4 w-4 shrink-0 text-sky-400" />
              </div>
              <div
                className="mt-1.5 text-2xl font-extrabold tabular-nums text-white"
                data-testid="pp-kpi-total-matched"
              >
                <AnimatedNumber
                  value={stats.totalMatched}
                  flashOnChange
                  formatter={(v) => Math.round(v).toLocaleString('it-IT')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Combinazioni filtrate attive
              </p>
            </SpotlightCard>

            <SpotlightCard
              interactive
              onClick={() => setOnlySurebets((v) => !v)}
              data-testid="pp-kpi-surebets"
              className={`h-full rounded-2xl p-3.5 text-left ${
                onlySurebets
                  ? 'border-amber-400/70 bg-amber-500/15 shadow-[0_0_24px_-8px_rgba(245,158,11,0.5)]'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Surebet (&ge; 100%)
                </span>
                <Flame
                  className={`h-4 w-4 shrink-0 ${
                    onlySurebets ? 'text-amber-300' : 'text-amber-500/80'
                  }`}
                />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-300">
                <AnimatedNumber
                  value={stats.surebetsCount}
                  flashOnChange
                  formatter={(v) => Math.round(v).toLocaleString('it-IT')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {onlySurebets
                  ? 'Filtro surebet attivo (clicca per togliere)'
                  : 'Clicca per mostrare solo surebet'}
              </p>
            </SpotlightCard>

            <SpotlightCard className="h-full rounded-2xl p-3.5">
              <div className="flex items-center justify-between">
                <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Lavagna Media Top 20
                </span>
                <TrendingUp className="h-4 w-4 shrink-0 text-emerald-400" />
              </div>
              <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-300">
                <AnimatedNumber
                  value={stats.avgLavagnaTop20}
                  flashOnChange
                  formatter={(v) => (v > 0 ? `${v.toFixed(2)}%` : '—')}
                />
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Sotto 100% = margine matematico
              </p>
            </SpotlightCard>
          </div>
        </div>
      </div>

      {/* Top Controls Bar */}
      <search
        aria-label="Filtri Oddsmatcher Punta-Punta"
        className="glass-panel relative z-30 mb-2.5 block shrink-0 rounded-2xl p-2.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Mode + Stake / Anchor / RF */}
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {/* Mode segmented control */}
            <SlidingPillTrack
              activeKey={mode}
              pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400"
              className="flex shrink-0 items-center rounded-xl border border-slate-800 bg-slate-950/85 p-0.5"
            >
              {(
                [
                  { id: 'normal', label: 'Normale' },
                  { id: 'snr', label: 'Freebet SNR' },
                  { id: 'sr', label: 'Bonus SR' },
                  { id: 'rf', label: 'Rimborso RF' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-pill-key={m.id}
                  data-testid={`pp-mode-${m.id}`}
                  onClick={() => onChangeMode(m.id)}
                  className={`relative z-10 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors xl:px-2.5 xl:text-xs ${
                    mode === m.id ? 'font-bold text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </SlidingPillTrack>

            {/* Stake + Anchor / RF */}
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/85 px-2.5 py-1 transition-colors focus-within:border-brand-400/65">
              <span className="whitespace-nowrap text-[11px] font-medium text-slate-400">
                {mode === 'normal' && anchorMode === 'total' ? 'Budget' : 'Puntata'}
              </span>
              <NumericInput
                value={stake}
                onChange={(v) => onChangeStake(Math.max(1, v))}
                min={1}
                data-testid="pp-stake-input"
                className="w-12 bg-transparent font-mono text-xs font-bold text-brand-200 focus:outline-none"
              />
              <span className="text-xs text-slate-500">€</span>

              {mode === 'normal' && (
                <SlidingPillTrack
                  activeKey={anchorMode}
                  pillClassName="rounded bg-slate-700"
                  className="ml-0.5 flex items-center rounded-md border border-slate-800 bg-slate-900 p-0.5 text-[10px]"
                >
                  <button
                    type="button"
                    data-pill-key="leg0"
                    onClick={() => onChangeAnchorMode('leg0')}
                    className={`relative z-10 whitespace-nowrap rounded px-1.5 py-0.5 font-semibold ${
                      anchorMode === 'leg0' ? 'text-white' : 'text-slate-400'
                    }`}
                  >
                    Punta 1
                  </button>
                  <button
                    type="button"
                    data-pill-key="total"
                    onClick={() => onChangeAnchorMode('total')}
                    className={`relative z-10 whitespace-nowrap rounded px-1.5 py-0.5 font-semibold ${
                      anchorMode === 'total' ? 'text-white' : 'text-slate-400'
                    }`}
                  >
                    Budget Tot
                  </button>
                </SlidingPillTrack>
              )}

              {mode === 'rf' && (
                <div className="ml-1 flex items-center gap-1.5 border-l border-slate-800 pl-2 text-[11px]">
                  <span className="text-amber-300/80">Rimb.</span>
                  <NumericInput
                    value={refundAmount}
                    onChange={(v) => onChangeRefundAmount(Math.max(0, v))}
                    min={0}
                    className="w-11 bg-transparent font-mono font-bold text-white focus:outline-none"
                  />
                  <span className="text-slate-500">€ • Rit.</span>
                  <NumericInput
                    value={refundRetention}
                    onChange={(v) => onChangeRefundRetention(Math.max(0, Math.min(100, v)))}
                    min={0}
                    max={100}
                    allowDecimal={false}
                    className="w-8 bg-transparent font-mono font-bold text-white focus:outline-none"
                  />
                  <span className="text-slate-500">%</span>
                </div>
              )}
            </div>
          </div>

          {/* Sport pills + Search & Toggle Controls */}
          <div className="flex flex-1 flex-wrap items-center gap-2 sm:flex-nowrap">
            {/* Sport pills */}
            <SlidingPillTrack
              activeKey={sport}
              pillClassName="rounded-lg bg-slate-800 shadow-inner"
              className="flex shrink-0 items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-950/85 p-0.5"
            >
              {(
                [
                  { id: 'ALL', label: 'Tutti' },
                  { id: 'football', label: 'Calcio' },
                  { id: 'tennis', label: 'Tennis' },
                  { id: 'basketball', label: 'Basket' },
                ] as const
              ).map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  data-pill-key={sp.id}
                  data-testid={`pp-sport-${sp.id}`}
                  onClick={() => setSport(sp.id)}
                  className={`relative z-10 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-medium transition-colors xl:text-xs ${
                    sport === sp.id ? 'font-bold text-brand-300' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </SlidingPillTrack>

            {/* Search & Toggle Controls */}
            <div className="ml-auto flex flex-1 items-center justify-end gap-1.5">
              <div className="relative min-w-[155px] max-w-[280px] flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label="Cerca squadra, lega, esito o bookmaker"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cerca evento... (/)"
                  data-testid="pp-search-input"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/85 py-1 pl-7 pr-6 text-xs text-white placeholder-slate-500 transition focus:border-brand-400/70 focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Cancella ricerca"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition hover:text-white"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onToggleKpis}
                data-testid="pp-toggle-kpis"
                title={showKpis ? 'Nascondi riepilogo KPI' : 'Mostra riepilogo KPI'}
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
                onClick={() => setShowFilters((v) => !v)}
                data-testid="pp-toggle-filters"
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
        </div>

        {/* Compact Active Filters Strip when banner is closed */}
        <AnimatePresence initial={false}>
          {!showFilters && activeFilterChips.length > 0 && (
            <motion.div
              key="pp-collapsed-filters-bar"
              data-testid="pp-collapsed-filters-bar"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Filtri attivi:
                  </span>
                  {activeFilterChips.map((chip) => (
                    <span
                      key={chip.id}
                      data-testid={`pp-filter-chip-${chip.id}`}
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
                  data-testid="pp-collapsed-reset-filters"
                  onClick={() => applyPreset('reset')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset Filtri
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapsible 7-filter drawer + quick presets */}
        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div
              key="pp-filters-drawer"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 space-y-2 border-t border-slate-800/80 pt-2.5">
                {/* Matched Betting Quick Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Preset Rapidi:
                  </span>
                  <button
                    type="button"
                    data-testid="pp-preset-qualifier"
                    onClick={() => applyPreset('qualifier')}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                  >
                    Qualificante (&ge;95%)
                  </button>
                  <button
                    type="button"
                    data-testid="pp-preset-snr"
                    onClick={() => applyPreset('snr')}
                    className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
                  >
                    Freebet SNR (Q &ge; 3.5)
                  </button>
                  <button
                    type="button"
                    data-testid="pp-preset-surebet"
                    onClick={() => applyPreset('surebet')}
                    className="rounded-lg border border-brand-400/35 bg-brand-500/15 px-2.5 py-1 text-[11px] font-medium text-brand-200 transition hover:bg-brand-500/25"
                  >
                    Solo Surebet (&ge;100%)
                  </button>
                  <button
                    type="button"
                    data-testid="pp-preset-twoway"
                    onClick={() => applyPreset('twoway')}
                    className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-medium text-purple-200 transition hover:bg-purple-500/20"
                  >
                    Solo 2 Esiti (1v1)
                  </button>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      data-testid="pp-preset-reset"
                      onClick={() => applyPreset('reset')}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[10px] font-medium text-slate-400 transition hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Filtri
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 2xl:grid-cols-8">
                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Competizioni ({leagues.length === 0 ? 'Tutte' : leagues.length})
                    </label>
                    <CustomMultiSelect<string>
                      values={leagues}
                      options={competitionOptions}
                      allLabel="Tutte le competizioni"
                      minMenuWidth={230}
                      onChange={setLeagues}
                      data-testid="pp-filter-leagues"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Mercato
                    </label>
                    <CustomSelect<MarketType | 'ALL'>
                      value={market}
                      options={MARKET_OPTIONS}
                      onChange={setMarket}
                      size="sm"
                      minMenuWidth={200}
                      data-testid="pp-filter-market"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Bookmaker Punta 1
                    </label>
                    <SourceMultiSelect
                      values={primaryBookmakers}
                      options={bookmakerOptions}
                      allLabel="Tutti i Bookmaker"
                      searchPlaceholder="Cerca bookmaker per nome..."
                      minMenuWidth={230}
                      onChange={setPrimaryBookmakers}
                      data-testid="pp-filter-primary-bookies"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Bookmaker Copertura
                    </label>
                    <SourceMultiSelect
                      values={hedgeBookmakers}
                      options={bookmakerOptions}
                      allLabel="Tutti i Bookmaker"
                      searchPlaceholder="Cerca bookmaker per nome..."
                      minMenuWidth={230}
                      onChange={setHedgeBookmakers}
                      data-testid="pp-filter-hedge-bookies"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Quota Min
                      </label>
                      <NumericInput
                        value={minBack}
                        onChange={(v) => setMinBack(Math.max(1.01, v))}
                        min={1.01}
                        data-testid="pp-filter-min-back"
                        className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Quota Max
                      </label>
                      <NumericInput
                        value={maxBack}
                        onChange={(v) => setMaxBack(Math.max(1.1, v))}
                        min={1.1}
                        data-testid="pp-filter-max-back"
                        className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Rating Min (%)
                    </label>
                    <NumericInput
                      value={minRating}
                      onChange={(v) => setMinRating(Math.max(0, v))}
                      min={0}
                      max={200}
                      data-testid="pp-filter-min-rating"
                      className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 font-mono text-xs text-white focus:border-brand-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Esiti / Copertura
                    </label>
                    <CustomSelect<OutcomesFilterMode>
                      value={outcomesMode}
                      options={OUTCOMES_MODE_OPTIONS}
                      onChange={setOutcomesMode}
                      size="sm"
                      minMenuWidth={230}
                      data-testid="pp-filter-outcomes-mode"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Data / Periodo
                    </label>
                    <div className="mt-1">
                      <DateRangeCalendar
                        value={dateRange}
                        onChange={handleDateRangeChange}
                        eventDateCounts={eventDateCounts}
                        isScraping={isDateRangeScraping && isFutureDateSelected}
                        data-testid="pp-filter-date-range"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </search>

      {/* Main Punta-Punta Live Odds Table */}
      <div
        style={{ contain: 'layout style' }}
        className="glass-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl"
      >
        {isDateRangeScraping && isFutureDateSelected && matchedRows.length > 0 && (
          <div
            data-testid="pp-date-scrape-banner"
            className="flex shrink-0 items-center justify-between gap-2 border-b border-brand-400/25 bg-brand-500/10 px-4 py-2 text-xs text-brand-200"
          >
            <div className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-300" />
              <span>
                Ricerca competizioni e quote Punta-Punta per il periodo{' '}
                <strong className="font-mono text-white">{selectedDateLabel}</strong> in corso...
              </span>
            </div>
            <span className="font-mono text-[11px] text-brand-300/90">
              {matchedRows.length} abbinamenti già disponibili
            </span>
          </div>
        )}

        <div
          ref={tableScrollRef}
          role="region"
          aria-label="Tabella Oddsmatcher Punta-Punta"
          tabIndex={0}
          className="table-scroll-region flex-1 overflow-auto"
        >
          <div role="status" aria-live="polite" className="visually-hidden">
            {sortAnnouncement}
          </div>

          {matchedRows.length === 0 ? (
            isDateRangeScraping && isFutureDateSelected ? (
              <div
                data-testid="pp-date-scrape-loading"
                className="flex h-full flex-col items-center justify-center gap-4 p-10 text-center"
              >
                <div className="relative flex h-14 w-14 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400/30" />
                  <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-brand-400/40 bg-brand-500/15 text-brand-300 shadow-glow">
                    <Radar className="h-5 w-5 animate-spin" />
                  </div>
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-white">
                    Ricerca Quote Future in Corso...
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                    Scansione di tutti i Bookmaker per trovare le competizioni e le quote Punta-Punta nel periodo{' '}
                    <strong className="font-mono text-brand-200">{selectedDateLabel}</strong>.
                  </p>
                </div>
              </div>
            ) : enabledBookmakers.length < 2 &&
              outcomesMode !== 'any_bookie' &&
              isBrowserOnline &&
              snapshot.connection.health !== 'offline' ? (
              <DutcherInsufficientBookmakersNotice
                enabledBookmakers={enabledBookmakers}
                onOpenScrapers={onOpenScrapers}
                onAllowSameBookmaker={
                  enabledBookmakers.length === 1 ? () => setOutcomesMode('any_bookie') : undefined
                }
                data-testid="pp-insufficient-bookmakers"
              />
            ) : snapshot.rows.length === 0 && (snapshot.backMarketGroups?.length ?? 0) === 0 ? (
              !autoScrapeActive &&
              !snapshot.stats.isRunning &&
              isBrowserOnline &&
              snapshot.connection.health !== 'offline' &&
              snapshot.connection.failedSourcesCount === 0 ? (
                <AutoScrapePausedState
                  description="Riavvia l'aggiornamento automatico o avvia una scansione manuale per generare gli abbinamenti Punta-Punta."
                  onRetryScrape={onRetryScrape}
                  onRestartAutoScrape={onRestartAutoScrape}
                />
              ) : (
                <ConnectionAlert
                  snapshot={snapshot}
                  isBrowserOnline={isBrowserOnline}
                  variant="empty"
                  onRetry={onRetryScrape}
                  onOpenScrapers={onOpenScrapers}
                />
              )
            ) : (
              <div
                data-testid="pp-empty-state"
                className="flex h-full flex-col items-center justify-center gap-2.5 p-10 text-center"
              >
                <Scale className="h-8 w-8 text-slate-600" />
                <div className="text-sm font-semibold text-slate-200">
                  Nessun confronto Punta-Punta con questi filtri
                </div>
                <p className="mx-auto max-w-md text-xs text-slate-400">
                  {isFutureDateSelected
                    ? `Nessun confronto trovato nel periodo ${selectedDateLabel} con i filtri attuali. Puoi rilanciare la scansione sul periodo o allargare i filtri.`
                    : 'Prova ad allargare i filtri di quota, abbassare il rating minimo o selezionare più bookmaker per Punta 1 / Copertura.'}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  {isFutureDateSelected && onDateRangeFilterChange && (
                    <button
                      type="button"
                      data-testid="pp-rescan-date-btn"
                      onClick={() => onDateRangeFilterChange(dateRange, { force: true })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Riscansiona periodo {selectedDateLabel}
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => applyPreset('reset')}
                      className="rounded-xl border border-brand-400/40 bg-brand-500/15 px-4 py-1.5 text-xs font-bold text-brand-200 transition hover:bg-brand-500/25"
                    >
                      Ripristina tutti i filtri
                    </button>
                  )}
                </div>
              </div>
            )
          ) : (
            <table
              data-testid="pp-matcher-table"
              data-compact-level={compactLevel}
              className="w-full min-w-[1040px] border-collapse text-left text-xs"
            >
              <caption className="visually-hidden">
                Confronto quote Punta-Punta tra bookmaker
              </caption>
              <thead className="sticky-thead sticky top-0 z-20 border-b border-slate-800/90">
                <tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <th
                    scope="col"
                    aria-sort={getAriaSort('startTime')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad}`}
                  >
                    {sortHeader('Data/Ora', 'startTime')}
                  </th>
                  <th scope="col" className={`whitespace-nowrap px-2.5 ${tableLayout.thPad}`}>
                    Evento &amp; Campionato
                  </th>
                  <th scope="col" className={`whitespace-nowrap px-2.5 ${tableLayout.thPad}`}>
                    Mercato / Esito 1
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('rating')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    {sortHeader('Rating', 'rating')}
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('backOdds')}
                    className={`min-w-[138px] whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    {sortHeader('Punta 1 (Book)', 'backOdds')}
                  </th>
                  <th
                    scope="col"
                    className={`min-w-[205px] whitespace-nowrap px-2.5 ${tableLayout.thPad}`}
                  >
                    Copertura (Punta)
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('impliedProb')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    {sortHeader('Lavagna', 'impliedProb')}
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('profit')}
                    className={`whitespace-nowrap px-2.5 ${tableLayout.thPad} text-right`}
                  >
                    {sortHeader('Esito (€)', 'profit')}
                  </th>
                  <th
                    scope="col"
                    className={`whitespace-nowrap px-2 ${tableLayout.thPad} text-center`}
                  >
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/55">
                {visibleRows.map((row) => {
                  const tm = formatEventTime(row.startTime);
                  const rClass = ratingTone(row.rating, mode);
                  return (
                    <tr
                      key={row.id}
                      data-testid="pp-matcher-row"
                      onClick={() => onSelectRow(row)}
                      className={`oddsmatcher-row table-row-interactive group cursor-pointer ${
                        row.isSurebet && mode === 'normal'
                          ? 'bg-brand-500/[0.045] hover:bg-brand-500/[0.1]'
                          : 'hover:bg-brand-500/[0.07]'
                      }`}
                    >
                      <td className={`whitespace-nowrap px-2.5 ${tableLayout.cellLeading} ${rowPad} tabular-nums`}>
                        <div className={`font-mono ${tableLayout.timeText} font-semibold text-slate-200`}>
                          {tm.date} <span className="text-brand-300">{tm.time}</span>
                        </div>
                        {tm.relative && (
                          <div className={`${tableLayout.subGap} text-[10px] text-slate-500`}>
                            {tm.relative}
                          </div>
                        )}
                      </td>

                      <td className={`max-w-[195px] px-2.5 ${tableLayout.cellLeading} ${rowPad}`}>
                        <div className="truncate font-semibold text-slate-100 group-hover:text-brand-200">
                          {row.eventName}
                        </div>
                        <div className={`${tableLayout.subGap} flex items-center gap-1.5 text-[10px] text-slate-500`}>
                          <span
                            className={`rounded bg-slate-800/90 ${tableLayout.sportBadge} text-[9px] font-semibold uppercase text-slate-300`}
                          >
                            {sportLabel(row.sport)}
                          </span>
                          <span className="truncate">{row.league}</span>
                        </div>
                      </td>

                      <td className={`max-w-[155px] px-2.5 ${tableLayout.cellLeading} ${rowPad}`}>
                        <div className="truncate font-semibold text-white">
                          {row.primaryLeg.selectionLabel}
                        </div>
                        <div className={`${tableLayout.marketSubGap} flex items-center gap-1.5 text-[10px] text-slate-400`}>
                          <span className="truncate">{row.marketLabel}</span>
                          <span
                            className={`shrink-0 rounded bg-slate-800/90 font-bold uppercase text-slate-300 ${tableLayout.outcomeBadge}`}
                          >
                            {row.outcomeCount} esiti
                          </span>
                        </div>
                      </td>

                      <td className={`whitespace-nowrap px-2.5 ${rowPad} text-right`}>
                        {row.isSurebet && mode === 'normal' ? (
                          <span
                            title="Surebet Punta-Punta (>= 100%)"
                            className={`surebet-badge inline-flex items-center gap-1 font-mono font-extrabold text-emerald-300 ${tableLayout.surebetBadge}`}
                          >
                            {formatPct(row.rating)}
                          </span>
                        ) : (
                          <span
                            className={`font-mono ${tableLayout.ratingText} font-bold tabular-nums ${rClass}`}
                          >
                            {formatPct(row.rating)}
                          </span>
                        )}
                      </td>

                      <td className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${tableLayout.cellLeading} ${rowPad} text-right`}>
                        <div className={`flex w-full min-w-0 items-center justify-end ${tableLayout.oddsGap}`}>
                          <div className="flex min-w-0 flex-1 flex-col items-end overflow-hidden">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] tabular-nums text-slate-400">
                                {formatEuro(row.primaryLeg.stake)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 border border-blue-500/35 bg-blue-500/15 font-mono font-bold text-blue-200 ${tableLayout.oddsBadge}`}
                              >
                                {formatOdds(row.primaryLeg.odds)}
                              </span>
                            </div>
                            <span
                              title={row.primaryLeg.bookmakerName}
                              className={`${tableLayout.oddsSubGap} max-w-full truncate text-[10px] font-medium text-slate-300`}
                            >
                              {row.primaryLeg.bookmakerName}
                            </span>
                          </div>
                          <BookmakerIcon
                            sourceId={row.primaryLeg.bookmakerId}
                            size={logoSize}
                            className="shrink-0 rounded-md"
                          />
                        </div>
                      </td>

                      <td className={`min-w-[205px] max-w-[255px] ${tableLayout.oddsCellPx} ${tableLayout.cellLeading} ${rowPad}`}>
                        <div className={`flex flex-col ${tableLayout.hedgeWrapGap}`}>
                          {row.hedgeLegs.map((h) => (
                            <div
                              key={`${h.selectionKey}-${h.bookmakerId}`}
                              className={`flex min-w-0 items-center gap-1.5 rounded-md border border-slate-800/80 bg-slate-950/60 ${tableLayout.hedgeCardPad}`}
                            >
                              <BookmakerIcon
                                sourceId={h.bookmakerId}
                                size={hedgeLogoSize}
                                className="shrink-0 rounded"
                              />
                              <div className="min-w-0 flex-1">
                                <div className={`flex items-center justify-between gap-1.5 ${tableLayout.hedgeTitleText}`}>
                                  <span
                                    title={h.bookmakerName}
                                    className="truncate font-semibold text-slate-200"
                                  >
                                    {h.bookmakerName}
                                  </span>
                                  <span className="shrink-0 font-mono font-bold text-sky-300">
                                    @{formatOdds(h.odds)}
                                  </span>
                                </div>
                                <div className={`flex items-center justify-between gap-1.5 ${tableLayout.hedgeSubText} text-slate-400`}>
                                  <span title={h.selectionLabel} className="truncate">
                                    {h.selectionLabel}
                                  </span>
                                  <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-300">
                                    {formatEuro(h.stake)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${rowPad} text-right tabular-nums`}>
                        <span
                          className={`inline-block font-mono font-bold ${tableLayout.lavagnaBadge} ${
                            row.lavagnaPct <= 100
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800/80 text-slate-300'
                          }`}
                        >
                          {row.lavagnaPct.toFixed(2)}%
                        </span>
                      </td>

                      <td className={`whitespace-nowrap ${tableLayout.oddsCellPx} ${tableLayout.cellLeading} ${rowPad} text-right tabular-nums`}>
                        <div
                          className={`font-mono ${tableLayout.profitText} font-bold ${
                            row.guaranteedProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatEuro(row.guaranteedProfit, true)}
                        </div>
                        <div className={`${tableLayout.subGap} font-mono text-[10px] text-slate-500`}>
                          Esb. {formatEuro(row.totalCashOutlay)}
                        </div>
                      </td>

                      <td
                        className={`whitespace-nowrap px-2 ${rowPad} text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectRow(row)}
                          data-testid="pp-open-drawer-btn"
                          className={`inline-flex items-center gap-1 border border-brand-400/35 bg-brand-500/15 font-semibold text-brand-200 transition hover:bg-brand-400 hover:text-slate-950 active:scale-95 ${tableLayout.calcBtn}`}
                          title="Apri Calcolatore Punta-Punta"
                        >
                          <Calculator className="h-3 w-3" aria-hidden="true" />
                          Calcola
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer / Pagination (identico all'Oddsmatcher) */}
        {matchedRows.length > 0 && (
          <div
            data-testid="pp-pagination"
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-950/85 px-3 py-1 text-[11px]"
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
                      data-testid={`pp-page-size-${size}`}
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
                data-testid="pp-page-first"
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
                data-testid="pp-page-prev"
                disabled={pagination.currentPage <= 1}
                onClick={() => goToPage(pagination.currentPage - 1)}
                title="Pagina precedente"
                aria-label="Pagina precedente"
                className="flex h-6 items-center gap-0.5 rounded-md border border-slate-800 bg-slate-900/90 px-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-brand-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft className="h-3 w-3" />
                <span className="hidden md:inline">Prec</span>
              </button>

              <nav aria-label="Selezione pagina" className="flex items-center gap-1">
                {paginationItems.map((item) =>
                  typeof item === 'number' ? (
                    <button
                      key={item}
                      type="button"
                      data-testid={`pp-page-${item}`}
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
                data-testid="pp-page-next"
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
                data-testid="pp-page-last"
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
