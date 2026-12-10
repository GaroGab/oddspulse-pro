import type {
  BackMarketGroup,
  ChromiumSessionStatus,
  ConnectionDiagnostic,
  DutcherRow,
  MarketType,
  OddsmatcherRow,
  OddsDelta,
  ScrapeLogEntry,
  ScrapeSnapshot,
  SourceId,
  SourceStatus,
  SportKey,
} from './types';

/**
 * Lightweight telemetry/status slice of ScrapeSnapshot (~5-20 KB) sent during active
 * scraping cycles without cloning or transferring tens of megabytes of odds arrays.
 */
export interface ScrapeSnapshotMeta {
  sources: SourceStatus[];
  logs: ScrapeLogEntry[];
  connection: ConnectionDiagnostic;
  chromiumSession?: ChromiumSessionStatus;
  stats: ScrapeSnapshot['stats'];
}

export interface ScrapeRowPatch {
  action: 'upsert' | 'remove';
  rowId: string;
  row?: OddsmatcherRow;
  stats: ScrapeSnapshot['stats'];
}

export interface ScrapeGroupPatch {
  groupId: string;
  group: BackMarketGroup;
}

export interface ScraperUpdateHint {
  kind: 'meta' | 'full' | 'rows' | 'row-patch' | 'group-patch';
  rowPatch?: ScrapeRowPatch;
  groupPatch?: ScrapeGroupPatch;
}

/**
 * Lossless columnar/string-interned wire representation of OddsmatcherRow[]
 * that cuts IPC structured-clone payload size and latency by ~4-6x while restoring
 * every field bit-for-bit identically.
 */
export interface PackedOddsmatcherRows {
  count: number;
  strs: string[];
  metas: Array<Record<string, string>>;
  i32: Int32Array;
  f64: Float64Array;
  customIds: Array<[number, string]>;
}

/** Wire payload sent over IPC when full or rows-only data updates occur. */
export interface PackedScrapeDataWire {
  meta: ScrapeSnapshotMeta;
  packedRows?: PackedOddsmatcherRows;
  dutcherRows?: DutcherRow[];
  backMarketGroups?: BackMarketGroup[];
}

/** Unpacked data update delivered from preload to renderer. */
export interface ScrapeDataUpdate {
  meta: ScrapeSnapshotMeta;
  rows?: OddsmatcherRow[];
  dutcherRows?: DutcherRow[];
  backMarketGroups?: BackMarketGroup[];
}

export function extractSnapshotMeta(snapshot: ScrapeSnapshot): ScrapeSnapshotMeta {
  return {
    sources: snapshot.sources,
    logs: snapshot.logs,
    connection: snapshot.connection,
    ...(snapshot.chromiumSession !== undefined
      ? { chromiumSession: snapshot.chromiumSession }
      : {}),
    stats: snapshot.stats,
  };
}

export function applySnapshotMeta(
  prev: ScrapeSnapshot,
  meta: ScrapeSnapshotMeta
): ScrapeSnapshot {
  return {
    ...prev,
    sources: meta.sources,
    logs: meta.logs,
    connection: meta.connection,
    ...(meta.chromiumSession !== undefined
      ? { chromiumSession: meta.chromiumSession }
      : {}),
    stats: meta.stats,
  };
}

export function applyDataUpdate(
  prev: ScrapeSnapshot,
  update: ScrapeDataUpdate
): ScrapeSnapshot {
  return {
    rows: update.rows !== undefined ? update.rows : prev.rows,
    dutcherRows: update.dutcherRows !== undefined ? update.dutcherRows : prev.dutcherRows,
    backMarketGroups:
      update.backMarketGroups !== undefined ? update.backMarketGroups : prev.backMarketGroups,
    sources: update.meta.sources,
    logs: update.meta.logs,
    connection: update.meta.connection,
    ...(update.meta.chromiumSession !== undefined
      ? { chromiumSession: update.meta.chromiumSession }
      : prev.chromiumSession !== undefined
      ? { chromiumSession: prev.chromiumSession }
      : {}),
    stats: update.meta.stats,
  };
}

export function applyRowPatch(prev: ScrapeSnapshot, patch: ScrapeRowPatch): ScrapeSnapshot {
  let nextRows: OddsmatcherRow[];
  if (patch.action === 'remove') {
    nextRows = prev.rows.filter((r) => r.id !== patch.rowId);
  } else if (patch.row) {
    let replaced = false;
    nextRows = prev.rows.map((r) => {
      if (r.id === patch.rowId) {
        replaced = true;
        return patch.row!;
      }
      return r;
    });
    if (!replaced) {
      nextRows = [...nextRows, patch.row];
    }
  } else {
    nextRows = prev.rows;
  }

  return {
    ...prev,
    rows: nextRows,
    stats: patch.stats,
  };
}

export function applyGroupPatch(prev: ScrapeSnapshot, patch: ScrapeGroupPatch): ScrapeSnapshot {
  if (!prev.backMarketGroups || prev.backMarketGroups.length === 0) return prev;
  let replaced = false;
  const nextGroups = prev.backMarketGroups.map((g) => {
    if (g.id === patch.groupId) {
      replaced = true;
      return patch.group;
    }
    return g;
  });
  if (!replaced) return prev;
  return {
    ...prev,
    backMarketGroups: nextGroups,
  };
}

const STRIDE_I32 = 26;
const STRIDE_F64 = 13;

const FLAG_IS_SUREBET = 1 << 0;
const FLAG_HAS_BK_SWAPPED = 1 << 1;
const FLAG_BK_SWAPPED = 1 << 2;
const FLAG_HAS_EX_SWAPPED = 1 << 3;
const FLAG_EX_SWAPPED = 1 << 4;
const FLAG_HAS_BK_AGGREGATOR = 1 << 5;
const FLAG_BK_AGGREGATOR = 1 << 6;
const FLAG_HAS_BK_SCRAPED_AT = 1 << 7;
const FLAG_HAS_EX_SCRAPED_AT = 1 << 8;
const FLAG_HAS_BK_CACHE_AGE = 1 << 9;
const FLAG_HAS_EX_CACHE_AGE = 1 << 10;
const FLAG_HAS_BK_SUSPECT_STALE = 1 << 15;
const FLAG_BK_SUSPECT_STALE = 1 << 16;
const FLAG_HAS_BK_CONSENSUS_ODDS = 1 << 17;

function encodeDelta(delta: OddsDelta): number {
  return delta === 'up' ? 1 : delta === 'down' ? 2 : 0;
}

function decodeDelta(code: number): OddsDelta {
  return code === 1 ? 'up' : code === 2 ? 'down' : 'same';
}

export function packOddsmatcherRows(rows: readonly OddsmatcherRow[]): PackedOddsmatcherRows {
  const count = rows.length;
  const strs: string[] = [];
  const strMap = new Map<string, number>();
  const internStr = (val: string | undefined): number => {
    if (val === undefined) return -1;
    let idx = strMap.get(val);
    if (idx === undefined) {
      idx = strs.length;
      strs.push(val);
      strMap.set(val, idx);
    }
    return idx;
  };

  const metas: Array<Record<string, string>> = [];
  const metaRefMap = new Map<Record<string, string>, number>();
  const internMeta = (val: Record<string, string> | undefined): number => {
    if (val === undefined) return -1;
    let idx = metaRefMap.get(val);
    if (idx === undefined) {
      idx = metas.length;
      metas.push(val);
      metaRefMap.set(val, idx);
    }
    return idx;
  };

  const i32 = new Int32Array(count * STRIDE_I32);
  const f64 = new Float64Array(count * STRIDE_F64);
  const customIds: Array<[number, string]> = [];

  for (let i = 0; i < count; i++) {
    const r = rows[i];
    const expectedId = `${r.eventKey}|${r.marketType}|${r.selectionKey}|${r.bookmakerId}|${r.bookmakerName}|${r.exchangeId}`;
    if (r.id !== expectedId) {
      customIds.push([i, r.id]);
    }

    const o = i * STRIDE_I32;
    i32[o + 0] = internStr(r.eventKey);
    i32[o + 1] = internStr(r.sport);
    i32[o + 2] = internStr(r.league);
    i32[o + 3] = internStr(r.eventName);
    i32[o + 4] = internStr(r.homeTeam);
    i32[o + 5] = internStr(r.awayTeam);
    i32[o + 6] = internStr(r.startTime);
    i32[o + 7] = internStr(r.marketType);
    i32[o + 8] = internStr(r.marketLabel);
    i32[o + 9] = internStr(r.selectionKey);
    i32[o + 10] = internStr(r.selectionLabel);
    i32[o + 11] = internStr(r.bookmakerId);
    i32[o + 12] = internStr(r.bookmakerName);
    i32[o + 13] = internStr(r.bookmakerColor);
    i32[o + 14] = internStr(r.bookmakerUrl);
    i32[o + 15] = internStr(r.bookmakerEventId);
    i32[o + 16] = internStr(r.bookmakerMarketId);
    i32[o + 17] = internStr(r.exchangeId);
    i32[o + 18] = internStr(r.exchangeName);
    i32[o + 19] = internStr(r.exchangeColor);
    i32[o + 20] = internStr(r.exchangeUrl);
    i32[o + 21] = internStr(r.exchangeEventId);
    i32[o + 22] = internStr(r.exchangeMarketId);
    i32[o + 23] = internMeta(r.bookmakerMetadata);
    i32[o + 24] = internMeta(r.exchangeMetadata);

    let flags = 0;
    if (r.isSurebet) flags |= FLAG_IS_SUREBET;
    if (r.bookmakerSwapped !== undefined) {
      flags |= FLAG_HAS_BK_SWAPPED;
      if (r.bookmakerSwapped) flags |= FLAG_BK_SWAPPED;
    }
    if (r.exchangeSwapped !== undefined) {
      flags |= FLAG_HAS_EX_SWAPPED;
      if (r.exchangeSwapped) flags |= FLAG_EX_SWAPPED;
    }
    if (r.bookmakerIsAggregator !== undefined) {
      flags |= FLAG_HAS_BK_AGGREGATOR;
      if (r.bookmakerIsAggregator) flags |= FLAG_BK_AGGREGATOR;
    }
    if (r.bookmakerSuspectStale !== undefined) {
      flags |= FLAG_HAS_BK_SUSPECT_STALE;
      if (r.bookmakerSuspectStale) flags |= FLAG_BK_SUSPECT_STALE;
    }
    if (r.bookmakerConsensusOdds !== undefined) flags |= FLAG_HAS_BK_CONSENSUS_ODDS;
    if (r.bookmakerScrapedAt !== undefined) flags |= FLAG_HAS_BK_SCRAPED_AT;
    if (r.exchangeScrapedAt !== undefined) flags |= FLAG_HAS_EX_SCRAPED_AT;
    if (r.bookmakerCacheAgeSec !== undefined) flags |= FLAG_HAS_BK_CACHE_AGE;
    if (r.exchangeCacheAgeSec !== undefined) flags |= FLAG_HAS_EX_CACHE_AGE;
    flags |= encodeDelta(r.backDelta) << 11;
    flags |= encodeDelta(r.layDelta) << 13;
    i32[o + 25] = flags;

    const f = i * STRIDE_F64;
    f64[f + 0] = r.backOdds;
    f64[f + 1] = r.layOdds;
    f64[f + 2] = r.liquidity;
    f64[f + 3] = r.commission;
    f64[f + 4] = r.ratingNormal;
    f64[f + 5] = r.ratingSnr;
    f64[f + 6] = r.rawRating;
    f64[f + 7] = r.updatedAt;
    f64[f + 8] = r.bookmakerScrapedAt ?? 0;
    f64[f + 9] = r.exchangeScrapedAt ?? 0;
    f64[f + 10] = r.bookmakerCacheAgeSec ?? 0;
    f64[f + 11] = r.exchangeCacheAgeSec ?? 0;
    f64[f + 12] = r.bookmakerConsensusOdds ?? 0;
  }

  return { count, strs, metas, i32, f64, customIds };
}

export function unpackOddsmatcherRows(packed: PackedOddsmatcherRows): OddsmatcherRow[] {
  const { count, strs, metas, i32, f64, customIds } = packed;
  const out = new Array<OddsmatcherRow>(count);

  for (let i = 0; i < count; i++) {
    const o = i * STRIDE_I32;
    const f = i * STRIDE_F64;
    const flags = i32[o + 25];

    const eventKey = strs[i32[o + 0]];
    const marketType = strs[i32[o + 7]] as MarketType;
    const selectionKey = strs[i32[o + 9]];
    const bookmakerId = strs[i32[o + 11]] as SourceId;
    const bookmakerName = strs[i32[o + 12]];
    const exchangeId = strs[i32[o + 17]] as SourceId;

    const row: OddsmatcherRow = {
      id: `${eventKey}|${marketType}|${selectionKey}|${bookmakerId}|${bookmakerName}|${exchangeId}`,
      eventKey,
      sport: strs[i32[o + 1]] as SportKey,
      league: strs[i32[o + 2]],
      eventName: strs[i32[o + 3]],
      homeTeam: strs[i32[o + 4]],
      awayTeam: strs[i32[o + 5]],
      startTime: strs[i32[o + 6]],
      marketType,
      marketLabel: strs[i32[o + 8]],
      selectionKey,
      selectionLabel: strs[i32[o + 10]],
      bookmakerId,
      bookmakerName,
      bookmakerColor: strs[i32[o + 13]],
      backOdds: f64[f + 0],
      backDelta: decodeDelta((flags >> 11) & 3),
      exchangeId,
      exchangeName: strs[i32[o + 18]],
      exchangeColor: strs[i32[o + 19]],
      layOdds: f64[f + 1],
      layDelta: decodeDelta((flags >> 13) & 3),
      liquidity: f64[f + 2],
      commission: f64[f + 3],
      ratingNormal: f64[f + 4],
      ratingSnr: f64[f + 5],
      rawRating: f64[f + 6],
      isSurebet: Boolean(flags & FLAG_IS_SUREBET),
      updatedAt: f64[f + 7],
    };

    const bkUrl = i32[o + 14];
    if (bkUrl >= 0) row.bookmakerUrl = strs[bkUrl];
    const bkEvId = i32[o + 15];
    if (bkEvId >= 0) row.bookmakerEventId = strs[bkEvId];
    const bkMktId = i32[o + 16];
    if (bkMktId >= 0) row.bookmakerMarketId = strs[bkMktId];
    const bkMeta = i32[o + 23];
    if (bkMeta >= 0) row.bookmakerMetadata = metas[bkMeta];
    if (flags & FLAG_HAS_BK_SWAPPED) row.bookmakerSwapped = Boolean(flags & FLAG_BK_SWAPPED);
    if (flags & FLAG_HAS_BK_SCRAPED_AT) row.bookmakerScrapedAt = f64[f + 8];
    if (flags & FLAG_HAS_BK_CACHE_AGE) row.bookmakerCacheAgeSec = f64[f + 10];
    if (flags & FLAG_HAS_BK_AGGREGATOR) {
      row.bookmakerIsAggregator = Boolean(flags & FLAG_BK_AGGREGATOR);
    }
    if (flags & FLAG_HAS_BK_SUSPECT_STALE) {
      row.bookmakerSuspectStale = Boolean(flags & FLAG_BK_SUSPECT_STALE);
    }
    if (flags & FLAG_HAS_BK_CONSENSUS_ODDS) {
      row.bookmakerConsensusOdds = f64[f + 12];
    }

    const exUrl = i32[o + 20];
    if (exUrl >= 0) row.exchangeUrl = strs[exUrl];
    const exEvId = i32[o + 21];
    if (exEvId >= 0) row.exchangeEventId = strs[exEvId];
    const exMktId = i32[o + 22];
    if (exMktId >= 0) row.exchangeMarketId = strs[exMktId];
    const exMeta = i32[o + 24];
    if (exMeta >= 0) row.exchangeMetadata = metas[exMeta];
    if (flags & FLAG_HAS_EX_SWAPPED) row.exchangeSwapped = Boolean(flags & FLAG_EX_SWAPPED);
    if (flags & FLAG_HAS_EX_SCRAPED_AT) row.exchangeScrapedAt = f64[f + 9];
    if (flags & FLAG_HAS_EX_CACHE_AGE) row.exchangeCacheAgeSec = f64[f + 11];

    out[i] = row;
  }

  for (let i = 0; i < customIds.length; i++) {
    const [idx, customId] = customIds[i];
    if (idx >= 0 && idx < count) {
      out[idx].id = customId;
    }
  }

  return out;
}

export function packFullSnapshotWire(snapshot: ScrapeSnapshot): PackedScrapeDataWire {
  return {
    meta: extractSnapshotMeta(snapshot),
    packedRows: packOddsmatcherRows(snapshot.rows),
    dutcherRows: snapshot.dutcherRows,
    backMarketGroups: snapshot.backMarketGroups,
  };
}

export function unpackFullSnapshotWire(wire: PackedScrapeDataWire): ScrapeSnapshot {
  return {
    rows: wire.packedRows ? unpackOddsmatcherRows(wire.packedRows) : [],
    dutcherRows: wire.dutcherRows ?? [],
    backMarketGroups: wire.backMarketGroups ?? [],
    sources: wire.meta.sources,
    logs: wire.meta.logs,
    connection: wire.meta.connection,
    ...(wire.meta.chromiumSession !== undefined
      ? { chromiumSession: wire.meta.chromiumSession }
      : {}),
    stats: wire.meta.stats,
  };
}
