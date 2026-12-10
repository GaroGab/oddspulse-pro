import { matchesScrapeDateWindow } from '../../src/shared/dateRange';
import { CHROMIUM_ELIGIBLE_BOOKMAKER_IDS } from '../../src/shared/quoteReliability';
import {
  SOURCE_CATALOG,
  type ChromiumSessionState,
  type ChromiumSessionStatus,
  type MarketType,
  type RawScrapedMarket,
  type SelectionQuote,
  type SourceId,
  type SportKey,
  type TargetedScrapeFilter,
} from '../../src/shared/types';
import { isAbortError, throwIfAborted } from './httpClient';
import { matchesEventHints } from './matchLinker';

export interface ChromiumBookmakerProfile {
  sourceId: SourceId;
  sourceName: string;
  entryUrl: string;
  siteUrl: string;
  driver: 'eurobet' | 'passive_adm';
}

const CATALOG_MAP = new Map(SOURCE_CATALOG.map((s) => [s.id, s]));

export const CHROMIUM_BOOKMAKER_PROFILES: Record<string, ChromiumBookmakerProfile> =
  Object.fromEntries(
    CHROMIUM_ELIGIBLE_BOOKMAKER_IDS.map((id) => {
      const cfg = CATALOG_MAP.get(id);
      const entryUrl =
        id === 'eurobet_it'
          ? 'https://www.eurobet.it/it/scommesse/'
          : id === 'snai_it'
          ? 'https://www.snai.it/sport'
          : id === 'sisal_it'
          ? 'https://www.sisal.it/scommesse-matchpoint'
          : id === 'goldbet_it'
          ? 'https://www.goldbet.it/scommesse/sport'
          : id === 'lottomatica_it'
          ? 'https://www.lottomatica.it/scommesse'
          : id === 'betflag_it'
          ? 'https://www.betflag.it/sport/calcio'
          : id === 'planetwin365_it'
          ? 'https://www.planetwin365.it/it/scommesse'
          : 'https://www.bet365.it/';
      return [
        id,
        {
          sourceId: id,
          sourceName: cfg?.name ?? id,
          entryUrl,
          siteUrl: cfg?.url ?? entryUrl,
          driver: id === 'eurobet_it' ? 'eurobet' : 'passive_adm',
        } satisfies ChromiumBookmakerProfile,
      ];
    })
  );

const CHALLENGE_TEXT_RE =
  /access denied|just a moment|attention required|pardon our interruption|verify you are human|verifica di essere umano|cf-chl|turnstile|_incapsula|datadome|non ci sono scommesse al momento disponibili in questa categoria/i;

export function detectChromiumBlockOrChallenge(params: {
  docStatus: number;
  loadError?: string | null;
  title?: string | null;
  bodySnippet?: string | null;
  hasCaptchaFrame?: boolean;
  capturedApiCount?: number;
  blockedApiCount?: number;
}): { blocked: boolean; reason: string | null } {
  const {
    docStatus,
    loadError,
    title = '',
    bodySnippet = '',
    hasCaptchaFrame = false,
    capturedApiCount = 0,
    blockedApiCount = 0,
  } = params;

  if (loadError && /ERR_HTTP2_PROTOCOL_ERROR|ERR_ACCESS_DENIED|ERR_CONNECTION_REFUSED/i.test(loadError)) {
    return {
      blocked: true,
      reason: `Connessione diretta rifiutata dal WAF CDN del sito (${loadError}) — attivo fallback automatico su feed ADM.`,
    };
  }

  if (docStatus === 403 || docStatus === 429 || docStatus === 503) {
    return {
      blocked: true,
      reason: `Accesso diretto protetto da filtro WAF/CDN (HTTP ${docStatus}) — attivo fallback automatico su feed ADM.`,
    };
  }

  const combined = `${title ?? ''} ${(bodySnippet ?? '').slice(0, 450)}`;
  if (CHALLENGE_TEXT_RE.test(combined)) {
    return {
      blocked: true,
      reason:
        'Il sito applica una protezione anti-bot/WAF sulla sessione browser (non aggirata per sicurezza) — attivo fallback automatico su feed ADM.',
    };
  }

  if (blockedApiCount > 0 && capturedApiCount === 0) {
    return {
      blocked: true,
      reason:
        'Le API quote del bookmaker hanno risposto HTTP 403 (WAF CDN) — attivo fallback automatico su feed ADM.',
    };
  }

  if (hasCaptchaFrame && capturedApiCount === 0) {
    return {
      blocked: true,
      reason:
        'Rilevato controllo reCAPTCHA/anti-bot sul palinsesto web — attivo fallback automatico su feed ADM.',
    };
  }

  if (docStatus === 0 && !loadError && capturedApiCount === 0 && !title?.trim() && !bodySnippet?.trim()) {
    return {
      blocked: true,
      reason:
        'Caricamento diretto della pagina scaduto o bloccato — attivo fallback automatico su feed ADM.',
    };
  }

  return { blocked: false, reason: null };
}

// ============================================================================
// 1. EUROBET DIRECT IN-SESSION JSON PARSER
// ============================================================================

interface EurobetOddItem {
  programCode?: number;
  eventCode?: number;
  betCode?: number;
  oddValue?: number; // decimal * 100
  resultCode?: number;
  additionalInfo?: number[];
  oddDescription?: string;
  boxTitle?: string;
}

interface EurobetOddGroup {
  oddGroupDescription?: string;
  oddList?: EurobetOddItem[];
}

interface EurobetBetGroup {
  betDescription?: string;
  oddGroupList?: EurobetOddGroup[];
}

interface EurobetEventInfo {
  disciplineCode?: number;
  programCode?: number;
  eventCode?: number;
  meetingDescription?: string;
  countryDescription?: string;
  eventDescription?: string;
  eventData?: number; // epoch ms UTC
  aliasUrl?: string;
  live?: boolean;
  teamHome?: { description?: string };
  teamAway?: { description?: string };
}

interface EurobetMatchItem {
  eventInfo?: EurobetEventInfo;
  betGroupList?: EurobetBetGroup[];
}

interface EurobetMeetingPayload {
  code?: number;
  result?: {
    dataGroupList?: Array<{
      itemList?: EurobetMatchItem[];
    }>;
    betGroupList?: EurobetBetGroup[];
    eventInfo?: EurobetEventInfo;
  };
}

interface EurobetSportListMeeting {
  description?: string;
  aliasUrl?: string;
  eventsNr?: number;
  eventsNrToday?: number;
  eventsNrTomorrow?: number;
  eventsNrDayAfterTomorrow?: number;
  priority?: number;
}

interface EurobetSportListPayload {
  result?: {
    itemList?: Array<{
      description?: string;
      aliasUrl?: string;
      itemList?: EurobetSportListMeeting[];
    }>;
  };
}

const EUROBET_TOP_MEETING_RE =
  /serie-a|serie-b|coppa-italia|premier-league|championship|liga|bundesliga|ligue-1|eredivisie|champions|europa-league|conference|atp|wta|slam|nba|eurolega|serie-a1/i;

function parseCentsOdd(raw: number | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 100 || raw > 50000) {
    return null;
  }
  const dec = Math.round(raw) / 100;
  return dec > 1.005 ? dec : null;
}

function splitGenericTeams(raw: string | undefined): [string, string] | null {
  if (!raw) return null;
  for (const sep of [' - ', ' vs ', ' v ']) {
    const idx = raw.indexOf(sep);
    if (idx > 0) {
      const h = raw.slice(0, idx).replace(/\s+/g, ' ').trim();
      const a = raw.slice(idx + sep.length).replace(/\s+/g, ' ').trim();
      if (h && a) return [h, a];
    }
  }
  return null;
}

export function extractEurobetItemMarkets(params: {
  sport: SportKey;
  sportSlug: string;
  meetingSlug: string;
  evInfo: EurobetEventInfo;
  betGroups: EurobetBetGroup[];
  scrapedAt: number;
}): RawScrapedMarket[] {
  const { sport, sportSlug, meetingSlug, evInfo, betGroups, scrapedAt } = params;
  if (!evInfo.eventData || !Number.isFinite(evInfo.eventData)) return [];

  let homeTeam = (evInfo.teamHome?.description ?? '').trim();
  let awayTeam = (evInfo.teamAway?.description ?? '').trim();
  if (!homeTeam || !awayTeam) {
    const pair = splitGenericTeams(evInfo.eventDescription);
    if (!pair) return [];
    [homeTeam, awayTeam] = pair;
  }

  const startTime = new Date(evInfo.eventData).toISOString();
  const eventId =
    evInfo.programCode && evInfo.eventCode
      ? `${evInfo.programCode}-${evInfo.eventCode}`
      : evInfo.aliasUrl || `${homeTeam}-${awayTeam}-${evInfo.eventData}`;
  const country = (evInfo.countryDescription ?? '').trim();
  const meet = (evInfo.meetingDescription ?? '').trim();
  const league =
    country && meet && !meet.toLowerCase().includes(country.toLowerCase())
      ? `${country} - ${meet}`
      : meet || (sport === 'football' ? 'Calcio' : sport === 'tennis' ? 'Tennis' : 'Basket');

  const eventAlias = evInfo.aliasUrl ?? '';
  const eventUrl = eventAlias
    ? `https://www.eurobet.it/it/scommesse/!/${sportSlug}/${meetingSlug}/${eventAlias}`
    : 'https://www.eurobet.it/it/scommesse/';
  const sourceMetadata: Record<string, string> = {
    sportSlug,
    meetingSlug,
    ...(eventAlias ? { eventAlias } : {}),
  };

  const out: RawScrapedMarket[] = [];
  const seen = new Set<MarketType>();

  for (const bg of betGroups) {
    for (const og of bg.oddGroupList ?? []) {
      const odds = og.oddList ?? [];
      if (odds.length < 2) continue;
      const sample = odds[0];
      const betCode = sample?.betCode;
      const info0 = sample?.additionalInfo?.[0] ?? 0;

      // 1. Football 1X2 (SOGEI betCode === 3)
      if (sport === 'football' && betCode === 3 && info0 === 0 && !seen.has('1X2')) {
        const sels: SelectionQuote[] = [];
        const seenKeys = new Set<string>();
        for (const o of odds) {
          const dec = parseCentsOdd(o.oddValue);
          if (!dec) continue;
          const desc = (o.oddDescription ?? o.boxTitle ?? '').trim().toUpperCase();
          const key =
            o.resultCode === 1 || desc === '1'
              ? 'HOME'
              : o.resultCode === 2 || desc === 'X'
              ? 'DRAW'
              : o.resultCode === 3 || desc === '2'
              ? 'AWAY'
              : null;
          if (!key || seenKeys.has(key)) continue;
          seenKeys.add(key);
          sels.push({
            canonicalKey: key,
            label:
              key === 'HOME'
                ? `${homeTeam} (1)`
                : key === 'AWAY'
                ? `${awayTeam} (2)`
                : 'Pareggio (X)',
            backOdds: dec,
          });
        }
        if (sels.length === 3) {
          seen.add('1X2');
          out.push({
            sourceId: 'eurobet_it',
            sourceName: 'Eurobet.it',
            sourceKind: 'bookmaker',
            sport,
            league,
            eventId,
            sourceMetadata,
            eventName: `${homeTeam} - ${awayTeam}`,
            homeTeam,
            awayTeam,
            startTime,
            marketType: '1X2',
            marketLabel: 'Esito Finale 1X2',
            selections: sels,
            eventUrl,
            scrapedAt,
            cacheAgeSec: 0,
            isAggregator: false,
          });
        }
        continue;
      }

      // 2. Football Over/Under 2.5 (SOGEI betCode === 7989, additionalInfo[0] === 250)
      if (sport === 'football' && betCode === 7989 && info0 === 250 && !seen.has('OVER_UNDER_25')) {
        const sels: SelectionQuote[] = [];
        const seenKeys = new Set<string>();
        for (const o of odds) {
          if ((o.additionalInfo?.[0] ?? 0) !== 250) continue;
          const dec = parseCentsOdd(o.oddValue);
          if (!dec) continue;
          const desc = (o.oddDescription ?? o.boxTitle ?? '').trim().toUpperCase();
          const key =
            desc.includes('UNDER') || (!desc && o.resultCode === 1)
              ? 'UNDER_25'
              : desc.includes('OVER') || (!desc && o.resultCode === 2)
              ? 'OVER_25'
              : null;
          if (!key || seenKeys.has(key)) continue;
          seenKeys.add(key);
          sels.push({
            canonicalKey: key,
            label: key === 'OVER_25' ? 'Over 2.5' : 'Under 2.5',
            backOdds: dec,
          });
        }
        if (sels.length === 2) {
          seen.add('OVER_UNDER_25');
          out.push({
            sourceId: 'eurobet_it',
            sourceName: 'Eurobet.it',
            sourceKind: 'bookmaker',
            sport,
            league,
            eventId,
            sourceMetadata,
            eventName: `${homeTeam} - ${awayTeam}`,
            homeTeam,
            awayTeam,
            startTime,
            marketType: 'OVER_UNDER_25',
            marketLabel: 'Under/Over 2.5 Gol',
            selections: sels,
            eventUrl,
            scrapedAt,
            cacheAgeSec: 0,
            isAggregator: false,
          });
        }
        continue;
      }

      // 3. Football BTTS (SOGEI betCode === 18)
      if (sport === 'football' && betCode === 18 && info0 === 0 && !seen.has('BTTS')) {
        const sels: SelectionQuote[] = [];
        const seenKeys = new Set<string>();
        for (const o of odds) {
          const dec = parseCentsOdd(o.oddValue);
          if (!dec) continue;
          const desc = (o.oddDescription ?? o.boxTitle ?? '').trim().toUpperCase();
          const key =
            desc === 'GG' ||
            desc === 'GOAL' ||
            desc === 'GOL' ||
            desc === 'SI' ||
            desc === 'SÌ' ||
            (!desc && o.resultCode === 1)
              ? 'BTTS_YES'
              : desc === 'NG' ||
                desc === 'NOGOAL' ||
                desc === 'NO GOAL' ||
                desc === 'NO GOL' ||
                desc === 'NO' ||
                (!desc && o.resultCode === 2)
              ? 'BTTS_NO'
              : null;
          if (!key || seenKeys.has(key)) continue;
          seenKeys.add(key);
          sels.push({
            canonicalKey: key,
            label: key === 'BTTS_YES' ? 'Goal (Sì)' : 'NoGoal (No)',
            backOdds: dec,
          });
        }
        if (sels.length === 2) {
          seen.add('BTTS');
          out.push({
            sourceId: 'eurobet_it',
            sourceName: 'Eurobet.it',
            sourceKind: 'bookmaker',
            sport,
            league,
            eventId,
            sourceMetadata,
            eventName: `${homeTeam} - ${awayTeam}`,
            homeTeam,
            awayTeam,
            startTime,
            marketType: 'BTTS',
            marketLabel: 'Goal / NoGoal',
            selections: sels,
            eventUrl,
            scrapedAt,
            cacheAgeSec: 0,
            isAggregator: false,
          });
        }
        continue;
      }

      // 4. Tennis / Basketball H2H (SOGEI betCode === 110 or 20540)
      if (
        (sport === 'tennis' || sport === 'basketball') &&
        (betCode === 110 || betCode === 20540) &&
        info0 === 0 &&
        !seen.has('H2H')
      ) {
        const sels: SelectionQuote[] = [];
        const seenKeys = new Set<string>();
        for (const o of odds) {
          const dec = parseCentsOdd(o.oddValue);
          if (!dec) continue;
          const desc = (o.oddDescription ?? o.boxTitle ?? '').trim().toUpperCase();
          const key =
            o.resultCode === 1 || desc === '1'
              ? 'HOME'
              : o.resultCode === 2 || desc === '2'
              ? 'AWAY'
              : null;
          if (!key || seenKeys.has(key)) continue;
          seenKeys.add(key);
          sels.push({
            canonicalKey: key,
            label: key === 'HOME' ? `${homeTeam} (1)` : `${awayTeam} (2)`,
            backOdds: dec,
          });
        }
        if (sels.length === 2) {
          seen.add('H2H');
          out.push({
            sourceId: 'eurobet_it',
            sourceName: 'Eurobet.it',
            sourceKind: 'bookmaker',
            sport,
            league,
            eventId,
            sourceMetadata,
            eventName: `${homeTeam} - ${awayTeam}`,
            homeTeam,
            awayTeam,
            startTime,
            marketType: 'H2H',
            marketLabel: 'Testa a Testa',
            selections: sels,
            eventUrl,
            scrapedAt,
            cacheAgeSec: 0,
            isAggregator: false,
          });
        }
      }
    }
  }

  return out;
}

export function parseEurobetMeetingPayload(params: {
  payload: unknown;
  sport: SportKey;
  sportSlug: string;
  meetingSlug: string;
  includeLive: boolean;
  nowMs: number;
  filter?: TargetedScrapeFilter;
  scrapedAt: number;
}): RawScrapedMarket[] {
  const { payload, sport, sportSlug, meetingSlug, includeLive, nowMs, filter, scrapedAt } = params;
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as EurobetMeetingPayload;
  const groups = data.result?.dataGroupList ?? [];
  const out: RawScrapedMarket[] = [];
  const seen = new Set<string>();

  for (const dg of groups) {
    for (const item of dg.itemList ?? []) {
      const ev = item.eventInfo;
      if (!ev || !ev.eventData) continue;
      if (!includeLive && (ev.live || ev.eventData < nowMs - 60_000)) continue;
      if (filter?.dateWindow && !matchesScrapeDateWindow(ev.eventData, filter.dateWindow)) continue;

      const home = (ev.teamHome?.description ?? '').trim();
      const away = (ev.teamAway?.description ?? '').trim();
      const fallbackPair = !home || !away ? splitGenericTeams(ev.eventDescription) : null;
      const effHome = home || fallbackPair?.[0] || '';
      const effAway = away || fallbackPair?.[1] || '';
      if (!effHome || !effAway) continue;

      if (
        filter?.eventHints?.length &&
        !matchesEventHints(`${effHome} - ${effAway}`, effHome, effAway, sport, filter.eventHints)
      ) {
        continue;
      }

      const extracted = extractEurobetItemMarkets({
        sport,
        sportSlug,
        meetingSlug,
        evInfo: ev,
        betGroups: item.betGroupList ?? [],
        scrapedAt,
      });

      for (const m of extracted) {
        const dk = `${m.eventId}|${m.marketType}`;
        if (!seen.has(dk)) {
          seen.add(dk);
          out.push(m);
        }
      }
    }
  }

  return out;
}

export function selectEurobetMeetings(
  payload: unknown,
  sportSlug: string,
  maxMeetings: number,
  needsFuture: boolean
): Array<{ meetingSlug: string; league: string }> {
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as EurobetSportListPayload;
  const countries = data.result?.itemList ?? [];
  const candidates: Array<{
    meetingSlug: string;
    league: string;
    isTop: number;
    nearCount: number;
    totalCount: number;
    priority: number;
  }> = [];

  for (const country of countries) {
    const countryName = (country.description ?? '').trim();
    if (/speciali|antepost|fantacalcio/i.test(countryName)) continue;
    for (const m of country.itemList ?? []) {
      const slug = (m.aliasUrl ?? '').trim().replace(/^\/+|\/+$/g, '');
      const desc = (m.description ?? '').trim();
      if (!slug || /antepost|vincente|speciali|marcator/i.test(`${slug} ${desc}`)) continue;
      const cleanSlug = slug.startsWith(`${sportSlug}/`) ? slug.slice(sportSlug.length + 1) : slug;
      const isTop = EUROBET_TOP_MEETING_RE.test(cleanSlug) ? 1 : 0;
      const nearCount =
        (m.eventsNrToday ?? 0) + (m.eventsNrTomorrow ?? 0) + (m.eventsNrDayAfterTomorrow ?? 0);
      const totalCount = m.eventsNr ?? nearCount;
      if (totalCount <= 0 && nearCount <= 0) continue;
      candidates.push({
        meetingSlug: cleanSlug,
        league: countryName ? `${countryName} - ${desc}` : desc,
        isTop,
        nearCount,
        totalCount,
        priority: m.priority ?? 9999,
      });
    }
  }

  candidates.sort((a, b) => {
    if (b.isTop !== a.isTop) return b.isTop - a.isTop;
    if (!needsFuture && (b.nearCount > 0) !== (a.nearCount > 0)) {
      return b.nearCount > 0 ? 1 : -1;
    }
    if (!needsFuture && b.nearCount !== a.nearCount) return b.nearCount - a.nearCount;
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    return a.priority - b.priority;
  });

  const seen = new Set<string>();
  const out: Array<{ meetingSlug: string; league: string }> = [];
  for (const c of candidates) {
    if (seen.has(c.meetingSlug)) continue;
    seen.add(c.meetingSlug);
    out.push({ meetingSlug: c.meetingSlug, league: c.league });
    if (out.length >= maxMeetings) break;
  }
  return out;
}

// ============================================================================
// 2. GENERIC FLUTTER / SOGEI-ADM PASSIVE JSON PARSER (Sisal / SNAI / GBO)
// ============================================================================

function normalizeDecimalOdd(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    if (val > 100 && val <= 50000) return Math.round(val) / 100;
    if (val > 1.005 && val <= 500) return Math.round(val * 100) / 100;
  }
  if (typeof val === 'string') {
    const num = Number.parseFloat(val.replace(',', '.'));
    if (Number.isFinite(num)) {
      if (num > 100 && num <= 50000 && !val.includes('.') && !val.includes(',')) {
        return Math.round(num) / 100;
      }
      if (num > 1.005 && num <= 500) return Math.round(num * 100) / 100;
    }
  }
  return null;
}

/**
 * Parses Flutter (`lettura-palinsesto-sport` avvenimentoFeList + infoAggiuntivaMap, e.g. Sisal)
 * and generic SOGEI/ADM `avvenimenti`/`scommesse` JSON payloads captured passively in Chromium.
 */
export function parseGenericSogeiAdmJsonPayload(params: {
  payload: unknown;
  sourceId: SourceId;
  sourceName: string;
  siteUrl: string;
  includeLive: boolean;
  nowMs: number;
  filter?: TargetedScrapeFilter;
  scrapedAt: number;
}): RawScrapedMarket[] {
  const { payload, sourceId, sourceName, siteUrl, includeLive, nowMs, filter, scrapedAt } = params;
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  const out: RawScrapedMarket[] = [];
  const seen = new Set<string>();

  // Dialect A: Flutter `lettura-palinsesto-sport` (`avvenimentoFeList` + `infoAggiuntivaMap`)
  if (Array.isArray(root.avvenimentoFeList) && root.infoAggiuntivaMap && typeof root.infoAggiuntivaMap === 'object') {
    const infoMap = root.infoAggiuntivaMap as Record<string, Record<string, unknown>>;
    const infosByEv = new Map<string, Array<Record<string, unknown>>>();
    for (const info of Object.values(infoMap)) {
      if (!info || typeof info !== 'object') continue;
      const pal = info.codicePalinsesto;
      const avv = info.codiceAvvenimento;
      if (!pal || !avv) continue;
      const k = `${pal}-${avv}`;
      const list = infosByEv.get(k) ?? [];
      list.push(info);
      infosByEv.set(k, list);
    }

    for (const rawEv of root.avvenimentoFeList as Array<Record<string, unknown>>) {
      if (!rawEv || (rawEv.stato !== undefined && rawEv.stato !== 1)) continue;
      const startIso = typeof rawEv.data === 'string' ? rawEv.data : null;
      const pal = rawEv.codicePalinsesto;
      const avv = rawEv.codiceAvvenimento;
      if (!startIso || !pal || !avv) continue;
      const startMs = Date.parse(startIso);
      if (!Number.isFinite(startMs)) continue;
      if (!includeLive && startMs < nowMs - 60_000) continue;
      if (filter?.dateWindow && !matchesScrapeDateWindow(startMs, filter.dateWindow)) continue;

      const pair = splitGenericTeams(typeof rawEv.descrizione === 'string' ? rawEv.descrizione : '');
      if (!pair) continue;
      const [homeTeam, awayTeam] = pair;
      const disc = Number(rawEv.codiceDisciplina ?? 1);
      const sport: SportKey | null =
        disc === 1 ? 'football' : disc === 2 ? 'basketball' : disc === 3 ? 'tennis' : null;
      if (!sport) continue;
      if (filter?.sports?.length && !filter.sports.includes(sport)) continue;
      if (
        filter?.eventHints?.length &&
        !matchesEventHints(`${homeTeam} - ${awayTeam}`, homeTeam, awayTeam, sport, filter.eventHints)
      ) {
        continue;
      }

      const eventId = `${pal}-${avv}`;
      const league =
        typeof rawEv.descrizioneManifestazione === 'string' && rawEv.descrizioneManifestazione.trim()
          ? rawEv.descrizioneManifestazione.trim()
          : sport === 'football'
          ? 'Calcio'
          : sport === 'tennis'
          ? 'Tennis'
          : 'Basket';

      for (const info of infosByEv.get(eventId) ?? []) {
        const cs = Number(info.codiceScommessa);
        const idAgg = Number(info.idInfoAggiuntiva ?? 0);
        const soglia = String(info.soglia ?? '').replace(',', '.').trim();
        const esiti = Array.isArray(info.esitoList) ? (info.esitoList as Array<Record<string, unknown>>) : [];
        const active = esiti.filter(
          (e) => (e.stato === undefined || e.stato === 1) && normalizeDecimalOdd(e.quota) !== null
        );
        if (active.length < 2) continue;

        let marketType: MarketType | null = null;
        let marketLabel = '';
        const sels: SelectionQuote[] = [];

        if (sport === 'football' && cs === 3) {
          marketType = '1X2';
          marketLabel = 'Esito Finale 1X2';
          for (const e of active) {
            const dec = normalizeDecimalOdd(e.quota)!;
            const d = String(e.descrizione ?? '').trim().toUpperCase();
            if (d === '1' || e.codiceEsito === 1) sels.push({ canonicalKey: 'HOME', label: `${homeTeam} (1)`, backOdds: dec });
            else if (d === 'X' || e.codiceEsito === 2) sels.push({ canonicalKey: 'DRAW', label: 'Pareggio (X)', backOdds: dec });
            else if (d === '2' || e.codiceEsito === 3) sels.push({ canonicalKey: 'AWAY', label: `${awayTeam} (2)`, backOdds: dec });
          }
          if (sels.length !== 3) continue;
        } else if (sport === 'football' && cs === 7989 && (idAgg === 250 || soglia === '2.5')) {
          marketType = 'OVER_UNDER_25';
          marketLabel = 'Under/Over 2.5 Gol';
          for (const e of active) {
            const dec = normalizeDecimalOdd(e.quota)!;
            const d = String(e.descrizione ?? '').trim().toUpperCase();
            if (d.includes('UNDER') || (!d && e.codiceEsito === 1)) sels.push({ canonicalKey: 'UNDER_25', label: 'Under 2.5', backOdds: dec });
            else if (d.includes('OVER') || (!d && e.codiceEsito === 2)) sels.push({ canonicalKey: 'OVER_25', label: 'Over 2.5', backOdds: dec });
          }
          if (sels.length !== 2) continue;
        } else if (sport === 'football' && cs === 18) {
          marketType = 'BTTS';
          marketLabel = 'Goal / NoGoal';
          for (const e of active) {
            const dec = normalizeDecimalOdd(e.quota)!;
            const d = String(e.descrizione ?? '').trim().toUpperCase();
            if (d === 'GOAL' || d === 'GOL' || d === 'GG' || d === 'SI' || d === 'SÌ' || (!d && e.codiceEsito === 1)) {
              sels.push({ canonicalKey: 'BTTS_YES', label: 'Goal (Sì)', backOdds: dec });
            } else if (d === 'NOGOAL' || d === 'NO GOAL' || d === 'NG' || d === 'NO' || (!d && e.codiceEsito === 2)) {
              sels.push({ canonicalKey: 'BTTS_NO', label: 'NoGoal (No)', backOdds: dec });
            }
          }
          if (sels.length !== 2) continue;
        } else if ((sport === 'tennis' || sport === 'basketball') && (cs === 110 || cs === 20540) && idAgg === 0) {
          marketType = 'H2H';
          marketLabel = 'Testa a Testa';
          for (const e of active) {
            const dec = normalizeDecimalOdd(e.quota)!;
            const d = String(e.descrizione ?? '').trim().toUpperCase();
            if (d === '1' || e.codiceEsito === 1) sels.push({ canonicalKey: 'HOME', label: `${homeTeam} (1)`, backOdds: dec });
            else if (d === '2' || e.codiceEsito === 2) sels.push({ canonicalKey: 'AWAY', label: `${awayTeam} (2)`, backOdds: dec });
          }
          if (sels.length !== 2) continue;
        }

        if (!marketType) continue;
        const dk = `${eventId}|${marketType}`;
        if (seen.has(dk)) continue;
        seen.add(dk);
        out.push({
          sourceId,
          sourceName,
          sourceKind: 'bookmaker',
          sport,
          league,
          eventId,
          eventName: `${homeTeam} - ${awayTeam}`,
          homeTeam,
          awayTeam,
          startTime: startIso,
          marketType,
          marketLabel,
          selections: sels,
          eventUrl: siteUrl,
          scrapedAt,
          cacheAgeSec: 0,
          isAggregator: false,
        });
      }
    }
  }

  return out;
}

// ============================================================================
// 3. DYNAMIC SINGLE-BOOKMAKER CHROMIUM SESSION MANAGER
// ============================================================================

export interface ChromiumWindowAdapter {
  loadUrl(url: string, timeoutMs: number): Promise<{ docStatus: number; loadError: string | null; title: string }>;
  evalJson<T>(script: string, timeoutMs: number): Promise<T>;
  getCapturedJsonUrls(): string[];
  getBlockedApiCount?(): number;
  clearCapturedJsonUrls(): void;
  setVisible(visible: boolean): void;
  isVisible(): boolean;
  destroy(): void;
  isDestroyed(): boolean;
}

const STATIC_ASSET_URL_RE =
  /\.(js|mjs|css|png|jpe?g|gif|svg|webp|woff2?|ttf|eot|ico|map|html|htm|m3u8|ts)(\?|$)/i;
const TRACKER_URL_RE =
  /google|facebook|analytics|onetrust|cookielaw|cookiebot|sentry|datadog|clarity|hotjar|criteo|doubleclick|optimove|seondfresolver|zerolatency/i;
const ODDS_API_URL_RE =
  /palinsesto|scheda|odds|quote|event|avveniment|scommess|meeting|sport-schedule|sportservice|pregame|getProgram|getOverview/i;

function getResponseContentType(headers: Record<string, string[]> | undefined): string {
  if (!headers) return '';
  for (const [k, vals] of Object.entries(headers)) {
    if (k.toLowerCase() === 'content-type' && Array.isArray(vals) && vals.length > 0) {
      return String(vals[0] ?? '').toLowerCase();
    }
  }
  return '';
}

function createElectronWindowAdapter(
  partitionName: string,
  initialVisible: boolean,
  onUserHide: () => void
): ChromiumWindowAdapter {
  // Lazy-require Electron so pure Vitest runs in Node without Electron runtime
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { BrowserWindow, session } = require('electron') as typeof import('electron');
  const ses = session.fromPartition(partitionName);
  const capturedUrls = new Set<string>();
  let latestMainDocStatus = 0;
  let blockedApiCount = 0;
  let forceClosing = false;

  ses.webRequest.onCompleted((details) => {
    if (details.resourceType === 'mainFrame') {
      latestMainDocStatus = details.statusCode;
    }
    const isApiResource = details.resourceType === 'xhr' || details.resourceType === 'other';
    if (!isApiResource || TRACKER_URL_RE.test(details.url) || STATIC_ASSET_URL_RE.test(details.url)) {
      return;
    }
    if (
      (details.statusCode === 403 || details.statusCode === 429) &&
      ODDS_API_URL_RE.test(details.url)
    ) {
      blockedApiCount += 1;
      return;
    }
    if (
      details.method === 'GET' &&
      details.statusCode === 200 &&
      ODDS_API_URL_RE.test(details.url)
    ) {
      const ct = getResponseContentType(details.responseHeaders);
      if (ct && !ct.includes('json')) return;
      if (capturedUrls.size < 60) {
        capturedUrls.add(details.url);
      }
    }
  });

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    show: initialVisible,
    title: 'OddsPulse Pro — Sessione Browser Diretta Bookmaker',
    autoHideMenuBar: true,
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.webContents.setAudioMuted(true);

  win.on('close', (e) => {
    if (!forceClosing && !win.isDestroyed()) {
      e.preventDefault();
      win.hide();
      onUserHide();
    }
  });

  return {
    async loadUrl(url: string, timeoutMs: number) {
      if (win.isDestroyed()) {
        return { docStatus: 0, loadError: 'ERR_WINDOW_DESTROYED', title: '' };
      }
      latestMainDocStatus = 0;
      blockedApiCount = 0;
      capturedUrls.clear();
      let loadError: string | null = null;
      await Promise.race([
        win.loadURL(url).catch((err: unknown) => {
          loadError = err instanceof Error ? err.message : String(err);
        }),
        new Promise<void>((r) => setTimeout(r, timeoutMs)),
      ]);
      // Brief settle window for initial SPA XHR requests
      if (!loadError && !win.isDestroyed()) {
        await new Promise<void>((r) => setTimeout(r, 2200));
      }
      const title = win.isDestroyed() ? '' : win.webContents.getTitle() || '';
      return { docStatus: latestMainDocStatus, loadError, title };
    },
    async evalJson<T>(script: string, timeoutMs: number): Promise<T> {
      if (win.isDestroyed()) throw new Error('Finestra sessione Chromium chiusa');
      return await Promise.race([
        win.webContents.executeJavaScript(script, true) as Promise<T>,
        new Promise<T>((_res, rej) =>
          setTimeout(() => rej(new Error('Timeout lettura sessione Chromium')), timeoutMs)
        ),
      ]);
    },
    getCapturedJsonUrls() {
      return Array.from(capturedUrls);
    },
    getBlockedApiCount() {
      return blockedApiCount;
    },
    clearCapturedJsonUrls() {
      capturedUrls.clear();
    },
    setVisible(visible: boolean) {
      if (win.isDestroyed()) return;
      if (visible) {
        win.show();
        win.focus();
      } else {
        win.hide();
      }
    },
    isVisible() {
      return !win.isDestroyed() && win.isVisible();
    },
    destroy() {
      forceClosing = true;
      try {
        ses.webRequest.onCompleted(null);
      } catch {
        // Ignore cleanup errors
      }
      if (!win.isDestroyed()) {
        win.destroy();
      }
    },
    isDestroyed() {
      return win.isDestroyed();
    },
  };
}

export class ChromiumBookmakerSessionManager {
  private targetSourceId: SourceId | null = null;
  private windowVisible = false;
  private adapter: ChromiumWindowAdapter | null = null;
  private warmedSourceId: SourceId | null = null;
  private warmPromise: Promise<boolean> | null = null;
  private warmPromiseSeq = -1;
  private switchSeq = 0;
  private state: ChromiumSessionState = 'disabled';
  private marketsCount = 0;
  private eventsCount = 0;
  private latencyMs = 0;
  private lastScrapedAt: number | null = null;
  private statusMessage: string | null = null;
  private usingFallbackAggregator = false;
  private eurobetMenuCache = new Map<string, { fetchedAt: number; meetings: Array<{ meetingSlug: string; league: string }> }>();
  private createAdapter: (
    partitionName: string,
    initialVisible: boolean,
    onUserHide: () => void
  ) => ChromiumWindowAdapter;
  private onStatusChange?: () => void;

  constructor(opts?: {
    onStatusChange?: () => void;
    createAdapter?: (
      partitionName: string,
      initialVisible: boolean,
      onUserHide: () => void
    ) => ChromiumWindowAdapter;
  }) {
    this.onStatusChange = opts?.onStatusChange;
    this.createAdapter = opts?.createAdapter ?? createElectronWindowAdapter;
  }

  public getTargetSourceId(): SourceId | null {
    return this.targetSourceId;
  }

  public getStatus(): ChromiumSessionStatus {
    const profile = this.targetSourceId ? CHROMIUM_BOOKMAKER_PROFILES[this.targetSourceId] : null;
    return {
      targetSourceId: this.targetSourceId,
      targetSourceName: profile?.sourceName ?? null,
      state: this.targetSourceId ? this.state : 'disabled',
      windowVisible: Boolean(this.adapter && !this.adapter.isDestroyed() && this.windowVisible),
      marketsCount: this.marketsCount,
      eventsCount: this.eventsCount,
      latencyMs: this.latencyMs,
      lastScrapedAt: this.lastScrapedAt,
      statusMessage: this.statusMessage,
      usingFallbackAggregator: this.usingFallbackAggregator,
    };
  }

  private destroyActiveWindow() {
    if (this.adapter) {
      try {
        this.adapter.destroy();
      } catch {
        // Ignore teardown errors
      }
      this.adapter = null;
    }
    this.warmedSourceId = null;
    this.warmPromise = null;
    this.warmPromiseSeq = -1;
    this.eurobetMenuCache.clear();
  }

  public dispose() {
    this.switchSeq++;
    this.targetSourceId = null;
    this.windowVisible = false;
    this.state = 'disabled';
    this.statusMessage = null;
    this.usingFallbackAggregator = false;
    this.destroyActiveWindow();
  }

  /**
   * Dynamically switches (or disables when `null`) the single active Chromium bookmaker session
   * at runtime without restarting Electron, immediately freeing the previous BrowserWindow.
   */
  public setTargetBookmaker(nextSourceId: SourceId | null, autoWarm = true): ChromiumSessionStatus {
    const validId =
      nextSourceId && CHROMIUM_BOOKMAKER_PROFILES[nextSourceId] ? nextSourceId : null;
    if (validId === this.targetSourceId) {
      return this.getStatus();
    }

    const seq = ++this.switchSeq;
    this.destroyActiveWindow();
    this.targetSourceId = validId;
    this.marketsCount = 0;
    this.eventsCount = 0;
    this.latencyMs = 0;
    this.lastScrapedAt = null;
    this.usingFallbackAggregator = false;

    if (!validId) {
      this.windowVisible = false;
      this.state = 'disabled';
      this.statusMessage = null;
      this.onStatusChange?.();
      return this.getStatus();
    }

    const profile = CHROMIUM_BOOKMAKER_PROFILES[validId];
    this.state = 'warming';
    this.statusMessage = `Inizializzazione sessione Chromium per ${profile.sourceName}...`;
    this.onStatusChange?.();

    if (autoWarm) {
      void this.ensureWarmSession(validId, seq).catch(() => {});
    }
    return this.getStatus();
  }

  public setWindowVisible(visible: boolean): ChromiumSessionStatus {
    this.windowVisible = visible;
    if (this.adapter && !this.adapter.isDestroyed()) {
      this.adapter.setVisible(visible);
    }
    this.onStatusChange?.();
    return this.getStatus();
  }

  public async reloadSession(): Promise<ChromiumSessionStatus> {
    const current = this.targetSourceId;
    if (!current) return this.getStatus();
    const seq = ++this.switchSeq;
    this.destroyActiveWindow();
    this.state = 'warming';
    this.usingFallbackAggregator = false;
    this.statusMessage = `Ricaricamento sessione Chromium per ${CHROMIUM_BOOKMAKER_PROFILES[current].sourceName}...`;
    this.onStatusChange?.();
    await this.ensureWarmSession(current, seq).catch(() => {});
    return this.getStatus();
  }

  private async ensureWarmSession(sourceId: SourceId, expectedSeq: number): Promise<boolean> {
    const profile = CHROMIUM_BOOKMAKER_PROFILES[sourceId];
    if (!profile || this.switchSeq !== expectedSeq || this.targetSourceId !== sourceId) {
      return false;
    }

    if (this.adapter && !this.adapter.isDestroyed() && this.warmedSourceId === sourceId) {
      return this.state !== 'blocked';
    }

    if (this.adapter && !this.adapter.isDestroyed() && this.state === 'blocked') {
      return false;
    }

    // Coalesce concurrent warmup requests (e.g. setTargetBookmaker + immediate scrape cycle)
    // instead of tearing down an in-flight BrowserWindow mid-load.
    if (this.warmPromise && this.warmPromiseSeq === expectedSeq) {
      return await this.warmPromise;
    }

    const promise = (async (): Promise<boolean> => {
      this.destroyActiveWindow();
      this.state = 'warming';
      this.onStatusChange?.();

      const adapter = this.createAdapter(
        `persist:oddspulse-chromium-${sourceId}`,
        this.windowVisible,
        () => {
          this.windowVisible = false;
          this.onStatusChange?.();
        }
      );
      this.adapter = adapter;

      const { docStatus, loadError, title } = await adapter.loadUrl(profile.entryUrl, 9000);
      if (this.switchSeq !== expectedSeq || this.targetSourceId !== sourceId) {
        adapter.destroy();
        return false;
      }

      let pageInspection = { snippet: '', hasCaptchaFrame: false };
      if (!loadError && docStatus !== 403 && docStatus !== 429 && docStatus !== 503) {
        const rawInsp = await adapter
          .evalJson<{ snippet?: string; hasCaptchaFrame?: boolean } | null>(
            `(() => ({
              snippet: (document.body ? document.body.innerText : '').slice(0, 450),
              hasCaptchaFrame: Array.from(document.querySelectorAll('iframe')).some(f => /recaptcha|hcaptcha|turnstile|challenge/i.test(f.src || ''))
            }))()`,
            2500
          )
          .catch(() => null);
        if (rawInsp && typeof rawInsp === 'object') {
          pageInspection = {
            snippet: typeof rawInsp.snippet === 'string' ? rawInsp.snippet : '',
            hasCaptchaFrame: Boolean(rawInsp.hasCaptchaFrame),
          };
        }
      }

      const blockCheck = detectChromiumBlockOrChallenge({
        docStatus,
        loadError,
        title,
        bodySnippet: pageInspection.snippet,
        hasCaptchaFrame: pageInspection.hasCaptchaFrame,
        capturedApiCount: adapter.getCapturedJsonUrls().length,
        blockedApiCount: adapter.getBlockedApiCount?.() ?? 0,
      });

      if (blockCheck.blocked) {
        this.state = 'blocked';
        this.usingFallbackAggregator = true;
        this.statusMessage = blockCheck.reason;
        this.onStatusChange?.();
        return false;
      }

      this.warmedSourceId = sourceId;
      this.state = 'ready';
      this.usingFallbackAggregator = false;
      this.statusMessage = `Sessione Chromium pronta su ${profile.sourceName}`;
      this.onStatusChange?.();
      return true;
    })();

    this.warmPromise = promise;
    this.warmPromiseSeq = expectedSeq;
    try {
      return await promise;
    } finally {
      if (this.warmPromise === promise) {
        this.warmPromise = null;
        this.warmPromiseSeq = -1;
      }
    }
  }

  public async scrapeActiveBookmaker(params: {
    includeLive: boolean;
    filter?: TargetedScrapeFilter;
    signal?: AbortSignal;
  }): Promise<{
    sourceId: SourceId | null;
    markets: RawScrapedMarket[];
    latencyMs: number;
    usedFallback: boolean;
  }> {
    const sourceId = this.targetSourceId;
    if (!sourceId) {
      return { sourceId: null, markets: [], latencyMs: 0, usedFallback: false };
    }
    const profile = CHROMIUM_BOOKMAKER_PROFILES[sourceId];
    if (!profile) {
      return { sourceId: null, markets: [], latencyMs: 0, usedFallback: false };
    }

    throwIfAborted(params.signal);
    const seq = this.switchSeq;
    const started = Date.now();

    try {
      const ready = await this.ensureWarmSession(sourceId, seq);
      throwIfAborted(params.signal);

      if (!ready || !this.adapter || this.adapter.isDestroyed()) {
        return {
          sourceId,
          markets: [],
          latencyMs: Date.now() - started,
          usedFallback: true,
        };
      }

      this.state = 'scraping';
      this.onStatusChange?.();

      const markets =
        profile.driver === 'eurobet'
          ? await this.scrapeEurobetInSession(this.adapter, params, seq)
          : await this.scrapePassiveAdmInSession(this.adapter, profile, params, seq);

      if (this.switchSeq !== seq || this.targetSourceId !== sourceId) {
        return { sourceId, markets: [], latencyMs: Date.now() - started, usedFallback: true };
      }

      const latencyMs = Date.now() - started;
      this.latencyMs = latencyMs;
      this.lastScrapedAt = Date.now();

      if (markets.length === 0 && !params.filter?.eventHints?.length) {
        this.state = 'ready';
        this.marketsCount = 0;
        this.eventsCount = 0;
        this.usingFallbackAggregator = true;
        this.statusMessage = `Nessun flusso JSON diretto letto da ${profile.sourceName} — attivo fallback automatico su feed ADM.`;
        this.onStatusChange?.();
        return { sourceId, markets: [], latencyMs, usedFallback: true };
      }

      const uniqueEvents = new Set(markets.map((m) => m.eventId)).size;
      this.state = 'ready';
      this.marketsCount = markets.length;
      this.eventsCount = uniqueEvents;
      this.usingFallbackAggregator = false;
      this.statusMessage = `Attiva in tempo reale: ${markets.length} mercati diretti su ${uniqueEvents} eventi (${latencyMs}ms)`;
      this.onStatusChange?.();

      return { sourceId, markets, latencyMs, usedFallback: false };
    } catch (err) {
      if (params.signal?.aborted || isAbortError(err)) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (this.switchSeq === seq && this.targetSourceId === sourceId) {
        this.state = 'error';
        this.usingFallbackAggregator = true;
        this.statusMessage = `Errore sessione Chromium (${msg}) — attivo fallback automatico su feed ADM.`;
        this.onStatusChange?.();
      }
      return {
        sourceId,
        markets: [],
        latencyMs: Date.now() - started,
        usedFallback: true,
      };
    }
  }

  private async scrapeEurobetInSession(
    adapter: ChromiumWindowAdapter,
    params: { includeLive: boolean; filter?: TargetedScrapeFilter; signal?: AbortSignal },
    expectedSeq: number
  ): Promise<RawScrapedMarket[]> {
    const nowMs = Date.now();
    const needsFuture = Boolean(
      params.filter?.dateWindow && params.filter.dateWindow.endMs > nowMs + 48 * 3600_000
    );

    const sports: Array<{ sport: SportKey; slug: string; maxMeetings: number }> = [
      { sport: 'football', slug: 'calcio', maxMeetings: 26 },
      { sport: 'tennis', slug: 'tennis', maxMeetings: 10 },
      { sport: 'basketball', slug: 'basket', maxMeetings: 10 },
    ];
    const activeSports =
      params.filter?.sports && params.filter.sports.length > 0
        ? sports.filter((s) => params.filter!.sports!.includes(s.sport))
        : sports;

    const meetingJobs: Array<{ sport: SportKey; sportSlug: string; meetingSlug: string }> = [];

    for (const sp of activeSports) {
      throwIfAborted(params.signal);
      if (this.switchSeq !== expectedSeq) return [];
      const cached = this.eurobetMenuCache.get(sp.slug);
      let meetings: Array<{ meetingSlug: string; league: string }>;
      if (cached && nowMs - cached.fetchedAt < 90_000) {
        meetings = cached.meetings;
      } else {
        const menuPayload = await adapter.evalJson<unknown>(
          `(async () => {
            try {
              const r = await fetch(${JSON.stringify(
                `https://www.eurobet.it/prematch-menu-service/api/v2/sport-schedule/services/sport-list/${sp.slug}`
              )}, {
                headers: {
                  'X-Requested-With': 'XMLHttpRequest',
                  Accept: 'application/json',
                  'x-eb-accept-language': 'it_IT',
                  'x-eb-marketid': '5',
                  'x-eb-platformid': '1'
                }
              });
              return r.ok ? await r.json() : null;
            } catch {
              return null;
            }
          })()`,
          6500
        );
        meetings = selectEurobetMeetings(menuPayload, sp.slug, 32, needsFuture);
        if (meetings.length > 0) {
          this.eurobetMenuCache.set(sp.slug, { fetchedAt: Date.now(), meetings });
        }
      }

      for (const m of meetings.slice(0, sp.maxMeetings)) {
        meetingJobs.push({ sport: sp.sport, sportSlug: sp.slug, meetingSlug: m.meetingSlug });
      }
    }

    if (meetingJobs.length === 0) return [];

    const allMarkets: RawScrapedMarket[] = [];
    const seen = new Set<string>();
    const BATCH_SIZE = 6;

    for (let i = 0; i < meetingJobs.length; i += BATCH_SIZE) {
      throwIfAborted(params.signal);
      if (this.switchSeq !== expectedSeq) return [];
      const slice = meetingJobs.slice(i, i + BATCH_SIZE);
      const urls = slice.map(
        (j) =>
          `https://www.eurobet.it/detail-service/sport-schedule/services/meeting/${j.sportSlug}/${j.meetingSlug}?prematch=1&live=${
            params.includeLive ? 1 : 0
          }`
      );

      const rawBatchPayloads = await adapter
        .evalJson<unknown>(
          `(async () => {
            const urls = ${JSON.stringify(urls)};
            const out = new Array(urls.length).fill(null);
            await Promise.all(urls.map(async (u, i) => {
              try {
                const r = await fetch(u, {
                  headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    Accept: 'application/json',
                    'x-eb-accept-language': 'it_IT',
                    'x-eb-marketid': '5',
                    'x-eb-platformid': '1'
                  }
                });
                if (r.ok) out[i] = await r.json();
              } catch {
                out[i] = null;
              }
            }));
            return out;
          })()`,
          9000
        )
        .catch(() => []);
      const batchPayloads = Array.isArray(rawBatchPayloads) ? rawBatchPayloads : [];

      const scrapedAt = Date.now();
      for (let idx = 0; idx < slice.length; idx++) {
        const job = slice[idx];
        const extracted = parseEurobetMeetingPayload({
          payload: batchPayloads?.[idx],
          sport: job.sport,
          sportSlug: job.sportSlug,
          meetingSlug: job.meetingSlug,
          includeLive: params.includeLive,
          nowMs,
          filter: params.filter,
          scrapedAt,
        });
        for (const m of extracted) {
          const dk = `${m.eventId}|${m.marketType}`;
          if (!seen.has(dk)) {
            seen.add(dk);
            allMarkets.push(m);
          }
        }
      }
    }

    return allMarkets;
  }

  private async scrapePassiveAdmInSession(
    adapter: ChromiumWindowAdapter,
    profile: ChromiumBookmakerProfile,
    params: { includeLive: boolean; filter?: TargetedScrapeFilter; signal?: AbortSignal },
    expectedSeq: number
  ): Promise<RawScrapedMarket[]> {
    const urls = adapter.getCapturedJsonUrls().slice(0, 20);
    if (urls.length === 0 || this.switchSeq !== expectedSeq) return [];

    // Wrap in an async IIFE so Electron always awaits a native V8 Promise even on Angular/Zone.js
    // pages (where `window.Promise` is patched to `ZoneAwarePromise`, which executeJavaScript does not unwrap).
    const rawPayloads = await adapter
      .evalJson<unknown>(
        `(async () => {
          const urls = ${JSON.stringify(urls)};
          const results = [];
          for (const u of urls) {
            try {
              const r = await fetch(u, { credentials: 'include', headers: { Accept: 'application/json' } });
              if (!r.ok) continue;
              const ct = (r.headers.get('content-type') || '').toLowerCase();
              if (ct && !ct.includes('json') && !ct.includes('text/plain')) continue;
              results.push(await r.json());
            } catch {
              // Ignore non-JSON or blocked individual endpoints
            }
          }
          return results;
        })()`,
        8000
      )
      .catch(() => []);

    const payloads = Array.isArray(rawPayloads) ? rawPayloads : [];

    const nowMs = Date.now();
    const scrapedAt = Date.now();
    const out: RawScrapedMarket[] = [];
    const seen = new Set<string>();

    for (const payload of payloads) {
      if (!payload) continue;
      const extracted = parseGenericSogeiAdmJsonPayload({
        payload,
        sourceId: profile.sourceId,
        sourceName: profile.sourceName,
        siteUrl: profile.siteUrl,
        includeLive: params.includeLive,
        nowMs,
        filter: params.filter,
        scrapedAt,
      });
      for (const m of extracted) {
        const dk = `${m.eventId}|${m.marketType}`;
        if (!seen.has(dk)) {
          seen.add(dk);
          out.push(m);
        }
      }
    }

    return out;
  }

  /**
   * Instant (~120-250ms) single-event live verification directly inside the active Chromium session
   * when the row's bookmaker matches `targetSourceId` and session is operational.
   */
  public async verifyActiveBookmakerEvent(params: {
    sourceId: SourceId;
    eventId: string;
    sport: SportKey;
    marketType: MarketType;
    homeTeam: string;
    awayTeam: string;
    startTime: string;
    includeLive: boolean;
    metadata?: Record<string, string>;
  }): Promise<{ market: RawScrapedMarket | null; latencyMs: number } | null> {
    if (
      this.targetSourceId !== params.sourceId ||
      !this.adapter ||
      this.adapter.isDestroyed() ||
      this.state === 'blocked'
    ) {
      return null;
    }

    const started = Date.now();

    if (
      params.sourceId === 'eurobet_it' &&
      params.metadata?.sportSlug &&
      params.metadata?.meetingSlug &&
      params.metadata?.eventAlias
    ) {
      const { sportSlug, meetingSlug, eventAlias } = params.metadata;
      const evUrl = `https://www.eurobet.it/detail-service/sport-schedule/services/event/${encodeURIComponent(
        sportSlug
      )}/${encodeURIComponent(meetingSlug)}/${encodeURIComponent(eventAlias)}?prematch=1&live=${
        params.includeLive ? 1 : 0
      }`;

      const payload = await this.adapter
        .evalJson<EurobetMeetingPayload | null>(
          `(async () => {
            try {
              const r = await fetch(${JSON.stringify(evUrl)}, {
                headers: {
                  'X-Requested-With': 'XMLHttpRequest',
                  Accept: 'application/json',
                  'x-eb-accept-language': 'it_IT',
                  'x-eb-marketid': '5',
                  'x-eb-platformid': '1'
                }
              });
              return r.ok ? await r.json() : null;
            } catch {
              return null;
            }
          })()`,
          6000
        )
        .catch(() => null);

      if (!payload?.result?.betGroupList) {
        return { market: null, latencyMs: Date.now() - started };
      }

      const evInfo: EurobetEventInfo = payload.result.eventInfo ?? {
        eventData: Date.parse(params.startTime) || Date.now(),
        aliasUrl: eventAlias,
        teamHome: { description: params.homeTeam },
        teamAway: { description: params.awayTeam },
      };
      const extracted = extractEurobetItemMarkets({
        sport: params.sport,
        sportSlug,
        meetingSlug,
        evInfo,
        betGroups: payload.result.betGroupList,
        scrapedAt: Date.now(),
      });
      return {
        market: extracted.find((m) => m.marketType === params.marketType) ?? null,
        latencyMs: Date.now() - started,
      };
    }

    return null;
  }
}
