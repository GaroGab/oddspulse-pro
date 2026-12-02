import { formatFriendlyNetworkError } from './networkHealth';
import {
  SOURCE_CATALOG,
  type ScrapeSnapshot,
  type SourceId,
  type SourceKind,
  type SourceStatus,
} from './types';

export type SourceDisabledReasonKind = 'error' | 'scraper_disabled';

export interface SourceOption {
  id: string;
  name: string;
  disabled?: boolean;
  disabledKind?: SourceDisabledReasonKind;
  disabledReason?: string;
}

export const SCRAPER_DISABLED_BOOKMAKER_REASON =
  'Bookmaker deselezionato in Motore Scraping per la ricerca delle quote. Riattivalo dalla sezione Motore Scraping per poterlo selezionare nei filtri.';

export const SCRAPER_DISABLED_EXCHANGE_REASON =
  'Exchange deselezionato in Motore Scraping per la ricerca delle quote. Riattivalo dalla sezione Motore Scraping per poterlo selezionare nei filtri.';

export function formatSourceErrorReason(src: SourceStatus): string {
  const raw = src.lastError?.trim() || '';
  if (!raw) {
    return 'Errore nel recupero delle quote dal sito. Controlla Motore Scraping o riprova più tardi.';
  }
  const friendly = formatFriendlyNetworkError(raw);
  if (friendly.toLowerCase() === raw.toLowerCase() || friendly.includes(raw)) {
    return `Impossibile recuperare le quote: ${friendly}.`;
  }
  return `Impossibile recuperare le quote: ${friendly} (${raw}).`;
}

function optionDisabledSortRank(opt: SourceOption): number {
  if (!opt.disabled) return 0;
  return opt.disabledKind === 'scraper_disabled' ? 2 : 1;
}

function createSourceOptionResolver(
  kind: SourceKind,
  snapshotSources: SourceStatus[],
  enabledSources?: Partial<Record<SourceId, boolean>>
) {
  const catalogEntries = SOURCE_CATALOG.filter((x) => x.kind === kind);
  const catalogMap = new Map(catalogEntries.map((x) => [x.id as string, x]));
  const snapshotSourceMap = new Map(snapshotSources.map((s) => [s.id as string, s]));
  const scraperDisabledReason =
    kind === 'exchange' ? SCRAPER_DISABLED_EXCHANGE_REASON : SCRAPER_DISABLED_BOOKMAKER_REASON;

  const isSourceEnabledInScraper = (id: string, fallback = true): boolean => {
    if (enabledSources && Object.prototype.hasOwnProperty.call(enabledSources, id)) {
      const override = enabledSources[id as SourceId];
      if (typeof override === 'boolean') return override;
    }
    const snapSrc = snapshotSourceMap.get(id);
    if (snapSrc) return snapSrc.enabled;
    const catSrc = catalogMap.get(id);
    if (catSrc) return catSrc.enabled;
    return fallback;
  };

  const buildOption = (id: string, name: string, snapStatus?: SourceStatus): SourceOption => {
    const enabled = isSourceEnabledInScraper(id, snapStatus?.enabled ?? true);
    if (!enabled) {
      return {
        id,
        name,
        disabled: true,
        disabledKind: 'scraper_disabled',
        disabledReason: scraperDisabledReason,
      };
    }
    if (snapStatus && snapStatus.state === 'error') {
      return {
        id,
        name,
        disabled: true,
        disabledKind: 'error',
        disabledReason: formatSourceErrorReason(snapStatus),
      };
    }
    return { id, name };
  };

  return { catalogEntries, buildOption };
}

const rowsExtraBookiesCache = new WeakMap<
  ReadonlyArray<{ bookmakerId: string; bookmakerName: string }>,
  Map<string, string>
>();
const groupsExtraBookiesCache = new WeakMap<
  ReadonlyArray<{ quotes: ReadonlyArray<{ bookmakerId: string; bookmakerName: string }> }>,
  Map<string, string>
>();
const dutcherExtraBookiesCache = new WeakMap<
  ReadonlyArray<{ legs: ReadonlyArray<{ bookmakerId: string; bookmakerName: string }> }>,
  Map<string, string>
>();

const CATALOG_BOOKMAKER_IDS = new Set<string>(
  SOURCE_CATALOG.filter((s) => s.kind === 'bookmaker').map((s) => s.id)
);

function getExtraBookiesFromRows(
  rows: ReadonlyArray<{ bookmakerId: string; bookmakerName: string }>
): Map<string, string> {
  let cached = rowsExtraBookiesCache.get(rows);
  if (cached) return cached;
  cached = new Map<string, string>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!CATALOG_BOOKMAKER_IDS.has(r.bookmakerId) && !cached.has(r.bookmakerId)) {
      cached.set(r.bookmakerId, r.bookmakerName);
    }
  }
  rowsExtraBookiesCache.set(rows, cached);
  return cached;
}

function getExtraBookiesFromGroups(
  groups: ReadonlyArray<{ quotes: ReadonlyArray<{ bookmakerId: string; bookmakerName: string }> }>
): Map<string, string> {
  let cached = groupsExtraBookiesCache.get(groups);
  if (cached) return cached;
  cached = new Map<string, string>();
  for (let i = 0; i < groups.length; i++) {
    const quotes = groups[i].quotes;
    for (let j = 0; j < quotes.length; j++) {
      const q = quotes[j];
      if (!CATALOG_BOOKMAKER_IDS.has(q.bookmakerId) && !cached.has(q.bookmakerId)) {
        cached.set(q.bookmakerId, q.bookmakerName);
      }
    }
  }
  groupsExtraBookiesCache.set(groups, cached);
  return cached;
}

function getExtraBookiesFromDutcher(
  dutcherRows: ReadonlyArray<{ legs: ReadonlyArray<{ bookmakerId: string; bookmakerName: string }> }>
): Map<string, string> {
  let cached = dutcherExtraBookiesCache.get(dutcherRows);
  if (cached) return cached;
  cached = new Map<string, string>();
  for (let i = 0; i < dutcherRows.length; i++) {
    const legs = dutcherRows[i].legs;
    for (let j = 0; j < legs.length; j++) {
      const leg = legs[j];
      if (!CATALOG_BOOKMAKER_IDS.has(leg.bookmakerId) && !cached.has(leg.bookmakerId)) {
        cached.set(leg.bookmakerId, leg.bookmakerName);
      }
    }
  }
  dutcherExtraBookiesCache.set(dutcherRows, cached);
  return cached;
}

/**
 * Build bookmaker filter options combining live source status, scraper enabled flags
 * (marking deselected bookmakers or errored sites as disabled with an explanatory tooltip),
 * and any seen snapshot quotes.
 */
export function buildBookmakerSourceOptions(
  snapshot: Pick<ScrapeSnapshot, 'sources' | 'rows' | 'backMarketGroups' | 'dutcherRows'>,
  enabledSources?: Partial<Record<SourceId, boolean>>
): SourceOption[] {
  const { catalogEntries, buildOption } = createSourceOptionResolver(
    'bookmaker',
    snapshot.sources,
    enabledSources
  );

  const map = new Map<string, SourceOption>();
  for (const s of snapshot.sources) {
    if (s.kind !== 'bookmaker') continue;
    map.set(s.id, buildOption(s.id, s.name, s));
  }

  // Fast path: if all catalog bookmakers are already present in snapshot.sources,
  // only add cached non-catalog bookmakers discovered from rows/groups/dutcher (O(1) WeakMap hit).
  const hasAllCatalogInSources = map.size >= CATALOG_BOOKMAKER_IDS.size;
  if (hasAllCatalogInSources) {
    for (const [id, name] of getExtraBookiesFromRows(snapshot.rows)) {
      if (!map.has(id)) map.set(id, buildOption(id, name));
    }
    if (snapshot.backMarketGroups && snapshot.backMarketGroups.length > 0) {
      for (const [id, name] of getExtraBookiesFromGroups(snapshot.backMarketGroups)) {
        if (!map.has(id)) map.set(id, buildOption(id, name));
      }
    }
    if (snapshot.dutcherRows && snapshot.dutcherRows.length > 0) {
      for (const [id, name] of getExtraBookiesFromDutcher(snapshot.dutcherRows)) {
        if (!map.has(id)) map.set(id, buildOption(id, name));
      }
    }
  } else {
    for (const r of snapshot.rows) {
      if (!map.has(r.bookmakerId)) {
        map.set(r.bookmakerId, buildOption(r.bookmakerId, r.bookmakerName));
      }
    }
    for (const g of snapshot.backMarketGroups ?? []) {
      for (const q of g.quotes) {
        if (!map.has(q.bookmakerId)) {
          map.set(q.bookmakerId, buildOption(q.bookmakerId, q.bookmakerName));
        }
      }
    }
    for (const dr of snapshot.dutcherRows ?? []) {
      for (const leg of dr.legs) {
        if (!map.has(leg.bookmakerId)) {
          map.set(leg.bookmakerId, buildOption(leg.bookmakerId, leg.bookmakerName));
        }
      }
    }
  }

  if (map.size === 0) {
    for (const s of catalogEntries) {
      map.set(s.id, buildOption(s.id, s.name));
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => optionDisabledSortRank(a) - optionDisabledSortRank(b)
  );
}

/**
 * Returns bookmaker options currently enabled in Motore Scraping
 * (excluding exchanges and bookmakers manually disabled by the user).
 */
export function getEnabledBookmakerOptions(
  snapshot: Pick<ScrapeSnapshot, 'sources' | 'rows' | 'backMarketGroups' | 'dutcherRows'>,
  enabledSources?: Partial<Record<SourceId, boolean>>
): SourceOption[] {
  return buildBookmakerSourceOptions(snapshot, enabledSources).filter(
    (opt) => opt.disabledKind !== 'scraper_disabled'
  );
}

/**
 * Build exchange filter options from snapshot sources and scraper enabled flags,
 * marking deselected exchanges or errored sites as disabled with an explanatory tooltip.
 */
export function buildExchangeSourceOptions(
  snapshot: Pick<ScrapeSnapshot, 'sources'>,
  enabledSources?: Partial<Record<SourceId, boolean>>
): SourceOption[] {
  const { catalogEntries, buildOption } = createSourceOptionResolver(
    'exchange',
    snapshot.sources,
    enabledSources
  );

  const exchangeSrcs = snapshot.sources.filter((x) => x.kind === 'exchange');
  const options =
    exchangeSrcs.length > 0
      ? exchangeSrcs.map((s) => buildOption(s.id, s.name, s))
      : catalogEntries.map((s) => buildOption(s.id, s.name));

  return options.sort((a, b) => optionDisabledSortRank(a) - optionDisabledSortRank(b));
}
