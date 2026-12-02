import { describe, expect, it } from 'vitest';
import { getEnabledBookmakerOptions } from './sourceOptions';
import { SOURCE_CATALOG, type SourceId, type SourceStatus } from './types';

function makeSources(enabledIds: SourceId[]): SourceStatus[] {
  const set = new Set<SourceId>(enabledIds);
  return SOURCE_CATALOG.map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    shortName: cfg.shortName,
    kind: cfg.kind,
    region: cfg.region,
    color: cfg.color,
    enabled: set.has(cfg.id),
    state: set.has(cfg.id) ? 'ok' : 'disabled',
    eventsCount: set.has(cfg.id) ? 10 : 0,
    marketsCount: set.has(cfg.id) ? 20 : 0,
    latencyMs: 120,
    lastScrapedAt: set.has(cfg.id) ? Date.now() : null,
    lastError: null,
    successCount: set.has(cfg.id) ? 1 : 0,
    errorCount: 0,
  }));
}

describe('getEnabledBookmakerOptions', () => {
  it('returns 1 bookmaker when only 1 bookmaker and multiple exchanges are enabled', () => {
    const enabledIds: SourceId[] = ['betfair_exchange', 'smarkets_exchange', 'sisal_it'];
    const snapshot = {
      sources: makeSources(enabledIds),
      rows: [],
      backMarketGroups: [],
      dutcherRows: [],
    };
    const enabled = getEnabledBookmakerOptions(snapshot);
    expect(enabled).toHaveLength(1);
    expect(enabled[0].id).toBe('sisal_it');
  });

  it('returns 0 bookmakers when only exchanges are enabled', () => {
    const snapshot = {
      sources: makeSources(['betfair_exchange']),
      rows: [],
      backMarketGroups: [],
      dutcherRows: [],
    };
    const enabled = getEnabledBookmakerOptions(snapshot);
    expect(enabled).toHaveLength(0);
  });

  it('respects settings enabledSources overrides immediately before next scrape', () => {
    const snapshot = {
      sources: makeSources(['sisal_it', 'snai_it', 'betfair_exchange']),
      rows: [],
      backMarketGroups: [],
      dutcherRows: [],
    };
    const enabled = getEnabledBookmakerOptions(snapshot, {
      snai_it: false,
    });
    expect(enabled).toHaveLength(1);
    expect(enabled[0].id).toBe('sisal_it');
  });

  it('returns 2 or more bookmakers when at least 2 bookmakers are enabled', () => {
    const snapshot = {
      sources: makeSources(['sisal_it', 'snai_it']),
      rows: [],
      backMarketGroups: [],
      dutcherRows: [],
    };
    const enabled = getEnabledBookmakerOptions(snapshot);
    expect(enabled).toHaveLength(2);
    expect(enabled.map((b) => b.id).sort()).toEqual(['sisal_it', 'snai_it']);
  });
});
