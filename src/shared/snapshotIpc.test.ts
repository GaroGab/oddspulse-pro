import { describe, expect, it } from 'vitest';
import {
  applyDataUpdate,
  applyGroupPatch,
  applyRowPatch,
  applySnapshotMeta,
  extractSnapshotMeta,
  packFullSnapshotWire,
  packOddsmatcherRows,
  unpackFullSnapshotWire,
  unpackOddsmatcherRows,
} from './snapshotIpc';
import type { BackMarketGroup, OddsmatcherRow, ScrapeSnapshot } from './types';

function makeSampleRow(overrides: Partial<OddsmatcherRow> = {}): OddsmatcherRow {
  const base: OddsmatcherRow = {
    id: 'football:inter-milan|1X2|HOME|sisal_it|Sisal.it|betfair_exchange',
    eventKey: 'football:inter-milan',
    sport: 'football',
    league: 'Serie A',
    eventName: 'Inter - Milan',
    homeTeam: 'Inter',
    awayTeam: 'Milan',
    startTime: '2026-12-03T19:45:00.000Z',
    marketType: '1X2',
    marketLabel: 'Esito Finale 1X2',
    selectionKey: 'HOME',
    selectionLabel: 'Inter (1)',
    bookmakerId: 'sisal_it',
    bookmakerName: 'Sisal.it',
    bookmakerColor: '#16a34a',
    bookmakerUrl: 'https://www.sisal.it/scommesse-matchpoint',
    bookmakerEventId: 'ev_123',
    bookmakerMarketId: 'mkt_456',
    bookmakerMetadata: { homeParticipantId: 'p1', awayParticipantId: 'p2' },
    bookmakerSwapped: false,
    bookmakerScrapedAt: 1733150000000,
    bookmakerCacheAgeSec: 12,
    bookmakerIsAggregator: true,
    backOdds: 2.15,
    backDelta: 'up',
    exchangeId: 'betfair_exchange',
    exchangeName: 'Betfair Exchange',
    exchangeColor: '#f59e0b',
    exchangeUrl: 'https://www.betfair.it/exchange/plus/it/calcio/123',
    exchangeEventId: 'bf_999',
    exchangeMarketId: '1.234567',
    exchangeMetadata: { runnerId: '42' },
    exchangeSwapped: true,
    exchangeScrapedAt: 1733150001000,
    exchangeCacheAgeSec: 0,
    layOdds: 2.18,
    layDelta: 'down',
    liquidity: 458.5,
    commission: 0.045,
    ratingNormal: 98.42,
    ratingSnr: 52.87,
    rawRating: 98.62,
    isSurebet: false,
    updatedAt: 1733150002000,
    ...overrides,
  };
  return base;
}

function makeSampleSnapshot(rows: OddsmatcherRow[] = [makeSampleRow()]): ScrapeSnapshot {
  const group: BackMarketGroup = {
    id: 'football:inter-milan|1X2',
    eventKey: 'football:inter-milan',
    sport: 'football',
    league: 'Serie A',
    eventName: 'Inter - Milan',
    homeTeam: 'Inter',
    awayTeam: 'Milan',
    startTime: '2026-12-03T19:45:00.000Z',
    marketType: '1X2',
    marketLabel: 'Esito Finale 1X2',
    outcomes: [
      { key: 'HOME', label: 'Inter (1)' },
      { key: 'DRAW', label: 'Pareggio (X)' },
      { key: 'AWAY', label: 'Milan (2)' },
    ],
    quotes: [
      {
        selectionKey: 'HOME',
        selectionLabel: 'Inter (1)',
        bookmakerId: 'sisal_it',
        bookmakerName: 'Sisal.it',
        odds: 2.15,
        updatedAt: 1733150000000,
      },
    ],
    updatedAt: 1733150000000,
  };

  return {
    rows,
    dutcherRows: [],
    backMarketGroups: [group],
    sources: [
      {
        id: 'sisal_it',
        name: 'Sisal.it',
        shortName: 'Sisal',
        kind: 'bookmaker',
        color: '#16a34a',
        enabled: true,
        state: 'ok',
        eventsCount: 10,
        marketsCount: 30,
        latencyMs: 240,
        lastScrapedAt: 1733150000000,
        lastError: null,
        successCount: 1,
        errorCount: 0,
      },
    ],
    logs: [
      {
        id: 'log-1',
        timestamp: 1733150000000,
        level: 'info',
        source: 'Engine',
        message: 'Ciclo completato',
      },
    ],
    connection: {
      health: 'online',
      isSystemOnline: true,
      failedSourcesCount: 0,
      activeSourcesCount: 1,
      enabledSourcesCount: 1,
      exchangesOnlineCount: 1,
      bookmakersOnlineCount: 1,
      lastErrorSummary: null,
    },
    stats: {
      totalRawMarkets: 30,
      linkedEventsCount: 10,
      totalMatchesCount: rows.length,
      surebetsCount: rows.filter((r) => r.isSurebet).length,
      lastCycleDurationMs: 1200,
      lastCompletedAt: 1733150002000,
      isRunning: false,
      autoScrapeEnabled: true,
      nextAutoRefreshAt: 1733150062000,
    },
  };
}

describe('snapshotIpc lossless pack/unpack & meta separation', () => {
  it('round-trips OddsmatcherRow[] bit-for-bit across all optional fields, deltas, flags and custom IDs', () => {
    const sharedMeta = { homeParticipantId: 'h1', awayParticipantId: 'a1' };
    const minimalRow: OddsmatcherRow = {
      id: 'tennis:sinner-alcaraz|H2H|HOME|pinnacle|Pinnacle|smarkets_exchange',
      eventKey: 'tennis:sinner-alcaraz',
      sport: 'tennis',
      league: 'ATP Finals',
      eventName: 'Sinner - Alcaraz',
      homeTeam: 'Sinner',
      awayTeam: 'Alcaraz',
      startTime: '2026-12-04T15:00:00.000Z',
      marketType: 'H2H',
      marketLabel: 'Testa a Testa',
      selectionKey: 'HOME',
      selectionLabel: 'Sinner (1)',
      bookmakerId: 'pinnacle',
      bookmakerName: 'Pinnacle',
      bookmakerColor: '#ef4444',
      backOdds: 1.85,
      backDelta: 'same',
      exchangeId: 'smarkets_exchange',
      exchangeName: 'Smarkets',
      exchangeColor: '#10b981',
      layOdds: 1.82,
      layDelta: 'same',
      liquidity: 1200,
      commission: 0.02,
      ratingNormal: 101.1,
      ratingSnr: 46.5,
      rawRating: 101.65,
      isSurebet: true,
      updatedAt: 1733150005000,
    };

    const fullRow = makeSampleRow({
      bookmakerMetadata: sharedMeta,
      bookmakerSwapped: true,
      exchangeSwapped: false,
      bookmakerIsAggregator: false,
      backDelta: 'up',
      layDelta: 'down',
    });

    const customIdRow = makeSampleRow({
      id: 'custom-synthetic-row-id-42',
      bookmakerMetadata: sharedMeta,
      bookmakerCacheAgeSec: 0,
      bookmakerSuspectStale: true,
      bookmakerConsensusOdds: 1.86,
      exchangeCacheAgeSec: 45,
      backDelta: 'down',
      layDelta: 'up',
    });

    const original = [minimalRow, fullRow, customIdRow];
    const packed = packOddsmatcherRows(original);
    // Simulate Electron IPC structured clone boundary
    const clonedWire = structuredClone(packed);
    const unpacked = unpackOddsmatcherRows(clonedWire);

    expect(unpacked).toEqual(original);
    // Verify shared metadata object interning preserved cleanly
    expect(unpacked[1].bookmakerMetadata).toEqual(sharedMeta);
    expect(unpacked[2].bookmakerMetadata).toEqual(sharedMeta);
    // Verify undefined optional keys are NOT materialized as defined properties
    expect('bookmakerUrl' in unpacked[0]).toBe(false);
    expect('bookmakerSwapped' in unpacked[0]).toBe(false);
    expect('bookmakerScrapedAt' in unpacked[0]).toBe(false);
    expect('exchangeMetadata' in unpacked[0]).toBe(false);
  });

  it('handles empty row arrays cleanly', () => {
    const packed = packOddsmatcherRows([]);
    expect(unpackOddsmatcherRows(structuredClone(packed))).toEqual([]);
  });

  it('round-trips full snapshot wire losslessly', () => {
    const snap = makeSampleSnapshot([
      makeSampleRow(),
      makeSampleRow({
        id: 'football:inter-milan|1X2|AWAY|snai_it|SNAI.it|betfair_exchange',
        selectionKey: 'AWAY',
        selectionLabel: 'Milan (2)',
        bookmakerId: 'snai_it',
        bookmakerName: 'SNAI.it',
        backOdds: 3.4,
        layOdds: 3.45,
        isSurebet: false,
      }),
    ]);

    const wire = structuredClone(packFullSnapshotWire(snap));
    const restored = unpackFullSnapshotWire(wire);
    expect(restored).toEqual(snap);
  });

  it('applySnapshotMeta updates telemetry while keeping exact array references for rows/dutcherRows/backMarketGroups', () => {
    const prev = makeSampleSnapshot();
    const meta = extractSnapshotMeta({
      ...prev,
      stats: { ...prev.stats, isRunning: true, lastCycleDurationMs: 450 },
    });

    const next = applySnapshotMeta(prev, meta);
    expect(next.stats.isRunning).toBe(true);
    expect(next.stats.lastCycleDurationMs).toBe(450);
    expect(next.rows).toBe(prev.rows);
    expect(next.dutcherRows).toBe(prev.dutcherRows);
    expect(next.backMarketGroups).toBe(prev.backMarketGroups);
  });

  it('applyDataUpdate supports rows-only updates without dropping dutcherRows or backMarketGroups', () => {
    const prev = makeSampleSnapshot();
    const updatedRow = makeSampleRow({ backOdds: 2.25 });
    const next = applyDataUpdate(prev, {
      meta: extractSnapshotMeta(prev),
      rows: [updatedRow],
    });
    expect(next.rows).toEqual([updatedRow]);
    expect(next.dutcherRows).toBe(prev.dutcherRows);
    expect(next.backMarketGroups).toBe(prev.backMarketGroups);
  });

  it('applyRowPatch upserts and removes single rows without cloning backMarketGroups', () => {
    const prev = makeSampleSnapshot();
    const patchedRow = makeSampleRow({ backOdds: 2.3, layOdds: 2.32 });

    const upserted = applyRowPatch(prev, {
      action: 'upsert',
      rowId: patchedRow.id,
      row: patchedRow,
      stats: { ...prev.stats, lastCompletedAt: 1733150099000 },
    });
    expect(upserted.rows).toHaveLength(1);
    expect(upserted.rows[0].backOdds).toBe(2.3);
    expect(upserted.backMarketGroups).toBe(prev.backMarketGroups);

    const removed = applyRowPatch(upserted, {
      action: 'remove',
      rowId: patchedRow.id,
      stats: { ...upserted.stats, totalMatchesCount: 0 },
    });
    expect(removed.rows).toHaveLength(0);
    expect(removed.backMarketGroups).toBe(prev.backMarketGroups);
  });

  it('applyGroupPatch updates a single BackMarketGroup while preserving rows reference', () => {
    const prev = makeSampleSnapshot();
    const patchedGroup: BackMarketGroup = {
      ...prev.backMarketGroups![0],
      quotes: [
        {
          ...prev.backMarketGroups![0].quotes[0],
          odds: 2.28,
        },
      ],
    };

    const next = applyGroupPatch(prev, {
      groupId: patchedGroup.id,
      group: patchedGroup,
    });
    expect(next.backMarketGroups![0].quotes[0].odds).toBe(2.28);
    expect(next.rows).toBe(prev.rows);
    expect(next.dutcherRows).toBe(prev.dutcherRows);
  });
});
