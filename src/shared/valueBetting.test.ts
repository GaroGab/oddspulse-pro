import { describe, expect, it } from 'vitest';
import type { BackMarketGroup, DevigMethod, ScrapeSnapshot } from './types';
import { VALUE_BETTING_GUIDES } from './valueBettingGuides';
import {
  americanToDecimalOdds,
  applyStealthRounding,
  calculateClv,
  calculateKelly,
  calculateSkillSignificanceHeterogeneous,
  calculateSkillSignificanceHomogeneous,
  computeEvPct,
  computeEvPctFromFairOdds,
  computeExchangeMidpointProb,
  convertFromDecimalOdds,
  devigAllMethods,
  devigOdds,
  runMonteCarloSimulation,
} from './valueBettingMath';
import { findValueBets } from './valueBettingMatcher';
import {
  computeValueBetRealizedProfit,
  computeValueTrackerAnalytics,
  createValueBetRecord,
  exportValueTrackerToCsv,
  exportValueTrackerToJson,
  mergeValueBets,
  parseValueTrackerImportJson,
} from './valueTracker';

describe('Value Betting — Devigging Engines (5 Models)', () => {
  const methods: DevigMethod[] = ['shin', 'power', 'odds_ratio', 'multiplicative', 'additive'];

  it('normalizes fair probabilities to sum exactly to 1 across all 5 models (2-way & 3-way)', () => {
    const markets = [
      [1.91, 1.91],
      [1.45, 4.7, 7.5],
      [1.22, 4.4],
      [2.8, 3.3, 4.2, 6.5],
    ];

    for (const odds of markets) {
      for (const m of methods) {
        const res = devigOdds(odds, m);
        expect(res.valid).toBe(true);
        const sum = res.fairProbs.reduce((a, b) => a + b, 0);
        expect(sum).toBeCloseTo(1, 5);
        expect(res.fairOdds.length).toBe(odds.length);
        res.fairOdds.forEach((fo) => expect(fo).toBeGreaterThan(1));
      }
    }
  });

  it('satisfies exact Shin symmetry on balanced 2-way market (fair odds = 2.00, z ≈ overround)', () => {
    const res = devigOdds([1.91, 1.91], 'shin');
    expect(res.valid).toBe(true);
    expect(res.fairProbs[0]).toBeCloseTo(0.5, 4);
    expect(res.fairProbs[1]).toBeCloseTo(0.5, 4);
    expect(res.fairOdds[0]).toBeCloseTo(2.0, 2);
    // Booksum S = 2 / 1.91 = 1.04712 => z ≈ (S - 1) = 4.71%
    expect(res.modelParam).toBeCloseTo(res.overroundPct, 1);
  });

  it('corrects favorite-longshot bias: Shin & Power assign higher fair odds to underdogs than Multiplicative', () => {
    const all = devigAllMethods([1.45, 4.7, 7.5]);
    const multUnderdogFair = all.multiplicative.fairOdds[2];
    const shinUnderdogFair = all.shin.fairOdds[2];
    const powerUnderdogFair = all.power.fairOdds[2];
    const orUnderdogFair = all.odds_ratio.fairOdds[2];

    expect(shinUnderdogFair).toBeGreaterThan(multUnderdogFair);
    expect(powerUnderdogFair).toBeGreaterThan(multUnderdogFair);
    expect(orUnderdogFair).toBeGreaterThan(multUnderdogFair);
  });

  it('handles zero-vig markets cleanly without distortion', () => {
    for (const m of methods) {
      const res = devigOdds([2.0, 2.0], m);
      expect(res.valid).toBe(true);
      expect(res.overroundPct).toBeCloseTo(0, 4);
      expect(res.fairOdds[0]).toBeCloseTo(2.0, 3);
      expect(res.fairOdds[1]).toBeCloseTo(2.0, 3);
    }
  });

  it('computes Exchange order-book midpoint and spread accurately', () => {
    const mid = computeExchangeMidpointProb({ backOdds: 2.0, layOdds: 2.04 });
    expect(mid).not.toBeNull();
    expect(mid!.fairOdds).toBeGreaterThan(2.0);
    expect(mid!.fairOdds).toBeLessThan(2.04);
    expect(mid!.spreadPct).toBeCloseTo((1 / 2 - 1 / 2.04) * 100, 2);
  });
});

describe('Value Betting — EV%, Kelly Criterion, Stealth Rounding & CLV', () => {
  it('computes EV% identically from trueProb and fairOdds', () => {
    expect(computeEvPct(2.1, 0.5)).toBeCloseTo(5.0, 2);
    expect(computeEvPctFromFairOdds(2.1, 2.0)).toBeCloseTo(5.0, 2);
    expect(computeEvPctFromFairOdds(1.9, 2.0)).toBeCloseTo(-5.0, 2);
  });

  it('computes exact Full Kelly, Fractional Kelly, Cap and Stealth rounding', () => {
    // Soft = 2.50 (b=1.5), Fair = 2.35 (p=0.42553) => EV = 6.383%, Full Kelly = 4.255%
    const res = calculateKelly({
      softOdds: 2.5,
      fairOdds: 2.35,
      bankroll: 1000,
      kellyFraction: 0.25,
      maxStakePct: 3,
      stealthRounding: 5,
    });
    expect(res.evPct).toBeCloseTo(6.38, 1);
    expect(res.fullKellyPct).toBeCloseTo(4.26, 1);
    expect(res.exactStake).toBeCloseTo(10.64, 1);
    expect(res.recommendedStake).toBe(10); // €5 stealth rounding
    expect(res.wasCapped).toBe(false);
    expect(res.expectedProfit).toBeGreaterThan(0);
    expect(res.expectedLogGrowthPct).toBeGreaterThan(0);
  });

  it('enforces hard cap and stealth rounding never exceeds cap', () => {
    const res = calculateKelly({
      softOdds: 2.5,
      fairOdds: 2.0, // Huge +25% EV => Full Kelly 16.67%
      bankroll: 1000,
      kellyFraction: 0.5, // 8.33% > cap 2.5%
      maxStakePct: 2.5, // max €25
      stealthRounding: 10,
    });
    expect(res.wasCapped).toBe(true);
    expect(res.exactStake).toBe(25);
    expect(res.recommendedStake).toBe(20); // Floor to €10 <= €25
    expect(applyStealthRounding(26, 5, 25)).toBe(25);
  });

  it('dampens stake when simultaneous bets > 1 and returns 0 stake on negative EV', () => {
    const single = calculateKelly({
      softOdds: 2.2,
      fairOdds: 2.08,
      bankroll: 1000,
      kellyFraction: 0.25,
      maxStakePct: 5,
      stealthRounding: 0,
      simultaneousBets: 1,
    });
    const multi = calculateKelly({
      softOdds: 2.2,
      fairOdds: 2.08,
      bankroll: 1000,
      kellyFraction: 0.25,
      maxStakePct: 5,
      stealthRounding: 0,
      simultaneousBets: 6,
    });
    expect(multi.exactStake).toBeLessThan(single.exactStake);

    const neg = calculateKelly({
      softOdds: 1.9,
      fairOdds: 2.0,
      bankroll: 1000,
      kellyFraction: 0.25,
    });
    expect(neg.recommendedStake).toBe(0);
    expect(neg.fullKellyPct).toBe(0);
  });

  it('computes raw and No-Vig CLV accurately', () => {
    const clv = calculateClv({
      placedOdds: 2.15,
      closingOdds: 1.95,
      opposingClosingOdds: [1.95],
      devigMethod: 'shin',
    });
    // Closing 1.95 / 1.95 => Fair closing odds = 2.00
    expect(clv.closingFairOdds).toBeCloseTo(2.0, 2);
    expect(clv.noVigClvPct).toBeCloseTo(7.5, 1);
    expect(clv.rawClvPct).toBeCloseTo(10.26, 1);
    expect(clv.beatClosingLine).toBe(true);
  });

  it('converts decimal, American, fractional and implied odds consistently', () => {
    const conv = convertFromDecimalOdds(2.5);
    expect(conv.impliedProbPct).toBe(40);
    expect(conv.american).toBe('+150');
    expect(conv.fractional).toBe('3/2');
    expect(americanToDecimalOdds(150)).toBeCloseTo(2.5, 2);
    expect(americanToDecimalOdds(-200)).toBeCloseTo(1.5, 2);
  });
});

describe('Value Betting — Buchdahl Significance & Monte Carlo Simulator', () => {
  it('detects statistically significant edge vs luck (homogeneous & heterogeneous)', () => {
    const strong = calculateSkillSignificanceHomogeneous({
      numBets: 1500,
      avgOdds: 2.1,
      realizedYieldPct: 5.5,
      expectedYieldPct: 5.0,
    });
    expect(strong.zScoreVsZero).toBeGreaterThan(2.0);
    expect(strong.pValueVsZero).toBeLessThan(0.05);
    expect(strong.verdict === 'significant' || strong.verdict === 'elite').toBe(true);

    const tiny = calculateSkillSignificanceHomogeneous({
      numBets: 20,
      avgOdds: 2.2,
      realizedYieldPct: 4.0,
    });
    expect(tiny.verdict).toBe('insufficient');

    // Heterogeneous bet-by-bet exact variance check
    const sampleBets = Array.from({ length: 120 }, (_, i) => {
      const won = i % 2 === 0 || i % 7 === 0;
      const odds = i % 3 === 0 ? 2.6 : 1.95;
      const stake = 25;
      return {
        stake,
        odds,
        fairOdds: odds * 0.94,
        realizedProfit: won ? stake * (odds - 1) : -stake,
      };
    });
    const het = calculateSkillSignificanceHeterogeneous(sampleBets);
    expect(het.sampleSize).toBe(120);
    expect(het.realizedYieldPct).toBeGreaterThan(0);
    expect(het.pValueVsZero).toBeGreaterThan(0);
    expect(het.pValueVsZero).toBeLessThan(1);
  });

  it('produces reproducible Monte Carlo paths with valid percentile ordering', () => {
    const cfg = {
      initialBankroll: 1000,
      numBets: 400,
      avgEdgePct: 4.5,
      avgOdds: 2.2,
      heterogeneousOdds: true,
      stakingMode: 'kelly' as const,
      kellyFraction: 0.25,
      stakePct: 3,
      flatStakeEur: 20,
      simulations: 250,
      seed: 123456,
    };
    const r1 = runMonteCarloSimulation(cfg);
    const r2 = runMonteCarloSimulation(cfg);

    expect(r1.summary.medianFinalBankroll).toBe(r2.summary.medianFinalBankroll);
    expect(r1.summary.p5FinalBankroll).toBeLessThanOrEqual(r1.summary.p25FinalBankroll);
    expect(r1.summary.p25FinalBankroll).toBeLessThanOrEqual(r1.summary.medianFinalBankroll);
    expect(r1.summary.medianFinalBankroll).toBeLessThanOrEqual(r1.summary.p75FinalBankroll);
    expect(r1.summary.p75FinalBankroll).toBeLessThanOrEqual(r1.summary.p95FinalBankroll);
    expect(r1.summary.medianFinalBankroll).toBeGreaterThan(1000);
    expect(r1.summary.probProfitPct).toBeGreaterThan(60);
    expect(r1.histogram.length).toBe(12);
  });
});

describe('Value Betting — Live Value Scanner Matcher', () => {
  const now = Date.now();
  const futureIso = new Date(now + 4 * 3600_000).toISOString();

  const mockGroup: BackMarketGroup = {
    id: 'inter_napoli|1X2',
    eventKey: 'inter_napoli',
    sport: 'football',
    league: 'Serie A',
    eventName: 'Inter - Napoli',
    homeTeam: 'Inter',
    awayTeam: 'Napoli',
    startTime: futureIso,
    marketType: '1X2',
    marketLabel: 'Esito Finale 1X2',
    outcomes: [
      { key: 'HOME', label: 'Inter (1)' },
      { key: 'DRAW', label: 'Pareggio (X)' },
      { key: 'AWAY', label: 'Napoli (2)' },
    ],
    quotes: [
      // Sharp Pinnacle line (~3.2% vig): Fair HOME ≈ 1.98
      { selectionKey: 'HOME', selectionLabel: 'Inter (1)', bookmakerId: 'pinnacle', bookmakerName: 'Pinnacle', odds: 1.93, updatedAt: now },
      { selectionKey: 'DRAW', selectionLabel: 'Pareggio (X)', bookmakerId: 'pinnacle', bookmakerName: 'Pinnacle', odds: 3.55, updatedAt: now },
      { selectionKey: 'AWAY', selectionLabel: 'Napoli (2)', bookmakerId: 'pinnacle', bookmakerName: 'Pinnacle', odds: 4.3, updatedAt: now },
      // Soft Sisal lagging behind on HOME @ 2.15 (+8% EV!)
      { selectionKey: 'HOME', selectionLabel: 'Inter (1)', bookmakerId: 'sisal_it', bookmakerName: 'Sisal.it', odds: 2.15, updatedAt: now },
      { selectionKey: 'DRAW', selectionLabel: 'Pareggio (X)', bookmakerId: 'sisal_it', bookmakerName: 'Sisal.it', odds: 3.3, updatedAt: now },
      { selectionKey: 'AWAY', selectionLabel: 'Napoli (2)', bookmakerId: 'sisal_it', bookmakerName: 'Sisal.it', odds: 3.9, updatedAt: now },
      // Other soft books near sharp
      { selectionKey: 'HOME', selectionLabel: 'Inter (1)', bookmakerId: 'snai_it', bookmakerName: 'SNAI.it', odds: 1.9, updatedAt: now },
      { selectionKey: 'DRAW', selectionLabel: 'Pareggio (X)', bookmakerId: 'snai_it', bookmakerName: 'SNAI.it', odds: 3.4, updatedAt: now },
      { selectionKey: 'AWAY', selectionLabel: 'Napoli (2)', bookmakerId: 'snai_it', bookmakerName: 'SNAI.it', odds: 4.0, updatedAt: now },
      { selectionKey: 'HOME', selectionLabel: 'Inter (1)', bookmakerId: 'eurobet_it', bookmakerName: 'Eurobet.it', odds: 1.92, updatedAt: now },
      { selectionKey: 'DRAW', selectionLabel: 'Pareggio (X)', bookmakerId: 'eurobet_it', bookmakerName: 'Eurobet.it', odds: 3.45, updatedAt: now },
      { selectionKey: 'AWAY', selectionLabel: 'Napoli (2)', bookmakerId: 'eurobet_it', bookmakerName: 'Eurobet.it', odds: 4.1, updatedAt: now },
    ],
    exchangeQuotes: [
      { selectionKey: 'HOME', selectionLabel: 'Inter (1)', exchangeId: 'betfair_exchange', exchangeName: 'Betfair Exchange IT', backOdds: 1.97, backLiquidity: 850, layOdds: 1.99, layLiquidity: 900, commission: 0.045, updatedAt: now },
      { selectionKey: 'DRAW', selectionLabel: 'Pareggio (X)', exchangeId: 'betfair_exchange', exchangeName: 'Betfair Exchange IT', backOdds: 3.65, backLiquidity: 400, layOdds: 3.7, layLiquidity: 420, commission: 0.045, updatedAt: now },
      { selectionKey: 'AWAY', selectionLabel: 'Napoli (2)', exchangeId: 'betfair_exchange', exchangeName: 'Betfair Exchange IT', backOdds: 4.4, backLiquidity: 320, layOdds: 4.5, layLiquidity: 350, commission: 0.045, updatedAt: now },
    ],
    updatedAt: now,
  };

  const mockSnapshot: Pick<ScrapeSnapshot, 'backMarketGroups' | 'rows' | 'dutcherRows'> = {
    backMarketGroups: [mockGroup],
    rows: [],
    dutcherRows: [],
  };

  const baseCfg = {
    devigMethod: 'shin' as DevigMethod,
    bankroll: 1000,
    kellyFraction: 0.25,
    maxStakePct: 3,
    stealthRounding: 5 as const,
    sport: 'ALL' as const,
    market: 'ALL' as const,
    softBookmakers: [],
    minOdds: 1.2,
    maxOdds: 10,
    minEvPct: 2,
    maxEvPct: 25,
    minBookmakers: 3,
    minExchangeLiquidity: 20,
    maxExchangeSpreadPct: 5,
    excludeSharpAsSoft: true,
    dateRange: { mode: 'all' as const, startDate: null, endDate: null },
    search: '',
    nowMs: now,
  };

  it('finds Sisal HOME +EV across all 4 benchmarks (sharp_blend, pinnacle, exchange, market_consensus)', () => {
    for (const mode of ['sharp_blend', 'pinnacle', 'exchange', 'market_consensus'] as const) {
      const res = findValueBets(mockSnapshot, { ...baseCfg, benchmarkMode: mode });
      expect(res.rows.length).toBeGreaterThanOrEqual(1);
      const sisalHome = res.rows.find((r) => r.bookmakerId === 'sisal_it' && r.selectionKey === 'HOME');
      expect(sisalHome).toBeDefined();
      expect(sisalHome!.evPct).toBeGreaterThan(5);
      expect(sisalHome!.recommendedStake).toBeGreaterThan(0);
      expect(sisalHome!.confidenceScore).toBeGreaterThanOrEqual(60);
      // Pinnacle must not appear as a soft target when excludeSharpAsSoft is true
      expect(res.rows.some((r) => r.bookmakerId === 'pinnacle')).toBe(false);
    }
  });
});

describe('Value Betting — Isolated Tracker & Guides Integrity', () => {
  it('tracks P&L, EV, CLV, JSON/CSV round-trip and heterogeneous analytics', () => {
    expect(computeValueBetRealizedProfit(25, 2.4, 'won')).toBe(35);
    expect(computeValueBetRealizedProfit(25, 2.4, 'lost')).toBe(-25);
    expect(computeValueBetRealizedProfit(25, 2.4, 'void')).toBe(0);

    const b1 = createValueBetRecord({
      date: '2026-11-28',
      eventName: 'Inter - Napoli',
      league: 'Serie A',
      sport: 'football',
      marketType: '1X2',
      marketLabel: 'Esito Finale 1X2',
      selectionLabel: 'Inter (1)',
      bookmakerId: 'sisal_it',
      bookmakerName: 'Sisal.it',
      odds: 2.2,
      fairOdds: 2.05,
      benchmarkSource: 'Pinnacle + Betfair EX',
      devigMethod: 'shin',
      evPct: 7.32,
      stake: 25,
      closingFairOdds: 2.02,
      status: 'won',
    });

    const b2 = createValueBetRecord({
      date: '2026-11-29',
      eventName: 'Milan - Roma',
      league: 'Serie A',
      sport: 'football',
      marketType: 'OVER_UNDER_25',
      marketLabel: 'Under/Over 2.5 Gol',
      selectionLabel: 'Over 2.5',
      bookmakerId: 'eurobet_it',
      bookmakerName: 'Eurobet.it',
      odds: 2.05,
      fairOdds: 1.95,
      benchmarkSource: 'Pinnacle Sharp',
      devigMethod: 'shin',
      evPct: 5.13,
      stake: 20,
      closingFairOdds: 1.96,
      status: 'lost',
    });

    const analytics = computeValueTrackerAnalytics([b1, b2], 1000);
    expect(analytics.settledBetsCount).toBe(2);
    expect(analytics.realizedProfit).toBe(10); // +30 - 20
    expect(analytics.currentBankroll).toBe(1010);
    expect(analytics.avgClvPct).not.toBeNull();
    expect(analytics.avgClvPct!).toBeGreaterThan(5);
    expect(analytics.beatClosingLinePct).toBe(100);
    expect(analytics.equityCurve.length).toBe(3);
    expect(analytics.bookmakerBreakdown.length).toBe(2);

    const json = exportValueTrackerToJson([b1, b2]);
    const parsed = parseValueTrackerImportJson(json);
    expect(parsed.invalid).toBe(0);
    expect(parsed.entries.length).toBe(2);

    const merged = mergeValueBets([b1], parsed.entries);
    expect(merged.added).toBe(1);
    expect(merged.skipped).toBe(1);

    const csv = exportValueTrackerToCsv([b1, b2]);
    expect(csv).toContain('Inter - Napoli');
    expect(csv).toContain('ClosingFairOdds');
  });

  it('validates complete Value Betting Guides dataset integrity', () => {
    expect(VALUE_BETTING_GUIDES.length).toBe(8);
    const ids = new Set<string>();
    const validTargets = new Set(['vb_scanner', 'vb_calculator', 'vb_simulator', 'vb_tracker']);
    for (const g of VALUE_BETTING_GUIDES) {
      expect(ids.has(g.id)).toBe(false);
      ids.add(g.id);
      expect(g.title.length).toBeGreaterThan(10);
      expect(g.sections.length).toBeGreaterThanOrEqual(2);
      expect(g.checklist.length).toBeGreaterThanOrEqual(2);
      expect(g.commonMistakes.length).toBeGreaterThanOrEqual(2);
      expect(validTargets.has(g.recommendedTool.target)).toBe(true);
    }
  });
});
