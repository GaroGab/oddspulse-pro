import {
  SOURCE_CATALOG,
  type BetMode,
  type SourceId,
  type SportKey,
  type TrackedBet,
  type TrackedBetStatus,
  type TrackedEntryKind,
} from './types';

export type ProfitEntryType = 'gain' | 'loss';

export interface ManualEntryDraft {
  date: string;
  type: ProfitEntryType;
  /** Importo assoluto (> 0). */
  amount: number;
  bookmaker?: string;
  note?: string;
}

export interface BetEditDraft {
  date: string;
  type: ProfitEntryType;
  /** Importo assoluto (>= 0). */
  amount: number;
  status: TrackedBetStatus;
  eventName: string;
  bookmaker?: string;
  note?: string;
}

export interface MonthRef {
  year: number;
  month: number; // 0-based (0 = gennaio .. 11 = dicembre)
}

export interface MonthStats {
  /** Numero totale movimenti nel mese (conclusi + in corso). */
  count: number;
  /** Numero movimenti conclusi nel mese. */
  settledCount: number;
  /** Numero operazioni in corso nel mese. */
  pendingCount: number;
  /** Giorni distinti con almeno un movimento concluso nel mese. */
  activeDays: number;
  /** Somma del profitto atteso delle operazioni in corso nel mese. */
  pendingExpected: number;
}

export interface BestMonth {
  key: string;
  year: number;
  month: number; // 0-based
  value: number;
}

export interface CalendarDayCell {
  iso: string;
  day: number;
  inMonth: boolean;
  /** Totale realizzato del giorno (solo movimenti conclusi). */
  total: number;
  /** Totale atteso delle operazioni in corso del giorno. */
  pendingExpected: number;
  /** Conteggio movimenti conclusi nel giorno. */
  settledCount: number;
  /** Conteggio operazioni in corso nel giorno. */
  pendingCount: number;
  /** Conteggio totale movimenti nel giorno (conclusi + in corso). */
  totalCount: number;
  /** Intensità heatmap 0..0.52 proporzionale al massimo assoluto del mese. */
  intensity: number;
}

export interface TrackerAggregates {
  sortedBets: TrackedBet[];
  settledBets: TrackedBet[];
  pendingBets: TrackedBet[];
  byDate: Map<string, TrackedBet[]>;
  dailyTotals: Map<string, number>;
  dailyPendingTotals: Map<string, number>;
  dailySettledCounts: Map<string, number>;
  dailyPendingCounts: Map<string, number>;
  monthlyTotals: Map<string, number>;
  yearlyTotals: Map<string, number>;
  overallTotal: number;
  pendingExpectedTotal: number;
  settledCount: number;
  pendingCount: number;
  totalCount: number;
  firstDate: string | null;
  bestMonth: BestMonth | null;
  bookmakers: string[];
}

export interface MatchedEarningsExportEntry {
  id: string;
  date: string;
  amount: number;
  bookmaker: string | null;
  note: string | null;
  createdAt: string;
  betDetails?: {
    entryKind: TrackedEntryKind;
    eventName: string;
    league: string;
    sport: SportKey;
    marketLabel: string;
    selectionLabel: string;
    type: TrackedBet['type'];
    mode: BetMode;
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
  };
}

export interface MatchedEarningsExportPayload {
  version: 1;
  exportedAt: string;
  source?: string;
  entries: MatchedEarningsExportEntry[];
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ABS_AMOUNT = 1_000_000;
const VALID_SPORTS: SportKey[] = ['football', 'tennis', 'basketball'];
const VALID_MODES: BetMode[] = ['normal', 'snr', 'sr', 'rf', 'rollover'];
const VALID_TYPES: TrackedBet['type'][] = ['single', 'multipla', 'dutcher', 'manual'];
const VALID_STATUSES: TrackedBetStatus[] = [
  'pending',
  'won_bookie',
  'won_exchange',
  'refunded',
  'settled',
];

const pad = (n: number): string => String(n).padStart(2, '0');

/** Arrotonda half-up a due decimali evitando errori di floating point e `-0`. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const rounded = (sign * Math.round(Math.abs(value) * 100 + Number.EPSILON)) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Converte una `Date` locale in stringa ISO `YYYY-MM-DD` (senza fuso orario). */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Interpreta una stringa `YYYY-MM-DD` come mezzanotte locale. */
export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function todayIso(now = new Date()): string {
  return toIsoDate(now);
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false;
  }
  const date = parseIsoDate(value);
  return !Number.isNaN(date.getTime()) && toIsoDate(date) === value;
}

/** Chiave mese `YYYY-MM` (mese 0-based come in `Date`). */
export function monthKey(year: number, month: number): string {
  return `${year}-${pad(month + 1)}`;
}

export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}

export function yearOf(iso: string): number {
  return Number(iso.slice(0, 4));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Sposta un mese di `delta` mesi gestendo il cambio anno. */
export function shiftMonth(year: number, month: number, delta: number): MonthRef {
  const date = new Date(year, month + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

/** Indice del giorno della settimana con lunedì = 0 e domenica = 6. */
export function mondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function isManualEntry(bet: Pick<TrackedBet, 'entryKind' | 'type'>): boolean {
  return bet.entryKind === 'manual' || bet.type === 'manual';
}

export function isPendingBet(bet: Pick<TrackedBet, 'status'>): boolean {
  return bet.status === 'pending';
}

export function getEntryDate(bet: Pick<TrackedBet, 'date' | 'createdAt'>): string {
  if (isValidIsoDate(bet.date)) {
    return bet.date;
  }
  const dt = new Date(bet.createdAt);
  return Number.isNaN(dt.getTime()) ? todayIso() : toIsoDate(dt);
}

export function getEntryEffectiveAmount(
  bet: Pick<TrackedBet, 'status' | 'realizedProfit' | 'expectedProfit'>
): number {
  return round2(bet.status === 'pending' ? bet.expectedProfit : bet.realizedProfit);
}

export function sortTrackedBetsNewestFirst(a: TrackedBet, b: TrackedBet): number {
  const dateCmp = getEntryDate(b).localeCompare(getEntryDate(a));
  if (dateCmp !== 0) return dateCmp;
  return b.createdAt - a.createdAt;
}

export function cleanOptionalText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

export function generateTrackerId(prefix = 'entry'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createManualTrackedBet(
  draft: ManualEntryDraft,
  existingId?: string,
  existingCreatedAt?: number
): TrackedBet {
  const abs = round2(Math.abs(draft.amount));
  const signed = draft.type === 'loss' ? -abs : abs;
  const bookmaker = cleanOptionalText(draft.bookmaker, 60) ?? '';
  const note = cleanOptionalText(draft.note, 120);
  const label = note || bookmaker || (signed < 0 ? 'Perdita' : 'Guadagno');

  return {
    id: existingId ?? generateTrackerId('manual'),
    createdAt: existingCreatedAt ?? Date.now(),
    date: isValidIsoDate(draft.date) ? draft.date : todayIso(),
    entryKind: 'manual',
    type: 'manual',
    mode: 'normal',
    status: 'settled',
    eventName: label,
    league: 'Profit Tracker',
    sport: 'football',
    marketLabel: 'Movimento Manuale',
    selectionLabel: note ?? '',
    bookmakerName: bookmaker,
    exchangeName: '',
    stake: 0,
    backOdds: 0,
    layOdds: 0,
    layStake: 0,
    liability: 0,
    commission: 0,
    expectedProfit: signed,
    rating: 0,
    realizedProfit: signed,
    notes: note,
  };
}

export function applyBetEdit(existing: TrackedBet, draft: BetEditDraft): TrackedBet {
  const abs = round2(Math.abs(draft.amount));
  const signed = abs === 0 ? 0 : draft.type === 'loss' ? -abs : abs;
  const bookmaker = cleanOptionalText(draft.bookmaker, 60) ?? '';
  const note = cleanOptionalText(draft.note, 200);
  const date = isValidIsoDate(draft.date) ? draft.date : getEntryDate(existing);

  if (isManualEntry(existing)) {
    const label = note || bookmaker || (signed < 0 ? 'Perdita' : 'Guadagno');
    return {
      ...existing,
      date,
      entryKind: 'manual',
      type: 'manual',
      status: 'settled',
      eventName: label,
      selectionLabel: note ?? '',
      bookmakerName: bookmaker,
      expectedProfit: signed,
      realizedProfit: signed,
      notes: note,
    };
  }

  const eventName = cleanOptionalText(draft.eventName, 140) || existing.eventName;
  return {
    ...existing,
    date,
    entryKind: 'bet',
    eventName,
    bookmakerName: bookmaker || existing.bookmakerName,
    status: draft.status,
    expectedProfit: draft.status === 'pending' ? signed : existing.expectedProfit,
    realizedProfit: signed,
    notes: note,
  };
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

function finiteNumber(raw: unknown, fallback = 0): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

/**
 * Normalizza un oggetto sconosciuto proveniente da:
 * - `oddspulse-tracker.json` (TrackedBet legacy o nuovo)
 * - `matched_earnings` (`entries.json` o backup esportato)
 * - Export arricchito di OddsPulse Pro (con `betDetails`)
 */
export function normalizeTrackedBet(raw: unknown): TrackedBet | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;

  // Caso 1: formato `matched_earnings` (o export OddsPulse compatibile matched_earnings)
  if (typeof obj['amount'] === 'number' && Number.isFinite(obj['amount']) && isValidIsoDate(obj['date'])) {
    const amount = round2(obj['amount']);
    if (Math.abs(amount) > MAX_ABS_AMOUNT) return null;

    const id =
      typeof obj['id'] === 'string' && obj['id'].trim().length > 0
        ? obj['id'].trim().slice(0, 64)
        : generateTrackerId('imp');
    const createdAt = parseTimestampMs(obj['createdAt']);
    const bookmaker = cleanOptionalText(obj['bookmaker'], 60) ?? '';
    const note = cleanOptionalText(obj['note'], 200);
    const details =
      obj['betDetails'] && typeof obj['betDetails'] === 'object' && !Array.isArray(obj['betDetails'])
        ? (obj['betDetails'] as Record<string, unknown>)
        : null;

    if (details && details['entryKind'] === 'bet') {
      const sport = VALID_SPORTS.includes(details['sport'] as SportKey)
        ? (details['sport'] as SportKey)
        : 'football';
      const mode = VALID_MODES.includes(details['mode'] as BetMode)
        ? (details['mode'] as BetMode)
        : 'normal';
      const type = VALID_TYPES.includes(details['type'] as TrackedBet['type'])
        ? (details['type'] as TrackedBet['type'])
        : 'single';
      const status = VALID_STATUSES.includes(details['status'] as TrackedBetStatus)
        ? (details['status'] as TrackedBetStatus)
        : 'settled';
      const expectedProfit = round2(finiteNumber(details['expectedProfit'], amount));
      const realizedProfit = round2(finiteNumber(details['realizedProfit'], amount));

      return {
        id,
        createdAt,
        date: obj['date'],
        entryKind: 'bet',
        eventName: cleanOptionalText(details['eventName'], 140) || note || bookmaker || 'Operazione',
        league: cleanOptionalText(details['league'], 100) || '',
        sport,
        marketLabel: cleanOptionalText(details['marketLabel'], 100) || '',
        selectionLabel: cleanOptionalText(details['selectionLabel'], 160) || '',
        type,
        mode,
        bookmakerName: bookmaker,
        exchangeName: cleanOptionalText(details['exchangeName'], 80) || '',
        stake: round2(Math.max(0, finiteNumber(details['stake'], 0))),
        backOdds: round2(Math.max(0, finiteNumber(details['backOdds'], 0))),
        layOdds: round2(Math.max(0, finiteNumber(details['layOdds'], 0))),
        layStake: round2(Math.max(0, finiteNumber(details['layStake'], 0))),
        liability: round2(Math.max(0, finiteNumber(details['liability'], 0))),
        commission: Math.max(0, finiteNumber(details['commission'], 0)),
        expectedProfit,
        rating: round2(finiteNumber(details['rating'], 0)),
        status,
        realizedProfit,
        notes: note,
      };
    }

    // Movimento manuale puro `matched_earnings`: amount non può essere zero
    if (amount === 0) return null;

    return {
      id,
      createdAt,
      date: obj['date'],
      entryKind: 'manual',
      type: 'manual',
      mode: 'normal',
      status: 'settled',
      eventName: note || bookmaker || (amount < 0 ? 'Perdita' : 'Guadagno'),
      league: 'Profit Tracker',
      sport: 'football',
      marketLabel: 'Movimento Manuale',
      selectionLabel: note ?? '',
      bookmakerName: bookmaker,
      exchangeName: '',
      stake: 0,
      backOdds: 0,
      layOdds: 0,
      layStake: 0,
      liability: 0,
      commission: 0,
      expectedProfit: amount,
      rating: 0,
      realizedProfit: amount,
      notes: note,
    };
  }

  // Caso 2: formato `TrackedBet` nativo di OddsPulse (nuovo o legacy)
  const hasRealized = typeof obj['realizedProfit'] === 'number' && Number.isFinite(obj['realizedProfit']);
  const hasExpected = typeof obj['expectedProfit'] === 'number' && Number.isFinite(obj['expectedProfit']);
  if (!hasRealized && !hasExpected) {
    return null;
  }

  const createdAt = parseTimestampMs(obj['createdAt']);
  const date = isValidIsoDate(obj['date']) ? obj['date'] : toIsoDate(new Date(createdAt));
  const type = VALID_TYPES.includes(obj['type'] as TrackedBet['type'])
    ? (obj['type'] as TrackedBet['type'])
    : 'single';
  const entryKind: TrackedEntryKind =
    obj['entryKind'] === 'manual' || type === 'manual' ? 'manual' : 'bet';
  const status = VALID_STATUSES.includes(obj['status'] as TrackedBetStatus)
    ? (obj['status'] as TrackedBetStatus)
    : entryKind === 'manual'
    ? 'settled'
    : 'pending';
  const expectedProfit = round2(finiteNumber(obj['expectedProfit'], finiteNumber(obj['realizedProfit'], 0)));
  const realizedProfit = round2(finiteNumber(obj['realizedProfit'], expectedProfit));

  if (Math.abs(realizedProfit) > MAX_ABS_AMOUNT || Math.abs(expectedProfit) > MAX_ABS_AMOUNT) {
    return null;
  }

  const id =
    typeof obj['id'] === 'string' && obj['id'].trim().length > 0
      ? obj['id'].trim().slice(0, 64)
      : generateTrackerId(entryKind === 'manual' ? 'manual' : 'bet');

  const bookmakerName = cleanOptionalText(obj['bookmakerName'], 60) ?? '';
  const notes = cleanOptionalText(obj['notes'], 240);
  const eventName =
    cleanOptionalText(obj['eventName'], 140) ||
    notes ||
    bookmakerName ||
    (realizedProfit < 0 ? 'Perdita' : 'Guadagno');

  return {
    id,
    createdAt,
    date,
    entryKind,
    eventName,
    league: cleanOptionalText(obj['league'], 100) ?? '',
    sport: VALID_SPORTS.includes(obj['sport'] as SportKey) ? (obj['sport'] as SportKey) : 'football',
    marketLabel: cleanOptionalText(obj['marketLabel'], 100) ?? '',
    selectionLabel: cleanOptionalText(obj['selectionLabel'], 180) ?? '',
    type,
    mode: VALID_MODES.includes(obj['mode'] as BetMode) ? (obj['mode'] as BetMode) : 'normal',
    bookmakerName,
    exchangeName: cleanOptionalText(obj['exchangeName'], 80) ?? '',
    stake: round2(Math.max(0, finiteNumber(obj['stake'], 0))),
    backOdds: round2(Math.max(0, finiteNumber(obj['backOdds'], 0))),
    layOdds: round2(Math.max(0, finiteNumber(obj['layOdds'], 0))),
    layStake: round2(Math.max(0, finiteNumber(obj['layStake'], 0))),
    liability: round2(Math.max(0, finiteNumber(obj['liability'], 0))),
    commission: Math.max(0, finiteNumber(obj['commission'], 0)),
    expectedProfit,
    rating: round2(finiteNumber(obj['rating'], 0)),
    status,
    realizedProfit,
    notes,
  };
}

export function normalizeTrackedBetsList(raw: unknown): TrackedBet[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries)) {
    list = (raw as { entries: unknown[] }).entries;
  }
  const seen = new Set<string>();
  const out: TrackedBet[] = [];
  for (const item of list) {
    const normalized = normalizeTrackedBet(item);
    if (normalized && !seen.has(normalized.id)) {
      seen.add(normalized.id);
      out.push(normalized);
    }
  }
  return out.sort(sortTrackedBetsNewestFirst);
}

/**
 * Esporta tutti i movimenti in formato JSON compatibile 100% con `matched_earnings`
 * (`{ version: 1, exportedAt, entries }`) preservando al contempo i `betDetails` di OddsPulse.
 */
export function exportTrackerToJson(bets: readonly TrackedBet[]): string {
  const sorted = [...bets].sort(sortTrackedBetsNewestFirst);
  const entries: MatchedEarningsExportEntry[] = sorted.map((bet) => {
    const manual = isManualEntry(bet);
    const date = getEntryDate(bet);
    const amount = getEntryEffectiveAmount(bet);
    const createdAtIso = new Date(bet.createdAt).toISOString();

    if (manual) {
      return {
        id: bet.id,
        date,
        amount,
        bookmaker: bet.bookmakerName ? bet.bookmakerName : null,
        note: bet.notes ? bet.notes : null,
        createdAt: createdAtIso,
      };
    }

    const combinedNote =
      bet.notes ||
      [bet.eventName, bet.selectionLabel].filter(Boolean).join(' · ').slice(0, 120) ||
      null;

    return {
      id: bet.id,
      date,
      amount,
      bookmaker: bet.bookmakerName ? bet.bookmakerName : null,
      note: combinedNote,
      createdAt: createdAtIso,
      betDetails: {
        entryKind: 'bet',
        eventName: bet.eventName,
        league: bet.league,
        sport: bet.sport,
        marketLabel: bet.marketLabel,
        selectionLabel: bet.selectionLabel,
        type: bet.type,
        mode: bet.mode,
        exchangeName: bet.exchangeName,
        stake: bet.stake,
        backOdds: bet.backOdds,
        layOdds: bet.layOdds,
        layStake: bet.layStake,
        liability: bet.liability,
        commission: bet.commission,
        expectedProfit: bet.expectedProfit,
        rating: bet.rating,
        status: bet.status,
        realizedProfit: bet.realizedProfit,
      },
    };
  });

  const payload: MatchedEarningsExportPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    source: 'oddspulse-pro',
    entries,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseTrackerImportJson(text: string): { entries: TrackedBet[]; invalid: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Il file non contiene JSON valido.');
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : (parsed as { entries?: unknown } | null)?.entries;

  if (!Array.isArray(rawList)) {
    throw new Error('Formato non riconosciuto: manca la lista dei movimenti.');
  }

  const entries: TrackedBet[] = [];
  let invalid = 0;
  for (const item of rawList) {
    const normalized = normalizeTrackedBet(item);
    if (normalized) {
      entries.push(normalized);
    } else {
      invalid++;
    }
  }
  return { entries, invalid };
}

/**
 * Unisce movimenti in ingresso senza mai sovrascrivere o eliminare quelli esistenti (deduplica per `id`).
 */
export function mergeTrackedBets(
  existing: readonly TrackedBet[],
  incoming: readonly TrackedBet[]
): { merged: TrackedBet[]; added: number; skipped: number } {
  const byId = new Map<string, TrackedBet>();
  for (const bet of existing) {
    byId.set(bet.id, bet);
  }

  let added = 0;
  let skipped = 0;
  for (const candidate of incoming) {
    if (byId.has(candidate.id)) {
      skipped++;
    } else {
      byId.set(candidate.id, candidate);
      added++;
    }
  }

  return {
    merged: Array.from(byId.values()).sort(sortTrackedBetsNewestFirst),
    added,
    skipped,
  };
}

function totalsBy(
  bets: readonly TrackedBet[],
  keyOf: (bet: TrackedBet) => string,
  amountOf: (bet: TrackedBet) => number
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const bet of bets) {
    const key = keyOf(bet);
    totals.set(key, (totals.get(key) ?? 0) + amountOf(bet));
  }
  for (const [key, value] of totals) {
    totals.set(key, round2(value));
  }
  return totals;
}

export function computeTrackerAggregates(bets: readonly TrackedBet[]): TrackerAggregates {
  const sortedBets = [...bets].sort(sortTrackedBetsNewestFirst);
  const settledBets: TrackedBet[] = [];
  const pendingBets: TrackedBet[] = [];
  const byDate = new Map<string, TrackedBet[]>();
  const dailySettledCounts = new Map<string, number>();
  const dailyPendingCounts = new Map<string, number>();
  const bookmakerSet = new Set<string>();

  for (const bet of sortedBets) {
    const iso = getEntryDate(bet);
    const list = byDate.get(iso);
    if (list) {
      list.push(bet);
    } else {
      byDate.set(iso, [bet]);
    }

    if (bet.bookmakerName.trim()) {
      bookmakerSet.add(bet.bookmakerName.trim());
    }

    if (isPendingBet(bet)) {
      pendingBets.push(bet);
      dailyPendingCounts.set(iso, (dailyPendingCounts.get(iso) ?? 0) + 1);
    } else {
      settledBets.push(bet);
      dailySettledCounts.set(iso, (dailySettledCounts.get(iso) ?? 0) + 1);
    }
  }

  const dailyTotals = totalsBy(settledBets, getEntryDate, (b) => b.realizedProfit);
  const dailyPendingTotals = totalsBy(pendingBets, getEntryDate, (b) => b.expectedProfit);
  const monthlyTotals = totalsBy(settledBets, (b) => monthKeyOf(getEntryDate(b)), (b) => b.realizedProfit);
  const yearlyTotals = totalsBy(settledBets, (b) => String(yearOf(getEntryDate(b))), (b) => b.realizedProfit);

  const overallTotal = round2(settledBets.reduce((sum, b) => sum + b.realizedProfit, 0));
  const pendingExpectedTotal = round2(pendingBets.reduce((sum, b) => sum + b.expectedProfit, 0));

  const firstDate = sortedBets.length > 0 ? getEntryDate(sortedBets[sortedBets.length - 1]) : null;

  let bestMonth: BestMonth | null = null;
  for (const [key, value] of monthlyTotals) {
    if (value > 0 && (!bestMonth || value > bestMonth.value)) {
      const [y, m] = key.split('-').map(Number);
      bestMonth = { key, year: y, month: m - 1, value };
    }
  }

  const bookmakers = Array.from(bookmakerSet).sort((a, b) => a.localeCompare(b, 'it'));

  return {
    sortedBets,
    settledBets,
    pendingBets,
    byDate,
    dailyTotals,
    dailyPendingTotals,
    dailySettledCounts,
    dailyPendingCounts,
    monthlyTotals,
    yearlyTotals,
    overallTotal,
    pendingExpectedTotal,
    settledCount: settledBets.length,
    pendingCount: pendingBets.length,
    totalCount: sortedBets.length,
    firstDate,
    bestMonth,
    bookmakers,
  };
}

export function getMonthTotal(agg: TrackerAggregates, year: number, month: number): number {
  return agg.monthlyTotals.get(monthKey(year, month)) ?? 0;
}

export function getYearTotal(agg: TrackerAggregates, year: number): number {
  return agg.yearlyTotals.get(String(year)) ?? 0;
}

export function getMonthlySeries(agg: TrackerAggregates, year: number): number[] {
  return Array.from({ length: 12 }, (_, m) => getMonthTotal(agg, year, m));
}

export function getMonthStats(agg: TrackerAggregates, year: number, month: number): MonthStats {
  const key = monthKey(year, month);
  const activeDays = new Set<string>();
  let count = 0;
  let settledCount = 0;
  let pendingCount = 0;
  let pendingExpected = 0;

  for (const bet of agg.sortedBets) {
    const iso = getEntryDate(bet);
    if (monthKeyOf(iso) !== key) continue;
    count++;
    if (isPendingBet(bet)) {
      pendingCount++;
      pendingExpected += bet.expectedProfit;
    } else {
      settledCount++;
      activeDays.add(iso);
    }
  }

  return {
    count,
    settledCount,
    pendingCount,
    activeDays: activeDays.size,
    pendingExpected: round2(pendingExpected),
  };
}

/** 42 celle (6 settimane) a partire dal lunedì della settimana del giorno 1 del mese. */
export function buildCalendarCells(
  agg: TrackerAggregates,
  year: number,
  month: number
): CalendarDayCell[] {
  let maxAbs = 0;
  const dim = daysInMonth(year, month);
  for (let day = 1; day <= dim; day++) {
    const iso = toIsoDate(new Date(year, month, day));
    maxAbs = Math.max(maxAbs, Math.abs(agg.dailyTotals.get(iso) ?? 0));
  }

  const start = 1 - mondayIndex(new Date(year, month, 1));
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(year, month, start + i);
    const iso = toIsoDate(date);
    const total = agg.dailyTotals.get(iso) ?? 0;
    const pendingExpected = agg.dailyPendingTotals.get(iso) ?? 0;
    const settledCount = agg.dailySettledCounts.get(iso) ?? 0;
    const pendingCount = agg.dailyPendingCounts.get(iso) ?? 0;
    const totalCount = settledCount + pendingCount;
    const intensity = maxAbs > 0 && total !== 0 ? 0.12 + 0.36 * (Math.abs(total) / maxAbs) : 0;

    return {
      iso,
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      total,
      pendingExpected,
      settledCount,
      pendingCount,
      totalCount,
      intensity,
    };
  });
}

/** Formatta importi con segno esplicito: `+€12,50`, `-€8,00`, `€0,00` (o senza simbolo `+12,50`). */
export function formatSignedEuro(value: number, withSymbol = true): string {
  const safe = round2(value);
  const absFormatted = Math.abs(safe).toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const body = withSymbol ? `€${absFormatted}` : absFormatted;
  if (safe > 0) return `+${body}`;
  if (safe < 0) return `-${body}`;
  return body;
}

/** Risolve un nome libero bookmaker (es. "Snai", "SNAI.it", "Sisal") nel SourceId catalogo per il logo ufficiale. */
export function resolveBookmakerSourceId(name: string | undefined): SourceId | null {
  if (!name) return null;
  const norm = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!norm) return null;

  for (const src of SOURCE_CATALOG) {
    const idNorm = src.id.toLowerCase().replace(/[^a-z0-9]/g, '');
    const idBase = src.id
      .replace(/_(it|exchange|sportsbook)$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const nameNorm = src.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const shortNorm = src.shortName.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm === idNorm || norm === nameNorm || norm === shortNorm || (idBase.length >= 3 && norm === idBase)) {
      return src.id;
    }
  }
  for (const src of SOURCE_CATALOG) {
    const idBase = src.id
      .replace(/_(it|exchange|sportsbook)$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const nameNorm = src.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (idBase.length >= 3 && (norm.includes(idBase) || (norm.length >= 3 && nameNorm.includes(norm)))) {
      return src.id;
    }
  }
  return null;
}

/** Lista combinata bookmaker usati + bookmaker ufficiali OddsPulse per suggerimenti autocomplete. */
export function getBookmakerSuggestions(usedBookmakers: readonly string[]): string[] {
  const seenLower = new Set<string>();
  const ordered: string[] = [];

  for (const name of usedBookmakers) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenLower.has(key)) {
      seenLower.add(key);
      ordered.push(trimmed);
    }
  }

  for (const src of SOURCE_CATALOG) {
    const key = src.name.toLowerCase();
    if (!seenLower.has(key)) {
      seenLower.add(key);
      ordered.push(src.name);
    }
  }

  return ordered;
}

export function pluralIt(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
