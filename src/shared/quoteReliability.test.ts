import { describe, expect, it } from 'vitest';
import {
  evaluateAggregatorQuoteStaleness,
  formatAggregatorSourceTooltip,
  formatSuspectStaleTooltip,
  isAggregatorSourceId,
  isChromiumEligibleBookmaker,
  isChromiumVerifiedBookmaker,
  reevaluateRowStalenessAfterVerify,
} from './quoteReliability';

describe('quoteReliability — aggregator staleness & cross-market consensus', () => {
  it('identifies aggregator vs direct bookmaker SourceIds and Chromium-eligible bookmakers accurately', () => {
    expect(isAggregatorSourceId('snai_it')).toBe(true);
    expect(isAggregatorSourceId('sisal_it')).toBe(true);
    expect(isAggregatorSourceId('goldbet_it')).toBe(true);
    expect(isAggregatorSourceId('eurobet_it')).toBe(true);
    expect(isAggregatorSourceId('the_odds_api')).toBe(true);

    expect(isChromiumEligibleBookmaker('eurobet_it')).toBe(true);
    expect(isChromiumEligibleBookmaker('snai_it')).toBe(true);
    expect(isChromiumEligibleBookmaker('the_odds_api')).toBe(false);
    expect(isChromiumVerifiedBookmaker('eurobet_it')).toBe(true);
    expect(isChromiumVerifiedBookmaker('goldbet_it')).toBe(false);
    expect(isChromiumVerifiedBookmaker('snai_it')).toBe(false);

    // Direct native HTTP connectors (including newly migrated XSport ADM bookmakers)
    expect(isAggregatorSourceId('pokerstars_it')).toBe(false);
    expect(isAggregatorSourceId('giocodigitale_it')).toBe(false);
    expect(isAggregatorSourceId('888sport_it')).toBe(false);
    expect(isAggregatorSourceId('netbet_it')).toBe(false);
    expect(isAggregatorSourceId('betsson_it')).toBe(false);
    expect(isAggregatorSourceId('domusbet_it')).toBe(false);
    expect(isAggregatorSourceId('daznbet_it')).toBe(false);
    expect(isAggregatorSourceId('williamhill_it')).toBe(false);
    expect(isAggregatorSourceId('pinnacle')).toBe(false);
    expect(isAggregatorSourceId('betfair_exchange')).toBe(false);
    expect(isChromiumEligibleBookmaker('domusbet_it')).toBe(false);
    expect(isChromiumEligibleBookmaker('williamhill_it')).toBe(false);
  });

  it('never flags direct non-aggregator bookmaker quotes even at high surebet ratings', () => {
    const res = evaluateAggregatorQuoteStaleness({
      isAggregator: false,
      backOdds: 2.1,
      layOdds: 2.0,
      ratingNormal: 102.3,
      rawRating: 105,
      directSoftBookOdds: [1.85, 1.86],
      peerAggregatorOdds: [1.84],
    });
    expect(res.suspectStale).toBe(false);
  });

  it('flags SNAI aggregator quote at ~97% rating when direct live bookmakers already dropped', () => {
    const res = evaluateAggregatorQuoteStaleness({
      isAggregator: true,
      backOdds: 1.96,
      layOdds: 1.98,
      ratingNormal: 96.73,
      rawRating: 98.99,
      pinnacleOdds: 1.88,
      directSoftBookOdds: [1.84, 1.85], // PokerStars & 888sport already dropped to 1.84-1.85
      peerAggregatorOdds: [1.85, 1.83],
    });
    expect(res.suspectStale).toBe(true);
    expect(res.consensusOdds).toBe(1.85);
  });

  it('does NOT flag a genuine high-rating SNAI quote when direct live bookmakers confirm the price neighborhood', () => {
    const res = evaluateAggregatorQuoteStaleness({
      isAggregator: true,
      backOdds: 1.95,
      layOdds: 1.98,
      ratingNormal: 96.24,
      rawRating: 98.48,
      pinnacleOdds: 1.96,
      directSoftBookOdds: [1.91, 1.93], // Direct books are right alongside SNAI
      peerAggregatorOdds: [1.92],
    });
    expect(res.suspectStale).toBe(false);
  });

  it('does NOT trigger a false positive when a single direct soft book is stingy but sharp Pinnacle confirms the higher line', () => {
    const res = evaluateAggregatorQuoteStaleness({
      isAggregator: true,
      backOdds: 1.95,
      layOdds: 1.98,
      ratingNormal: 96.24,
      rawRating: 98.48,
      pinnacleOdds: 1.96,
      directSoftBookOdds: [1.8], // Single conservative soft book
      peerAggregatorOdds: [],
    });
    expect(res.suspectStale).toBe(false);
  });

  it('catches twin lagging aggregator feeds (e.g. GoldBet + Lottomatica) via peer median when >=3 peers already dropped', () => {
    const res = evaluateAggregatorQuoteStaleness({
      isAggregator: true,
      backOdds: 2.02,
      layOdds: 2.04,
      ratingNormal: 96.7,
      rawRating: 99.02,
      directSoftBookOdds: [],
      peerAggregatorOdds: [2.02, 1.84, 1.85, 1.83], // Twin still at 2.02, 3 other books at 1.83-1.85
    });
    expect(res.suspectStale).toBe(true);
    expect(res.consensusOdds).toBe(1.85);
  });

  it('flags uncorroborated aggregator surebets (>100.8% raw) when no direct bookmaker is present', () => {
    const res = evaluateAggregatorQuoteStaleness({
      isAggregator: true,
      backOdds: 2.1,
      layOdds: 2.02,
      ratingNormal: 101.6,
      rawRating: 103.96,
      directSoftBookOdds: [],
      peerAggregatorOdds: [],
    });
    expect(res.suspectStale).toBe(true);
    expect(res.consensusOdds).toBe(2.02);
  });

  it('clears suspectStale after live verification if the aggregator quote finally dropped to market consensus', () => {
    const cleared = reevaluateRowStalenessAfterVerify({
      isAggregator: true,
      backOdds: 1.85,
      layOdds: 1.98,
      ratingNormal: 91.3,
      rawRating: 93.4,
      previousConsensusOdds: 1.85,
    });
    expect(cleared.suspectStale).toBe(false);

    const stillStale = reevaluateRowStalenessAfterVerify({
      isAggregator: true,
      backOdds: 1.96,
      layOdds: 1.94,
      ratingNormal: 98.7,
      rawRating: 101.03,
      previousConsensusOdds: 1.85,
    });
    expect(stillStale.suspectStale).toBe(true);
    expect(stillStale.consensusOdds).toBe(1.85);
  });

  it('formats actionable Italian tooltips with consensus odds', () => {
    const tip = formatSuspectStaleTooltip({
      bookmakerName: 'SNAI.it',
      backOdds: 2.05,
      consensusOdds: 1.86,
    });
    expect(tip).toContain('SNAI.it @2.05');
    expect(tip).toContain('@1.86');
    expect(formatAggregatorSourceTooltip('SNAI.it')).toContain('SNAI.it');
  });
});
