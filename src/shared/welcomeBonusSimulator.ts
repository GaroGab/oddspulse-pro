import { round2 } from './math';

export type SimulationScenarioKey = 'conservative' | 'realistic' | 'optimal';

export interface SimulationScenarioParams {
  key: SimulationScenarioKey;
  label: string;
  /** Rating % su scommessa singola (es. 96.5) */
  singleRatingPct: number;
  /** Rating % medio per singola gamba di una multipla sequenziale (es. 96.5) */
  multiLegRatingPct: number;
  /** Commissione exchange % (es. 4.5) — usata per stima liquidità/SNR e trasparenza */
  exchangeCommissionPct: number;
  /** Moltiplicatore prudenziale per strategie casinò (0.78 conservativo, 1.0 realistico, 1.18 ottimale) */
  casinoVarianceScale: number;
}

export const DEFAULT_SIMULATION_SCENARIOS: Record<SimulationScenarioKey, SimulationScenarioParams> = {
  conservative: {
    key: 'conservative',
    label: 'Conservativo',
    singleRatingPct: 94.5,
    multiLegRatingPct: 95.0,
    exchangeCommissionPct: 5.0,
    casinoVarianceScale: 0.78,
  },
  realistic: {
    key: 'realistic',
    label: 'Realistico',
    singleRatingPct: 96.5,
    multiLegRatingPct: 96.5,
    exchangeCommissionPct: 4.5,
    casinoVarianceScale: 1.0,
  },
  optimal: {
    key: 'optimal',
    label: 'Ottimale',
    singleRatingPct: 98.0,
    multiLegRatingPct: 97.8,
    exchangeCommissionPct: 2.0,
    casinoVarianceScale: 1.18,
  },
};

export type DeadlineFeasibilityLevel = 'comfortable' | 'tight' | 'critical' | 'unfeasible';

export interface DeadlineAssessment {
  level: DeadlineFeasibilityLevel;
  /** Etichetta sintetica del livello (es. "Comoda", "Stretta", "Critica", "Impraticabile") */
  levelLabel: string;
  /** Finestra più stringente in giorni (es. 2, 3, 5, 7, 30) */
  bottleneckDays: number;
  /** Etichetta compatta finestra (es. "48h", "3gg", "5gg", "7gg", "30gg") */
  bottleneckDaysLabel: string;
  /** Descrizione sintetica del componente collo di bottiglia */
  bottleneckLabel: string;
  /** Ritmo atteso per completare entro la scadenza */
  paceSummary: string;
  /** Ritmo nel caso peggiore senza bust-out (quando applicabile) */
  worstCasePaceSummary?: string;
  /** Rapporto tempo richiesto / tempo utile disponibile (<= 0.65 comoda, <= 1.0 stretta, <= 1.35 critica, > 1.35 impraticabile) */
  pressureRatio: number;
  /** Avviso operativo quando la scadenza è stretta/critica/impraticabile */
  warning?: string;
}

interface TemporalConstraintMeta {
  /** Giorni disponibili per completare questo componente (o la singola tranche se tranchesCount > 1) */
  deadlineDays?: number;
  /** Numero di tranche separate nel tempo con finestra indipendente */
  tranchesCount?: number;
  /** Puntata pratica tipica per singola schedina (usata per stimare il ritmo in schedine/giorno) */
  typicalStakePerTicket?: number;
  /** True se anche la conclusione e refertazione degli eventi deve avvenire entro la scadenza */
  settlementIncludedInDeadline?: boolean;
}

export type BonusSimulationComponent =
  | (TemporalConstraintMeta & {
      kind: 'qualifying_bet';
      label: string;
      /** Importo fisso o multiplo del deposito se scalesWithDeposit = true */
      stake?: number;
      /** Se definito con scalesWithDeposit, turnover = deposit * depositMultiplier */
      depositMultiplier?: number;
      scalesWithDeposit?: boolean;
      legs: number;
      avgLegOdds: number;
      multiBoostPct?: number;
      count?: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'real_bonus_sr';
      label: string;
      /** Importo fisso del bonus oppure % del deposito con cap maxAmount */
      fixedAmount?: number;
      pctOfDeposit?: number;
      maxAmount?: number;
      legs: number;
      avgLegOdds: number;
      multiBoostPct?: number;
      count?: number;
      /** Rollover extra (default 1 = rigioco 1x classico) */
      rolloverMultiplier?: number;
      /** Permette all'utente di modificare il moltiplicatore rollover nel simulatore (es. 888sport 2x–10x) */
      rolloverRange?: [number, number];
      /** Tetto massimo per singolo ticket bonus (es. 10€ NetBet, 100€ Eurobet/GD) */
      maxStakePerBet?: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'freebet_snr';
      label: string;
      /** Importo fisso della freebet oppure % del deposito con cap maxAmount */
      fixedAmount?: number;
      pctOfDeposit?: number;
      maxAmount?: number;
      legs: number;
      avgLegOdds: number;
      count?: number;
      /** Valore singolo voucher/tranche freebet (es. 10€ su PokerStars) per stimare la scadenza */
      maxStakePerBet?: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'rollover_bustout';
      label: string;
      fixedAmount?: number;
      pctOfDeposit?: number;
      maxAmount?: number;
      rolloverMultiplier: number;
      /** Permette all'utente di modificare il moltiplicatore rollover nel simulatore (es. SNAI 3x–6x) */
      rolloverRange?: [number, number];
      legs: number;
      avgLegOdds: number;
      maxStakePerBet?: number;
      /** Se presente e <= bonus*1.5, applica la penalità di cap di conversione */
      conversionCap?: number;
      /** Se 1, dopo il rollover il saldo diventa Real Bonus da rigiocare 1x */
      finalRealBonusWagering?: number;
      finalRealLegs?: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'exchange_cashback';
      label: string;
      maxRefundPerPeriod: number;
      periods: number;
      /** Volume medio di copertura a periodo necessario per incassare il rimborso sull'Exchange */
      qualifyingVolumePerPeriod: number;
      bonusLegs: number;
      bonusAvgLegOdds: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'casino_free_spins';
      label: string;
      spinsCount: number;
      spinValue: number;
      rtp: number;
      /** 1 = vincite direttamente in Real Bonus 1x; >1 = Fun Bonus con wagering Mx */
      wageringMultiplier: number;
      conversionCapPerTranche?: number;
      tranches?: number;
      seed?: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'casino_fun_bonus';
      label: string;
      bonusPerTranche: number;
      tranches: number;
      wageringMultiplier: number;
      conversionCapPerTranche: number;
      rtpPhase1: number;
      rtpPhase2: number;
      maxBetPerSpin: number;
      /** Percentuale di contribuzione delle slot al wagering (default 100) */
      contributionPct?: number;
      seed: number;
    })
  | (TemporalConstraintMeta & {
      kind: 'casino_live_table';
      label: string;
      bonusPerTranche: number;
      tranches: number;
      wageringMultiplier: number;
      conversionCapPerTranche: number;
      /** RTP medio del tavolo (es. 0.994 Blackjack Live strategia base) */
      rtp: number;
      /** Puntata media per mano (€) */
      betPerHand: number;
      /** Percentuale contribuzione del tavolo al turnover (es. 25 per Blackjack Live Betflag) */
      contributionPct: number;
      /** Secondi medi per singola mano Live (default 25s) */
      secPerHand?: number;
      seed: number;
    });

export interface WelcomeBonusSimulationModel {
  defaultDeposit: number;
  minDeposit: number;
  maxDeposit: number;
  scalableDeposit: boolean;
  /** Bankroll Exchange base consigliato al deposito predefinito (scala con il deposito se scalabile) */
  baseRecommendedBankroll: number;
  /** Se true, il simulatore mostra il selettore rollover personalizzabile */
  variableRollover?: {
    label: string;
    defaultValue: number;
    min: number;
    max: number;
  };
  /** Se true, l'offerta riguarda principalmente il Casinò (nasconde slider rating sport se non usati) */
  isPureCasino?: boolean;
  components: BonusSimulationComponent[];
}

export interface SimulationOverrides {
  deposit?: number;
  singleRatingPct?: number;
  multiLegRatingPct?: number;
  exchangeCommissionPct?: number;
  rolloverMultiplier?: number;
  casinoVarianceScale?: number;
}

export interface SimulationBreakdownItem {
  label: string;
  delta: number;
  detail: string;
}

export interface WelcomeBonusSimulationResult {
  depositUsed: number;
  netProfit: number;
  /** Profitto netto nel caso peggiore lineare (senza bust-out nei rollover) */
  worstCaseProfit: number;
  hasBustOutUpside: boolean;
  qualifyingCost: number;
  grossExtraction: number;
  roiPct: number | null; // null quando deposito = 0 (rischio zero)
  estimatedBankroll: number;
  /** Rating minimo per gamba (%) sopra cui il bonus rimane in profitto, se rilevante */
  breakEvenLegRatingPct: number | null;
  isProfitable: boolean;
  deadlineAssessment: DeadlineAssessment;
  breakdown: SimulationBreakdownItem[];
}

export interface ThreeScenarioSimulation {
  conservative: WelcomeBonusSimulationResult;
  realistic: WelcomeBonusSimulationResult;
  optimal: WelcomeBonusSimulationResult;
}

// Cache deterministica per simulazioni Monte Carlo casinò (evita ricalcoli inutili durante il render)
const casinoMcCache = new Map<string, { evTotal: number; evPerTranche: number; convProbPct: number; phase2Hours: number; requiredPhase2Bet: number }>();
const liveMcCache = new Map<string, { evTotal: number; evPerTranche: number; convProbPct: number; handsPerTranche: number; hoursPerTranche: number }>();

const SLOT_SEC_PER_SPIN = 2.3;
const COMFORTABLE_CASINO_HOURS_PER_DAY = 2.2;

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNormalZ(rand: () => number): number {
  const u1 = Math.max(1e-9, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Simulazione Monte Carlo deterministica con barriera assorbente a 0€ (Mulberry32) per Fun Bonus
 * Casinò 2-Fasi (Fase 1 alta volatilità → Fase 2 grind), tenendo conto della scadenza reale
 * (se la scadenza è stretta, la puntata in Fase 2 non può scendere sotto il minimo necessario
 * a finire gli spin in tempo, aumentando realisticamente la varianza).
 */
export function simulateCasinoFunBonusDeterministic(params: {
  bonusPerTranche: number;
  tranches: number;
  wageringMultiplier: number;
  conversionCapPerTranche: number;
  rtpPhase1: number;
  rtpPhase2: number;
  maxBetPerSpin: number;
  contributionPct?: number;
  deadlineDays?: number;
  seed: number;
  trials?: number;
}): {
  evTotal: number;
  evPerTranche: number;
  convProbPct: number;
  phase2Hours: number;
  requiredPhase2Bet: number;
} {
  const {
    bonusPerTranche,
    tranches,
    wageringMultiplier,
    conversionCapPerTranche,
    rtpPhase1,
    rtpPhase2,
    maxBetPerSpin,
    contributionPct = 100,
    deadlineDays = 7,
    seed,
    trials = 2500,
  } = params;

  const cacheKey = [
    bonusPerTranche,
    tranches,
    wageringMultiplier,
    conversionCapPerTranche,
    rtpPhase1.toFixed(4),
    rtpPhase2.toFixed(4),
    maxBetPerSpin,
    contributionPct,
    deadlineDays,
    seed,
    trials,
  ].join('|');

  const cached = casinoMcCache.get(cacheKey);
  if (cached) return cached;

  const rand = createMulberry32(seed);

  // Distribuzione realistica video slot ADM alta volatilità (media normalizzata = rtpPhase1)
  // Base mean = 0.9655
  const spinHighVol = (bet: number): number => {
    const u = rand();
    const scale = rtpPhase1 / 0.9655;
    if (u < 0.61515) return 0;
    if (u < 0.86515) return bet * 0.35 * scale;
    if (u < 0.96015) return bet * 1.5 * scale;
    if (u < 0.98815) return bet * 6.0 * scale;
    if (u < 0.99715) return bet * 22.0 * scale;
    if (u < 0.99935) return bet * 85.0 * scale;
    if (u < 0.99985) return bet * 200.0 * scale;
    return bet * 550.0 * scale;
  };

  const effContribution = Math.max(0.1, Math.min(1, contributionPct / 100));
  const effectiveWager = (bonusPerTranche * wageringMultiplier) / effContribution;
  const maxSpinsComfortable = Math.max(
    500,
    Math.floor((deadlineDays * COMFORTABLE_CASINO_HOURS_PER_DAY * 3600) / SLOT_SEC_PER_SPIN)
  );
  const minBetForDeadline = effectiveWager / maxSpinsComfortable;
  const phase2MinBet = Math.min(maxBetPerSpin, Math.max(0.2, minBetForDeadline));
  // Puntata pratica realistica in Fase 2 (minimo 0.40€ se consentito dal maxBet per non trascinare ore di spin)
  const practicalPhase2Bet = Math.min(maxBetPerSpin, Math.max(0.4, minBetForDeadline));
  const phase2Hours = ((effectiveWager / practicalPhase2Bet) * SLOT_SEC_PER_SPIN) / 3600;

  const expectedGrindLoss = effectiveWager * (1 - rtpPhase2);
  const desiredEnd = Math.min(conversionCapPerTranche, bonusPerTranche * 1.6);
  const switchThreshold = Math.min(
    bonusPerTranche * 7.5,
    expectedGrindLoss + desiredEnd * 1.25
  );

  const highBet = Math.max(0.2, Math.min(maxBetPerSpin, bonusPerTranche * 0.015));

  let totalConverted = 0;
  let conversions = 0;

  for (let i = 0; i < trials; i++) {
    let bal = bonusPerTranche;
    let wagered = 0;

    // Fase 1: Alta volatilità fino a bust (< highBet) o raggiungimento soglia di sicurezza
    let spinGuard = 0;
    while (bal >= highBet && wagered < effectiveWager && bal < switchThreshold && spinGuard < 4000) {
      bal -= highBet;
      wagered += highBet;
      bal += spinHighVol(highBet);
      spinGuard++;
    }

    // Fase 2: Grind con barriera assorbente a 0€ (30 blocchi sequenziali) SOLO se ancora in vita!
    if (bal >= highBet && wagered < effectiveWager) {
      const remW = effectiveWager - wagered;
      const smallBet = Math.max(phase2MinBet, Math.min(maxBetPerSpin, bal * 0.0035));
      const chunks = 30;
      const chunkW = remW / chunks;
      const chunkSpins = Math.max(1, chunkW / smallBet);
      const chunkMeanLoss = chunkW * (1 - rtpPhase2);
      const chunkSd = 3.2 * smallBet * Math.sqrt(chunkSpins);
      for (let c = 0; c < chunks; c++) {
        bal = bal - chunkMeanLoss + sampleNormalZ(rand) * chunkSd;
        if (bal <= smallBet) {
          bal = 0;
          break;
        }
      }
    } else if (bal < highBet && wagered < effectiveWager) {
      bal = 0;
    }

    if (bal > 0.5) {
      const cappedReal = Math.min(bal, conversionCapPerTranche);
      // 1x rigioco finale sul Real Bonus convertito
      const finalCash = cappedReal * rtpPhase2;
      totalConverted += finalCash;
      conversions++;
    }
  }

  const evPerTranche = totalConverted / trials;
  const res = {
    evTotal: round2(evPerTranche * tranches),
    evPerTranche: round2(evPerTranche),
    convProbPct: round2((conversions / trials) * 100),
    phase2Hours: round2(phase2Hours),
    requiredPhase2Bet: round2(practicalPhase2Bet),
  };
  casinoMcCache.set(cacheKey, res);
  return res;
}

/**
 * Simulazione Monte Carlo deterministica per bonus Casinò Live (es. Blackjack Live strategia base
 * su Betflag CIE 5×200€, turnover 5x con contribuzione 25%).
 */
export function simulateCasinoLiveTableDeterministic(params: {
  bonusPerTranche: number;
  tranches: number;
  wageringMultiplier: number;
  conversionCapPerTranche: number;
  rtp: number;
  betPerHand: number;
  contributionPct: number;
  secPerHand?: number;
  seed: number;
  trials?: number;
}): {
  evTotal: number;
  evPerTranche: number;
  convProbPct: number;
  handsPerTranche: number;
  hoursPerTranche: number;
} {
  const {
    bonusPerTranche,
    tranches,
    wageringMultiplier,
    conversionCapPerTranche,
    rtp,
    betPerHand,
    contributionPct,
    secPerHand = 25,
    seed,
    trials = 2500,
  } = params;

  const cacheKey = [
    bonusPerTranche,
    tranches,
    wageringMultiplier,
    conversionCapPerTranche,
    rtp.toFixed(4),
    betPerHand,
    contributionPct,
    secPerHand,
    seed,
    trials,
  ].join('|');

  const cached = liveMcCache.get(cacheKey);
  if (cached) return cached;

  const rand = createMulberry32(seed);
  const effContribution = Math.max(0.05, Math.min(1, contributionPct / 100));
  const effWager = (bonusPerTranche * wageringMultiplier) / effContribution;
  const handsPerTranche = Math.ceil(effWager / Math.max(1, betPerHand));
  const hoursPerTranche = (handsPerTranche * secPerHand) / 3600;
  const edge = Math.max(0.002, 1 - rtp);

  // Distribuzione calibrata Blackjack Live: EV esatto = -edge per unità, SD ≈ 1.15 * bet
  const pRem = 0.768;
  const diff = -0.0905 - edge;
  const pW = Math.max(0.1, Math.min(0.65, (pRem + diff) / 2));

  let totalConv = 0;
  let convs = 0;

  for (let i = 0; i < trials; i++) {
    let bal = bonusPerTranche;
    for (let h = 0; h < handsPerTranche; h++) {
      if (bal < betPerHand) {
        bal = 0;
        break;
      }
      const u = rand();
      let mult: number;
      if (u < 0.047) mult = 1.5;
      else if (u < 0.132) mult = 0;
      else if (u < 0.187) mult = 2.0;
      else if (u < 0.232) mult = -2.0;
      else if (u < 0.232 + pW) mult = 1.0;
      else mult = -1.0;
      bal += mult * betPerHand;
      if (bal < 0) {
        bal = 0;
        break;
      }
    }

    if (bal > 0.5) {
      const capped = Math.min(bal, conversionCapPerTranche);
      // 1x rigioco finale Real Bonus al tavolo
      totalConv += capped * rtp;
      convs++;
    }
  }

  const evPerTranche = totalConv / trials;
  const res = {
    evTotal: round2(evPerTranche * tranches),
    evPerTranche: round2(evPerTranche),
    convProbPct: round2((convs / trials) * 100),
    handsPerTranche,
    hoursPerTranche: round2(hoursPerTranche),
  };
  liveMcCache.set(cacheKey, res);
  return res;
}

function clampDeposit(model: WelcomeBonusSimulationModel, raw?: number): number {
  const base = raw !== undefined && Number.isFinite(raw) ? raw : model.defaultDeposit;
  if (!model.scalableDeposit) return model.defaultDeposit;
  return Math.max(model.minDeposit, Math.min(model.maxDeposit, base));
}

function computeCombinedRating(
  legs: number,
  singleRating: number,
  multiLegRating: number,
  multiBoostPct = 0
): number {
  const baseR = legs <= 1 ? singleRating : Math.pow(multiLegRating, legs);
  const boosted = baseR * (1 + Math.max(0, multiBoostPct) / 100);
  return Math.min(1.03, Math.max(0.3, boosted));
}

function comfortableTicketsPerDay(legs: number): number {
  if (legs <= 1) return 2.2;
  if (legs === 2) return 1.5;
  if (legs === 3) return 1.15;
  if (legs === 4) return 0.95;
  return 0.85;
}

function formatDeadlineDaysShort(days: number): string {
  if (days <= 2) return `${Math.round(days * 24)}h`;
  return `${days}gg`;
}

function classifyDeadlinePressure(
  pressureRatio: number,
  bottleneckDays: number,
  worstCaseRatio?: number
): { level: DeadlineFeasibilityLevel; levelLabel: string } {
  const effectiveRatio =
    worstCaseRatio !== undefined
      ? Math.max(pressureRatio, pressureRatio * 0.55 + worstCaseRatio * 0.45)
      : pressureRatio;

  if (effectiveRatio > 1.45 || pressureRatio > 1.35) {
    return { level: 'unfeasible', levelLabel: 'Impraticabile' };
  }
  if (effectiveRatio > 1.02 || pressureRatio > 0.98) {
    return { level: 'critical', levelLabel: 'Critica' };
  }
  if (
    effectiveRatio > 0.62 ||
    (bottleneckDays <= 5 && pressureRatio > 0.25) ||
    (worstCaseRatio !== undefined && worstCaseRatio > 0.65)
  ) {
    return { level: 'tight', levelLabel: 'Stretta' };
  }
  return { level: 'comfortable', levelLabel: 'Comoda' };
}

interface CandidateConstraint {
  pressureRatio: number;
  worstCaseRatio?: number;
  bottleneckDays: number;
  bottleneckLabel: string;
  paceSummary: string;
  worstCasePaceSummary?: string;
  warning?: string;
}

/**
 * Motore principale di simulazione per un singolo WelcomeBonusSimulationModel.
 */
export function simulateWelcomeBonus(
  model: WelcomeBonusSimulationModel,
  scenario: SimulationScenarioParams = DEFAULT_SIMULATION_SCENARIOS.realistic,
  overrides: SimulationOverrides = {}
): WelcomeBonusSimulationResult {
  const deposit = clampDeposit(model, overrides.deposit);
  const singleRatingPct = overrides.singleRatingPct ?? scenario.singleRatingPct;
  const multiLegRatingPct = overrides.multiLegRatingPct ?? scenario.multiLegRatingPct;
  const casinoScale = overrides.casinoVarianceScale ?? scenario.casinoVarianceScale;

  const rSingle = Math.max(0.7, Math.min(1.02, singleRatingPct / 100));
  const rLeg = Math.max(0.7, Math.min(1.02, multiLegRatingPct / 100));

  let qualifyingCost = 0;
  let grossExtraction = 0;
  let worstCaseDeltaAdjust = 0;
  let hasBustOutUpside = false;
  const breakdown: SimulationBreakdownItem[] = [];
  const deadlineCandidates: CandidateConstraint[] = [];

  const hasBonusVariableRollover = model.components.some(
    (c) =>
      (c.kind === 'rollover_bustout' || c.kind === 'real_bonus_sr') &&
      c.rolloverRange !== undefined
  );

  for (const comp of model.components) {
    if (comp.kind === 'qualifying_bet') {
      const count = comp.count ?? 1;
      const mult =
        comp.scalesWithDeposit && comp.depositMultiplier !== undefined
          ? !hasBonusVariableRollover && overrides.rolloverMultiplier !== undefined
            ? overrides.rolloverMultiplier
            : comp.depositMultiplier
          : comp.depositMultiplier ?? 1;
      const totalStake = comp.scalesWithDeposit
        ? deposit * mult * count
        : (comp.stake ?? deposit) * count;
      const combR = computeCombinedRating(comp.legs, rSingle, rLeg, comp.multiBoostPct ?? 0);
      const loss = totalStake * Math.max(0, 1 - combR);
      qualifyingCost += loss;
      breakdown.push({
        label: comp.label,
        delta: round2(-loss),
        detail: `${round2(totalStake)}€ su ${comp.legs === 1 ? 'singole' : `multiple ${comp.legs} eventi`} (rating ${(combR * 100).toFixed(1)}%)`,
      });

      if (comp.deadlineDays && totalStake > 0) {
        const tranches = Math.max(1, comp.tranchesCount ?? 1);
        const volPerWindow = totalStake / tranches;
        const ticketStake = Math.max(
          10,
          Math.min(volPerWindow, comp.typicalStakePerTicket ?? Math.min(200, Math.max(50, deposit)))
        );
        const tickets = Math.max(1, Math.ceil(volPerWindow / ticketStake));
        const effDays = Math.max(0.75, comp.deadlineDays - (comp.settlementIncludedInDeadline ? 0.5 : 0));
        const daysNeeded = tickets / comfortableTicketsPerDay(comp.legs);
        const pressure = daysNeeded / effDays;
        const legsText = comp.legs === 1 ? 'singole' : `multiple ${comp.legs} eventi`;
        deadlineCandidates.push({
          pressureRatio: pressure,
          bottleneckDays: comp.deadlineDays,
          bottleneckLabel: `${comp.label} (${formatDeadlineDaysShort(comp.deadlineDays)})`,
          paceSummary: `~${tickets} ${legsText} (~${round2(volPerWindow)}€) in ${formatDeadlineDaysShort(comp.deadlineDays)} (~${daysNeeded.toFixed(1)}gg stimati)`,
          warning:
            pressure > 1.35
              ? `Volume troppo alto (${round2(volPerWindow)}€ su ${legsText}) per soli ${comp.deadlineDays} giorni: riduci il deposito nel simulatore!`
              : pressure > 0.62 || comp.deadlineDays <= 7
              ? `Finestra stretta (${comp.deadlineDays}gg${comp.settlementIncludedInDeadline ? ', refertazione inclusa' : ''}): attiva l’offerta di giovedì/venerdì prima di un weekend ricco di calcio.`
              : undefined,
        });
      }
    } else if (comp.kind === 'real_bonus_sr') {
      const count = comp.count ?? 1;
      const rawBonus =
        comp.fixedAmount !== undefined
          ? comp.fixedAmount * count
          : Math.min(comp.maxAmount ?? Infinity, (deposit * (comp.pctOfDeposit ?? 100)) / 100) *
            count;
      const combR = computeCombinedRating(comp.legs, rSingle, rLeg, comp.multiBoostPct ?? 0);
      const roll =
        comp.rolloverRange && overrides.rolloverMultiplier !== undefined
          ? Math.max(comp.rolloverRange[0], Math.min(comp.rolloverRange[1], overrides.rolloverMultiplier))
          : comp.rolloverMultiplier ?? 1;
      const val =
        roll <= 1
          ? rawBonus * combR
          : Math.max(0, rawBonus - rawBonus * roll * Math.max(0, 1 - combR));
      grossExtraction += val;
      breakdown.push({
        label: comp.label,
        delta: round2(val),
        detail: `Bonus ${round2(rawBonus)}€ (${roll}x su ${comp.legs === 1 ? 'singole' : `${comp.legs} eventi`}, estrazione ${(combR * 100).toFixed(1)}%)`,
      });

      if (comp.deadlineDays && rawBonus > 0) {
        const tranches = Math.max(1, comp.tranchesCount ?? count);
        const volPerWindow = (rawBonus * Math.max(1, roll)) / tranches;
        const maxPerBet = comp.maxStakePerBet ?? comp.typicalStakePerTicket ?? Math.min(100, volPerWindow);
        const ticketStake = Math.max(5, Math.min(volPerWindow, maxPerBet));
        const tickets = Math.max(1, Math.ceil(volPerWindow / ticketStake));
        const effDays = Math.max(0.75, comp.deadlineDays - (comp.settlementIncludedInDeadline ? 0.5 : 0));
        // Con puntate piccole (<= 20€) su multiple si possono gestire fino a ~2.2 schedine/giorno nel weekend
        const smallStakeBoost = ticketStake <= 20 && comp.legs >= 3 ? 1.8 : 1.0;
        const daysNeeded = tickets / (comfortableTicketsPerDay(comp.legs) * smallStakeBoost);
        const pressure = daysNeeded / effDays;
        const legsText = comp.legs === 1 ? 'singole' : `multiple ${comp.legs} eventi`;
        deadlineCandidates.push({
          pressureRatio: pressure,
          bottleneckDays: comp.deadlineDays,
          bottleneckLabel: `${comp.label} (${formatDeadlineDaysShort(comp.deadlineDays)}${tranches > 1 ? '/tranche' : ''})`,
          paceSummary: `${tickets} ${legsText} da ~${round2(ticketStake)}€ in ${formatDeadlineDaysShort(comp.deadlineDays)} (~${daysNeeded.toFixed(1)}gg stimati)`,
          warning:
            pressure > 1.35
              ? `Troppi ticket (${tickets} ${legsText} da max ${round2(ticketStake)}€) in soli ${comp.deadlineDays} giorni: abbassa il deposito!`
              : pressure > 0.95
              ? `Scadenza critica: ${tickets} ${legsText} da max ${round2(ticketStake)}€ in ${comp.deadlineDays} giorni. Sblocca il bonus di giovedì/venerdì prima del weekend!`
              : comp.deadlineDays <= 5
              ? `Scadenza breve (${comp.deadlineDays}gg per tranche): non lasciare scadere il bonus non giocato.`
              : undefined,
        });
      }
    } else if (comp.kind === 'freebet_snr') {
      const count = comp.count ?? 1;
      const totalFb =
        comp.fixedAmount !== undefined
          ? comp.fixedAmount * count
          : Math.min(comp.maxAmount ?? Infinity, (deposit * (comp.pctOfDeposit ?? 100)) / 100) *
            count;
      const combR = computeCombinedRating(comp.legs, rSingle, rLeg, 0);
      const Q = Math.pow(Math.max(1.2, comp.avgLegOdds), comp.legs);
      const extractionPct = ((Q - 1) / Q) * combR;
      const val = totalFb * extractionPct;
      grossExtraction += val;
      breakdown.push({
        label: comp.label,
        delta: round2(val),
        detail: `Freebet SNR ${round2(totalFb)}€ @${Q.toFixed(2)} (estrazione ${(extractionPct * 100).toFixed(1)}%)`,
      });

      if (comp.deadlineDays && totalFb > 0) {
        const tranches = Math.max(1, comp.tranchesCount ?? count);
        const volPerWindow = totalFb / tranches;
        const maxPerBet = comp.maxStakePerBet ?? comp.typicalStakePerTicket ?? volPerWindow;
        const ticketStake = Math.max(5, Math.min(volPerWindow, maxPerBet));
        const tickets = Math.max(1, Math.ceil(volPerWindow / ticketStake));
        const effDays = Math.max(0.75, comp.deadlineDays - (comp.settlementIncludedInDeadline ? 0.5 : 0));
        const smallStakeBoost = ticketStake <= 20 && comp.legs >= 3 ? 1.8 : 1.0;
        const daysNeeded = tickets / (comfortableTicketsPerDay(comp.legs) * smallStakeBoost);
        const pressure = daysNeeded / effDays;
        const legsText = comp.legs === 1 ? 'singole' : `multiple ${comp.legs} eventi`;
        deadlineCandidates.push({
          pressureRatio: pressure,
          bottleneckDays: comp.deadlineDays,
          bottleneckLabel: `${comp.label} (${formatDeadlineDaysShort(comp.deadlineDays)})`,
          paceSummary: `${tickets} ${legsText} da ~${round2(ticketStake)}€ in ${formatDeadlineDaysShort(comp.deadlineDays)} (~${daysNeeded.toFixed(1)}gg stimati)`,
          warning:
            pressure > 1.35
              ? `Troppi voucher Freebet (${tickets} ${legsText} da ${round2(ticketStake)}€) in soli ${comp.deadlineDays} giorni: abbassa il deposito nel simulatore!`
              : pressure > 0.95
              ? `Scadenza critica: ${tickets} ${legsText} da ${round2(ticketStake)}€ in ${comp.deadlineDays} giorni. Attiva l’offerta di giovedì/venerdì prima del weekend!`
              : comp.deadlineDays <= 7 && tickets >= 4
              ? `Finestra stretta (${comp.deadlineDays}gg per ${tickets} Freebet da ${round2(ticketStake)}€): gioca le prime nel weekend per non farne scadere nessuna.`
              : undefined,
        });
      }
    } else if (comp.kind === 'rollover_bustout') {
      const rawBonus =
        comp.fixedAmount !== undefined
          ? comp.fixedAmount
          : Math.min(comp.maxAmount ?? Infinity, (deposit * (comp.pctOfDeposit ?? 100)) / 100);
      const rollMult =
        comp.rolloverRange && overrides.rolloverMultiplier !== undefined
          ? Math.max(comp.rolloverRange[0], Math.min(comp.rolloverRange[1], overrides.rolloverMultiplier))
          : comp.rolloverMultiplier;

      const combR = computeCombinedRating(comp.legs, rSingle, rLeg, 0);
      const friction = Math.max(0, 1 - combR);
      const Q = Math.pow(Math.max(1.2, comp.avgLegOdds), comp.legs);
      const pWin = 1 / Q;
      const pLose = 1 - pWin;

      const maxPerBet = comp.maxStakePerBet ?? rawBonus;
      const numChunks = maxPerBet < rawBonus ? Math.ceil(rawBonus / maxPerBet) : 1;
      const chunkBonus = rawBonus / numChunks;
      const chunkRoll = (rawBonus * rollMult) / numChunks;

      const step1Bet = Math.min(chunkBonus, chunkRoll);
      const remAfterStep1 = Math.max(0, chunkRoll - step1Bet);
      const expectedTurnoverChunk = step1Bet + pWin * remAfterStep1;
      const totalExpectedTurnover = expectedTurnoverChunk * numChunks;
      const linearTurnover = rawBonus * rollMult;

      let capPenalty = 0;
      if (comp.conversionCap !== undefined && Number.isFinite(comp.conversionCap)) {
        const chunkCap = comp.conversionCap / numChunks;
        if (chunkBonus * Q > chunkCap) {
          capPenalty = Math.max(0, (chunkBonus - chunkCap / Q) * combR * numChunks);
        }
      }

      let ev = rawBonus - totalExpectedTurnover * friction - capPenalty;
      let linearEv = rawBonus - linearTurnover * friction - capPenalty;

      if (comp.finalRealBonusWagering && comp.finalRealBonusWagering > 0) {
        const finalR = computeCombinedRating(comp.finalRealLegs ?? 1, rSingle, rLeg, 0);
        if (ev > 0) ev *= finalR;
        if (linearEv > 0) linearEv *= finalR;
      }

      if (totalExpectedTurnover < linearTurnover - 1) {
        hasBustOutUpside = true;
        worstCaseDeltaAdjust += linearEv - ev;
      }

      grossExtraction += ev;
      breakdown.push({
        label: comp.label,
        delta: round2(ev),
        detail: `Bonus ${round2(rawBonus)}€ (${rollMult}x, bust-out al 1° colpo ${(pLose * 100).toFixed(0)}%, vol. atteso ${round2(totalExpectedTurnover)}€ vs ${round2(linearTurnover)}€ lineare)`,
      });

      if (comp.deadlineDays && rawBonus > 0) {
        // Se il bonus arriva in tranche separate (es. SNAI 4-5 tranche da ~100€), ogni tranche ha la sua finestra
        const tranches = Math.max(1, comp.tranchesCount ?? 1);
        const effTranches = Math.min(tranches, Math.max(1, numChunks));
        const expVolWindow = totalExpectedTurnover / effTranches;
        const worstVolWindow = linearTurnover / effTranches;
        const stakeForRemaining = Math.max(
          10,
          comp.typicalStakePerTicket ?? Math.min(maxPerBet, 100)
        );
        const expTickets = Math.max(1, expVolWindow / Math.min(maxPerBet, stakeForRemaining));
        const worstTickets = Math.max(1, Math.ceil(worstVolWindow / stakeForRemaining));

        const effDays = Math.max(0.75, comp.deadlineDays - (comp.settlementIncludedInDeadline ? 0.5 : 0));
        const expDaysNeeded = expTickets / comfortableTicketsPerDay(comp.legs);
        const worstDaysNeeded = worstTickets / comfortableTicketsPerDay(comp.legs);
        const pressure = expDaysNeeded / effDays;
        const worstRatio = worstDaysNeeded / effDays;
        const legsText = comp.legs === 1 ? 'singole' : `multiple ${comp.legs} eventi`;

        deadlineCandidates.push({
          pressureRatio: pressure,
          worstCaseRatio: worstRatio,
          bottleneckDays: comp.deadlineDays,
          bottleneckLabel: `${rollMult}x (${round2(worstVolWindow)}€${effTranches > 1 ? '/tranche' : ''}) in ${formatDeadlineDaysShort(comp.deadlineDays)}`,
          paceSummary: `Atteso Bust-Out: ~${expTickets.toFixed(1)} ${legsText} (~${expDaysNeeded.toFixed(1)}gg su ${comp.deadlineDays}gg)`,
          worstCasePaceSummary: `Se vince 1° colpo (${(pWin * 100).toFixed(0)}%): ${worstTickets} ${legsText} (${round2(worstVolWindow)}€) in ${comp.deadlineDays}gg (~${worstDaysNeeded.toFixed(1)}gg)`,
          warning:
            pressure > 1.35 || (worstRatio > 2.2 && pWin > 0.2)
              ? `Rollover ${rollMult}x troppo lungo rispetto a ${comp.deadlineDays} giorni! Riduci il deposito o verifica che l’accredito avvenga in tranche settimanali separate.`
              : worstRatio > 0.85 || comp.deadlineDays <= 7
              ? `Scadenza stretta (${comp.deadlineDays}gg${comp.settlementIncludedInDeadline ? ', eventi refertati inclusi' : ''}): grazie al Bust-Out chiudi quasi sempre in 1–3gg (${(pLose * 100).toFixed(0)}%), ma se vince il 1° ticket avrai bisogno del weekend intero per smaltire il residuo.`
              : undefined,
        });
      }
    } else if (comp.kind === 'exchange_cashback') {
      const qualPerPeriod = comp.qualifyingVolumePerPeriod * Math.max(0, 1 - rSingle);
      const totalQual = qualPerPeriod * comp.periods;
      const bonusR = computeCombinedRating(comp.bonusLegs, rSingle, rLeg, 0);
      const totalRefundVal = comp.maxRefundPerPeriod * comp.periods * bonusR;

      qualifyingCost += totalQual;
      grossExtraction += totalRefundVal;
      breakdown.push({
        label: `${comp.label} (coperture Exchange)`,
        delta: round2(-totalQual),
        detail: `${comp.periods} cicli × ~${comp.qualifyingVolumePerPeriod}€ volume @${(rSingle * 100).toFixed(1)}%`,
      });
      breakdown.push({
        label: `${comp.label} (rimborsi Bonus Sport)`,
        delta: round2(totalRefundVal),
        detail: `${comp.periods} × ${comp.maxRefundPerPeriod}€ rigiocati 1x @${(bonusR * 100).toFixed(1)}%`,
      });

      if (comp.deadlineDays) {
        deadlineCandidates.push({
          pressureRatio: 0.2,
          bottleneckDays: comp.deadlineDays,
          bottleneckLabel: `Rimborso settimanale (${comp.maxRefundPerPeriod}€ in ${comp.deadlineDays}gg)`,
          paceSummary: `1 singola da ${comp.maxRefundPerPeriod}€ a settimana entro ${comp.deadlineDays}gg`,
        });
      }
    } else if (comp.kind === 'casino_free_spins') {
      const tranches = comp.tranches ?? 1;
      const rawWinPerTranche = (comp.spinsCount / tranches) * comp.spinValue * comp.rtp;
      if (comp.wageringMultiplier <= 1) {
        const cashVal = rawWinPerTranche * tranches * comp.rtp * (0.9 + 0.1 * casinoScale);
        grossExtraction += cashVal;
        breakdown.push({
          label: comp.label,
          delta: round2(cashVal),
          detail: `${comp.spinsCount} FS × ${comp.spinValue.toFixed(2)}€ (RTP ${(comp.rtp * 100).toFixed(1)}%, Real Bonus 1x — rischio 0€)`,
        });
        if (comp.deadlineDays) {
          deadlineCandidates.push({
            pressureRatio: 0.15,
            bottleneckDays: comp.deadlineDays,
            bottleneckLabel: `${comp.spinsCount} Free Spin (usa entro ${formatDeadlineDaysShort(comp.deadlineDays)})`,
            paceSummary: `~5–10 minuti totali (Real Bonus 1x — nessun rollover lungo)`,
          });
        }
      } else {
        const mc = simulateCasinoFunBonusDeterministic({
          bonusPerTranche: rawWinPerTranche,
          tranches,
          wageringMultiplier: comp.wageringMultiplier,
          conversionCapPerTranche: comp.conversionCapPerTranche ?? rawWinPerTranche * 2,
          rtpPhase1: comp.rtp,
          rtpPhase2: comp.rtp,
          maxBetPerSpin: Math.min(2, Math.max(0.2, rawWinPerTranche * 0.1)),
          deadlineDays: comp.deadlineDays ?? 3,
          seed: comp.seed ?? 777,
        });
        const scaledEv = mc.evTotal * casinoScale;
        grossExtraction += scaledEv;
        breakdown.push({
          label: comp.label,
          delta: round2(scaledEv),
          detail: `${comp.spinsCount} FS in ${tranches} tranche (wagering ${comp.wageringMultiplier}x, prob. sblocco ${mc.convProbPct.toFixed(1)}% — rischio 0€)`,
        });
        if (comp.deadlineDays) {
          const pressure = mc.phase2Hours / (comp.deadlineDays * COMFORTABLE_CASINO_HOURS_PER_DAY);
          deadlineCandidates.push({
            pressureRatio: pressure,
            bottleneckDays: comp.deadlineDays,
            bottleneckLabel: `Free Spin ${comp.wageringMultiplier}x in ${formatDeadlineDaysShort(comp.deadlineDays)}`,
            paceSummary: `~${mc.phase2Hours.toFixed(1)}h di spin per tranche in ${formatDeadlineDaysShort(comp.deadlineDays)}`,
          });
        }
      }
    } else if (comp.kind === 'casino_fun_bonus') {
      const dDays = comp.deadlineDays ?? 3;
      const mc = simulateCasinoFunBonusDeterministic({
        bonusPerTranche: comp.bonusPerTranche,
        tranches: comp.tranches,
        wageringMultiplier: comp.wageringMultiplier,
        conversionCapPerTranche: comp.conversionCapPerTranche,
        rtpPhase1: comp.rtpPhase1,
        rtpPhase2: comp.rtpPhase2,
        maxBetPerSpin: comp.maxBetPerSpin,
        contributionPct: comp.contributionPct ?? 100,
        deadlineDays: dDays,
        seed: comp.seed,
      });
      const scaledEv = mc.evTotal * casinoScale;
      grossExtraction += scaledEv;
      const effWager =
        (comp.bonusPerTranche * comp.wageringMultiplier) /
        Math.max(0.1, Math.min(1, (comp.contributionPct ?? 100) / 100));
      breakdown.push({
        label: comp.label,
        delta: round2(scaledEv),
        detail: `${comp.tranches}×${comp.bonusPerTranche}€ Fun Bonus (${comp.wageringMultiplier}x = ${round2(effWager)}€, cap ${comp.conversionCapPerTranche}€, conv. ~${mc.convProbPct.toFixed(1)}% — rischio 0€)`,
      });

      const hoursAtHalfEuro = ((effWager / 0.5) * SLOT_SEC_PER_SPIN) / 3600;
      const pressure = mc.phase2Hours / (dDays * COMFORTABLE_CASINO_HOURS_PER_DAY);
      const forcedHighSpinPenalty = mc.requiredPhase2Bet > 1.0 ? 0.35 : 0;
      deadlineCandidates.push({
        pressureRatio: pressure + forcedHighSpinPenalty,
        bottleneckDays: dDays,
        bottleneckLabel: `${round2(effWager)}€ wagering (${comp.wageringMultiplier}x) in ${formatDeadlineDaysShort(dDays)}`,
        paceSummary: `~${mc.phase2Hours.toFixed(1)}h di spin a ≥${mc.requiredPhase2Bet.toFixed(2)}€/spin in ${formatDeadlineDaysShort(dDays)}`,
        worstCasePaceSummary:
          hoursAtHalfEuro > dDays * 6
            ? `A 0.50€/spin servirebbero ${hoursAtHalfEuro.toFixed(0)}h (impossibile in ${formatDeadlineDaysShort(dDays)}!): obbligatorio spin ≥${mc.requiredPhase2Bet.toFixed(2)}€`
            : undefined,
        warning:
          pressure + forcedHighSpinPenalty > 1.0
            ? `Scadenza strettissima (${formatDeadlineDaysShort(dDays)} per ${round2(effWager)}€ di rollover): impossibile completarla a spin bassi (0.20€–0.50€). Avvia solo se hai ~${mc.phase2Hours.toFixed(1)} ore libere in ${formatDeadlineDaysShort(dDays)} con spin ≥${mc.requiredPhase2Bet.toFixed(2)}€.`
            : dDays <= 3
            ? `Ogni tranche scade in ${formatDeadlineDaysShort(dDays)} (~${mc.phase2Hours.toFixed(1)}h di gioco): avvia la sessione subito dopo l’accredito.`
            : undefined,
      });
    } else if (comp.kind === 'casino_live_table') {
      const dDays = comp.deadlineDays ?? 2;
      const mc = simulateCasinoLiveTableDeterministic({
        bonusPerTranche: comp.bonusPerTranche,
        tranches: comp.tranches,
        wageringMultiplier: comp.wageringMultiplier,
        conversionCapPerTranche: comp.conversionCapPerTranche,
        rtp: comp.rtp,
        betPerHand: comp.betPerHand,
        contributionPct: comp.contributionPct,
        secPerHand: comp.secPerHand ?? 25,
        seed: comp.seed,
      });
      const scaledEv = mc.evTotal * casinoScale;
      grossExtraction += scaledEv;
      const effWager =
        (comp.bonusPerTranche * comp.wageringMultiplier) /
        Math.max(0.05, Math.min(1, comp.contributionPct / 100));
      breakdown.push({
        label: comp.label,
        delta: round2(scaledEv),
        detail: `${comp.tranches}×${comp.bonusPerTranche}€ Live (${comp.wageringMultiplier}x @${comp.contributionPct}% = ${round2(effWager)}€, cap ${comp.conversionCapPerTranche}€, conv. ~${mc.convProbPct.toFixed(1)}% — rischio 0€)`,
      });

      const pressure = mc.hoursPerTranche / (dDays * COMFORTABLE_CASINO_HOURS_PER_DAY);
      deadlineCandidates.push({
        pressureRatio: pressure,
        bottleneckDays: dDays,
        bottleneckLabel: `${round2(effWager)}€ effettivi (${mc.handsPerTranche} mani) in ${formatDeadlineDaysShort(dDays)}/tranche`,
        paceSummary: `~${mc.hoursPerTranche.toFixed(1)}h totali (~${mc.handsPerTranche} mani da ${comp.betPerHand}€) in ${formatDeadlineDaysShort(dDays)}`,
        warning:
          dDays <= 2
            ? `Ogni tranche dura 48 ore ma si attiva ogni 2 giorni (senza sovrapposizioni): bastano ~${mc.hoursPerTranche.toFixed(1)} ore a tranche su Blackjack Live.`
            : undefined,
      });
    }
  }

  const netProfit = round2(grossExtraction - qualifyingCost);
  const worstCaseProfit = round2(netProfit + worstCaseDeltaAdjust);
  const roiPct = deposit > 0 ? round2((netProfit / deposit) * 100) : null;

  const bankrollScale =
    model.scalableDeposit && model.defaultDeposit > 0 ? deposit / model.defaultDeposit : 1;
  const estimatedBankroll = round2(model.baseRecommendedBankroll * bankrollScale);

  // Sceglie il collo di bottiglia temporale più restrittivo
  const worstDeadline = deadlineCandidates.reduce<CandidateConstraint | null>((best, curr) => {
    const currScore =
      curr.worstCaseRatio !== undefined
        ? Math.max(curr.pressureRatio, curr.pressureRatio * 0.55 + curr.worstCaseRatio * 0.45)
        : curr.pressureRatio;
    const bestScore = best
      ? best.worstCaseRatio !== undefined
        ? Math.max(best.pressureRatio, best.pressureRatio * 0.55 + best.worstCaseRatio * 0.45)
        : best.pressureRatio
      : -1;
    return currScore > bestScore ? curr : best;
  }, null);

  let deadlineAssessment: DeadlineAssessment;
  if (worstDeadline) {
    const classified = classifyDeadlinePressure(
      worstDeadline.pressureRatio,
      worstDeadline.bottleneckDays,
      worstDeadline.worstCaseRatio
    );
    deadlineAssessment = {
      level: classified.level,
      levelLabel: classified.levelLabel,
      bottleneckDays: worstDeadline.bottleneckDays,
      bottleneckDaysLabel: formatDeadlineDaysShort(worstDeadline.bottleneckDays),
      bottleneckLabel: worstDeadline.bottleneckLabel,
      paceSummary: worstDeadline.paceSummary,
      worstCasePaceSummary: worstDeadline.worstCasePaceSummary,
      pressureRatio: round2(worstDeadline.pressureRatio),
      warning: worstDeadline.warning,
    };
  } else {
    deadlineAssessment = {
      level: 'comfortable',
      levelLabel: 'Comoda',
      bottleneckDays: 30,
      bottleneckDaysLabel: '30gg',
      bottleneckLabel: 'Finestra standard',
      paceSummary: 'Nessun collo di bottiglia temporale critico',
      pressureRatio: 0.2,
    };
  }

  // Calcola il break-even rating per gamba se ci sono componenti sportivi multi-leg o qualificanti elevati
  let breakEvenLegRatingPct: number | null = null;
  if (!model.isPureCasino && qualifyingCost > 0) {
    const evalAt = (pct: number) => {
      const r = pct / 100;
      let q = 0;
      let g = 0;
      for (const comp of model.components) {
        if (comp.kind === 'qualifying_bet') {
          const count = comp.count ?? 1;
          const mult =
            comp.scalesWithDeposit && comp.depositMultiplier !== undefined
              ? !hasBonusVariableRollover && overrides.rolloverMultiplier !== undefined
                ? overrides.rolloverMultiplier
                : comp.depositMultiplier
              : comp.depositMultiplier ?? 1;
          const st = comp.scalesWithDeposit ? deposit * mult * count : (comp.stake ?? deposit) * count;
          const cr = computeCombinedRating(comp.legs, r, r, comp.multiBoostPct ?? 0);
          q += st * Math.max(0, 1 - cr);
        } else if (comp.kind === 'real_bonus_sr') {
          const count = comp.count ?? 1;
          const b =
            comp.fixedAmount !== undefined
              ? comp.fixedAmount * count
              : Math.min(comp.maxAmount ?? Infinity, (deposit * (comp.pctOfDeposit ?? 100)) / 100) * count;
          const cr = computeCombinedRating(comp.legs, r, r, comp.multiBoostPct ?? 0);
          const roll =
            comp.rolloverRange && overrides.rolloverMultiplier !== undefined
              ? Math.max(comp.rolloverRange[0], Math.min(comp.rolloverRange[1], overrides.rolloverMultiplier))
              : comp.rolloverMultiplier ?? 1;
          g += roll <= 1 ? b * cr : Math.max(0, b - b * roll * Math.max(0, 1 - cr));
        } else if (comp.kind === 'freebet_snr') {
          const count = comp.count ?? 1;
          const totalFb =
            comp.fixedAmount !== undefined
              ? comp.fixedAmount * count
              : Math.min(comp.maxAmount ?? Infinity, (deposit * (comp.pctOfDeposit ?? 100)) / 100) *
                count;
          const cr = computeCombinedRating(comp.legs, r, r, 0);
          const Q = Math.pow(Math.max(1.2, comp.avgLegOdds), comp.legs);
          g += totalFb * ((Q - 1) / Q) * cr;
        } else if (comp.kind === 'rollover_bustout') {
          const b =
            comp.fixedAmount !== undefined
              ? comp.fixedAmount
              : Math.min(comp.maxAmount ?? Infinity, (deposit * (comp.pctOfDeposit ?? 100)) / 100);
          const rm =
            comp.rolloverRange && overrides.rolloverMultiplier !== undefined
              ? Math.max(comp.rolloverRange[0], Math.min(comp.rolloverRange[1], overrides.rolloverMultiplier))
              : comp.rolloverMultiplier;
          const cr = computeCombinedRating(comp.legs, r, r, 0);
          const Q = Math.pow(Math.max(1.2, comp.avgLegOdds), comp.legs);
          const pW = 1 / Q;
          const maxP = comp.maxStakePerBet ?? b;
          const nc = maxP < b ? Math.ceil(b / maxP) : 1;
          const cb = b / nc;
          const cRoll = (b * rm) / nc;
          const s1 = Math.min(cb, cRoll);
          const expT = (s1 + pW * Math.max(0, cRoll - s1)) * nc;
          g += b - expT * Math.max(0, 1 - cr);
        } else if (comp.kind === 'exchange_cashback') {
          q += comp.qualifyingVolumePerPeriod * Math.max(0, 1 - r) * comp.periods;
          g += comp.maxRefundPerPeriod * comp.periods * computeCombinedRating(comp.bonusLegs, r, r, 0);
        }
      }
      return g - q;
    };

    if (evalAt(85) < 0 && evalAt(99.5) > 0) {
      let lo = 85;
      let hi = 99.5;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (evalAt(mid) < 0) lo = mid;
        else hi = mid;
      }
      breakEvenLegRatingPct = round2(hi);
    }
  }

  return {
    depositUsed: round2(deposit),
    netProfit,
    worstCaseProfit,
    hasBustOutUpside,
    qualifyingCost: round2(qualifyingCost),
    grossExtraction: round2(grossExtraction),
    roiPct,
    estimatedBankroll,
    breakEvenLegRatingPct,
    isProfitable: netProfit > 0,
    deadlineAssessment,
    breakdown,
  };
}

/**
 * Calcola automaticamente i 3 scenari standard (Conservativo, Realistico, Ottimale) per una guida.
 */
export function simulateThreeScenarios(
  model: WelcomeBonusSimulationModel,
  overrides: Pick<SimulationOverrides, 'deposit' | 'rolloverMultiplier'> = {}
): ThreeScenarioSimulation {
  return {
    conservative: simulateWelcomeBonus(model, DEFAULT_SIMULATION_SCENARIOS.conservative, overrides),
    realistic: simulateWelcomeBonus(model, DEFAULT_SIMULATION_SCENARIOS.realistic, overrides),
    optimal: simulateWelcomeBonus(model, DEFAULT_SIMULATION_SCENARIOS.optimal, overrides),
  };
}
