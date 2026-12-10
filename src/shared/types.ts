export type SportKey = 'football' | 'tennis' | 'basketball';

export type MarketType = '1X2' | 'OVER_UNDER_25' | 'BTTS' | 'H2H';

export type BetMode = 'normal' | 'snr' | 'sr' | 'rf' | 'rollover';

export type RolloverWalletRule = 'mixed' | 'bonus_first';

export type SourceKind = 'bookmaker' | 'exchange';

export type SourceId =
  | 'betfair_exchange'
  | 'smarkets_exchange'
  | 'betflag_exchange'
  | 'sisal_it'
  | 'snai_it'
  | 'betflag_it'
  | 'eurobet_it'
  | 'goldbet_it'
  | 'lottomatica_it'
  | 'planetwin365_it'
  | 'bet365_it'
  | 'betsson_it'
  | 'domusbet_it'
  | 'daznbet_it'
  | 'williamhill_it'
  | 'giocodigitale_it'
  | 'pokerstars_it'
  | 'netbet_it'
  | 'stanleybet_it'
  | 'betfair_sportsbook'
  | '888sport_it'
  | 'leovegas_it'
  | 'unibet'
  | 'paf'
  | 'pinnacle'
  | 'the_odds_api';

export interface SourceConfig {
  id: SourceId;
  name: string;
  shortName: string;
  kind: SourceKind;
  region: string;
  color: string;
  defaultCommission: number; // 0 for bookmakers, e.g. 0.045 for Betfair IT, 0.02 for Smarkets
  enabled: boolean;
  url: string;
  description: string;
}

export interface SelectionQuote {
  /** Canonical selection key: 'HOME' | 'DRAW' | 'AWAY' | 'OVER_25' | 'UNDER_25' | 'BTTS_YES' | 'BTTS_NO' */
  canonicalKey: string;
  /** Human-readable Italian label, e.g. "Inter", "Pareggio (X)", "Over 2.5" */
  label: string;
  backOdds?: number;
  backLiquidity?: number;
  layOdds?: number;
  layLiquidity?: number;
}

export interface RawScrapedMarket {
  sourceId: SourceId;
  sourceName: string;
  sourceKind: SourceKind;
  sport: SportKey;
  league: string;
  eventId: string;
  /** Optional provider-specific market identifier for ultra-fast direct live verification */
  sourceMarketId?: string;
  /** Optional provider-specific metadata (e.g. participant IDs) for direct verification */
  sourceMetadata?: Record<string, string>;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string; // ISO 8601 UTC
  marketType: MarketType;
  marketLabel: string;
  selections: SelectionQuote[];
  eventUrl?: string;
  /** Effective data freshness timestamp (adjusted backwards by upstream HTTP Age header if cached) */
  scrapedAt: number;
  /** Upstream CDN/proxy cache age in seconds reported via HTTP Age header (0 = real-time) */
  cacheAgeSec?: number;
  /** True when sourced through an odds aggregator (e.g. Diretta/Flashscore, Odds API) rather than the bookmaker directly */
  isAggregator?: boolean;
}

export type OddsDelta = 'up' | 'down' | 'same';

export interface OddsmatcherRow {
  id: string;
  eventKey: string;
  sport: SportKey;
  league: string;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  marketType: MarketType;
  marketLabel: string;
  selectionKey: string;
  selectionLabel: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerColor: string;
  bookmakerUrl?: string;
  bookmakerEventId?: string;
  bookmakerMarketId?: string;
  bookmakerMetadata?: Record<string, string>;
  bookmakerSwapped?: boolean;
  bookmakerScrapedAt?: number;
  bookmakerCacheAgeSec?: number;
  bookmakerIsAggregator?: boolean;
  /** True when an aggregator-backed quote diverges sharply above direct live sources (likely stale feed) */
  bookmakerSuspectStale?: boolean;
  /** Live direct/consensus market reference odds when `bookmakerSuspectStale` is true */
  bookmakerConsensusOdds?: number;
  backOdds: number;
  backDelta: OddsDelta;
  exchangeId: SourceId;
  exchangeName: string;
  exchangeColor: string;
  exchangeUrl?: string;
  exchangeEventId?: string;
  exchangeMarketId?: string;
  exchangeMetadata?: Record<string, string>;
  exchangeSwapped?: boolean;
  exchangeScrapedAt?: number;
  exchangeCacheAgeSec?: number;
  layOdds: number;
  layDelta: OddsDelta;
  liquidity: number;
  commission: number;
  /** Precomputed default normal rating (with exchange commission) */
  ratingNormal: number;
  /** Precomputed default SNR rating (freebet extraction %) */
  ratingSnr: number;
  /** Raw back/lay ratio % */
  rawRating: number;
  isSurebet: boolean;
  /** Conservative freshness timestamp: oldest of bookmaker & exchange quotes */
  updatedAt: number;
}

export interface DutcherLeg {
  selectionKey: string;
  selectionLabel: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerColor: string;
  odds: number;
  bookmakerUrl?: string;
}

export interface DutcherRow {
  id: string;
  eventKey: string;
  sport: SportKey;
  league: string;
  eventName: string;
  startTime: string;
  marketType: MarketType;
  marketLabel: string;
  legs: DutcherLeg[];
  impliedProbSum: number;
  rating: number; // (1 / impliedProbSum) * 100
  isSurebet: boolean;
  updatedAt: number;
}

export interface BackOutcomeQuote {
  selectionKey: string;
  selectionLabel: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  odds: number;
  eventUrl?: string;
  eventId?: string;
  marketId?: string;
  sourceMetadata?: Record<string, string>;
  swapped?: boolean;
  cacheAgeSec?: number;
  isAggregator?: boolean;
  suspectStale?: boolean;
  consensusOdds?: number;
  updatedAt: number;
}

export interface ExchangeOutcomeQuote {
  selectionKey: string;
  selectionLabel: string;
  exchangeId: SourceId;
  exchangeName: string;
  backOdds?: number;
  backLiquidity?: number;
  layOdds?: number;
  layLiquidity?: number;
  commission: number;
  eventUrl?: string;
  eventId?: string;
  marketId?: string;
  sourceMetadata?: Record<string, string>;
  swapped?: boolean;
  cacheAgeSec?: number;
  updatedAt: number;
}

export interface BackMarketGroup {
  id: string;
  eventKey: string;
  sport: SportKey;
  league: string;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  marketType: MarketType;
  marketLabel: string;
  outcomes: { key: string; label: string }[];
  quotes: BackOutcomeQuote[];
  /** Optional Exchange order-book quotes (Back/Lay + liquidity) for sharp Value Betting pricing */
  exchangeQuotes?: ExchangeOutcomeQuote[];
  updatedAt: number;
}

export type LiveVerifySideStatus = 'confirmed' | 'changed' | 'suspended' | 'error' | 'skipped';

export interface LiveVerifySideResult {
  status: LiveVerifySideStatus;
  previousOdds: number;
  liveOdds?: number;
  previousLiquidity?: number;
  liveLiquidity?: number;
  checkedAt: number;
  latencyMs: number;
  cacheAgeSec?: number;
  isAggregator?: boolean;
  error?: string;
}

export interface VerifyRowQuotesRequest {
  rowId: string;
  eventKey: string;
  sport: SportKey;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  marketType: MarketType;
  selectionKey: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerEventId?: string;
  bookmakerMarketId?: string;
  bookmakerMetadata?: Record<string, string>;
  bookmakerSwapped?: boolean;
  previousBackOdds: number;
  exchangeId: SourceId;
  exchangeName: string;
  exchangeEventId?: string;
  exchangeMarketId?: string;
  exchangeMetadata?: Record<string, string>;
  exchangeSwapped?: boolean;
  previousLayOdds: number;
  previousLiquidity: number;
}

export interface VerifyRowQuotesResult {
  rowId: string;
  verifiedAt: number;
  durationMs: number;
  bookmaker: LiveVerifySideResult;
  exchange: LiveVerifySideResult;
  updatedRow?: OddsmatcherRow;
}

export interface VerifyPuntaPuntaLegRequest {
  selectionKey: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  eventId?: string;
  marketId?: string;
  sourceMetadata?: Record<string, string>;
  swapped?: boolean;
  previousOdds: number;
}

export interface VerifyPuntaPuntaRequest {
  groupId: string;
  eventKey: string;
  sport: SportKey;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  marketType: MarketType;
  legs: VerifyPuntaPuntaLegRequest[];
}

export interface VerifyPuntaPuntaResult {
  groupId: string;
  verifiedAt: number;
  durationMs: number;
  legs: Array<{
    selectionKey: string;
    bookmakerId: SourceId;
    result: LiveVerifySideResult;
  }>;
}

export interface SourceStatus {
  id: SourceId;
  name: string;
  shortName: string;
  kind: SourceKind;
  color: string;
  enabled: boolean;
  state: 'idle' | 'scraping' | 'ok' | 'error' | 'disabled';
  latencyMs: number;
  eventsCount: number;
  marketsCount: number;
  lastScrapedAt: number | null;
  lastCacheAgeSec?: number;
  lastError: string | null;
  successCount: number;
  errorCount: number;
}

export interface ScrapeLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'success' | 'warn' | 'error';
  source: string;
  message: string;
}

export type NetworkHealth = 'idle' | 'online' | 'degraded' | 'offline';

export interface ConnectionDiagnostic {
  health: NetworkHealth;
  isSystemOnline: boolean;
  failedSourcesCount: number;
  activeSourcesCount: number;
  enabledSourcesCount: number;
  exchangesOnlineCount: number;
  bookmakersOnlineCount: number;
  lastErrorSummary: string | null;
}

export interface ScrapeDateWindow {
  startDate: string; // YYYY-MM-DD (local calendar day)
  endDate: string;   // YYYY-MM-DD (local calendar day)
  startMs: number;   // inclusive UTC epoch ms
  endMs: number;     // inclusive UTC epoch ms
}

export interface DateRangeValue {
  mode: 'all' | 'hours' | 'range';
  hours?: number;
  startDate: string | null; // YYYY-MM-DD (local calendar day)
  endDate: string | null;   // YYYY-MM-DD (local calendar day)
}

export type ChromiumSessionState =
  | 'disabled'
  | 'warming'
  | 'ready'
  | 'scraping'
  | 'blocked'
  | 'error';

export interface ChromiumSessionStatus {
  targetSourceId: SourceId | null;
  targetSourceName: string | null;
  state: ChromiumSessionState;
  windowVisible: boolean;
  marketsCount: number;
  eventsCount: number;
  latencyMs: number;
  lastScrapedAt: number | null;
  statusMessage: string | null;
  usingFallbackAggregator: boolean;
}

export interface ScrapeSnapshot {
  rows: OddsmatcherRow[];
  dutcherRows: DutcherRow[];
  backMarketGroups?: BackMarketGroup[];
  sources: SourceStatus[];
  logs: ScrapeLogEntry[];
  connection: ConnectionDiagnostic;
  chromiumSession?: ChromiumSessionStatus;
  stats: {
    totalRawMarkets: number;
    linkedEventsCount: number;
    totalMatchesCount: number;
    surebetsCount: number;
    lastCycleDurationMs: number;
    lastCompletedAt: number | null;
    isRunning: boolean;
    isDateRangeScraping?: boolean;
    activeDateRange?: { startDate: string; endDate: string } | null;
    autoScrapeEnabled?: boolean;
    nextAutoRefreshAt?: number | null;
  };
}

export interface SingleCalcInput {
  mode: BetMode;
  stake: number;
  backOdds: number;
  layOdds: number;
  commission: number; // e.g. 0.045
  refundAmount?: number; // for 'rf' mode
  refundRetention?: number; // 0..100, e.g. 70%
  /** Rollover mode inputs */
  realBalance?: number; // Saldo Reale (€) before this bet
  bonusBalance?: number; // Saldo Bonus (€) before this bet
  rolloverRemaining?: number; // Rollover rimanente (€) before this bet
  estimatedRating?: number; // Rating stimato (%) for remaining rollover bets, e.g. 96
  rolloverWalletRule?: RolloverWalletRule; // 'mixed' (default) | 'bonus_first'
  /** -1 = full underlay, 0 = balanced, +1 = full overlay */
  balanceBias?: number;
}

export interface RolloverCalcDetails {
  stake: number;
  realBalance: number;
  bonusBalance: number;
  extraRealUsed: number;
  totalBalanceBefore: number;
  rolloverBefore: number;
  rolloverAfter: number;
  estimatedRating: number;
  walletRule: RolloverWalletRule;
  bookieBalanceIfWin: number;
  bookieBalanceIfLose: number;
  futureRolloverCostIfWin: number;
  futureRolloverCostIfLose: number;
  singleBetBookieProfit: number;
  singleBetExchangeProfit: number;
  matchRating: number;
  clearsRolloverOnLose: boolean;
  completesRolloverOnThisBet: boolean;
  baselineExpectedValue: number;
}

export interface SingleCalcResult {
  layStake: number;
  balancedLayStake: number;
  underlayStake: number;
  overlayStake: number;
  liability: number;
  bookieWinProfit: number;
  exchangeWinProfit: number;
  expectedProfit: number;
  rating: number;
  rawRating: number;
  rollover?: RolloverCalcDetails;
}

export interface MultioddsLegInput {
  row: OddsmatcherRow;
  backOdds: number;
  layOdds: number;
  commission: number;
}

export interface MultioddsStep {
  legIndex: number;
  row: OddsmatcherRow;
  backOdds: number;
  layOdds: number;
  commission: number;
  layStake: number;
  liability: number;
  cumulativeLiability: number;
  profitIfLostHere: number;
  gapMinutesFromPrev: number | null;
}

export interface MultioddsPlan {
  id: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerColor: string;
  exchangeId: SourceId;
  exchangeName: string;
  legs: MultioddsStep[];
  combinedBackOdds: number;
  boostedBackOdds: number;
  effectiveCombinedLayOdds: number;
  rating: number;
  profitIfAllWin: number;
  guaranteedProfit: number;
  maxCumulativeLiability: number;
  minLiquidity: number;
  minGapMinutes: number;
  nonOverlapping: boolean;
  rollover?: RolloverCalcDetails;
}

export type SavedMultipleLegStatus = 'pending' | 'laid' | 'won_bookie' | 'lost_bookie';

export type SavedMultipleStatus = 'active' | 'completed';

export interface SavedMultipleLeg {
  id: string;
  eventKey: string;
  sport: SportKey;
  league: string;
  eventName: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  marketType: MarketType;
  marketLabel: string;
  selectionKey: string;
  selectionLabel: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerColor: string;
  exchangeId: SourceId;
  exchangeName: string;
  exchangeColor: string;
  initialBackOdds: number;
  backOdds: number;
  initialLayOdds: number;
  layOdds: number;
  liquidity: number;
  commission: number;
  status: SavedMultipleLegStatus;
  /** Actual placed lay stake when the user marks the leg as laid/settled */
  lockedLayStake?: number;
}

export interface SavedMultiplePlan {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  status: SavedMultipleStatus;
  mode: BetMode;
  stake: number;
  bonusBoostPct: number;
  refundAmount: number;
  refundRetention: number;
  realBalance?: number;
  bonusBalance?: number;
  rolloverRemaining?: number;
  estimatedRating?: number;
  rolloverWalletRule?: RolloverWalletRule;
  minGapMinutes: number;
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerColor: string;
  notes?: string;
  legs: SavedMultipleLeg[];
}

export type SavedMultiplePlanInput = Omit<SavedMultiplePlan, 'id' | 'createdAt' | 'updatedAt'>;

export type TrackedEntryKind = 'manual' | 'bet';

export type TrackedBetStatus =
  | 'pending'
  | 'won_bookie'
  | 'won_exchange'
  | 'refunded'
  | 'settled';

export interface TrackedBet {
  id: string;
  createdAt: number;
  /** Data locale contabile nel calendario in formato `YYYY-MM-DD`. */
  date?: string;
  /** Origine del movimento: manuale (stile Matched Earnings) o salvato da eventi/calcolatore. */
  entryKind?: TrackedEntryKind;
  eventName: string;
  league: string;
  sport: SportKey;
  marketLabel: string;
  selectionLabel: string;
  type: 'single' | 'multipla' | 'dutcher' | 'manual';
  mode: BetMode;
  bookmakerName: string;
  exchangeName: string;
  stake: number;
  backOdds: number;
  layOdds: number;
  layStake: number;
  liability: number;
  commission: number;
  expectedProfit: number;
  rating: number;
  status: TrackedBetStatus;
  realizedProfit: number;
  notes?: string;
}

export interface TrackerImportResult {
  bets: TrackedBet[];
  added: number;
  skipped: number;
}

export type WelcomeBonusProgressStatus = 'todo' | 'in_progress' | 'completed';

export interface WelcomeBonusProgressEntry {
  guideId: string;
  status: WelcomeBonusProgressStatus;
  completedStepIds: string[];
  actualProfit: number | null;
  notes?: string;
  updatedAt: number;
}

export type WelcomeBonusProgressMap = Record<string, WelcomeBonusProgressEntry>;

/* =========================================================================
   VALUE BETTING TYPES (Sezione completamente separata dal Matched Betting)
   ========================================================================= */

export type TerminalWorkspace = 'matched' | 'value';

export type DevigMethod = 'shin' | 'power' | 'odds_ratio' | 'multiplicative' | 'additive';

export type ValueBenchmarkMode = 'sharp_blend' | 'pinnacle' | 'exchange' | 'market_consensus';

export type StealthRoundingStep = 0 | 1 | 5 | 10;

export type ValueBetStatus = 'pending' | 'won' | 'lost' | 'void' | 'half_won' | 'half_lost';

export type BookmakerAccountStatus = 'healthy' | 'warning' | 'limited';

export interface BookmakerAccountHealthEntry {
  status: BookmakerAccountStatus;
  maxStakeHint?: number;
  notes?: string;
  updatedAt: number;
}

export type ValueBookmakerHealthMap = Record<string, BookmakerAccountHealthEntry>;

export interface ValueBetRecord {
  id: string;
  createdAt: number;
  /** Data locale contabile YYYY-MM-DD */
  date: string;
  eventKey?: string;
  eventName: string;
  league: string;
  sport: SportKey;
  startTime?: string;
  marketType: MarketType;
  marketLabel: string;
  selectionKey?: string;
  selectionLabel: string;
  bookmakerId?: SourceId;
  bookmakerName: string;
  /** Quota piazzata sul bookmaker soft */
  odds: number;
  /** Fair odds no-vig stimate al momento della giocata */
  fairOdds: number;
  /** Descrizione del benchmark sharp utilizzato (es. "Pinnacle + Exchange") */
  benchmarkSource: string;
  devigMethod: DevigMethod;
  /** Expected Value % all'ingresso: ((odds / fairOdds) - 1) * 100 */
  evPct: number;
  /** Importo reale puntato (€) */
  stake: number;
  /** Profitto atteso matematico (€): stake * (evPct / 100) */
  expectedProfit: number;
  kellyFractionUsed?: number;
  /** Quota di chiusura grezza sul benchmark sharp (es. Pinnacle closing) */
  closingOdds?: number | null;
  /** Quota fair no-vig alla chiusura (per CLV no-vig) */
  closingFairOdds?: number | null;
  /** Closing Line Value % = ((odds / closingFairOdds) - 1) * 100 */
  clvPct?: number | null;
  status: ValueBetStatus;
  /** Profitto/perdita netto realizzato (€) */
  realizedProfit: number;
  notes?: string;
}

export interface ValueTrackerImportResult {
  bets: ValueBetRecord[];
  added: number;
  skipped: number;
}

export interface ValueGuideProgressEntry {
  guideId: string;
  completed: boolean;
  completedChecklistIds: string[];
  updatedAt: number;
}

export type ValueGuideProgressMap = Record<string, ValueGuideProgressEntry>;

export interface TargetedScrapeFilter {
  sports?: SportKey[];
  dateWindow?: ScrapeDateWindow;
  eventHints?: Array<{
    eventName: string;
    homeTeam?: string;
    awayTeam?: string;
    sport?: SportKey;
  }>;
}

export interface IgnoredWatchEvent {
  eventKey?: string;
  eventName: string;
  startTime?: string;
  ignoredAt: number;
}

export interface RatingWatchMatchSnapshot {
  rowId: string;
  eventKey?: string;
  eventName: string;
  league: string;
  startTime: string;
  marketType: MarketType;
  marketLabel: string;
  selectionKey: string;
  selectionLabel: string;
  bookmakerId: SourceId;
  bookmakerName: string;
  backOdds: number;
  exchangeId: SourceId;
  exchangeName: string;
  layOdds: number;
  liquidity: number;
  commission: number;
  rating: number;
  expectedProfit: number;
  matchedAt: number;
}

export interface RatingWatch {
  id: string;
  createdAt: number;
  updatedAt: number;
  enabled: boolean;
  eventKey?: string;
  eventName: string;
  sport?: SportKey;
  league?: string;
  leagues?: string[];
  startTime?: string;
  dateRange?: DateRangeValue;
  ignoredEvents?: IgnoredWatchEvent[];
  marketType: MarketType | 'ALL';
  selectionKey: string | 'ALL';
  bookmakerIds: SourceId[];
  exchangeIds: SourceId[];
  mode: BetMode;
  targetRating: number;
  refundRetention: number;
  minLiquidity: number;
  minBackOdds: number;
  maxBackOdds: number;
  excludeSurebets?: boolean;
  autoPauseOnTrigger: boolean;
  cooldownSec: number;
  lastCheckedAt: number | null;
  lastBestMatch: RatingWatchMatchSnapshot | null;
  lastTriggeredAt: number | null;
  triggerCount: number;
}

export type RatingWatchInput = Omit<
  RatingWatch,
  | 'id'
  | 'createdAt'
  | 'updatedAt'
  | 'lastCheckedAt'
  | 'lastBestMatch'
  | 'lastTriggeredAt'
  | 'triggerCount'
>;

export interface RatingWatchTriggerEvent {
  id: string;
  watchId: string;
  watchEventName: string;
  targetRating: number;
  mode: BetMode;
  match: RatingWatchMatchSnapshot;
  triggeredAt: number;
}

export interface RatingWatchEngineStatus {
  activeCount: number;
  totalCount: number;
  expiredCount: number;
  isPolling: boolean;
  intervalSec: number | null;
  backoffMultiplier: number;
  effectiveBookmakerIds: SourceId[];
  effectiveExchangeIds: SourceId[];
  nextCheckAt: number | null;
  lastCheckAt: number | null;
  lastCycleDurationMs: number;
  rateLimitReasons: string[];
}

export type TableDensity = 'compact' | 'comfortable' | 'spacious';

export type ThemeId = 'gold' | 'sapphire' | 'crimson' | 'emerald' | 'amethyst' | 'cyber';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  primaryHex: string;
  secondaryHex: string;
  bgHex: string;
  previewGradient: string;
}

export const THEME_CATALOG: ThemeMeta[] = [
  {
    id: 'gold',
    name: 'Ambra & Oro VIP',
    subtitle: 'Grafite caldo & oro',
    primaryHex: '#f59e0b',
    secondaryHex: '#fb923c',
    bgHex: '#070609',
    previewGradient: 'linear-gradient(135deg, #fcd34d 0%, #f59e0b 50%, #ea580c 100%)',
  },
  {
    id: 'sapphire',
    name: 'Blu Elettrico & Zaffiro',
    subtitle: 'Blu notte & cobalto',
    primaryHex: '#38bdf8',
    secondaryHex: '#818cf8',
    bgHex: '#040712',
    previewGradient: 'linear-gradient(135deg, #7dd3fc 0%, #3b82f6 50%, #6366f1 100%)',
  },
  {
    id: 'crimson',
    name: 'Rosso Cremisi & Corallo',
    subtitle: 'Carbonio scuro & cremisi',
    primaryHex: '#fb7185',
    secondaryHex: '#fb923c',
    bgHex: '#0a0507',
    previewGradient: 'linear-gradient(135deg, #fda4af 0%, #f43f5e 50%, #f97316 100%)',
  },
  {
    id: 'emerald',
    name: 'Verde Smeraldo & Lime',
    subtitle: 'Nero foresta & smeraldo',
    primaryHex: '#34d399',
    secondaryHex: '#a3e635',
    bgHex: '#040a07',
    previewGradient: 'linear-gradient(135deg, #6ee7b7 0%, #10b981 50%, #84cc16 100%)',
  },
  {
    id: 'amethyst',
    name: 'Viola Ametista & Fucsia',
    subtitle: 'Indaco scuro & ametista',
    primaryHex: '#c084fc',
    secondaryHex: '#f472b6',
    bgHex: '#080510',
    previewGradient: 'linear-gradient(135deg, #d8b4fe 0%, #a855f7 50%, #ec4899 100%)',
  },
  {
    id: 'cyber',
    name: 'Ciano & Viola Cyber',
    subtitle: 'Ossidiana & ciano neon',
    primaryHex: '#06f2d8',
    secondaryHex: '#8b5cf6',
    bgHex: '#04060d',
    previewGradient: 'linear-gradient(135deg, #67e8f9 0%, #06f2d8 50%, #8b5cf6 100%)',
  },
];

export interface DisplayInfo {
  currentWidth: number;
  currentHeight: number;
  workAreaWidth: number;
  workAreaHeight: number;
  scaleFactor: number;
  isMaximized: boolean;
  alwaysOnTop: boolean;
  zoomFactor: number;
}

export interface AppSettings {
  refreshIntervalSec: number; // 0 = manual, 30, 60, 120, 300
  autoScrapeEnabled: boolean; // true = automatic periodic scraping enabled, false = stopped/paused
  defaultStake: number;
  betfairCommission: number; // default 0.045 (4.5% Italy)
  smarketsCommission: number; // default 0.02 (2%)
  betflagCommission: number; // default 0.05 (5% standard, 2% promo)
  soundEnabled: boolean;
  includeLiveEvents: boolean;
  enabledSources: Record<SourceId, boolean>;
  /** Single dynamically-selectable ADM bookmaker assigned to the native Electron Chromium session */
  chromiumBookmakerId?: SourceId | null;
  theOddsApiKey: string;
  bankrollExchange: number;
  bankrollBookmakers: number;
  // Display & Window layout settings
  windowWidth: number;
  windowHeight: number;
  startMaximized: boolean;
  alwaysOnTop: boolean;
  uiScale: number; // 0.75..1.35
  sidebarCompact: boolean;
  showOddsmatcherKpis: boolean;
  tableDensity: TableDensity;
  drawerWidth: number; // 460..920 px
  animationsEnabled: boolean;
  theme: ThemeId;
  // Value Betting dedicated preferences (isolated from Matched Betting)
  activeWorkspace?: TerminalWorkspace;
  valueBankroll: number;
  valueKellyFraction: number;
  valueMaxStakePct: number;
  valueStealthRounding: StealthRoundingStep;
  valueDefaultDevig: DevigMethod;
  valueDefaultBenchmark: ValueBenchmarkMode;
  valueMinEvPct: number;
  valueMaxEvPct: number;
  valueMinBookmakers: number;
  valueBookmakerHealth?: ValueBookmakerHealthMap;
}

export const SOURCE_CATALOG: SourceConfig[] = [
  {
    id: 'betfair_exchange',
    name: 'Betfair Exchange IT',
    shortName: 'Betfair EX',
    kind: 'exchange',
    region: 'IT',
    color: '#ffb80c',
    defaultCommission: 0.045,
    enabled: true,
    url: 'https://www.betfair.it/exchange/plus/it/calcio-scommesse-1',
    description: 'Exchange #1 in Italia — Quote Punta/Banca live e liquidità reale in Euro (Calcio, Tennis, Basket)',
  },
  {
    id: 'smarkets_exchange',
    name: 'Smarkets Exchange',
    shortName: 'Smarkets',
    kind: 'exchange',
    region: 'EU',
    color: '#00d084',
    defaultCommission: 0.02,
    enabled: true,
    url: 'https://smarkets.com/',
    description: 'Betting Exchange europeo al 2% di commissione con order book live e liquidità profonda',
  },
  {
    id: 'betflag_exchange',
    name: 'Betflag Exchange IT',
    shortName: 'Betflag EX',
    kind: 'exchange',
    region: 'IT (ADM)',
    color: '#38bdf8',
    defaultCommission: 0.05,
    enabled: true,
    url: 'https://www.betflag.it/exchange',
    description: 'Betting Exchange italiano ADM — Quote Punta/Banca live e liquidità reale in Euro (Calcio, Tennis, Basket)',
  },
  {
    id: 'sisal_it',
    name: 'Sisal.it',
    shortName: 'Sisal',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#00b140',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.sisal.it/scommesse-matchpoint',
    description: 'Bookmaker italiano ADM — quote live Calcio (1X2, U/O 2.5, GG/NG), Tennis e Basket',
  },
  {
    id: 'snai_it',
    name: 'SNAI.it',
    shortName: 'SNAI',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#f97316',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.snai.it/sport',
    description: 'Bookmaker storico italiano ADM — quote live Calcio (1X2, U/O 2.5, GG/NG), Tennis e Basket',
  },
  {
    id: 'betflag_it',
    name: 'Betflag.it',
    shortName: 'Betflag',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#0ea5e9',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.betflag.it/sport',
    description: 'Sportsbook italiano ADM Betflag — quote Punta live su Calcio, Tennis e Basket',
  },
  {
    id: 'eurobet_it',
    name: 'Eurobet.it',
    shortName: 'Eurobet',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#2563eb',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.eurobet.it/it/scommesse/',
    description: 'Bookmaker italiano ADM — quote live Calcio, Tennis e Basket',
  },
  {
    id: 'goldbet_it',
    name: 'GoldBet.it',
    shortName: 'GoldBet',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#eab308',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.goldbet.it/scommesse/sport',
    description: 'Bookmaker italiano ADM — quote live Calcio, Tennis e Basket',
  },
  {
    id: 'lottomatica_it',
    name: 'Lottomatica.it',
    shortName: 'Lottomatica',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#16a34a',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.lottomatica.it/scommesse',
    description: 'Bookmaker italiano ADM Better/Lottomatica — quote live Calcio (1X2, U/O 2.5, GG/NG), Tennis e Basket',
  },
  {
    id: 'planetwin365_it',
    name: 'Planetwin365.it',
    shortName: 'Planetwin',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#e99812',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.planetwin365.it/it/scommesse',
    description: 'Bookmaker italiano ADM Planetwin365 — quote live Calcio (1X2, U/O 2.5, GG/NG), Tennis e Basket',
  },
  {
    id: 'bet365_it',
    name: 'bet365.it',
    shortName: 'bet365',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#126e51',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.bet365.it/',
    description: 'Bookmaker leader ADM Italia — quote live Calcio (1X2, U/O 2.5, GG/NG), Tennis e Basket',
  },
  {
    id: 'betsson_it',
    name: 'Betsson.it',
    shortName: 'Betsson',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#ff6600',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.betsson.it/scommesse',
    description: 'Bookmaker italiano ADM Betsson — palinsesto diretto real-time Calcio, Tennis e Basket',
  },
  {
    id: 'domusbet_it',
    name: 'DomusBet.it',
    shortName: 'DomusBet',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#dc2626',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.domusbet.it/scommesse',
    description: 'Bookmaker italiano ADM DomusBet — palinsesto diretto real-time Calcio, Tennis e Basket',
  },
  {
    id: 'daznbet_it',
    name: 'DAZN Bet.it',
    shortName: 'DAZN Bet',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#facc15',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.daznbet.it/scommesse',
    description: 'Bookmaker italiano ADM DAZN Bet — palinsesto diretto real-time Calcio, Tennis e Basket',
  },
  {
    id: 'williamhill_it',
    name: 'WilliamHill.it',
    shortName: 'WilliamHill',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#1d4ed8',
    defaultCommission: 0,
    enabled: true,
    url: 'https://sports.williamhill.it/',
    description: 'Bookmaker storico ADM Italia — palinsesto diretto real-time Calcio, Tennis e Basket',
  },
  {
    id: 'giocodigitale_it',
    name: 'Gioco Digitale',
    shortName: 'GiocoDig',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#f97316',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.giocodigitale.it/it/sports',
    description: 'Bookmaker italiano ADM (piattaforma diretta Entain) — quote real-time Calcio, Tennis e Basket',
  },
  {
    id: 'pokerstars_it',
    name: 'PokerStars.it',
    shortName: 'PokerStars',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#ef4444',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.pokerstars.it/scommesse',
    description: 'Sportsbook italiano ADM PokerStars — quote dirette real-time Calcio, Tennis e Basket',
  },
  {
    id: 'netbet_it',
    name: 'NetBet.it',
    shortName: 'NetBet',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#e11d48',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.netbet.it/scommesse/',
    description: 'Bookmaker italiano ADM NetBet — palinsesto diretto real-time Calcio, Tennis e Basket',
  },
  {
    id: 'stanleybet_it',
    name: 'Stanleybet.it',
    shortName: 'Stanleybet',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#b91c1c',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.stanleybet.it/sport',
    description: 'Bookmaker italiano ADM Stanleybet — palinsesto diretto real-time Calcio, Tennis e Basket',
  },
  {
    id: 'betfair_sportsbook',
    name: 'Betfair Sportsbook IT',
    shortName: 'Betfair SB',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#f59e0b',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.betfair.it/sport/',
    description: 'Sportsbook italiano ADM con 1X2, Under/Over 2.5, Goal/NoGoal, Tennis e Basket',
  },
  {
    id: '888sport_it',
    name: '888sport.it',
    shortName: '888sport',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#ff6600',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.888sport.it/',
    description: 'Bookmaker ADM Italia su piattaforma Kambi con palinsesto Calcio, Tennis e Basket',
  },
  {
    id: 'leovegas_it',
    name: 'LeoVegas.it',
    shortName: 'LeoVegas',
    kind: 'bookmaker',
    region: 'IT (ADM)',
    color: '#ff8a1f',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.leovegas.it/scommesse',
    description: 'Bookmaker ADM Italia con quote competitive su campionati europei, Tennis e Basket',
  },
  {
    id: 'unibet',
    name: 'Unibet',
    shortName: 'Unibet',
    kind: 'bookmaker',
    region: 'EU',
    color: '#14b866',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.unibet.it/',
    description: 'Bookmaker internazionale con ampia copertura pre-match Calcio, Tennis e Basket',
  },
  {
    id: 'paf',
    name: 'Paf Sports',
    shortName: 'Paf',
    kind: 'bookmaker',
    region: 'EU',
    color: '#10b981',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.paf.com/',
    description: 'Bookmaker europeo con linee alternative e quote competitive su 1X2 e Totali',
  },
  {
    id: 'pinnacle',
    name: 'Pinnacle',
    shortName: 'Pinnacle',
    kind: 'bookmaker',
    region: 'INTL',
    color: '#3b82f6',
    defaultCommission: 0,
    enabled: true,
    url: 'https://www.pinnacle.com/',
    description: 'Bookmaker sharp leader mondiale a bassissimo aggio — riferimento chiave per surebet e value',
  },
  {
    id: 'the_odds_api',
    name: 'The Odds API (Extra)',
    shortName: 'OddsAPI',
    kind: 'bookmaker',
    region: 'OPZIONALE',
    color: '#a855f7',
    defaultCommission: 0,
    enabled: false,
    url: 'https://the-odds-api.com/',
    description: 'Connettore opzionale con API Key gratuita per aggiungere bookmaker EU/IT extra (Betclic, Marathonbet, bwin, ecc.)',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  refreshIntervalSec: 60,
  autoScrapeEnabled: true,
  defaultStake: 50,
  betfairCommission: 0.045,
  smarketsCommission: 0.02,
  betflagCommission: 0.05,
  soundEnabled: true,
  includeLiveEvents: false,
  enabledSources: {
    betfair_exchange: true,
    smarkets_exchange: true,
    betflag_exchange: true,
    sisal_it: true,
    snai_it: true,
    betflag_it: true,
    eurobet_it: true,
    goldbet_it: true,
    lottomatica_it: true,
    planetwin365_it: true,
    bet365_it: true,
    betsson_it: true,
    domusbet_it: true,
    daznbet_it: true,
    williamhill_it: true,
    giocodigitale_it: true,
    pokerstars_it: true,
    netbet_it: true,
    stanleybet_it: true,
    betfair_sportsbook: true,
    '888sport_it': true,
    leovegas_it: true,
    unibet: true,
    paf: true,
    pinnacle: true,
    the_odds_api: false,
  },
  chromiumBookmakerId: null,
  theOddsApiKey: '',
  bankrollExchange: 1500,
  bankrollBookmakers: 1000,
  windowWidth: 1500,
  windowHeight: 940,
  startMaximized: false,
  alwaysOnTop: false,
  uiScale: 1,
  sidebarCompact: false,
  showOddsmatcherKpis: true,
  tableDensity: 'comfortable',
  drawerWidth: 820,
  animationsEnabled: true,
  theme: 'gold',
  activeWorkspace: 'matched',
  valueBankroll: 1000,
  valueKellyFraction: 0.25,
  valueMaxStakePct: 3,
  valueStealthRounding: 5,
  valueDefaultDevig: 'shin',
  valueDefaultBenchmark: 'sharp_blend',
  valueMinEvPct: 2,
  valueMaxEvPct: 18,
  valueMinBookmakers: 4,
  valueBookmakerHealth: {},
};
