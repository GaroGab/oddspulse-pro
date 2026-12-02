import { matchesDateRange, parseTimestampMs } from './dateRange';
import { isRowSurebet, matchesWatchLeagues } from './ratingWatch';
import type { BetMode, DateRangeValue, MarketType, OddsmatcherRow, SportKey } from './types';

export type ManualMultipleValidationReason =
  | 'ok'
  | 'already_selected'
  | 'max_legs'
  | 'different_bookmaker'
  | 'same_event'
  | 'event_started'
  | 'invalid_odds'
  | 'time_gap'
  | 'no_liquidity';

export interface ManualMultipleValidation {
  eligible: boolean;
  reason: ManualMultipleValidationReason;
  shortLabel: string | null;
  detail: string | null;
  conflictStepIndex?: number; // 1-based chronological step index of conflicting leg
  gapMinutes?: number;
}

export interface ValidateCandidateOptions {
  minGapMinutes?: number;
  maxLegs?: number;
  nowMs?: number;
}

function formatShortGap(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Sorts selected multiple legs in strict chronological order (oldest startTime first).
 */
export function sortMultipleLegs(legs: OddsmatcherRow[]): OddsmatcherRow[] {
  return [...legs].sort(
    (a, b) => parseTimestampMs(a.startTime) - parseTimestampMs(b.startTime)
  );
}

interface PreparedSelectedLegsContext {
  sorted: OddsmatcherRow[];
  idToStep: Map<string, number>;
  eventToStep: Map<string, number>;
  timestamps: number[];
  firstBookmakerId: string | null;
  firstBookmakerName: string;
}

function prepareSelectedLegsContext(selectedLegs: OddsmatcherRow[]): PreparedSelectedLegsContext {
  const sorted = sortMultipleLegs(selectedLegs);
  const idToStep = new Map<string, number>();
  const eventToStep = new Map<string, number>();
  const timestamps = new Array<number>(sorted.length);
  for (let i = 0; i < sorted.length; i++) {
    const leg = sorted[i];
    if (!idToStep.has(leg.id)) idToStep.set(leg.id, i + 1);
    if (!eventToStep.has(leg.eventKey)) eventToStep.set(leg.eventKey, i + 1);
    timestamps[i] = parseTimestampMs(leg.startTime);
  }
  return {
    sorted,
    idToStep,
    eventToStep,
    timestamps,
    firstBookmakerId: sorted[0]?.bookmakerId ?? null,
    firstBookmakerName: sorted[0]?.bookmakerName ?? '',
  };
}

const VALIDATION_OK: ManualMultipleValidation = {
  eligible: true,
  reason: 'ok',
  shortLabel: null,
  detail: null,
};

function validateWithContext(
  candidate: OddsmatcherRow,
  ctx: PreparedSelectedLegsContext,
  minGapMinutes: number,
  maxLegs: number,
  nowMs: number
): ManualMultipleValidation {
  const alreadyStep = ctx.idToStep.get(candidate.id);
  if (alreadyStep !== undefined) {
    return {
      eligible: false,
      reason: 'already_selected',
      shortLabel: `Step ${alreadyStep}`,
      detail: `Questo esito è già inserito nella tua multipla allo Step ${alreadyStep}.`,
      conflictStepIndex: alreadyStep,
    };
  }

  if (ctx.sorted.length >= maxLegs) {
    return {
      eligible: false,
      reason: 'max_legs',
      shortLabel: `Max ${maxLegs} eventi`,
      detail: `Raggiunto il limite massimo di ${maxLegs} eventi in multipla.`,
    };
  }

  const candTs = parseTimestampMs(candidate.startTime);
  if (!Number.isFinite(candTs) || candTs <= nowMs) {
    return {
      eligible: false,
      reason: 'event_started',
      shortLabel: 'Già iniziato',
      detail: "L'evento è già iniziato o l'orario di inizio non è valido per la bancata sequenziale.",
    };
  }

  if (
    candidate.backOdds <= 1.01 ||
    candidate.layOdds <= 1.01 ||
    candidate.layOdds <= candidate.commission
  ) {
    return {
      eligible: false,
      reason: 'invalid_odds',
      shortLabel: 'Quote non valide',
      detail: 'Quota Punta, Quota Banca o commissione non valide per la copertura.',
    };
  }

  if (candidate.liquidity <= 0) {
    return {
      eligible: false,
      reason: 'no_liquidity',
      shortLabel: 'Liquidità €0',
      detail: "Nessuna liquidità disponibile sull'Exchange per bancare questo esito.",
    };
  }

  if (ctx.firstBookmakerId !== null && candidate.bookmakerId !== ctx.firstBookmakerId) {
    return {
      eligible: false,
      reason: 'different_bookmaker',
      shortLabel: 'Book diverso',
      detail: `La multipla richiede lo stesso bookmaker (${ctx.firstBookmakerName}).`,
    };
  }

  const dupStep = ctx.eventToStep.get(candidate.eventKey);
  if (dupStep !== undefined) {
    return {
      eligible: false,
      reason: 'same_event',
      shortLabel: 'Stesso evento',
      detail: `Evento già presente allo Step ${dupStep}: non puoi inserire due esiti dello stesso match.`,
      conflictStepIndex: dupStep,
    };
  }

  if (minGapMinutes > 0 && ctx.sorted.length > 0) {
    const requiredMs = minGapMinutes * 60_000;
    let worstIdx = -1;
    let smallestDiffMs = Infinity;

    for (let i = 0; i < ctx.timestamps.length; i++) {
      const diffMs = Math.abs(candTs - ctx.timestamps[i]);
      if (diffMs < requiredMs && diffMs < smallestDiffMs) {
        smallestDiffMs = diffMs;
        worstIdx = i;
      }
    }

    if (worstIdx !== -1) {
      const gapMin = Math.round(smallestDiffMs / 60_000);
      const reqStr = formatShortGap(minGapMinutes);
      const gapStr = formatShortGap(gapMin);
      return {
        eligible: false,
        reason: 'time_gap',
        shortLabel: gapMin === 0 ? 'Stesso orario' : `Gap < ${reqStr} (${gapStr})`,
        detail: `Distanza ${gapStr} da Step ${worstIdx + 1} (${ctx.sorted[worstIdx].eventName}): servono almeno ${reqStr} tra eventi consecutivi.`,
        conflictStepIndex: worstIdx + 1,
        gapMinutes: gapMin,
      };
    }
  }

  return VALIDATION_OK;
}

/**
 * Validates whether a live event row can be added to a sequential Matched Betting multiple:
 * - Requires startTime at least `minGapMinutes` (default 120 = 2 hours) away from EVERY selected leg
 * - Enforces same bookmaker across all selections
 * - Rejects duplicate matches (same `eventKey`), already started events, invalid odds, or €0 liquidity
 */
export function validateManualMultipleCandidate(
  candidate: OddsmatcherRow,
  selectedLegs: OddsmatcherRow[],
  options: ValidateCandidateOptions = {}
): ManualMultipleValidation {
  const { minGapMinutes = 120, maxLegs = 8, nowMs = Date.now() } = options;
  const ctx = prepareSelectedLegsContext(selectedLegs);
  return validateWithContext(candidate, ctx, minGapMinutes, maxLegs, nowMs);
}

export interface FilterManualMultioddsCatalogInput {
  rows: OddsmatcherRow[];
  selectedLegs: OddsmatcherRow[];
  mode: BetMode;
  search: string;
  sport: SportKey | 'ALL';
  leagues: string[];
  market: MarketType | 'ALL';
  bookmakerIds: string[];
  exchangeIds: string[];
  minLegOdds: number;
  maxLegOdds: number;
  minRating: number;
  minLiquidity: number;
  dateRange: DateRangeValue;
  onlySurebets: boolean;
  noSurebets: boolean;
  onlyEligible: boolean;
  minGapMinutes: number;
  maxLegs?: number;
  nowMs?: number;
}

export interface ManualMultioddsCatalogItem {
  row: OddsmatcherRow;
  validation: ManualMultipleValidation;
}

export interface FilterManualMultioddsCatalogResult {
  items: ManualMultioddsCatalogItem[];
  eligibleCount: number;
  ineligibleCount: number;
}

/**
 * Filters and sorts the Manual Multiodds event catalog.
 * Active filters (including bookmaker, locked slip bookmaker, and exchange) are always
 * enforced regardless of whether `onlyEligible` is enabled or disabled.
 */
export function filterManualMultioddsCatalog(
  input: FilterManualMultioddsCatalogInput
): FilterManualMultioddsCatalogResult {
  const {
    rows,
    selectedLegs,
    mode,
    search,
    sport,
    leagues,
    market,
    bookmakerIds,
    exchangeIds,
    minLegOdds,
    maxLegOdds,
    minRating,
    minLiquidity,
    dateRange,
    onlySurebets,
    noSurebets,
    onlyEligible,
    minGapMinutes,
    maxLegs = 8,
    nowMs = Date.now(),
  } = input;

  const q = search.trim().toLowerCase();
  const selectedCtx = prepareSelectedLegsContext(selectedLegs);
  const lockedBookmakerId = selectedLegs[0]?.bookmakerId ?? null;
  const effectiveBookmakerSet = lockedBookmakerId
    ? new Set<string>([lockedBookmakerId])
    : bookmakerIds.length > 0
      ? new Set<string>(bookmakerIds)
      : null;
  const exchangeSet = exchangeIds.length > 0 ? new Set<string>(exchangeIds) : null;
  const effMinOdds = minLegOdds > 0 ? minLegOdds : 1.01;
  const effMaxOdds = maxLegOdds >= 1.05 ? maxLegOdds : Infinity;

  const items: ManualMultioddsCatalogItem[] = [];
  let eligibleCount = 0;
  let ineligibleCount = 0;

  for (const row of rows) {
    if (sport !== 'ALL' && row.sport !== sport) continue;
    if (leagues.length > 0 && !matchesWatchLeagues(leagues, row.league, row.sport)) continue;
    if (market !== 'ALL' && row.marketType !== market) continue;
    if (exchangeSet && !exchangeSet.has(row.exchangeId)) continue;
    if (effectiveBookmakerSet && !effectiveBookmakerSet.has(row.bookmakerId)) {
      continue;
    }

    if (row.backOdds < effMinOdds || row.backOdds > effMaxOdds) continue;
    if (row.liquidity < minLiquidity) continue;
    if (dateRange.mode !== 'all' && !matchesDateRange(row.startTime, dateRange, nowMs)) {
      continue;
    }

    const rowRating = mode === 'snr' ? row.ratingSnr : row.ratingNormal;
    if (minRating > 0 && rowRating < minRating) continue;

    const surebet = isRowSurebet(row);
    if (onlySurebets && !surebet) continue;
    if (noSurebets && surebet) continue;

    if (q) {
      const hay = `${row.eventName} ${row.league} ${row.selectionLabel} ${row.marketLabel} ${row.bookmakerName} ${row.exchangeName}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const validation = validateWithContext(row, selectedCtx, minGapMinutes, maxLegs, nowMs);

    if (validation.eligible) eligibleCount++;
    else if (validation.reason !== 'already_selected') ineligibleCount++;

    if (onlyEligible && !validation.eligible && validation.reason !== 'already_selected') {
      continue;
    }

    items.push({ row, validation });
  }

  // Pin selected legs in step order at top; keep eligible & ineligible inline by active mode Rating
  items.sort((a, b) => {
    const aSel = a.validation.reason === 'already_selected';
    const bSel = b.validation.reason === 'already_selected';
    if (aSel !== bSel) return aSel ? -1 : 1;
    if (aSel && bSel) {
      return (a.validation.conflictStepIndex ?? 0) - (b.validation.conflictStepIndex ?? 0);
    }
    const ra = mode === 'snr' ? a.row.ratingSnr : a.row.ratingNormal;
    const rb = mode === 'snr' ? b.row.ratingSnr : b.row.ratingNormal;
    return rb - ra;
  });

  return { items, eligibleCount, ineligibleCount };
}
