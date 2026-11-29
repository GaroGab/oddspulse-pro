import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyBetEdit,
  buildCalendarCells,
  computeTrackerAggregates,
  createManualTrackedBet,
  daysInMonth,
  exportTrackerToJson,
  formatSignedEuro,
  getEntryDate,
  getMonthlySeries,
  getMonthStats,
  getMonthTotal,
  getYearTotal,
  isManualEntry,
  isValidIsoDate,
  mergeTrackedBets,
  mondayIndex,
  normalizeTrackedBet,
  parseIsoDate,
  parseTrackerImportJson,
  resolveBookmakerSourceId,
  round2,
  shiftMonth,
  toIsoDate,
} from './profitTracker';
import type { TrackedBet } from './types';
import {
  importTrackerJsonIntoList,
  loadTrackedBetsSafe,
  saveTrackedBetsAtomic,
} from '../../electron/trackerStore';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oddspulse-tracker-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('profitTracker date & number utilities', () => {
  it('validates and parses ISO calendar dates without timezone drift', () => {
    expect(isValidIsoDate('2026-11-15')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('not-a-date')).toBe(false);

    const parsed = parseIsoDate('2026-11-29');
    expect(toIsoDate(parsed)).toBe('2026-11-29');
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(mondayIndex(new Date(2024, 0, 1))).toBe(0); // lunedì
    expect(mondayIndex(new Date(2024, 0, 7))).toBe(6); // domenica
  });

  it('shifts months across year boundaries and rounds half-up without -0', () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(Object.is(round2(-0.0001), -0)).toBe(false);
    expect(formatSignedEuro(16)).toBe('+€16,00');
    expect(formatSignedEuro(-13.5)).toBe('-€13,50');
    expect(formatSignedEuro(0)).toBe('€0,00');
    expect(formatSignedEuro(15.1, false)).toBe('+15,10');
  });

  it('maps freeform bookmaker names to known SourceId icons', () => {
    expect(resolveBookmakerSourceId('Snai')).toBe('snai_it');
    expect(resolveBookmakerSourceId('SNAI.it')).toBe('snai_it');
    expect(resolveBookmakerSourceId('Betfair Exchange IT')).toBe('betfair_exchange');
    expect(resolveBookmakerSourceId('Baccarat')).toBeNull();
  });
});

describe('profitTracker normalization, aggregates & matched_earnings interop', () => {
  const sampleMatchedEarningsJson = JSON.stringify({
    version: 1,
    exportedAt: '2026-11-15T19:36:37.883Z',
    entries: [
      {
        id: 'me-1',
        date: '2026-09-24',
        amount: -13.0,
        bookmaker: null,
        note: 'Puntata a vuoto',
        createdAt: '2026-09-24T16:37:33.656Z',
      },
      {
        id: 'me-2',
        date: '2026-09-26',
        amount: 16.0,
        bookmaker: 'Snai',
        note: 'Bonus Sport',
        createdAt: '2026-09-26T16:11:51.879Z',
      },
      {
        id: 'me-3',
        date: '2026-11-15',
        amount: 30.0,
        bookmaker: 'Snai',
        note: 'Bonus Sport',
        createdAt: '2026-11-15T19:36:06.635Z',
      },
      // Voce invalida (importo zero) -> deve essere scartata
      {
        id: 'me-bad',
        date: '2026-11-15',
        amount: 0,
        bookmaker: 'Snai',
        note: 'Invalida',
        createdAt: '2026-11-15T19:36:06.635Z',
      },
    ],
  });

  const sampleLegacyOddsPulseBet: TrackedBet = {
    id: 'bet_legacy_1',
    createdAt: new Date(2026, 10, 24, 11, 27, 0).getTime(),
    eventName: 'Lecco - Lumezzane',
    league: 'Italia - Serie C',
    sport: 'football',
    marketLabel: 'Esito Finale 1X2',
    selectionLabel: 'Lumezzane (2)',
    type: 'single',
    mode: 'normal',
    bookmakerName: 'SNAI.it',
    exchangeName: 'Betfair Exchange IT',
    stake: 50,
    backOdds: 4.4,
    layOdds: 4.4,
    layStake: 50.52,
    liability: 171.76,
    commission: 0.045,
    expectedProfit: -1.76,
    rating: 96.49,
    status: 'won_exchange',
    realizedProfit: -1.76,
  };

  it('imports matched_earnings JSON, merges with legacy OddsPulse bets and preserves both', () => {
    const normalizedLegacy = normalizeTrackedBet(sampleLegacyOddsPulseBet)!;
    expect(normalizedLegacy).not.toBeNull();
    expect(isManualEntry(normalizedLegacy)).toBe(false);
    expect(getEntryDate(normalizedLegacy)).toBe('2026-11-24');

    const { entries, invalid } = parseTrackerImportJson(sampleMatchedEarningsJson);
    expect(entries).toHaveLength(3);
    expect(invalid).toBe(1);
    expect(entries.every((e) => isManualEntry(e))).toBe(true);

    const firstMerge = mergeTrackedBets([normalizedLegacy], entries);
    expect(firstMerge.added).toBe(3);
    expect(firstMerge.skipped).toBe(0);
    expect(firstMerge.merged).toHaveLength(4);

    // Re-importazione duplicata -> 0 aggiunti, 3 saltati
    const secondMerge = mergeTrackedBets(firstMerge.merged, entries);
    expect(secondMerge.added).toBe(0);
    expect(secondMerge.skipped).toBe(3);
  });

  it('computes monthly, yearly, overall totals, calendar heatmap and pending separation', () => {
    const manualSeptLoss = createManualTrackedBet(
      { date: '2026-09-24', type: 'loss', amount: 13, note: 'Puntata a vuoto' },
      'm1',
      1790000000000
    );
    const manualSeptGain = createManualTrackedBet(
      { date: '2026-09-26', type: 'gain', amount: 16, bookmaker: 'Snai', note: 'Bonus Sport' },
      'm2',
      1790200000000
    );
    const manualNovGain = createManualTrackedBet(
      { date: '2026-11-15', type: 'gain', amount: 30, bookmaker: 'Snai' },
      'm3',
      1794700000000
    );
    const pendingBet: TrackedBet = {
      ...sampleLegacyOddsPulseBet,
      id: 'bet_pending_1',
      date: '2026-11-24',
      entryKind: 'bet',
      status: 'pending',
      expectedProfit: 22.5,
      realizedProfit: 22.5,
    };
    const settledBet: TrackedBet = {
      ...sampleLegacyOddsPulseBet,
      date: '2026-11-24',
      entryKind: 'bet',
    };

    const agg = computeTrackerAggregates([
      manualSeptLoss,
      manualSeptGain,
      manualNovGain,
      settledBet,
      pendingBet,
    ]);

    // Realizzato esclude pendingBet (+22.50)
    expect(agg.overallTotal).toBe(31.24); // -13 + 16 + 30 - 1.76
    expect(agg.pendingExpectedTotal).toBe(22.5);
    expect(agg.settledCount).toBe(4);
    expect(agg.pendingCount).toBe(1);
    expect(agg.firstDate).toBe('2026-09-24');

    expect(getMonthTotal(agg, 2026, 8)).toBe(3); // settembre = 0-based 8
    expect(getMonthTotal(agg, 2026, 10)).toBe(28.24); // novembre = 0-based 10: 30 - 1.76
    expect(getYearTotal(agg, 2026)).toBe(31.24);
    expect(agg.bestMonth).toEqual({ key: '2026-11', year: 2026, month: 10, value: 28.24 });

    const novStats = getMonthStats(agg, 2026, 10);
    expect(novStats.settledCount).toBe(2);
    expect(novStats.pendingCount).toBe(1);
    expect(novStats.activeDays).toBe(2);
    expect(novStats.pendingExpected).toBe(22.5);

    const series = getMonthlySeries(agg, 2026);
    expect(series).toHaveLength(12);
    expect(series[8]).toBe(3);
    expect(series[10]).toBe(28.24);

    // Calendario 42 celle
    const cells = buildCalendarCells(agg, 2026, 10);
    expect(cells).toHaveLength(42);
    const nov15 = cells.find((c) => c.iso === '2026-11-15')!;
    const nov24 = cells.find((c) => c.iso === '2026-11-24')!;
    expect(nov15.total).toBe(30);
    expect(nov15.intensity).toBeCloseTo(0.48, 2); // massimo del mese: 0.12 + 0.36 * 1
    expect(nov24.total).toBe(-1.76);
    expect(nov24.pendingCount).toBe(1);
    expect(nov24.totalCount).toBe(2);
  });

  it('round-trips JSON export/import preserving both manual entries and full bet details', () => {
    const manual = createManualTrackedBet(
      { date: '2026-11-15', type: 'gain', amount: 25.5, bookmaker: 'Sisal', note: 'Promo' },
      'm-roundtrip',
      1794700000000
    );
    const bet: TrackedBet = {
      ...sampleLegacyOddsPulseBet,
      date: '2026-11-24',
      entryKind: 'bet',
      notes: 'Qualificante benvenuto',
    };

    const json = exportTrackerToJson([manual, bet]);
    const parsed = JSON.parse(json) as { version: number; entries: Array<Record<string, unknown>> };
    expect(parsed.version).toBe(1);
    expect(parsed.entries).toHaveLength(2);
    // Verifica compatibilità con schema matched_earnings
    for (const item of parsed.entries) {
      expect(typeof item.id).toBe('string');
      expect(typeof item.date).toBe('string');
      expect(typeof item.amount).toBe('number');
      expect(typeof item.createdAt).toBe('string');
    }

    const reimported = parseTrackerImportJson(json);
    expect(reimported.invalid).toBe(0);
    expect(reimported.entries).toHaveLength(2);
    const reBet = reimported.entries.find((e) => e.id === bet.id)!;
    expect(isManualEntry(reBet)).toBe(false);
    expect(reBet.eventName).toBe('Lecco - Lumezzane');
    expect(reBet.stake).toBe(50);
    expect(reBet.backOdds).toBe(4.4);
    expect(reBet.exchangeName).toBe('Betfair Exchange IT');
  });

  it('applies edits to both manual entries and event bets cleanly', () => {
    const manual = createManualTrackedBet({
      date: '2026-11-15',
      type: 'gain',
      amount: 10,
      bookmaker: 'Snai',
    });
    const updatedManual = applyBetEdit(manual, {
      date: '2026-11-16',
      type: 'loss',
      amount: 12.5,
      status: 'settled',
      eventName: '',
      bookmaker: 'Eurobet',
      note: 'Correzione',
    });
    expect(updatedManual.date).toBe('2026-11-16');
    expect(updatedManual.realizedProfit).toBe(-12.5);
    expect(updatedManual.bookmakerName).toBe('Eurobet');
    expect(updatedManual.notes).toBe('Correzione');

    const bet: TrackedBet = {
      ...sampleLegacyOddsPulseBet,
      date: '2026-11-24',
      entryKind: 'bet',
      status: 'pending',
    };
    const closedBet = applyBetEdit(bet, {
      date: '2026-11-25',
      type: 'gain',
      amount: 18.4,
      status: 'won_bookie',
      eventName: 'Lecco - Lumezzane (Aggiornato)',
      bookmaker: 'SNAI.it',
      note: 'Chiusa con extra',
    });
    expect(closedBet.status).toBe('won_bookie');
    expect(closedBet.realizedProfit).toBe(18.4);
    expect(closedBet.date).toBe('2026-11-25');
    expect(closedBet.eventName).toBe('Lecco - Lumezzane (Aggiornato)');
  });
});

describe('trackerStore atomic persistence & backup recovery', () => {
  it('saves atomically, creates .bak and daily backup, and recovers from .bak on corruption', () => {
    const dir = makeTempDir();
    const file = path.join(dir, 'oddspulse-tracker.json');

    const first = createManualTrackedBet({
      date: '2026-11-10',
      type: 'gain',
      amount: 20,
      bookmaker: 'Snai',
      note: 'Prima voce',
    });
    saveTrackedBetsAtomic(file, [first]);
    expect(fs.existsSync(file)).toBe(true);
    expect(loadTrackedBetsSafe(file)).toHaveLength(1);

    const second = createManualTrackedBet({
      date: '2026-11-11',
      type: 'loss',
      amount: 5,
      note: 'Seconda voce',
    });
    saveTrackedBetsAtomic(file, [first, second]);

    expect(fs.existsSync(`${file}.bak`)).toBe(true);
    const backupDir = path.join(dir, 'tracker-backups');
    expect(fs.existsSync(backupDir)).toBe(true);
    expect(fs.readdirSync(backupDir).length).toBeGreaterThanOrEqual(1);

    const imported = importTrackerJsonIntoList(
      [first, second],
      JSON.stringify({
        version: 1,
        entries: [
          {
            id: 'ext-1',
            date: '2026-11-12',
            amount: 14.5,
            bookmaker: 'Sisal',
            note: 'Importata',
            createdAt: '2026-11-12T10:00:00.000Z',
          },
        ],
      })
    );
    expect(imported.added).toBe(1);
    expect(imported.bets).toHaveLength(3);

    // Corrompiamo il file principale e verifichiamo il recovery automatico da .bak
    fs.writeFileSync(file, '{ corrotto !!!', 'utf-8');
    const recovered = loadTrackedBetsSafe(file);
    expect(recovered.length).toBe(1);
    expect(recovered[0].id).toBe(first.id);
  });
});
