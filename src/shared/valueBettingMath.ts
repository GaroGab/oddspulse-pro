import { round2, round3 } from './math';
import type { DevigMethod, StealthRoundingStep } from './types';

export interface DevigMethodMeta {
  id: DevigMethod;
  label: string;
  shortLabel: string;
  description: string;
  bestFor: string;
}

export const DEVIG_METHODS: DevigMethodMeta[] = [
  {
    id: 'shin',
    label: 'Modello di Shin (Insider)',
    shortLabel: 'Shin',
    description:
      'Stima la quota di volume informato (z) e corregge il favorite-longshot bias in modo microeconomicamente rigoroso.',
    bestFor: 'Mercati 1X2 (3 esiti) e quote sbilanciate',
  },
  {
    id: 'power',
    label: 'Power Method (Esponenziale)',
    shortLabel: 'Power',
    description:
      'Eleva ogni probabilità implicita a un esponente k tale che la somma sia 100%, penalizzando di più gli sfavoriti.',
    bestFor: 'Favoriti netti, tennis H2H e outsider',
  },
  {
    id: 'odds_ratio',
    label: 'Odds Ratio (Cheung / Buchdahl)',
    shortLabel: 'Odds Ratio',
    description:
      'Scala gli odds-ratio di ogni esito di un fattore costante c mantenendo simmetria matematica sulle log-odds.',
    bestFor: 'Calcio, Basket e consenso di mercato',
  },
  {
    id: 'multiplicative',
    label: 'Moltiplicativo (Proporzionale)',
    shortLabel: 'Moltiplicativo',
    description:
      'Divide ogni probabilità implicita per la somma della lavagna (S). Semplice, veloce e affidabile su linee equilibrate.',
    bestFor: 'Mercati bilanciati 50/50 (es. Over/Under, 1.90–2.00)',
  },
  {
    id: 'additive',
    label: 'Additivo (Margine Uniforme)',
    shortLabel: 'Additivo',
    description:
      'Sottrae lo stesso margine (S − 1)/n da ciascun esito. Applica la correzione più marcata sugli sfavoriti.',
    bestFor: 'Confronto conservativo sugli sfavoriti',
  },
];

export interface DevigResult {
  method: DevigMethod;
  valid: boolean;
  odds: number[];
  rawImpliedProbs: number[];
  fairProbs: number[];
  fairOdds: number[];
  /** Lavagna grezza (es. 1.045 = 104.5%) */
  booksum: number;
  /** Overround / Vig percentuale: (booksum - 1) * 100 */
  overroundPct: number;
  /** Margine reale del bookmaker sul fatturato: ((booksum - 1) / booksum) * 100 */
  marginPct: number;
  /** Parametro diagnostico del modello: z (Shin), k (Power), c (Odds Ratio) */
  modelParam?: number;
  modelParamLabel?: string;
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function normalizePositiveProbs(probs: number[]): number[] {
  const safe = probs.map((p) => (Number.isFinite(p) && p > 1e-6 ? p : 1e-6));
  const sum = safe.reduce((acc, p) => acc + p, 0);
  if (sum <= 0) return probs.map(() => 1 / Math.max(1, probs.length));
  return safe.map((p) => p / sum);
}

/**
 * Shin (1993) / Jullien & Salanié (1994) exact n-outcome devigging via bisection on z in [0, 1).
 * Solves sum_i [ (sqrt(z^2 + 4 * (1 - z) * pi_i^2 / S) - z) / (2 * (1 - z)) ] = 1.
 */
function solveShin(rawProbs: number[], booksum: number): { fairProbs: number[]; z: number } {
  if (Math.abs(booksum - 1) < 1e-9) {
    return { fairProbs: normalizePositiveProbs(rawProbs), z: 0 };
  }
  if (booksum < 1) {
    // Underround (arbitrage benchmark): Shin z >= 0 does not apply; fallback to power/multiplicative cleanly
    return { fairProbs: normalizePositiveProbs(rawProbs), z: 0 };
  }

  const evalProbs = (z: number): number[] => {
    const denom = 2 * (1 - z);
    if (denom <= 1e-12) {
      return rawProbs.map((pi) => (pi * pi) / booksum);
    }
    return rawProbs.map((pi) => {
      const inner = z * z + (4 * (1 - z) * pi * pi) / booksum;
      return (Math.sqrt(Math.max(0, inner)) - z) / denom;
    });
  };

  let lo = 0;
  let hi = 1 - 1e-9;
  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    const sum = evalProbs(mid).reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 1) < 1e-12) {
      lo = mid;
      hi = mid;
      break;
    }
    // sum(z) is strictly decreasing in z for booksum > 1
    if (sum > 1) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const z = (lo + hi) / 2;
  return { fairProbs: normalizePositiveProbs(evalProbs(z)), z };
}

/**
 * Power method: finds exponent k > 0 such that sum(pi_i^k) = 1.
 */
function solvePower(rawProbs: number[], booksum: number): { fairProbs: number[]; k: number } {
  if (Math.abs(booksum - 1) < 1e-9) {
    return { fairProbs: normalizePositiveProbs(rawProbs), k: 1 };
  }
  let lo = booksum > 1 ? 1 : 0.01;
  let hi = booksum > 1 ? 1 : 1;
  if (booksum > 1) {
    hi = 2;
    while (rawProbs.reduce((acc, p) => acc + Math.pow(p, hi), 0) > 1 && hi < 200) {
      hi *= 2;
    }
  } else {
    lo = 0.5;
    while (rawProbs.reduce((acc, p) => acc + Math.pow(p, lo), 0) < 1 && lo > 1e-5) {
      lo *= 0.5;
    }
  }

  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    const sum = rawProbs.reduce((acc, p) => acc + Math.pow(p, mid), 0);
    if (Math.abs(sum - 1) < 1e-12) {
      lo = mid;
      hi = mid;
      break;
    }
    // sum(k) is strictly decreasing in k since 0 < p < 1
    if (sum > 1) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const k = (lo + hi) / 2;
  return {
    fairProbs: normalizePositiveProbs(rawProbs.map((p) => Math.pow(p, k))),
    k,
  };
}

/**
 * Cheung (2015) Odds Ratio method: finds c > 0 such that sum(pi_i / (c + pi_i * (1 - c))) = 1.
 */
function solveOddsRatio(rawProbs: number[], booksum: number): { fairProbs: number[]; c: number } {
  if (Math.abs(booksum - 1) < 1e-9) {
    return { fairProbs: normalizePositiveProbs(rawProbs), c: 1 };
  }

  const evalProbs = (c: number) =>
    rawProbs.map((pi) => {
      const denom = c + pi * (1 - c);
      return denom > 1e-12 ? pi / denom : 0;
    });

  let lo = booksum > 1 ? 1 : 1e-5;
  let hi = booksum > 1 ? 2 : 1;
  if (booksum > 1) {
    while (evalProbs(hi).reduce((a, b) => a + b, 0) > 1 && hi < 1000) {
      hi *= 2;
    }
  } else {
    while (evalProbs(lo).reduce((a, b) => a + b, 0) < 1 && lo > 1e-8) {
      lo *= 0.5;
    }
  }

  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    const sum = evalProbs(mid).reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 1) < 1e-12) {
      lo = mid;
      hi = mid;
      break;
    }
    // sum(c) is strictly decreasing in c
    if (sum > 1) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const c = (lo + hi) / 2;
  return { fairProbs: normalizePositiveProbs(evalProbs(c)), c };
}

/**
 * Removes bookmaker margin/vig from a complete set of decimal odds (n >= 2).
 */
export function devigOdds(odds: number[], method: DevigMethod = 'shin'): DevigResult {
  const validOdds =
    Array.isArray(odds) &&
    odds.length >= 2 &&
    odds.every((o) => Number.isFinite(o) && o > 1.0001);

  if (!validOdds) {
    return {
      method,
      valid: false,
      odds: Array.isArray(odds) ? odds : [],
      rawImpliedProbs: [],
      fairProbs: [],
      fairOdds: [],
      booksum: 0,
      overroundPct: 0,
      marginPct: 0,
    };
  }

  const rawProbs = odds.map((o) => 1 / o);
  const booksum = rawProbs.reduce((acc, p) => acc + p, 0);
  const overroundPct = round3((booksum - 1) * 100);
  const marginPct = round3(((booksum - 1) / booksum) * 100);

  let fairProbs: number[];
  let modelParam: number | undefined;
  let modelParamLabel: string | undefined;

  if (method === 'multiplicative') {
    fairProbs = normalizePositiveProbs(rawProbs.map((p) => p / booksum));
  } else if (method === 'additive') {
    const shift = (booksum - 1) / rawProbs.length;
    fairProbs = normalizePositiveProbs(rawProbs.map((p) => Math.max(0.001, p - shift)));
    modelParam = round4(shift * 100);
    modelParamLabel = 'Sottrazione/esito (%)';
  } else if (method === 'power') {
    const solved = solvePower(rawProbs, booksum);
    fairProbs = solved.fairProbs;
    modelParam = round4(solved.k);
    modelParamLabel = 'Esponente k';
  } else if (method === 'odds_ratio') {
    const solved = solveOddsRatio(rawProbs, booksum);
    fairProbs = solved.fairProbs;
    modelParam = round4(solved.c);
    modelParamLabel = 'Fattore c';
  } else {
    const solved = solveShin(rawProbs, booksum);
    fairProbs = solved.fairProbs;
    modelParam = round4(solved.z * 100);
    modelParamLabel = 'Insider z (%)';
  }

  const fairOdds = fairProbs.map((p) => round3(1 / Math.max(1e-6, p)));

  return {
    method,
    valid: true,
    odds,
    rawImpliedProbs: rawProbs,
    fairProbs,
    fairOdds,
    booksum: round4(booksum),
    overroundPct,
    marginPct,
    modelParam,
    modelParamLabel,
  };
}

/**
 * Computes all 5 devig models side-by-side on the same market odds.
 */
export function devigAllMethods(odds: number[]): Record<DevigMethod, DevigResult> {
  return {
    shin: devigOdds(odds, 'shin'),
    power: devigOdds(odds, 'power'),
    odds_ratio: devigOdds(odds, 'odds_ratio'),
    multiplicative: devigOdds(odds, 'multiplicative'),
    additive: devigOdds(odds, 'additive'),
  };
}

/**
 * Estimates a fair probability from an Exchange Back/Lay order book spread.
 * Returns midpoint implied probability and spread width (in probability percentage points).
 */
export function computeExchangeMidpointProb(params: {
  backOdds?: number;
  layOdds?: number;
  commission?: number;
}): { prob: number; fairOdds: number; spreadPct: number } | null {
  const { backOdds, layOdds } = params;
  const hasBack = typeof backOdds === 'number' && Number.isFinite(backOdds) && backOdds > 1.01;
  const hasLay = typeof layOdds === 'number' && Number.isFinite(layOdds) && layOdds > 1.01;

  if (hasBack && hasLay) {
    const b = backOdds!;
    const l = Math.max(b, layOdds!);
    const pBack = 1 / b;
    const pLay = 1 / l;
    const midProb = (pBack + pLay) / 2;
    const spreadPct = round2(Math.abs(pBack - pLay) * 100);
    return {
      prob: midProb,
      fairOdds: round3(1 / midProb),
      spreadPct,
    };
  }

  if (hasLay) {
    // Only lay available: small typical half-spread adjustment (~0.4%)
    const pLay = 1 / layOdds!;
    const estProb = Math.min(0.995, pLay * 1.004);
    return {
      prob: estProb,
      fairOdds: round3(1 / estProb),
      spreadPct: 1.5,
    };
  }

  if (hasBack) {
    const pBack = 1 / backOdds!;
    return {
      prob: pBack,
      fairOdds: round3(1 / pBack),
      spreadPct: 1.5,
    };
  }

  return null;
}

/**
 * Expected Value (EV%) given soft bookmaker decimal odds and true fair probability (0..1).
 * EV = (p * softOdds - 1) * 100 = ((softOdds / fairOdds) - 1) * 100.
 */
export function computeEvPct(softOdds: number, trueProb: number): number {
  if (!Number.isFinite(softOdds) || !Number.isFinite(trueProb) || softOdds <= 1 || trueProb <= 0) {
    return 0;
  }
  return round2((trueProb * softOdds - 1) * 100);
}

/**
 * Expected Value (EV%) given soft decimal odds and fair decimal odds.
 */
export function computeEvPctFromFairOdds(softOdds: number, fairOdds: number): number {
  if (!Number.isFinite(softOdds) || !Number.isFinite(fairOdds) || softOdds <= 1 || fairOdds <= 1) {
    return 0;
  }
  return round2((softOdds / fairOdds - 1) * 100);
}

export interface KellyInput {
  softOdds: number;
  /** True winning probability in (0, 1). If omitted, derived from fairOdds. */
  trueProb?: number;
  /** Fair no-vig decimal odds (> 1). Used if trueProb is omitted. */
  fairOdds?: number;
  bankroll: number;
  /** Multiplier on full Kelly: 0.25 = Quarter Kelly, 0.5 = Half Kelly, 1 = Full Kelly */
  kellyFraction: number;
  /** Hard maximum stake cap as % of bankroll (e.g. 3 => max 3% of bankroll) */
  maxStakePct?: number;
  /** Stealth rounding step in Euro for soft ADM bookmakers (0 = exact cent, 1, 5, 10) */
  stealthRounding?: StealthRoundingStep;
  /** Number of simultaneous open bets to dampen exposure (default 1 = no dampening) */
  simultaneousBets?: number;
}

export interface KellyResult {
  evPct: number;
  edgeProbabilityPct: number;
  trueProb: number;
  fairOdds: number;
  /** Full Kelly fraction of bankroll (%) */
  fullKellyPct: number;
  /** Applied fractional Kelly (% of bankroll before cap) */
  fractionalKellyPct: number;
  /** Final applied % of bankroll after simultaneous dampening & cap */
  cappedPct: number;
  /** Exact recommended stake (€) before stealth rounding */
  exactStake: number;
  /** Stealth-rounded operational stake (€) */
  recommendedStake: number;
  /** Expected profit (€) using recommendedStake */
  expectedProfit: number;
  /** Expected profit (€) using exactStake */
  exactExpectedProfit: number;
  /** Expected logarithmic bankroll growth rate per bet (%) at applied fraction */
  expectedLogGrowthPct: number;
  /** Was capped by maxStakePct? */
  wasCapped: boolean;
}

/**
 * Rounds a stake cleanly to stealth increments (€1, €5, €10) without exceeding maxCap.
 */
export function applyStealthRounding(
  rawStake: number,
  step: StealthRoundingStep,
  maxAllowed?: number
): number {
  if (!Number.isFinite(rawStake) || rawStake <= 0) return 0;
  if (step <= 0) {
    const v = round2(rawStake);
    return maxAllowed !== undefined ? round2(Math.min(v, maxAllowed)) : v;
  }
  // If rawStake is smaller than half the step (e.g. €2 with step €5), round to nearest €1 instead of 0
  if (rawStake < step * 0.6) {
    const minRounded = Math.max(1, Math.round(rawStake));
    return maxAllowed !== undefined ? Math.min(minRounded, Math.floor(maxAllowed)) : minRounded;
  }
  let rounded = Math.round(rawStake / step) * step;
  if (maxAllowed !== undefined && rounded > maxAllowed) {
    rounded = Math.floor(maxAllowed / step) * step;
    if (rounded <= 0 && maxAllowed >= 1) {
      rounded = Math.floor(maxAllowed);
    }
  }
  return Math.max(0, round2(rounded));
}

/**
 * Kelly Criterion calculator with fractional scaling, simultaneous-bet dampening, hard cap,
 * stealth ADM rounding, and expected log-growth rate G(f).
 */
export function calculateKelly(input: KellyInput): KellyResult {
  const {
    softOdds,
    bankroll,
    kellyFraction,
    maxStakePct = 3,
    stealthRounding = 0,
    simultaneousBets = 1,
  } = input;

  const trueProb =
    input.trueProb !== undefined && Number.isFinite(input.trueProb)
      ? input.trueProb
      : input.fairOdds && input.fairOdds > 1
      ? 1 / input.fairOdds
      : 0;

  if (
    !Number.isFinite(softOdds) ||
    softOdds <= 1.001 ||
    !Number.isFinite(trueProb) ||
    trueProb <= 0 ||
    trueProb >= 1 ||
    !Number.isFinite(bankroll) ||
    bankroll <= 0
  ) {
    return {
      evPct: 0,
      edgeProbabilityPct: 0,
      trueProb: 0,
      fairOdds: 0,
      fullKellyPct: 0,
      fractionalKellyPct: 0,
      cappedPct: 0,
      exactStake: 0,
      recommendedStake: 0,
      expectedProfit: 0,
      exactExpectedProfit: 0,
      expectedLogGrowthPct: 0,
      wasCapped: false,
    };
  }

  const fairOdds = round3(1 / trueProb);
  const b = softOdds - 1;
  const ev = trueProb * softOdds - 1;
  const evPct = round2(ev * 100);
  const impliedSoftProb = 1 / softOdds;
  const edgeProbabilityPct = round2((trueProb - impliedSoftProb) * 100);

  if (ev <= 0) {
    return {
      evPct,
      edgeProbabilityPct,
      trueProb,
      fairOdds,
      fullKellyPct: 0,
      fractionalKellyPct: 0,
      cappedPct: 0,
      exactStake: 0,
      recommendedStake: 0,
      expectedProfit: 0,
      exactExpectedProfit: 0,
      expectedLogGrowthPct: 0,
      wasCapped: false,
    };
  }

  // f* = (b * p - q) / b = (p * odds - 1) / (odds - 1)
  const fullKelly = ev / b;
  const safeMult = Math.max(0.05, Math.min(2, kellyFraction));
  const rawFrac = fullKelly * safeMult;

  // Simultaneous bets heuristic dampening (Baker-McHale / practical Kelly scaling):
  // When running N uncorrelated simultaneous bets, damp by 1 / (1 + 0.15 * (N - 1)) so total drawdown stays controlled
  const nSim = Math.max(1, Math.round(simultaneousBets));
  const simFactor = nSim > 1 ? 1 / (1 + 0.15 * (nSim - 1)) : 1;
  const dampenedFrac = rawFrac * simFactor;

  const capFrac = Math.max(0.0025, Math.min(0.25, maxStakePct / 100));
  const wasCapped = dampenedFrac > capFrac;
  const appliedFrac = Math.min(dampenedFrac, capFrac);

  const exactStake = round2(bankroll * appliedFrac);
  const maxAllowedStake = bankroll * capFrac;
  const recommendedStake = applyStealthRounding(exactStake, stealthRounding, maxAllowedStake);

  const actualAppliedFrac = bankroll > 0 ? recommendedStake / bankroll : appliedFrac;
  const logGrowth =
    actualAppliedFrac > 0 && actualAppliedFrac < 1
      ? trueProb * Math.log(1 + actualAppliedFrac * b) +
        (1 - trueProb) * Math.log(Math.max(1e-9, 1 - actualAppliedFrac))
      : 0;

  return {
    evPct,
    edgeProbabilityPct,
    trueProb,
    fairOdds,
    fullKellyPct: round2(fullKelly * 100),
    fractionalKellyPct: round2(dampenedFrac * 100),
    cappedPct: round2(appliedFrac * 100),
    exactStake,
    recommendedStake,
    expectedProfit: round2(recommendedStake * ev),
    exactExpectedProfit: round2(exactStake * ev),
    expectedLogGrowthPct: round3(logGrowth * 100),
    wasCapped,
  };
}

/**
 * Closing Line Value (CLV%) comparing placed odds against closing fair (no-vig) odds.
 * CLV% = ((placedOdds / closingFairOdds) - 1) * 100.
 */
export function calculateClv(params: {
  placedOdds: number;
  closingOdds: number;
  /** Optional opposing closing odds to devig the closing line (1 opposing odd for 2-way, 2 for 3-way) */
  opposingClosingOdds?: number[];
  devigMethod?: DevigMethod;
}): {
  rawClvPct: number;
  noVigClvPct: number;
  closingFairOdds: number;
  closingOverroundPct: number;
  beatClosingLine: boolean;
} {
  const { placedOdds, closingOdds, opposingClosingOdds, devigMethod = 'shin' } = params;
  if (!Number.isFinite(placedOdds) || !Number.isFinite(closingOdds) || placedOdds <= 1 || closingOdds <= 1) {
    return {
      rawClvPct: 0,
      noVigClvPct: 0,
      closingFairOdds: 0,
      closingOverroundPct: 0,
      beatClosingLine: false,
    };
  }

  const rawClvPct = round2((placedOdds / closingOdds - 1) * 100);
  const validOpposing = (opposingClosingOdds ?? []).filter((o) => Number.isFinite(o) && o > 1.001);

  if (validOpposing.length >= 1) {
    const dev = devigOdds([closingOdds, ...validOpposing], devigMethod);
    const fair = dev.valid ? dev.fairOdds[0] : closingOdds;
    const noVigClvPct = round2((placedOdds / fair - 1) * 100);
    return {
      rawClvPct,
      noVigClvPct,
      closingFairOdds: fair,
      closingOverroundPct: dev.overroundPct,
      beatClosingLine: noVigClvPct > 0,
    };
  }

  return {
    rawClvPct,
    noVigClvPct: rawClvPct,
    closingFairOdds: round3(closingOdds),
    closingOverroundPct: 0,
    beatClosingLine: rawClvPct > 0,
  };
}

/**
 * Standard normal upper-tail probability P(Z >= z) via Abramowitz & Stegun erf approximation (error < 1.5e-7).
 */
export function normalUpperTailPValue(z: number): number {
  if (!Number.isFinite(z)) return 0.5;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 +
      t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erfc = poly * Math.exp(-x * x);
  const upperTail = 0.5 * erfc;
  return z >= 0 ? Math.max(1e-12, Math.min(1, upperTail)) : Math.max(1e-12, Math.min(1, 1 - upperTail));
}

export interface StatisticalSignificanceResult {
  sampleSize: number;
  realizedYieldPct: number;
  expectedYieldPct: number;
  stdDevYieldPct: number;
  /** Z-score vs break-even (null hypothesis: zero edge, yield = 0%) */
  zScoreVsZero: number;
  /** One-tailed p-value that profit >= observed happened by pure luck */
  pValueVsZero: number;
  /** Intuitive "1 in X" odds of achieving this profit by chance */
  oneInX: number;
  /** Z-score comparing actual profit vs expected EV profit (variance check) */
  zScoreVsEv: number;
  /** Estimated sample size required for p < 0.05 at this yield & odds */
  betsNeededForP05: number;
  /** Estimated sample size required for p < 0.01 at this yield & odds */
  betsNeededForP01: number;
  verdict: 'insufficient' | 'noise' | 'promising' | 'significant' | 'elite';
  verdictLabel: string;
}

/**
 * Joseph Buchdahl / flat-unit skill-vs-luck significance calculator for homogeneous average odds.
 */
export function calculateSkillSignificanceHomogeneous(params: {
  numBets: number;
  avgOdds: number;
  realizedYieldPct: number;
  expectedYieldPct?: number;
}): StatisticalSignificanceResult {
  const n = Math.max(0, Math.round(params.numBets));
  const o = Math.max(1.02, params.avgOdds || 2);
  const r = (params.realizedYieldPct || 0) / 100;
  const ev = (params.expectedYieldPct ?? 0) / 100;

  if (n < 2) {
    return {
      sampleSize: n,
      realizedYieldPct: round2(r * 100),
      expectedYieldPct: round2(ev * 100),
      stdDevYieldPct: 0,
      zScoreVsZero: 0,
      pValueVsZero: 0.5,
      oneInX: 2,
      zScoreVsEv: 0,
      betsNeededForP05: 0,
      betsNeededForP01: 0,
      verdict: 'insufficient',
      verdictLabel: 'Campione insufficiente',
    };
  }

  // Under null hypothesis of zero skill: p0 = 1 / o, variance of single unit bet return = o - 1
  const singleVarNull = Math.max(0.01, o - 1);
  const stdErrNull = Math.sqrt(singleVarNull / n);
  const zScoreVsZero = r / stdErrNull;
  const pValueVsZero = normalUpperTailPValue(zScoreVsZero);
  const oneInX = pValueVsZero > 0 ? Math.min(1_000_000_000, Math.round(1 / pValueVsZero)) : 1_000_000_000;

  // Variance under expected yield ev: pEv = (1 + ev) / o
  const pEv = Math.max(0.005, Math.min(0.995, (1 + ev) / o));
  const singleVarEv = Math.max(0.01, o * o * pEv * (1 - pEv));
  const stdErrEv = Math.sqrt(singleVarEv / n);
  const zScoreVsEv = (r - ev) / stdErrEv;

  const targetEdge = Math.max(0.005, ev > 0 ? ev : r > 0 ? r : 0.03);
  const betsNeededForP05 = Math.ceil(Math.pow(1.64485 / targetEdge, 2) * singleVarNull);
  const betsNeededForP01 = Math.ceil(Math.pow(2.32635 / targetEdge, 2) * singleVarNull);

  const { verdict, verdictLabel } = classifySignificance(n, pValueVsZero, zScoreVsZero);

  return {
    sampleSize: n,
    realizedYieldPct: round2(r * 100),
    expectedYieldPct: round2(ev * 100),
    stdDevYieldPct: round2(stdErrNull * 100),
    zScoreVsZero: round2(zScoreVsZero),
    pValueVsZero,
    oneInX,
    zScoreVsEv: round2(zScoreVsEv),
    betsNeededForP05,
    betsNeededForP01,
    verdict,
    verdictLabel,
  };
}

/**
 * Exact bet-by-bet Buchdahl significance test for heterogeneous odds & variable stakes.
 * Under null H0 (fair break-even odds => p_i = 1 / o_i), Var(Profit_i) = stake_i^2 * (o_i - 1).
 */
export function calculateSkillSignificanceHeterogeneous(
  bets: Array<{ stake: number; odds: number; fairOdds: number; realizedProfit: number }>
): StatisticalSignificanceResult {
  const valid = bets.filter(
    (b) => Number.isFinite(b.stake) && b.stake > 0 && Number.isFinite(b.odds) && b.odds > 1.01
  );
  const n = valid.length;
  if (n < 2) {
    return {
      sampleSize: n,
      realizedYieldPct: 0,
      expectedYieldPct: 0,
      stdDevYieldPct: 0,
      zScoreVsZero: 0,
      pValueVsZero: 0.5,
      oneInX: 2,
      zScoreVsEv: 0,
      betsNeededForP05: 0,
      betsNeededForP01: 0,
      verdict: 'insufficient',
      verdictLabel: 'Servono almeno 2 giocate chiuse',
    };
  }

  let totalStake = 0;
  let totalProfit = 0;
  let totalExpectedProfit = 0;
  let totalVarNull = 0;
  let totalVarEv = 0;
  let weightedOddsSum = 0;

  for (const b of valid) {
    totalStake += b.stake;
    totalProfit += b.realizedProfit;
    weightedOddsSum += b.odds * b.stake;

    // Null H0: p0 = 1 / odds -> E[profit] = 0, Var[profit] = stake^2 * (odds - 1)
    totalVarNull += b.stake * b.stake * Math.max(0.01, b.odds - 1);

    // Under EV model: p = 1 / fairOdds
    const pTrue =
      b.fairOdds > 1.005 ? Math.max(0.005, Math.min(0.995, 1 / b.fairOdds)) : 1 / b.odds;
    const expP = b.stake * (pTrue * b.odds - 1);
    totalExpectedProfit += expP;
    totalVarEv += b.stake * b.stake * b.odds * b.odds * pTrue * (1 - pTrue);
  }

  const realizedYield = totalStake > 0 ? totalProfit / totalStake : 0;
  const expectedYield = totalStake > 0 ? totalExpectedProfit / totalStake : 0;
  const stdProfitNull = Math.sqrt(Math.max(1e-6, totalVarNull));
  const stdProfitEv = Math.sqrt(Math.max(1e-6, totalVarEv));
  const stdDevYieldPct = totalStake > 0 ? round2((stdProfitNull / totalStake) * 100) : 0;

  const zScoreVsZero = totalProfit / stdProfitNull;
  const pValueVsZero = normalUpperTailPValue(zScoreVsZero);
  const oneInX =
    pValueVsZero > 0 ? Math.min(1_000_000_000, Math.round(1 / pValueVsZero)) : 1_000_000_000;
  const zScoreVsEv = (totalProfit - totalExpectedProfit) / stdProfitEv;

  const avgOdds = totalStake > 0 ? weightedOddsSum / totalStake : 2;
  const targetEdge = Math.max(0.005, expectedYield > 0 ? expectedYield : realizedYield > 0 ? realizedYield : 0.03);
  const betsNeededForP05 = Math.ceil(Math.pow(1.64485 / targetEdge, 2) * Math.max(0.1, avgOdds - 1));
  const betsNeededForP01 = Math.ceil(Math.pow(2.32635 / targetEdge, 2) * Math.max(0.1, avgOdds - 1));

  const { verdict, verdictLabel } = classifySignificance(n, pValueVsZero, zScoreVsZero);

  return {
    sampleSize: n,
    realizedYieldPct: round2(realizedYield * 100),
    expectedYieldPct: round2(expectedYield * 100),
    stdDevYieldPct,
    zScoreVsZero: round2(zScoreVsZero),
    pValueVsZero,
    oneInX,
    zScoreVsEv: round2(zScoreVsEv),
    betsNeededForP05,
    betsNeededForP01,
    verdict,
    verdictLabel,
  };
}

function classifySignificance(
  n: number,
  pVal: number,
  z: number
): { verdict: StatisticalSignificanceResult['verdict']; verdictLabel: string } {
  if (n < 30) {
    return {
      verdict: 'insufficient',
      verdictLabel: 'Campione piccolo — affidati al CLV',
    };
  }
  if (z <= 0 || pVal > 0.2) {
    return {
      verdict: 'noise',
      verdictLabel: 'Compatibile con varianza / caso',
    };
  }
  if (pVal > 0.05) {
    return {
      verdict: 'promising',
      verdictLabel: 'Trend positivo, campione ancora in crescita',
    };
  }
  if (pVal > 0.01) {
    return {
      verdict: 'significant',
      verdictLabel: 'Edge statisticamente significativo (p < 0.05)',
    };
  }
  return {
    verdict: 'elite',
    verdictLabel: 'Edge altamente dimostrato (p < 0.01)',
  };
}

/* =========================================================================
   ODDS CONVERSION UTILITIES
   ========================================================================= */

export interface OddsConversions {
  decimal: number;
  impliedProbPct: number;
  american: string;
  fractional: string;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function convertFromDecimalOdds(decimal: number): OddsConversions {
  const safe = Number.isFinite(decimal) && decimal > 1.001 ? decimal : 2.0;
  const impliedProbPct = round2((1 / safe) * 100);
  const americanVal =
    safe >= 2.0 ? Math.round((safe - 1) * 100) : Math.round(-100 / (safe - 1));
  const american = americanVal > 0 ? `+${americanVal}` : `${americanVal}`;

  const num = Math.round((safe - 1) * 100);
  const den = 100;
  const div = gcd(num, den);
  const fractional = `${Math.max(1, num / div)}/${Math.max(1, den / div)}`;

  return {
    decimal: round3(safe),
    impliedProbPct,
    american,
    fractional,
  };
}

export function americanToDecimalOdds(american: number): number {
  if (!Number.isFinite(american) || american === 0) return 2.0;
  if (american > 0) return round3(1 + american / 100);
  return round3(1 + 100 / Math.abs(american));
}

/* =========================================================================
   MONTE CARLO VARIANCE SIMULATOR
   ========================================================================= */

export type MonteCarloStakingMode = 'kelly' | 'flat_pct' | 'flat_eur';

export interface MonteCarloInput {
  initialBankroll: number;
  numBets: number;
  avgEdgePct: number;
  avgOdds: number;
  /** If true, samples realistic heterogeneous odds centered on avgOdds (e.g. [0.65x..1.55x]) */
  heterogeneousOdds: boolean;
  stakingMode: MonteCarloStakingMode;
  /** Kelly multiplier (e.g. 0.25) when stakingMode === 'kelly' */
  kellyFraction: number;
  /** Max % of bankroll per bet (Kelly cap) or Flat % when stakingMode === 'flat_pct' */
  stakePct: number;
  /** Flat € per bet when stakingMode === 'flat_eur' */
  flatStakeEur: number;
  /** Number of trajectories (default 500, max 1200) */
  simulations: number;
  /** Optional deterministic seed for reproducible unit tests */
  seed?: number;
}

export interface MonteCarloStepPoint {
  bet: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  evLine: number;
  sample0: number;
  sample1: number;
  sample2: number;
  sample3: number;
}

export interface MonteCarloHistogramBin {
  label: string;
  minBankroll: number;
  maxBankroll: number;
  count: number;
  pct: number;
  isProfit: boolean;
}

export interface MonteCarloSummary {
  initialBankroll: number;
  expectedFinalBankroll: number;
  medianFinalBankroll: number;
  p5FinalBankroll: number;
  p25FinalBankroll: number;
  p75FinalBankroll: number;
  p95FinalBankroll: number;
  probProfitPct: number;
  probDoublePct: number;
  probDrawdown25Pct: number;
  probDrawdown50Pct: number;
  riskOfRuinPct: number;
  medianMaxDrawdownPct: number;
  p95MaxDrawdownPct: number;
  longestLosingStreakMedian: number;
  longestLosingStreakP95: number;
  betsFor80PctProfit: number;
  betsFor90PctProfit: number;
  betsFor95PctProfit: number;
}

export interface MonteCarloResult {
  points: MonteCarloStepPoint[];
  histogram: MonteCarloHistogramBin[];
  summary: MonteCarloSummary;
}

function createMulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.max(0, Math.min(sortedAsc.length - 1, (sortedAsc.length - 1) * p));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (idx - lo);
}

/**
 * Runs a full Monte Carlo bankroll variance simulation for Value Betting.
 */
export function runMonteCarloSimulation(input: MonteCarloInput): MonteCarloResult {
  const initialBankroll = Math.max(50, input.initialBankroll || 1000);
  const numBets = Math.max(20, Math.min(5000, Math.round(input.numBets || 500)));
  const avgEdge = Math.max(-0.1, Math.min(0.4, (input.avgEdgePct || 0) / 100));
  const baseOdds = Math.max(1.15, Math.min(15, input.avgOdds || 2.1));
  const simulations = Math.max(50, Math.min(1200, Math.round(input.simulations || 400)));
  const kellyMult = Math.max(0.05, Math.min(1.5, input.kellyFraction || 0.25));
  const stakePct = Math.max(0.1, Math.min(25, input.stakePct || 2)) / 100;
  const flatStakeEur = Math.max(1, input.flatStakeEur || 20);
  const rand = createMulberry32(
    input.seed !== undefined ? input.seed : Math.floor(Math.random() * 0xffffffff)
  );

  // Sample checkpoint steps (about 40–50 points on chart for silky rendering)
  const targetPoints = 44;
  const stepInterval = Math.max(1, Math.floor(numBets / targetPoints));
  const checkpoints: number[] = [0];
  for (let s = stepInterval; s < numBets; s += stepInterval) {
    checkpoints.push(s);
  }
  if (checkpoints[checkpoints.length - 1] !== numBets) {
    checkpoints.push(numBets);
  }
  const numCheckpoints = checkpoints.length;
  const checkpointSet = new Map<number, number>(checkpoints.map((betNum, idx) => [betNum, idx]));

  // Store values per checkpoint across simulations
  const valuesAtCheckpoint: number[][] = Array.from({ length: numCheckpoints }, () =>
    new Array<number>(simulations)
  );
  const samplePaths: number[][] = Array.from({ length: 4 }, () =>
    new Array<number>(numCheckpoints).fill(initialBankroll)
  );

  const finalBankrolls = new Array<number>(simulations);
  const maxDrawdowns = new Array<number>(simulations);
  const longestStreaks = new Array<number>(simulations);
  let ruinCount = 0;
  let dd25Count = 0;
  let dd50Count = 0;

  const ruinThreshold = initialBankroll * 0.05;

  for (let sim = 0; sim < simulations; sim++) {
    let br = initialBankroll;
    let peak = initialBankroll;
    let maxDd = 0;
    let curLossStreak = 0;
    let maxLossStreak = 0;
    let ruined = false;

    valuesAtCheckpoint[0][sim] = br;
    if (sim < 4) samplePaths[sim][0] = br;

    for (let bet = 1; bet <= numBets; bet++) {
      if (br > 0.5) {
        let odds = baseOdds;
        let edge = avgEdge;
        if (input.heterogeneousOdds) {
          // Mild realistic dispersion around avgOdds and avgEdge
          const u = (rand() + rand()) / 2; // triangular [0,1] centered at 0.5
          const oddsSpread = 0.65 + u * 0.85; // 0.65x..1.50x
          odds = Math.max(1.25, Math.min(12, 1 + (baseOdds - 1) * oddsSpread));
          const edgeSpread = 0.55 + rand() * 0.9; // 0.55x..1.45x
          edge = avgEdge * edgeSpread;
        }

        const trueProb = Math.max(0.02, Math.min(0.96, (1 + edge) / odds));
        let stake = 0;
        if (input.stakingMode === 'flat_eur') {
          stake = Math.min(br, flatStakeEur);
        } else if (input.stakingMode === 'flat_pct') {
          stake = br * stakePct;
        } else {
          // Fractional Kelly with hard cap = stakePct
          const fullK = edge > 0 ? edge / (odds - 1) : 0;
          const appliedFrac = Math.min(stakePct, Math.max(0, fullK * kellyMult));
          stake = br * appliedFrac;
        }

        if (rand() < trueProb) {
          br += stake * (odds - 1);
          curLossStreak = 0;
        } else {
          br = Math.max(0, br - stake);
          curLossStreak += 1;
          if (curLossStreak > maxLossStreak) maxLossStreak = curLossStreak;
        }

        if (br > peak) peak = br;
        const dd = peak > 0 ? (peak - br) / peak : 1;
        if (dd > maxDd) maxDd = dd;
        if (br <= ruinThreshold) ruined = true;
      }

      const cpIdx = checkpointSet.get(bet);
      if (cpIdx !== undefined) {
        valuesAtCheckpoint[cpIdx][sim] = br;
        if (sim < 4) samplePaths[sim][cpIdx] = round2(br);
      }
    }

    finalBankrolls[sim] = br;
    maxDrawdowns[sim] = maxDd;
    longestStreaks[sim] = maxLossStreak;
    if (ruined) ruinCount += 1;
    if (maxDd >= 0.25) dd25Count += 1;
    if (maxDd >= 0.5) dd50Count += 1;
  }

  // Compute theoretical expected bankroll curve
  const avgFullK = avgEdge > 0 ? avgEdge / Math.max(0.15, baseOdds - 1) : 0;
  const effFrac =
    input.stakingMode === 'kelly'
      ? Math.min(stakePct, avgFullK * kellyMult)
      : input.stakingMode === 'flat_pct'
      ? stakePct
      : 0;

  const points: MonteCarloStepPoint[] = checkpoints.map((betNum, idx) => {
    const col = [...valuesAtCheckpoint[idx]].sort((a, b) => a - b);
    const evLine =
      input.stakingMode === 'flat_eur'
        ? initialBankroll + betNum * flatStakeEur * avgEdge
        : initialBankroll * Math.pow(1 + effFrac * avgEdge, betNum);

    return {
      bet: betNum,
      p5: round2(percentile(col, 0.05)),
      p25: round2(percentile(col, 0.25)),
      p50: round2(percentile(col, 0.5)),
      p75: round2(percentile(col, 0.75)),
      p95: round2(percentile(col, 0.95)),
      evLine: round2(Math.min(evLine, initialBankroll * 50)),
      sample0: samplePaths[0][idx],
      sample1: samplePaths[1][idx],
      sample2: samplePaths[2][idx],
      sample3: samplePaths[3][idx],
    };
  });

  const sortedFinals = [...finalBankrolls].sort((a, b) => a - b);
  const sortedDd = [...maxDrawdowns].sort((a, b) => a - b);
  const sortedStreaks = [...longestStreaks].sort((a, b) => a - b);

  // Build 12-bin histogram of final bankrolls (clipped at P98 so outliers don't crush visual scale)
  const histMin = Math.floor(Math.min(sortedFinals[0], initialBankroll * 0.5) / 50) * 50;
  const histMaxRaw = Math.max(percentile(sortedFinals, 0.97), initialBankroll * 1.25);
  const histMax = Math.ceil(histMaxRaw / 50) * 50;
  const binCount = 12;
  const binWidth = Math.max(25, (histMax - histMin) / binCount);

  const histogram: MonteCarloHistogramBin[] = Array.from({ length: binCount }, (_, i) => {
    const minB = round2(histMin + i * binWidth);
    const maxB = round2(i === binCount - 1 ? Math.max(histMax, sortedFinals[sortedFinals.length - 1] + 1) : histMin + (i + 1) * binWidth);
    const mid = (minB + maxB) / 2;
    return {
      label: `€${Math.round(minB)}`,
      minBankroll: minB,
      maxBankroll: maxB,
      count: 0,
      pct: 0,
      isProfit: mid >= initialBankroll,
    };
  });

  for (const val of finalBankrolls) {
    let idx = Math.floor((val - histMin) / binWidth);
    if (idx < 0) idx = 0;
    if (idx >= binCount) idx = binCount - 1;
    histogram[idx].count += 1;
  }
  for (const bin of histogram) {
    bin.pct = round2((bin.count / simulations) * 100);
  }

  // Analytical sample size for P(profit > 0) >= 80%, 90%, 95%
  // N = (z / edge)^2 * (odds * (1 + edge) * (1 - (1 + edge)/odds))
  const safeEdge = Math.max(0.005, avgEdge);
  const pWin = Math.max(0.02, Math.min(0.96, (1 + safeEdge) / baseOdds));
  const unitVar = Math.max(0.1, baseOdds * baseOdds * pWin * (1 - pWin));
  const betsForProb = (z: number) => Math.ceil(Math.pow(z / safeEdge, 2) * unitVar);

  const probProfitPct = round2(
    (finalBankrolls.filter((v) => v > initialBankroll).length / simulations) * 100
  );
  const probDoublePct = round2(
    (finalBankrolls.filter((v) => v >= initialBankroll * 2).length / simulations) * 100
  );
  const expectedFinalBankroll = round2(
    finalBankrolls.reduce((acc, v) => acc + v, 0) / simulations
  );

  return {
    points,
    histogram,
    summary: {
      initialBankroll,
      expectedFinalBankroll,
      medianFinalBankroll: round2(percentile(sortedFinals, 0.5)),
      p5FinalBankroll: round2(percentile(sortedFinals, 0.05)),
      p25FinalBankroll: round2(percentile(sortedFinals, 0.25)),
      p75FinalBankroll: round2(percentile(sortedFinals, 0.75)),
      p95FinalBankroll: round2(percentile(sortedFinals, 0.95)),
      probProfitPct,
      probDoublePct,
      probDrawdown25Pct: round2((dd25Count / simulations) * 100),
      probDrawdown50Pct: round2((dd50Count / simulations) * 100),
      riskOfRuinPct: round2((ruinCount / simulations) * 100),
      medianMaxDrawdownPct: round2(percentile(sortedDd, 0.5) * 100),
      p95MaxDrawdownPct: round2(percentile(sortedDd, 0.95) * 100),
      longestLosingStreakMedian: Math.round(percentile(sortedStreaks, 0.5)),
      longestLosingStreakP95: Math.round(percentile(sortedStreaks, 0.95)),
      betsFor80PctProfit: avgEdge > 0 ? betsForProb(0.8416) : 0,
      betsFor90PctProfit: avgEdge > 0 ? betsForProb(1.2816) : 0,
      betsFor95PctProfit: avgEdge > 0 ? betsForProb(1.6449) : 0,
    },
  };
}
