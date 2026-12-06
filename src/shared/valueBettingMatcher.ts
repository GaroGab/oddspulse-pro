import { matchesDateRange, parseTimestampMs, type DateRangeValue } from './dateRange';
import { round2, round3 } from './math';
import { extractBackMarketGroupsFromSnapshot } from './puntaPuntaMatcher';
import { matchesWatchLeagues } from './ratingWatch';
import {
  SOURCE_CATALOG,
  type BackMarketGroup,
  type BackOutcomeQuote,
  type DevigMethod,
  type ExchangeOutcomeQuote,
  type MarketType,
  type OddsmatcherRow,
  type ScrapeSnapshot,
  type SourceId,
  type SportKey,
  type StealthRoundingStep,
  type ValueBenchmarkMode,
} from './types';
import {
  calculateKelly,
  computeEvPct,
  computeExchangeMidpointProb,
  devigAllMethods,
  devigOdds,
  type DevigResult,
} from './valueBettingMath';

export type ValueBetSortKey =
  | 'evPct'
  | 'expectedProfit'
  | 'confidence'
  | 'softOdds'
  | 'kellyStake'
  | 'startTime';

export interface ValueScannerFilterConfig {
  benchmarkMode: ValueBenchmarkMode;
  devigMethod: DevigMethod;
  bankroll: number;
  kellyFraction: number;
  maxStakePct: number;
  stealthRounding: StealthRoundingStep;
  sport: SportKey | 'ALL';
  leagues?: string[];
  market: MarketType | 'ALL';
  softBookmakers: string[];
  minOdds: number;
  maxOdds: number;
  minEvPct: number;
  maxEvPct: number;
  minBookmakers: number;
  minExchangeLiquidity: number;
  maxExchangeSpreadPct: number;
  excludeSharpAsSoft: boolean;
  dateRange: DateRangeValue;
  search: string;
  sortBy?: ValueBetSortKey;
  sortDir?: 'desc' | 'asc';
  nowMs?: number;
}

export interface ValueBetBenchmarkDetail {
  modeUsed: 'pinnacle' | 'exchange' | 'sharp_blend' | 'market_consensus';
  label: string;
  /** Benchmark decimal odds for the complete market (same order as outcomes) when available */
  sharpMarketOdds?: number[];
  /** Sharp reference decimal odds for this specific selection */
  sharpSelectionOdds: number;
  /** Exchange lay odds if available on this selection */
  exchangeLayOdds?: number;
  exchangeBackOdds?: number;
  exchangeLiquidity: number;
  exchangeSpreadPct?: number;
  overroundPct: number;
  bookmakersInMarket: number;
  hasPinnacle: boolean;
  hasExchange: boolean;
  devigComparison?: Record<DevigMethod, DevigResult>;
}

export interface ValueBetCandidate {
  id: string;
  groupId: string;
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
  selectionIndex: number;
  outcomes: { key: string; label: string }[];
  bookmakerId: SourceId;
  bookmakerName: string;
  bookmakerColor: string;
  bookmakerUrl?: string;
  bookmakerEventId?: string;
  bookmakerMarketId?: string;
  bookmakerMetadata?: Record<string, string>;
  bookmakerSwapped?: boolean;
  bookmakerCacheAgeSec?: number;
  bookmakerIsAggregator?: boolean;
  softOdds: number;
  fairOdds: number;
  trueProbPct: number;
  impliedSoftProbPct: number;
  evPct: number;
  edgeProbPct: number;
  fullKellyPct: number;
  appliedStakePct: number;
  exactKellyStake: number;
  recommendedStake: number;
  expectedProfit: number;
  wasCapped: boolean;
  /** Quality & reliability score 0..100 */
  confidenceScore: number;
  confidenceTier: 'high' | 'medium' | 'caution';
  /** True when EV% is suspiciously huge (possible palpable error / mislink) */
  isPossiblePalpError: boolean;
  devigMethod: DevigMethod;
  benchmark: ValueBetBenchmarkDetail;
  /** Complete market bookmaker quotes for comparative inspection in drawer */
  marketQuotesBySelection: Record<string, BackOutcomeQuote[]>;
  /** Complete exchange quotes for this market */
  exchangeQuotesBySelection: Record<string, ExchangeOutcomeQuote[]>;
  updatedAt: number;
}

export interface ValueScannerStats {
  totalOpportunities: number;
  highConfidenceCount: number;
  bestEvPct: number;
  avgEvTop20: number;
  totalRecommendedStake: number;
  totalExpectedProfit: number;
  pinnacleMarketsCount: number;
  exchangeMarketsCount: number;
  totalMarketsAnalyzed: number;
}

export interface ValueScannerResult {
  rows: ValueBetCandidate[];
  stats: ValueScannerStats;
}

const SOURCE_META = new Map(SOURCE_CATALOG.map((s) => [s.id, s]));

/** Sharp sources not normally bet as soft retail targets (unless user disables excludeSharpAsSoft) */
export const SHARP_SOURCE_IDS = new Set<SourceId>([
  'pinnacle',
  'betfair_exchange',
  'smarkets_exchange',
  'betflag_exchange',
]);

/** Relative weight of sources in Market Consensus ("Wisdom of the Crowd") mode */
function consensusSourceWeight(sourceId: SourceId): number {
  if (sourceId === 'pinnacle') return 4.0;
  if (sourceId === 'bet365_it') return 1.8;
  if (sourceId === 'betfair_sportsbook' || sourceId === 'unibet' || sourceId === 'williamhill_it') {
    return 1.3;
  }
  return 1.0;
}

/**
 * Extracts exchange quotes per market group, falling back to `snapshot.rows` if
 * `group.exchangeQuotes` is absent (e.g. legacy or synthetic test snapshots).
 */
function buildExchangeFallbackMap(rows: OddsmatcherRow[]): Map<string, ExchangeOutcomeQuote[]> {
  const map = new Map<string, Map<string, ExchangeOutcomeQuote>>();
  for (const r of rows) {
    if (!r.layOdds || r.layOdds <= 1.01) continue;
    const gId = `${r.eventKey}|${r.marketType}`;
    let inner = map.get(gId);
    if (!inner) {
      inner = new Map();
      map.set(gId, inner);
    }
    const qKey = `${r.selectionKey}|${r.exchangeId}`;
    const prev = inner.get(qKey);
    if (!prev || r.liquidity > (prev.layLiquidity ?? 0)) {
      inner.set(qKey, {
        selectionKey: r.selectionKey,
        selectionLabel: r.selectionLabel,
        exchangeId: r.exchangeId,
        exchangeName: r.exchangeName,
        layOdds: r.layOdds,
        layLiquidity: r.liquidity,
        commission: r.commission,
        eventUrl: r.exchangeUrl,
        eventId: r.exchangeEventId,
        marketId: r.exchangeMarketId,
        sourceMetadata: r.exchangeMetadata,
        swapped: r.exchangeSwapped,
        cacheAgeSec: r.exchangeCacheAgeSec,
        updatedAt: r.exchangeScrapedAt ?? r.updatedAt,
      });
    }
  }
  const out = new Map<string, ExchangeOutcomeQuote[]>();
  for (const [k, inner] of map) {
    out.set(k, Array.from(inner.values()));
  }
  return out;
}

interface ComputedBenchmark {
  modeUsed: 'pinnacle' | 'exchange' | 'sharp_blend' | 'market_consensus';
  label: string;
  fairProbs: number[];
  sharpMarketOdds?: number[];
  sharpSelectionOdds: number[];
  overroundPct: number;
  exchangeLiquidityByIdx: number[];
  exchangeLayOddsByIdx: Array<number | undefined>;
  exchangeBackOddsByIdx: Array<number | undefined>;
  exchangeSpreadByIdx: Array<number | undefined>;
  hasPinnacle: boolean;
  hasExchange: boolean;
  devigComparison?: Record<DevigMethod, DevigResult>;
}

/**
 * Extracts a complete devigged probability vector from Pinnacle if all outcomes are priced.
 */
function computePinnacleProbs(
  outcomes: { key: string; label: string }[],
  quotesBySelection: Record<string, BackOutcomeQuote[]>,
  devigMethod: DevigMethod
): {
  fairProbs: number[];
  rawOdds: number[];
  overroundPct: number;
} | null {
  const rawOdds: number[] = [];
  for (const oc of outcomes) {
    const q = (quotesBySelection[oc.key] ?? []).find((x) => x.bookmakerId === 'pinnacle');
    if (!q || !Number.isFinite(q.odds) || q.odds <= 1.01) return null;
    rawOdds.push(q.odds);
  }
  const res = devigOdds(rawOdds, devigMethod);
  if (!res.valid || res.booksum < 0.96 || res.booksum > 1.22) return null;
  return {
    fairProbs: res.fairProbs,
    rawOdds,
    overroundPct: res.overroundPct,
  };
}

/**
 * Extracts a complete fair probability vector from Exchange order books (Betfair / Smarkets / Betflag).
 */
function computeExchangeProbs(
  outcomes: { key: string; label: string }[],
  exQuotesBySelection: Record<string, ExchangeOutcomeQuote[]>,
  minLiquidity: number,
  maxSpreadPct: number
): {
  fairProbs: number[];
  refOdds: number[];
  overroundPct: number;
  liquidityByIdx: number[];
  layOddsByIdx: Array<number | undefined>;
  backOddsByIdx: Array<number | undefined>;
  spreadByIdx: Array<number | undefined>;
  bestExchangeLabel: string;
} | null {
  // Prioritize exchanges with deepest liquidity & lowest spread (Betfair -> Smarkets -> Betflag)
  const exchangeOrder: SourceId[] = ['betfair_exchange', 'smarkets_exchange', 'betflag_exchange'];

  for (const exId of exchangeOrder) {
    const midProbs: number[] = [];
    const refOdds: number[] = [];
    const liquidityByIdx: number[] = [];
    const layOddsByIdx: Array<number | undefined> = [];
    const backOddsByIdx: Array<number | undefined> = [];
    const spreadByIdx: Array<number | undefined> = [];
    let valid = true;

    for (const oc of outcomes) {
      const q = (exQuotesBySelection[oc.key] ?? []).find((x) => x.exchangeId === exId);
      if (!q) {
        valid = false;
        break;
      }
      const liq = Math.max(q.layLiquidity ?? 0, q.backLiquidity ?? 0);
      if (liq < minLiquidity) {
        valid = false;
        break;
      }
      const mid = computeExchangeMidpointProb({
        backOdds: q.backOdds,
        layOdds: q.layOdds,
        commission: q.commission,
      });
      if (!mid || mid.spreadPct > maxSpreadPct) {
        valid = false;
        break;
      }
      midProbs.push(mid.prob);
      refOdds.push(q.layOdds ?? q.backOdds ?? mid.fairOdds);
      liquidityByIdx.push(round2(liq));
      layOddsByIdx.push(q.layOdds);
      backOddsByIdx.push(q.backOdds);
      spreadByIdx.push(mid.spreadPct);
    }

    if (!valid) continue;
    const sum = midProbs.reduce((a, b) => a + b, 0);
    if (sum < 0.92 || sum > 1.16) continue;
    const fairProbs = midProbs.map((p) => p / sum);
    const meta = SOURCE_META.get(exId);

    return {
      fairProbs,
      refOdds,
      overroundPct: round2((sum - 1) * 100),
      liquidityByIdx,
      layOddsByIdx,
      backOddsByIdx,
      spreadByIdx,
      bestExchangeLabel: meta?.shortName ?? 'Exchange',
    };
  }

  return null;
}

/**
 * Extracts a Wisdom-of-the-Crowd consensus probability vector across all complete bookmaker markets
 * (weighted toward sharper bookmakers, devigged per bookmaker before averaging).
 */
function computeMarketConsensusProbs(
  outcomes: { key: string; label: string }[],
  quotesBySelection: Record<string, BackOutcomeQuote[]>,
  devigMethod: DevigMethod,
  minBookmakers: number
): {
  fairProbs: number[];
  avgOdds: number[];
  overroundPct: number;
  bookmakersUsed: number;
} | null {
  // Collect all bookmakers that priced every outcome of this market
  const firstQuotes = quotesBySelection[outcomes[0].key] ?? [];
  const candidateBookIds = Array.from(new Set(firstQuotes.map((q) => q.bookmakerId)));

  const weightedProbs = new Array<number>(outcomes.length).fill(0);
  const oddsSum = new Array<number>(outcomes.length).fill(0);
  let totalWeight = 0;
  let overroundSum = 0;
  let bookmakersUsed = 0;

  for (const bkId of candidateBookIds) {
    const bkOdds: number[] = [];
    let complete = true;
    for (const oc of outcomes) {
      const q = (quotesBySelection[oc.key] ?? []).find((x) => x.bookmakerId === bkId);
      if (!q || !Number.isFinite(q.odds) || q.odds <= 1.01) {
        complete = false;
        break;
      }
      bkOdds.push(q.odds);
    }
    if (!complete) continue;
    const dev = devigOdds(bkOdds, devigMethod);
    if (!dev.valid || dev.booksum < 0.98 || dev.booksum > 1.24) continue;

    const w = consensusSourceWeight(bkId);
    for (let i = 0; i < outcomes.length; i++) {
      weightedProbs[i] += dev.fairProbs[i] * w;
      oddsSum[i] += bkOdds[i] * w;
    }
    totalWeight += w;
    overroundSum += dev.overroundPct * w;
    bookmakersUsed += 1;
  }

  if (bookmakersUsed < Math.max(2, minBookmakers) || totalWeight <= 0) return null;

  const rawAvg = weightedProbs.map((v) => v / totalWeight);
  const sum = rawAvg.reduce((a, b) => a + b, 0);
  const fairProbs = rawAvg.map((p) => p / sum);
  const avgOdds = oddsSum.map((v) => round3(v / totalWeight));

  return {
    fairProbs,
    avgOdds,
    overroundPct: round2(overroundSum / totalWeight),
    bookmakersUsed,
  };
}

function resolveBenchmarkForGroup(
  group: BackMarketGroup,
  quotesBySelection: Record<string, BackOutcomeQuote[]>,
  exQuotesBySelection: Record<string, ExchangeOutcomeQuote[]>,
  config: ValueScannerFilterConfig
): ComputedBenchmark | null {
  if (config.benchmarkMode === 'exchange') {
    const ex = computeExchangeProbs(
      group.outcomes,
      exQuotesBySelection,
      config.minExchangeLiquidity,
      config.maxExchangeSpreadPct
    );
    if (!ex) return null;
    const pin = computePinnacleProbs(group.outcomes, quotesBySelection, config.devigMethod);
    return {
      modeUsed: 'exchange',
      label: `${ex.bestExchangeLabel} Order Book`,
      fairProbs: ex.fairProbs,
      sharpMarketOdds: ex.refOdds,
      sharpSelectionOdds: ex.refOdds,
      overroundPct: ex.overroundPct,
      exchangeLiquidityByIdx: ex.liquidityByIdx,
      exchangeLayOddsByIdx: ex.layOddsByIdx,
      exchangeBackOddsByIdx: ex.backOddsByIdx,
      exchangeSpreadByIdx: ex.spreadByIdx,
      hasPinnacle: Boolean(pin),
      hasExchange: true,
    };
  }

  const pin = computePinnacleProbs(group.outcomes, quotesBySelection, config.devigMethod);
  if (config.benchmarkMode === 'pinnacle' && !pin) return null;

  const ex = computeExchangeProbs(
    group.outcomes,
    exQuotesBySelection,
    config.minExchangeLiquidity,
    config.maxExchangeSpreadPct
  );

  // Extract auxiliary exchange info even when Pinnacle/Consensus is chosen
  const emptyExArr = group.outcomes.map(() => undefined);
  const exLiq = ex?.liquidityByIdx ?? group.outcomes.map((oc) => {
    const arr = exQuotesBySelection[oc.key] ?? [];
    return arr.reduce((best, q) => Math.max(best, q.layLiquidity ?? 0, q.backLiquidity ?? 0), 0);
  });
  const exLay = ex?.layOddsByIdx ?? group.outcomes.map((oc) => {
    const arr = exQuotesBySelection[oc.key] ?? [];
    const best = arr.find((q) => q.exchangeId === 'betfair_exchange') ?? arr[0];
    return best?.layOdds;
  });
  const exBack = ex?.backOddsByIdx ?? group.outcomes.map((oc) => {
    const arr = exQuotesBySelection[oc.key] ?? [];
    const best = arr.find((q) => q.exchangeId === 'betfair_exchange') ?? arr[0];
    return best?.backOdds;
  });
  const exSpread = ex?.spreadByIdx ?? emptyExArr;

  if (config.benchmarkMode === 'pinnacle') {
    return {
      modeUsed: 'pinnacle',
      label: 'Pinnacle Sharp',
      fairProbs: pin!.fairProbs,
      sharpMarketOdds: pin!.rawOdds,
      sharpSelectionOdds: pin!.rawOdds,
      overroundPct: pin!.overroundPct,
      exchangeLiquidityByIdx: exLiq,
      exchangeLayOddsByIdx: exLay,
      exchangeBackOddsByIdx: exBack,
      exchangeSpreadByIdx: exSpread,
      hasPinnacle: true,
      hasExchange: Boolean(ex),
    };
  }

  if (config.benchmarkMode === 'market_consensus') {
    const cons = computeMarketConsensusProbs(
      group.outcomes,
      quotesBySelection,
      config.devigMethod,
      config.minBookmakers
    );
    if (!cons) return null;
    return {
      modeUsed: 'market_consensus',
      label: `Consenso (${cons.bookmakersUsed} book)`,
      fairProbs: cons.fairProbs,
      sharpMarketOdds: cons.avgOdds,
      sharpSelectionOdds: cons.avgOdds,
      overroundPct: cons.overroundPct,
      exchangeLiquidityByIdx: exLiq,
      exchangeLayOddsByIdx: exLay,
      exchangeBackOddsByIdx: exBack,
      exchangeSpreadByIdx: exSpread,
      hasPinnacle: Boolean(pin),
      hasExchange: Boolean(ex),
    };
  }

  // Default: 'sharp_blend' -> 60% Pinnacle + 40% Exchange when both available;
  // fallback to Pinnacle alone, Exchange alone, or weighted Consensus (>= minBookmakers)
  if (pin && ex) {
    const blended = pin.fairProbs.map((p, idx) => 0.6 * p + 0.4 * ex.fairProbs[idx]);
    const sum = blended.reduce((a, b) => a + b, 0);
    const fairProbs = blended.map((p) => p / sum);
    return {
      modeUsed: 'sharp_blend',
      label: `Pinnacle + ${ex.bestExchangeLabel}`,
      fairProbs,
      sharpMarketOdds: pin.rawOdds,
      sharpSelectionOdds: pin.rawOdds,
      overroundPct: round2(0.6 * pin.overroundPct + 0.4 * ex.overroundPct),
      exchangeLiquidityByIdx: ex.liquidityByIdx,
      exchangeLayOddsByIdx: ex.layOddsByIdx,
      exchangeBackOddsByIdx: ex.backOddsByIdx,
      exchangeSpreadByIdx: ex.spreadByIdx,
      hasPinnacle: true,
      hasExchange: true,
    };
  }

  if (pin) {
    return {
      modeUsed: 'pinnacle',
      label: 'Pinnacle Sharp',
      fairProbs: pin.fairProbs,
      sharpMarketOdds: pin.rawOdds,
      sharpSelectionOdds: pin.rawOdds,
      overroundPct: pin.overroundPct,
      exchangeLiquidityByIdx: exLiq,
      exchangeLayOddsByIdx: exLay,
      exchangeBackOddsByIdx: exBack,
      exchangeSpreadByIdx: exSpread,
      hasPinnacle: true,
      hasExchange: false,
    };
  }

  if (ex) {
    return {
      modeUsed: 'exchange',
      label: `${ex.bestExchangeLabel} Order Book`,
      fairProbs: ex.fairProbs,
      sharpMarketOdds: ex.refOdds,
      sharpSelectionOdds: ex.refOdds,
      overroundPct: ex.overroundPct,
      exchangeLiquidityByIdx: ex.liquidityByIdx,
      exchangeLayOddsByIdx: ex.layOddsByIdx,
      exchangeBackOddsByIdx: ex.backOddsByIdx,
      exchangeSpreadByIdx: ex.spreadByIdx,
      hasPinnacle: false,
      hasExchange: true,
    };
  }

  const cons = computeMarketConsensusProbs(
    group.outcomes,
    quotesBySelection,
    config.devigMethod,
    config.minBookmakers
  );
  if (!cons) return null;
  return {
    modeUsed: 'market_consensus',
    label: `Consenso (${cons.bookmakersUsed} book)`,
    fairProbs: cons.fairProbs,
    sharpMarketOdds: cons.avgOdds,
    sharpSelectionOdds: cons.avgOdds,
    overroundPct: cons.overroundPct,
    exchangeLiquidityByIdx: exLiq,
    exchangeLayOddsByIdx: exLay,
    exchangeBackOddsByIdx: exBack,
    exchangeSpreadByIdx: exSpread,
    hasPinnacle: false,
    hasExchange: false,
  };
}

function computeConfidenceScore(params: {
  modeUsed: ComputedBenchmark['modeUsed'];
  hasPinnacle: boolean;
  hasExchange: boolean;
  exchangeLiquidity: number;
  bookmakersInMarket: number;
  overroundPct: number;
  evPct: number;
  quoteAgeSec: number;
  isAggregator: boolean;
  suspectStale?: boolean;
  hoursToKickoff: number;
}): { score: number; tier: 'high' | 'medium' | 'caution'; isPossiblePalpError: boolean } {
  let score = 45;

  // 1. Benchmark authority
  if (params.modeUsed === 'sharp_blend' && params.hasPinnacle && params.hasExchange) score += 26;
  else if (params.modeUsed === 'pinnacle') score += 22;
  else if (params.modeUsed === 'exchange') score += 16;
  else score += 8;

  // 2. Market depth
  if (params.bookmakersInMarket >= 8) score += 10;
  else if (params.bookmakersInMarket >= 5) score += 6;
  else if (params.bookmakersInMarket <= 2) score -= 8;

  // 3. Exchange liquidity confirmation
  if (params.exchangeLiquidity >= 500) score += 8;
  else if (params.exchangeLiquidity >= 100) score += 4;
  else if (params.modeUsed === 'exchange' && params.exchangeLiquidity < 30) score -= 10;

  // 4. Tight sharp overround
  if (params.overroundPct <= 3.5) score += 5;
  else if (params.overroundPct > 7.5) score -= 7;

  // 5. Quote freshness & feed type
  if (params.quoteAgeSec <= 45) score += 6;
  else if (params.quoteAgeSec > 180) score -= 12;
  if (params.isAggregator) score -= 5;
  if (params.suspectStale) score -= 18;

  // 6. Timing proximity to kickoff (lines sharpen closer to kickoff)
  if (params.hoursToKickoff > 0 && params.hoursToKickoff <= 12) score += 4;
  else if (params.hoursToKickoff > 72) score -= 5;

  // 7. Palpable error / mislink penalty for huge EV spikes
  const isPossiblePalpError = params.evPct >= 20;
  if (params.evPct >= 25) score -= 28;
  else if (params.evPct >= 18) score -= 14;

  const clamped = Math.max(5, Math.min(99, Math.round(score)));
  const tier: 'high' | 'medium' | 'caution' =
    isPossiblePalpError || clamped < 55 ? 'caution' : clamped >= 75 ? 'high' : 'medium';

  return { score: clamped, tier, isPossiblePalpError };
}

/**
 * Scans all scraped markets to identify live +EV Value Betting opportunities
 * using sharp devigging benchmarks and Fractional Kelly stake sizing.
 */
export function findValueBets(
  snapshot: Pick<ScrapeSnapshot, 'backMarketGroups' | 'rows' | 'dutcherRows'>,
  config: ValueScannerFilterConfig
): ValueScannerResult {
  const groups = extractBackMarketGroupsFromSnapshot(snapshot);
  // Build exchange fallback lazily ONLY if any group lacks native exchangeQuotes
  let exFallbackMap: Map<string, ExchangeOutcomeQuote[]> | null = null;
  const nowMs = config.nowMs ?? Date.now();
  const softSet = config.softBookmakers.length > 0 ? new Set(config.softBookmakers) : null;
  const q = config.search.trim().toLowerCase();

  const candidates: ValueBetCandidate[] = [];
  let pinnacleMarketsCount = 0;
  let exchangeMarketsCount = 0;
  let totalMarketsAnalyzed = 0;

  for (const group of groups) {
    if (config.sport !== 'ALL' && group.sport !== config.sport) continue;
    if (
      config.leagues &&
      config.leagues.length > 0 &&
      !matchesWatchLeagues(config.leagues, group.league, group.sport)
    ) {
      continue;
    }
    if (config.market !== 'ALL' && group.marketType !== config.market) continue;
    if (group.outcomes.length < 2) continue;
    if (!matchesDateRange(group.startTime, config.dateRange, nowMs)) continue;

    // Organize bookmaker quotes per outcome
    const quotesBySelection: Record<string, BackOutcomeQuote[]> = {};
    for (const oc of group.outcomes) quotesBySelection[oc.key] = [];
    const distinctBooks = new Set<SourceId>();

    for (const quote of group.quotes) {
      if (!Number.isFinite(quote.odds) || quote.odds <= 1.01) continue;
      if (quotesBySelection[quote.selectionKey]) {
        quotesBySelection[quote.selectionKey].push(quote);
        distinctBooks.add(quote.bookmakerId);
      }
    }
    for (const oc of group.outcomes) {
      quotesBySelection[oc.key].sort((a, b) => b.odds - a.odds);
    }

    // Organize exchange quotes per outcome (native or lazy fallback from snapshot.rows)
    let rawExQuotes: ExchangeOutcomeQuote[];
    if (group.exchangeQuotes && group.exchangeQuotes.length > 0) {
      rawExQuotes = group.exchangeQuotes;
    } else {
      if (!exFallbackMap) exFallbackMap = buildExchangeFallbackMap(snapshot.rows);
      rawExQuotes = exFallbackMap.get(group.id) ?? [];
    }
    const exQuotesBySelection: Record<string, ExchangeOutcomeQuote[]> = {};
    for (const oc of group.outcomes) exQuotesBySelection[oc.key] = [];
    for (const eq of rawExQuotes) {
      if (exQuotesBySelection[eq.selectionKey]) {
        exQuotesBySelection[eq.selectionKey].push(eq);
      }
    }

    const benchmark = resolveBenchmarkForGroup(group, quotesBySelection, exQuotesBySelection, config);
    if (!benchmark) continue;

    totalMarketsAnalyzed += 1;
    if (benchmark.hasPinnacle) pinnacleMarketsCount += 1;
    if (benchmark.hasExchange) exchangeMarketsCount += 1;

    const bookmakersInMarket = distinctBooks.size;
    if (bookmakersInMarket < Math.max(1, config.minBookmakers) && benchmark.modeUsed === 'market_consensus') {
      continue;
    }

    const kickoffMs = parseTimestampMs(group.startTime);
    const hoursToKickoff = Number.isFinite(kickoffMs) ? (kickoffMs - nowMs) / 3_600_000 : 24;
    // Compute multi-method devig comparison lazily only if at least one candidate passes filters
    let cachedDevigComparison: Record<DevigMethod, DevigResult> | undefined =
      benchmark.devigComparison;

    for (let idx = 0; idx < group.outcomes.length; idx++) {
      const outcome = group.outcomes[idx];
      const trueProb = benchmark.fairProbs[idx];
      if (!Number.isFinite(trueProb) || trueProb <= 0.005 || trueProb >= 0.995) continue;
      const fairOdds = round3(1 / trueProb);
      const sharpRef = benchmark.sharpSelectionOdds[idx] ?? fairOdds;
      const selQuotes = quotesBySelection[outcome.key] ?? [];

      for (const quote of selQuotes) {
        if (config.excludeSharpAsSoft && SHARP_SOURCE_IDS.has(quote.bookmakerId)) continue;
        if (softSet && !softSet.has(quote.bookmakerId)) continue;
        if (quote.odds < config.minOdds || quote.odds > config.maxOdds) continue;

        const evPct = computeEvPct(quote.odds, trueProb);
        if (evPct < config.minEvPct || evPct > config.maxEvPct) continue;

        // Hard sanity guard against obvious team-name mislinking (> 60% fake EV)
        if (evPct > 60) continue;

        if (q) {
          const hay =
            `${group.eventName} ${group.league} ${group.marketLabel} ${outcome.label} ${quote.bookmakerName} ${benchmark.label}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }

        if (!cachedDevigComparison && benchmark.sharpMarketOdds) {
          cachedDevigComparison = devigAllMethods(benchmark.sharpMarketOdds);
        }

        const kelly = calculateKelly({
          softOdds: quote.odds,
          trueProb,
          bankroll: config.bankroll,
          kellyFraction: config.kellyFraction,
          maxStakePct: config.maxStakePct,
          stealthRounding: config.stealthRounding,
        });

        const quoteAgeSec = Math.max(0, Math.floor((nowMs - quote.updatedAt) / 1000));
        const confidence = computeConfidenceScore({
          modeUsed: benchmark.modeUsed,
          hasPinnacle: benchmark.hasPinnacle,
          hasExchange: benchmark.hasExchange,
          exchangeLiquidity: benchmark.exchangeLiquidityByIdx[idx] ?? 0,
          bookmakersInMarket,
          overroundPct: benchmark.overroundPct,
          evPct,
          quoteAgeSec,
          isAggregator: Boolean(quote.isAggregator),
          suspectStale: Boolean(quote.suspectStale),
          hoursToKickoff,
        });

        const bkMeta = SOURCE_META.get(quote.bookmakerId);

        candidates.push({
          id: `vb|${group.id}|${outcome.key}|${quote.bookmakerId}`,
          groupId: group.id,
          eventKey: group.eventKey,
          sport: group.sport,
          league: group.league,
          eventName: group.eventName,
          homeTeam: group.homeTeam,
          awayTeam: group.awayTeam,
          startTime: group.startTime,
          marketType: group.marketType,
          marketLabel: group.marketLabel,
          selectionKey: outcome.key,
          selectionLabel: outcome.label,
          selectionIndex: idx,
          outcomes: group.outcomes,
          bookmakerId: quote.bookmakerId,
          bookmakerName: quote.bookmakerName,
          bookmakerColor: bkMeta?.color ?? '#3b82f6',
          bookmakerUrl: quote.eventUrl ?? bkMeta?.url,
          bookmakerEventId: quote.eventId,
          bookmakerMarketId: quote.marketId,
          bookmakerMetadata: quote.sourceMetadata,
          bookmakerSwapped: quote.swapped,
          bookmakerCacheAgeSec: quote.cacheAgeSec,
          bookmakerIsAggregator: quote.isAggregator,
          softOdds: quote.odds,
          fairOdds,
          trueProbPct: round2(trueProb * 100),
          impliedSoftProbPct: round2((1 / quote.odds) * 100),
          evPct,
          edgeProbPct: kelly.edgeProbabilityPct,
          fullKellyPct: kelly.fullKellyPct,
          appliedStakePct: kelly.cappedPct,
          exactKellyStake: kelly.exactStake,
          recommendedStake: kelly.recommendedStake,
          expectedProfit: kelly.expectedProfit,
          wasCapped: kelly.wasCapped,
          confidenceScore: confidence.score,
          confidenceTier: confidence.tier,
          isPossiblePalpError: confidence.isPossiblePalpError,
          devigMethod: config.devigMethod,
          benchmark: {
            modeUsed: benchmark.modeUsed,
            label: benchmark.label,
            sharpMarketOdds: benchmark.sharpMarketOdds,
            sharpSelectionOdds: sharpRef,
            exchangeLayOdds: benchmark.exchangeLayOddsByIdx[idx],
            exchangeBackOdds: benchmark.exchangeBackOddsByIdx[idx],
            exchangeLiquidity: benchmark.exchangeLiquidityByIdx[idx] ?? 0,
            exchangeSpreadPct: benchmark.exchangeSpreadByIdx[idx],
            overroundPct: benchmark.overroundPct,
            bookmakersInMarket,
            hasPinnacle: benchmark.hasPinnacle,
            hasExchange: benchmark.hasExchange,
            devigComparison: cachedDevigComparison,
          },
          marketQuotesBySelection: quotesBySelection,
          exchangeQuotesBySelection: exQuotesBySelection,
          updatedAt: Math.min(group.updatedAt, quote.updatedAt),
        });
      }
    }
  }

  const sortBy = config.sortBy ?? 'evPct';
  const sortDir = config.sortDir ?? 'desc';
  const mult = sortDir === 'desc' ? -1 : 1;

  candidates.sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'evPct') cmp = a.evPct - b.evPct;
    else if (sortBy === 'expectedProfit') cmp = a.expectedProfit - b.expectedProfit;
    else if (sortBy === 'confidence') cmp = a.confidenceScore - b.confidenceScore;
    else if (sortBy === 'softOdds') cmp = a.softOdds - b.softOdds;
    else if (sortBy === 'kellyStake') cmp = a.recommendedStake - b.recommendedStake;
    else cmp = parseTimestampMs(a.startTime) - parseTimestampMs(b.startTime);
    if (cmp === 0) cmp = a.confidenceScore - b.confidenceScore;
    return cmp * mult;
  });

  let highConfidenceCount = 0;
  let bestEvPct = 0;
  let totalRecommendedStake = 0;
  let totalExpectedProfit = 0;
  let top20EvSum = 0;
  const top20Len = Math.min(20, candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.confidenceTier === 'high') highConfidenceCount++;
    if (i === 0 || c.evPct > bestEvPct) bestEvPct = c.evPct;
    if (i < top20Len) top20EvSum += c.evPct;
    totalRecommendedStake += c.recommendedStake;
    totalExpectedProfit += c.expectedProfit;
  }

  const stats: ValueScannerStats = {
    totalOpportunities: candidates.length,
    highConfidenceCount,
    bestEvPct,
    avgEvTop20: top20Len > 0 ? round2(top20EvSum / top20Len) : 0,
    totalRecommendedStake: round2(totalRecommendedStake),
    totalExpectedProfit: round2(totalExpectedProfit),
    pinnacleMarketsCount,
    exchangeMarketsCount,
    totalMarketsAnalyzed,
  };

  return { rows: candidates, stats };
}
