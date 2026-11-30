import { round2, round3 } from './math';
import { todayIso } from './profitTracker';
import type {
  DevigMethod,
  MarketType,
  SourceId,
  SportKey,
  ValueBetRecord,
  ValueBetStatus,
} from './types';
import {
  calculateSkillSignificanceHeterogeneous,
  computeEvPctFromFairOdds,
  type StatisticalSignificanceResult,
} from './valueBettingMath';

export type ValueBetInput = Omit<ValueBetRecord, 'id' | 'createdAt' | 'expectedProfit' | 'realizedProfit'> & {
  id?: string;
  createdAt?: number;
  expectedProfit?: number;
  realizedProfit?: number;
};

/**
 * Computes realized net profit (€) for a value bet based on its settlement status.
 */
export function computeValueBetRealizedProfit(
  stake: number,
  odds: number,
  status: ValueBetStatus
): number {
  const s = Math.max(0, Number.isFinite(stake) ? stake : 0);
  const o = Math.max(1.001, Number.isFinite(odds) ? odds : 1.001);
  switch (status) {
    case 'won':
      return round2(s * (o - 1));
    case 'lost':
      return round2(-s);
    case 'half_won':
      return round2((s * (o - 1)) / 2);
    case 'half_lost':
      return round2(-s / 2);
    case 'void':
    case 'pending':
    default:
      return 0;
  }
}

export function generateValueBetId(): string {
  return `vb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const VALID_STATUSES = new Set<ValueBetStatus>([
  'pending',
  'won',
  'lost',
  'void',
  'half_won',
  'half_lost',
]);

const VALID_DEVIG = new Set<DevigMethod>([
  'shin',
  'power',
  'odds_ratio',
  'multiplicative',
  'additive',
]);

const VALID_SPORTS = new Set<SportKey>(['football', 'tennis', 'basketball']);
const VALID_MARKETS = new Set<MarketType>(['1X2', 'OVER_UNDER_25', 'BTTS', 'H2H']);

export function normalizeValueBetRecord(raw: unknown): ValueBetRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ValueBetRecord>;
  const eventName = typeof r.eventName === 'string' ? r.eventName.trim() : '';
  if (!eventName) return null;

  const odds = typeof r.odds === 'number' && Number.isFinite(r.odds) && r.odds > 1.001 ? round3(r.odds) : 2;
  const fairOdds =
    typeof r.fairOdds === 'number' && Number.isFinite(r.fairOdds) && r.fairOdds > 1.001
      ? round3(r.fairOdds)
      : odds;
  const stake = typeof r.stake === 'number' && Number.isFinite(r.stake) && r.stake > 0 ? round2(r.stake) : 10;
  const evPct =
    typeof r.evPct === 'number' && Number.isFinite(r.evPct)
      ? round2(r.evPct)
      : computeEvPctFromFairOdds(odds, fairOdds);
  const expectedProfit = round2((stake * evPct) / 100);
  const status: ValueBetStatus = r.status && VALID_STATUSES.has(r.status) ? r.status : 'pending';
  const realizedProfit =
    typeof r.realizedProfit === 'number' && Number.isFinite(r.realizedProfit) && status !== 'pending'
      ? round2(r.realizedProfit)
      : computeValueBetRealizedProfit(stake, odds, status);

  const closingOdds =
    typeof r.closingOdds === 'number' && Number.isFinite(r.closingOdds) && r.closingOdds > 1.001
      ? round3(r.closingOdds)
      : null;
  const closingFairOdds =
    typeof r.closingFairOdds === 'number' &&
    Number.isFinite(r.closingFairOdds) &&
    r.closingFairOdds > 1.001
      ? round3(r.closingFairOdds)
      : closingOdds;
  const clvPct =
    closingFairOdds && closingFairOdds > 1.001
      ? round2((odds / closingFairOdds - 1) * 100)
      : typeof r.clvPct === 'number' && Number.isFinite(r.clvPct)
      ? round2(r.clvPct)
      : null;

  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now();
  const date =
    typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
      ? r.date
      : todayIso(new Date(createdAt));

  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : generateValueBetId(),
    createdAt,
    date,
    eventKey: typeof r.eventKey === 'string' ? r.eventKey : undefined,
    eventName,
    league: typeof r.league === 'string' ? r.league.trim() : '',
    sport: r.sport && VALID_SPORTS.has(r.sport) ? r.sport : 'football',
    startTime: typeof r.startTime === 'string' ? r.startTime : undefined,
    marketType: r.marketType && VALID_MARKETS.has(r.marketType) ? r.marketType : '1X2',
    marketLabel: typeof r.marketLabel === 'string' ? r.marketLabel.trim() : '1X2',
    selectionKey: typeof r.selectionKey === 'string' ? r.selectionKey : undefined,
    selectionLabel: typeof r.selectionLabel === 'string' ? r.selectionLabel.trim() : '',
    bookmakerId: typeof r.bookmakerId === 'string' ? (r.bookmakerId as SourceId) : undefined,
    bookmakerName: typeof r.bookmakerName === 'string' ? r.bookmakerName.trim() : 'Bookmaker',
    odds,
    fairOdds,
    benchmarkSource: typeof r.benchmarkSource === 'string' ? r.benchmarkSource.trim() : 'Sharp',
    devigMethod: r.devigMethod && VALID_DEVIG.has(r.devigMethod) ? r.devigMethod : 'shin',
    evPct,
    stake,
    expectedProfit,
    kellyFractionUsed:
      typeof r.kellyFractionUsed === 'number' && Number.isFinite(r.kellyFractionUsed)
        ? r.kellyFractionUsed
        : undefined,
    closingOdds,
    closingFairOdds,
    clvPct,
    status,
    realizedProfit,
    notes: typeof r.notes === 'string' && r.notes.trim() ? r.notes.trim() : undefined,
  };
}

export function sortValueBetsNewestFirst(a: ValueBetRecord, b: ValueBetRecord): number {
  if (a.date !== b.date) return b.date.localeCompare(a.date);
  return b.createdAt - a.createdAt;
}

export function createValueBetRecord(input: ValueBetInput): ValueBetRecord {
  const normalized = normalizeValueBetRecord({
    ...input,
    id: input.id ?? generateValueBetId(),
    createdAt: input.createdAt ?? Date.now(),
  });
  if (!normalized) {
    throw new Error('Dati Value Bet non validi: evento obbligatorio.');
  }
  return normalized;
}

export function normalizeValueBetsList(raw: unknown): ValueBetRecord[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries)
    ? (raw as { entries: unknown[] }).entries
    : [];
  const seen = new Set<string>();
  const out: ValueBetRecord[] = [];
  for (const item of arr) {
    const norm = normalizeValueBetRecord(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
  }
  return out.sort(sortValueBetsNewestFirst);
}

export function parseValueTrackerImportJson(jsonText: string): {
  entries: ValueBetRecord[];
  invalid: number;
} {
  const parsed: unknown = JSON.parse(jsonText);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { entries?: unknown }).entries)
    ? (parsed as { entries: unknown[] }).entries
    : null;
  if (!rawList) {
    throw new Error('Formato JSON non valido: atteso un array di Value Bets.');
  }
  const entries: ValueBetRecord[] = [];
  let invalid = 0;
  for (const item of rawList) {
    const norm = normalizeValueBetRecord(item);
    if (norm) entries.push(norm);
    else invalid += 1;
  }
  return { entries, invalid };
}

export function mergeValueBets(
  existing: readonly ValueBetRecord[],
  incoming: readonly ValueBetRecord[]
): { merged: ValueBetRecord[]; added: number; skipped: number } {
  const idSet = new Set(existing.map((b) => b.id));
  const merged = [...existing];
  let added = 0;
  let skipped = 0;
  for (const item of incoming) {
    if (idSet.has(item.id)) {
      skipped += 1;
      continue;
    }
    idSet.add(item.id);
    merged.push(item);
    added += 1;
  }
  merged.sort(sortValueBetsNewestFirst);
  return { merged, added, skipped };
}

export function exportValueTrackerToJson(bets: readonly ValueBetRecord[]): string {
  return JSON.stringify(
    {
      schema: 'oddspulse-value-tracker-v1',
      exportedAt: new Date().toISOString(),
      entries: bets,
    },
    null,
    2
  );
}

export function exportValueTrackerToCsv(bets: readonly ValueBetRecord[]): string {
  const headers = [
    'Data',
    'Evento',
    'Campionato',
    'Sport',
    'Mercato',
    'Esito',
    'Bookmaker',
    'Quota',
    'FairOdds',
    'EV%',
    'Stake',
    'ExpectedProfit',
    'ClosingFairOdds',
    'CLV%',
    'Stato',
    'ProfittoReale',
    'Benchmark',
    'Note',
  ];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const b of bets) {
    lines.push(
      [
        b.date,
        b.eventName,
        b.league,
        b.sport,
        b.marketLabel,
        b.selectionLabel,
        b.bookmakerName,
        b.odds,
        b.fairOdds,
        b.evPct,
        b.stake,
        b.expectedProfit,
        b.closingFairOdds ?? '',
        b.clvPct ?? '',
        b.status,
        b.realizedProfit,
        b.benchmarkSource,
        b.notes ?? '',
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\n');
}

export interface ValueTrackerEquityPoint {
  index: number;
  date: string;
  eventName: string;
  realizedCum: number;
  expectedCum: number;
  clvCumAvg: number | null;
}

export interface ValueTrackerBookmakerBreakdown {
  bookmakerName: string;
  bookmakerId?: SourceId;
  totalBets: number;
  settledBets: number;
  pendingBets: number;
  totalStake: number;
  realizedProfit: number;
  expectedProfit: number;
  realizedYieldPct: number;
  avgEvPct: number;
  avgClvPct: number | null;
  clvCount: number;
  winRatePct: number;
}

export interface ValueTrackerAnalytics {
  totalBets: number;
  pendingBetsCount: number;
  settledBetsCount: number;
  wonCount: number;
  lostCount: number;
  voidCount: number;
  totalTurnover: number;
  settledTurnover: number;
  pendingExposure: number;
  realizedProfit: number;
  expectedProfitSettled: number;
  expectedProfitAll: number;
  varianceGap: number;
  realizedYieldPct: number;
  expectedYieldPct: number;
  avgOdds: number;
  avgEvPct: number;
  winRatePct: number;
  clvTrackedCount: number;
  avgClvPct: number | null;
  beatClosingLinePct: number | null;
  currentBankroll: number;
  bankrollGrowthPct: number;
  equityCurve: ValueTrackerEquityPoint[];
  bookmakerBreakdown: ValueTrackerBookmakerBreakdown[];
  significance: StatisticalSignificanceResult;
}

/**
 * Computes full Value Betting analytics: Realized vs Expected EV curves, CLV metrics,
 * exact heterogeneous Buchdahl p-value / Z-score, and per-bookmaker breakdown.
 */
export function computeValueTrackerAnalytics(
  bets: readonly ValueBetRecord[],
  initialBankroll: number
): ValueTrackerAnalytics {
  const safeInitBr = Math.max(1, Number.isFinite(initialBankroll) ? initialBankroll : 1000);
  const chronological = [...bets].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt - b.createdAt;
  });

  const pending = chronological.filter((b) => b.status === 'pending');
  const settled = chronological.filter((b) => b.status !== 'pending');
  const activeSettled = settled.filter((b) => b.status !== 'void');

  let totalTurnover = 0;
  let settledTurnover = 0;
  let pendingExposure = 0;
  let realizedProfit = 0;
  let expectedProfitSettled = 0;
  let expectedProfitAll = 0;
  let oddsWeightedSum = 0;
  let evWeightedSum = 0;
  let wonCount = 0;
  let lostCount = 0;
  let voidCount = 0;

  let clvSum = 0;
  let clvCount = 0;
  let clvBeatCount = 0;

  for (const b of chronological) {
    totalTurnover += b.stake;
    expectedProfitAll += b.expectedProfit;
    oddsWeightedSum += b.odds * b.stake;
    evWeightedSum += b.evPct * b.stake;

    if (b.status === 'pending') {
      pendingExposure += b.stake;
    } else if (b.status === 'void') {
      voidCount += 1;
    } else {
      settledTurnover += b.stake;
      realizedProfit += b.realizedProfit;
      expectedProfitSettled += b.expectedProfit;
      if (b.status === 'won' || b.status === 'half_won') wonCount += 1;
      else if (b.status === 'lost' || b.status === 'half_lost') lostCount += 1;
    }

    if (typeof b.clvPct === 'number' && Number.isFinite(b.clvPct)) {
      clvSum += b.clvPct;
      clvCount += 1;
      if (b.clvPct > 0) clvBeatCount += 1;
    }
  }

  // Equity curve over settled (non-void) bets
  let cumReal = 0;
  let cumExp = 0;
  let cumClvSum = 0;
  let cumClvN = 0;
  const equityCurve: ValueTrackerEquityPoint[] = [
    {
      index: 0,
      date: chronological[0]?.date ?? todayIso(),
      eventName: 'Partenza',
      realizedCum: 0,
      expectedCum: 0,
      clvCumAvg: null,
    },
  ];

  activeSettled.forEach((b, i) => {
    cumReal += b.realizedProfit;
    cumExp += b.expectedProfit;
    if (typeof b.clvPct === 'number' && Number.isFinite(b.clvPct)) {
      cumClvSum += b.clvPct;
      cumClvN += 1;
    }
    equityCurve.push({
      index: i + 1,
      date: b.date,
      eventName: b.eventName,
      realizedCum: round2(cumReal),
      expectedCum: round2(cumExp),
      clvCumAvg: cumClvN > 0 ? round2(cumClvSum / cumClvN) : null,
    });
  });

  // Per-bookmaker breakdown
  const bkMap = new Map<
    string,
    {
      bookmakerName: string;
      bookmakerId?: SourceId;
      totalBets: number;
      settledBets: number;
      pendingBets: number;
      totalStake: number;
      settledStake: number;
      realizedProfit: number;
      expectedProfit: number;
      evSum: number;
      clvSum: number;
      clvCount: number;
      wins: number;
    }
  >();

  for (const b of chronological) {
    const key = b.bookmakerName || 'Altro';
    let agg = bkMap.get(key);
    if (!agg) {
      agg = {
        bookmakerName: key,
        bookmakerId: b.bookmakerId,
        totalBets: 0,
        settledBets: 0,
        pendingBets: 0,
        totalStake: 0,
        settledStake: 0,
        realizedProfit: 0,
        expectedProfit: 0,
        evSum: 0,
        clvSum: 0,
        clvCount: 0,
        wins: 0,
      };
      bkMap.set(key, agg);
    }
    agg.totalBets += 1;
    agg.totalStake += b.stake;
    agg.expectedProfit += b.expectedProfit;
    agg.evSum += b.evPct;
    if (b.status === 'pending') {
      agg.pendingBets += 1;
    } else if (b.status !== 'void') {
      agg.settledBets += 1;
      agg.settledStake += b.stake;
      agg.realizedProfit += b.realizedProfit;
      if (b.status === 'won' || b.status === 'half_won') agg.wins += 1;
    }
    if (typeof b.clvPct === 'number' && Number.isFinite(b.clvPct)) {
      agg.clvSum += b.clvPct;
      agg.clvCount += 1;
    }
  }

  const bookmakerBreakdown: ValueTrackerBookmakerBreakdown[] = Array.from(bkMap.values())
    .map((agg) => ({
      bookmakerName: agg.bookmakerName,
      bookmakerId: agg.bookmakerId,
      totalBets: agg.totalBets,
      settledBets: agg.settledBets,
      pendingBets: agg.pendingBets,
      totalStake: round2(agg.totalStake),
      realizedProfit: round2(agg.realizedProfit),
      expectedProfit: round2(agg.expectedProfit),
      realizedYieldPct:
        agg.settledStake > 0 ? round2((agg.realizedProfit / agg.settledStake) * 100) : 0,
      avgEvPct: agg.totalBets > 0 ? round2(agg.evSum / agg.totalBets) : 0,
      avgClvPct: agg.clvCount > 0 ? round2(agg.clvSum / agg.clvCount) : null,
      clvCount: agg.clvCount,
      winRatePct: agg.settledBets > 0 ? round2((agg.wins / agg.settledBets) * 100) : 0,
    }))
    .sort((a, b) => b.totalBets - a.totalBets || b.realizedProfit - a.realizedProfit);

  const significance = calculateSkillSignificanceHeterogeneous(
    activeSettled.map((b) => ({
      stake: b.stake,
      odds: b.odds,
      fairOdds: b.fairOdds,
      realizedProfit: b.realizedProfit,
    }))
  );

  const currentBankroll = round2(safeInitBr + realizedProfit);
  const bankrollGrowthPct = round2((realizedProfit / safeInitBr) * 100);

  return {
    totalBets: chronological.length,
    pendingBetsCount: pending.length,
    settledBetsCount: activeSettled.length,
    wonCount,
    lostCount,
    voidCount,
    totalTurnover: round2(totalTurnover),
    settledTurnover: round2(settledTurnover),
    pendingExposure: round2(pendingExposure),
    realizedProfit: round2(realizedProfit),
    expectedProfitSettled: round2(expectedProfitSettled),
    expectedProfitAll: round2(expectedProfitAll),
    varianceGap: round2(realizedProfit - expectedProfitSettled),
    realizedYieldPct: settledTurnover > 0 ? round2((realizedProfit / settledTurnover) * 100) : 0,
    expectedYieldPct:
      settledTurnover > 0 ? round2((expectedProfitSettled / settledTurnover) * 100) : 0,
    avgOdds: totalTurnover > 0 ? round2(oddsWeightedSum / totalTurnover) : 0,
    avgEvPct: totalTurnover > 0 ? round2(evWeightedSum / totalTurnover) : 0,
    winRatePct: activeSettled.length > 0 ? round2((wonCount / activeSettled.length) * 100) : 0,
    clvTrackedCount: clvCount,
    avgClvPct: clvCount > 0 ? round2(clvSum / clvCount) : null,
    beatClosingLinePct: clvCount > 0 ? round2((clvBeatCount / clvCount) * 100) : null,
    currentBankroll,
    bankrollGrowthPct,
    equityCurve,
    bookmakerBreakdown,
    significance,
  };
}
