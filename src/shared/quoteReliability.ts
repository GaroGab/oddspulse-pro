import { round2 } from './math';
import type { SourceId } from './types';

/**
 * ADM bookmakers eligible to be assigned to the single dynamic Electron Chromium session
 * (those not already served by a dedicated plain-HTTP real-time connector).
 */
export const CHROMIUM_ELIGIBLE_BOOKMAKER_IDS: ReadonlyArray<SourceId> = [
  'eurobet_it',
  'snai_it',
  'sisal_it',
  'goldbet_it',
  'lottomatica_it',
  'betflag_it',
  'planetwin365_it',
  'bet365_it',
];

/**
 * Subset of `CHROMIUM_ELIGIBLE_BOOKMAKER_IDS` verified live in standard Electron Chromium
 * to serve direct real-time JSON odds without Akamai/WAF blocking.
 */
export const CHROMIUM_VERIFIED_BOOKMAKER_IDS: ReadonlyArray<SourceId> = ['eurobet_it'];

/**
 * Bookmakers whose default HTTP quotes are ingested via an external odds-comparison aggregator
 * (Diretta/Flashscore GraphQL or The Odds API) unless overridden by an active Chromium session.
 */
export const AGGREGATOR_BOOKMAKER_IDS: ReadonlySet<SourceId> = new Set<SourceId>([
  ...CHROMIUM_ELIGIBLE_BOOKMAKER_IDS,
  'the_odds_api',
]);

export function isChromiumEligibleBookmaker(sourceId: SourceId): boolean {
  return CHROMIUM_ELIGIBLE_BOOKMAKER_IDS.includes(sourceId);
}

export function isChromiumVerifiedBookmaker(sourceId: SourceId): boolean {
  return CHROMIUM_VERIFIED_BOOKMAKER_IDS.includes(sourceId);
}

export function isAggregatorSourceId(sourceId: SourceId): boolean {
  return AGGREGATOR_BOOKMAKER_IDS.has(sourceId);
}

export interface AggregatorStalenessInput {
  isAggregator: boolean;
  backOdds: number;
  layOdds: number;
  ratingNormal: number;
  rawRating: number;
  /** Direct real-time Pinnacle back quote on the same outcome, if available */
  pinnacleOdds?: number;
  /** Direct real-time soft bookmakers' back quotes on the same outcome (PokerStars, Gioco Digitale, Kambi, XSport, Betfair SB) */
  directSoftBookOdds: readonly number[];
  /** Other aggregator bookmakers' back quotes on the same outcome (excluding the evaluated bookmaker itself) */
  peerAggregatorOdds: readonly number[];
  /** Upstream HTTP cache age in seconds, if reported */
  cacheAgeSec?: number;
}

export interface AggregatorStalenessAssessment {
  suspectStale: boolean;
  /** Reference live market consensus / best direct quote showing why this quote looks out-of-market */
  consensusOdds?: number;
}

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Detects "phantom" high-rating rows caused by upstream aggregator propagation lag
 * (e.g. SNAI/Sisal/GoldBet quotes that already dropped on the real bookmaker site
 * while Diretta/Flashscore still serves the previous higher price).
 *
 * Direct native scrapers (`isAggregator === false`) always return `{ suspectStale: false }`.
 */
export function evaluateAggregatorQuoteStaleness(
  input: AggregatorStalenessInput
): AggregatorStalenessAssessment {
  const {
    isAggregator,
    backOdds,
    layOdds,
    ratingNormal,
    rawRating,
    pinnacleOdds,
    directSoftBookOdds,
    peerAggregatorOdds,
    cacheAgeSec = 0,
  } = input;

  if (!isAggregator || backOdds <= 1.01 || layOdds <= 1.01) {
    return { suspectStale: false };
  }

  // Only flag quotes in the actionable high-rating band where stale-feed selection bias occurs
  if (rawRating < 96.0 && ratingNormal < 95.5) {
    return { suspectStale: false };
  }

  const validDirectSoft = directSoftBookOdds.filter((o) => Number.isFinite(o) && o > 1.01);
  const validPin =
    pinnacleOdds !== undefined && Number.isFinite(pinnacleOdds) && pinnacleOdds > 1.01
      ? pinnacleOdds
      : undefined;

  // 1. Compare against real-time direct soft bookmakers (same ~5-6.5% ADM margin tier, zero aggregator lag)
  if (validDirectSoft.length > 0) {
    const bestDirectSoft = Math.max(...validDirectSoft);
    const impliedGap = 1 / bestDirectSoft - 1 / backOdds;
    const oddsRatio = backOdds / bestDirectSoft;

    if (validDirectSoft.length >= 2) {
      if ((impliedGap >= 0.02 && oddsRatio >= 1.032) || oddsRatio >= 1.055) {
        return { suspectStale: true, consensusOdds: round2(bestDirectSoft) };
      }
    } else {
      // Single direct soft bookmaker: avoid false positives if sharp Pinnacle confirms the higher price
      const confirmedByPinnacle = validPin !== undefined && backOdds <= validPin * 1.015;
      if (
        !confirmedByPinnacle &&
        ((impliedGap >= 0.024 && oddsRatio >= 1.038) || oddsRatio >= 1.062)
      ) {
        return { suspectStale: true, consensusOdds: round2(bestDirectSoft) };
      }
    }
  }

  // 2. Compare against sharp direct Pinnacle (~2% margin): a soft ADM bookmaker beating Pinnacle
  //    meaningfully while also sitting at high rating vs Exchange is a strong stale-feed signal.
  if (validPin !== undefined) {
    const pinGap = 1 / validPin - 1 / backOdds;
    const pinRatio = backOdds / validPin;
    if ((pinGap >= 0.015 && pinRatio >= 1.026) || pinRatio >= 1.045) {
      return { suspectStale: true, consensusOdds: round2(validPin) };
    }
  }

  // 3. Compare against broader peer bookmaker consensus (handles matches with mostly ADM feeds,
  //    including twin feeds like GoldBet+Lottomatica via median when >=3 peers already dropped).
  const validPeers = [
    ...validDirectSoft,
    ...(validPin !== undefined ? [validPin] : []),
    ...peerAggregatorOdds.filter((o) => Number.isFinite(o) && o > 1.01),
  ];

  if (validPeers.length >= 2) {
    const bestPeer = Math.max(...validPeers);
    const bestGap = 1 / bestPeer - 1 / backOdds;
    const bestRatio = backOdds / bestPeer;
    if ((bestGap >= 0.022 && bestRatio >= 1.038) || bestRatio >= 1.06) {
      return { suspectStale: true, consensusOdds: round2(bestPeer) };
    }

    if (validPeers.length >= 3) {
      const medianPeer = computeMedian(validPeers);
      const medGap = 1 / medianPeer - 1 / backOdds;
      const medRatio = backOdds / medianPeer;
      if ((medGap >= 0.03 && medRatio >= 1.052) || medRatio >= 1.08) {
        return { suspectStale: true, consensusOdds: round2(medianPeer) };
      }
    }
  }

  // 4. Uncorroborated aggregator surebet or aged cache when no direct bookmaker confirms the line
  if (validDirectSoft.length === 0 && validPin === undefined) {
    if (rawRating >= 100.8) {
      return { suspectStale: true, consensusOdds: round2(layOdds) };
    }
    if (cacheAgeSec >= 90 && (rawRating >= 97.0 || ratingNormal >= 96.0)) {
      return { suspectStale: true };
    }
  }

  return { suspectStale: false };
}

/**
 * Re-evaluates staleness on a single Oddsmatcher row after live quote verification
 * (`verifyRowQuotes`), clearing the flag if the aggregator finally updated down to market
 * or raising it if the live Exchange dropped further while the aggregator stayed frozen.
 */
export function reevaluateRowStalenessAfterVerify(params: {
  isAggregator: boolean;
  backOdds: number;
  layOdds: number;
  ratingNormal: number;
  rawRating: number;
  previousConsensusOdds?: number;
  cacheAgeSec?: number;
}): AggregatorStalenessAssessment {
  const {
    isAggregator,
    backOdds,
    layOdds,
    ratingNormal,
    rawRating,
    previousConsensusOdds,
    cacheAgeSec = 0,
  } = params;

  if (!isAggregator || backOdds <= 1.01 || layOdds <= 1.01) {
    return { suspectStale: false };
  }
  if (rawRating < 96.0 && ratingNormal < 95.5) {
    return { suspectStale: false };
  }

  if (previousConsensusOdds && previousConsensusOdds > 1.01) {
    const gap = 1 / previousConsensusOdds - 1 / backOdds;
    const ratio = backOdds / previousConsensusOdds;
    if ((gap >= 0.02 && ratio >= 1.032) || ratio >= 1.055) {
      return { suspectStale: true, consensusOdds: previousConsensusOdds };
    }
    return { suspectStale: false };
  }

  if (rawRating >= 100.8) {
    return { suspectStale: true, consensusOdds: round2(layOdds) };
  }
  if (cacheAgeSec >= 90 && (rawRating >= 97.0 || ratingNormal >= 96.0)) {
    return { suspectStale: true };
  }
  return { suspectStale: false };
}

export function formatSuspectStaleTooltip(params: {
  bookmakerName: string;
  backOdds: number;
  consensusOdds?: number;
}): string {
  const fmt = (n: number) => n.toFixed(2);
  if (params.consensusOdds && params.consensusOdds > 1.01) {
    return `Attenzione: quota fuori mercato (feed aggregatore) • ${params.bookmakerName} @${fmt(
      params.backOdds
    )} stacca i bookmaker diretti live (~@${fmt(
      params.consensusOdds
    )}). Probabile calo quota già avvenuto sul sito e non ancora recepito dal feed.`;
  }
  return `Attenzione: quota sospetta da feed aggregatore • ${params.bookmakerName} @${fmt(
    params.backOdds
  )} risulta disallineata rispetto all'Exchange live senza conferme da fonti dirette. Verifica sul sito prima di bancare.`;
}

export function formatAggregatorSourceTooltip(bookmakerName: string): string {
  return `Fonte via aggregatore ADM • Le quote di ${bookmakerName} provengono da feed comparatore esterno e possono avere alcuni minuti di ritardo rispetto al sito ufficiale.`;
}
