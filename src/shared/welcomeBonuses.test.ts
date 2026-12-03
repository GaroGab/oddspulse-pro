import { describe, expect, it } from 'vitest';
import { SOURCE_CATALOG, type SourceId } from './types';
import {
  EXCLUDED_WELCOME_SITES,
  WELCOME_BONUSES_LAST_UPDATED,
  WELCOME_BONUS_GUIDES,
} from './welcomeBonuses';
import {
  DEFAULT_SIMULATION_SCENARIOS,
  simulateThreeScenarios,
  simulateWelcomeBonus,
} from './welcomeBonusSimulator';

describe('Bonus Benvenuto — Copertura catalogo, simulatore e fattibilità scadenze', () => {
  it('copre il 100% dei siti giocabili in SOURCE_CATALOG (guide + esclusi)', () => {
    const playableSources = SOURCE_CATALOG.filter((s) => s.id !== 'the_odds_api').map((s) => s.id);
    const covered = new Set<SourceId>();

    for (const g of WELCOME_BONUS_GUIDES) {
      covered.add(g.sourceId);
      for (const rel of g.relatedSourceIds ?? []) {
        covered.add(rel);
      }
    }
    for (const ex of EXCLUDED_WELCOME_SITES) {
      covered.add(ex.sourceId);
      for (const rel of ex.relatedSourceIds ?? []) {
        covered.add(rel);
      }
    }

    const missing = playableSources.filter((id) => !covered.has(id));
    expect(missing).toEqual([]);
  });

  it('ha data di aggiornamento valida e ID univoci per guide e step', () => {
    expect(WELCOME_BONUSES_LAST_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const guideIds = new Set<string>();
    for (const g of WELCOME_BONUS_GUIDES) {
      expect(guideIds.has(g.id)).toBe(false);
      guideIds.add(g.id);
      expect(g.steps.length).toBeGreaterThanOrEqual(3);

      const stepIds = new Set<string>();
      for (const s of g.steps) {
        expect(stepIds.has(s.id)).toBe(false);
        stepIds.add(s.id);
        expect(s.exactAction.trim().length).toBeGreaterThan(5);
      }

      if (g.category === 'casino_fallback') {
        expect(g.categoryReason && g.categoryReason.trim().length).toBeGreaterThan(30);
      }
    }
  });

  it('garantisce profitto atteso realistico > 0 e scadenza non impraticabile al deposito consigliato', () => {
    for (const g of WELCOME_BONUS_GUIDES) {
      const sims = simulateThreeScenarios(g.simulationModel);
      expect(sims.realistic.netProfit, `${g.bookmakerName} realistico > 0`).toBeGreaterThan(0);
      expect(sims.optimal.netProfit, `${g.bookmakerName} ottimale >= realistico`).toBeGreaterThanOrEqual(
        sims.realistic.netProfit - 0.05
      );
      expect(
        sims.realistic.deadlineAssessment.level,
        `${g.bookmakerName} non impraticabile al deposito consigliato`
      ).not.toBe('unfeasible');
      // Coerenza somma breakdown con netProfit
      const breakdownSum = sims.realistic.breakdown.reduce((acc, b) => acc + b.delta, 0);
      expect(Math.abs(breakdownSum - sims.realistic.netProfit)).toBeLessThan(0.15);
    }
  });

  it('produce risultati deterministici anche sulle simulazioni Monte Carlo casinò (Betflag CIE Live)', () => {
    const betflag = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === 'betflag_it')!;
    const run1 = simulateWelcomeBonus(betflag.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic);
    const run2 = simulateWelcomeBonus(betflag.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic);
    expect(run1.netProfit).toBe(run2.netProfit);
    expect(run1.roiPct).toBeNull(); // deposito 0€ -> rischio zero
    expect(run1.netProfit).toBeGreaterThan(200);
    expect(['comfortable', 'tight']).toContain(run1.deadlineAssessment.level);
  });

  it('scala proporzionalmente il profitto e il bankroll per i bonus scalabili (es. bet365)', () => {
    const b365 = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === 'bet365_it')!;
    const full = simulateWelcomeBonus(b365.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic, {
      deposit: 500,
    });
    const small = simulateWelcomeBonus(b365.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic, {
      deposit: 100,
    });
    expect(full.netProfit).toBeCloseTo(small.netProfit * 5, 0);
    expect(full.estimatedBankroll).toBeCloseTo(small.estimatedBankroll * 5, 0);
    expect(full.hasBustOutUpside).toBe(true);
    expect(full.worstCaseProfit).toBeGreaterThan(250);
    expect(full.netProfit).toBeGreaterThan(full.worstCaseProfit);
    expect(full.deadlineAssessment.level).toBe('comfortable');
  });

  it('rileva soglia critica di break-even e pressione temporale crescente su Betsson (500€ vs 2.000€)', () => {
    const betsson = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === 'betsson_it')!;
    const simGood = simulateWelcomeBonus(
      betsson.simulationModel,
      DEFAULT_SIMULATION_SCENARIOS.realistic,
      { deposit: 500, multiLegRatingPct: 96.5 }
    );
    const simBad = simulateWelcomeBonus(
      betsson.simulationModel,
      DEFAULT_SIMULATION_SCENARIOS.realistic,
      { deposit: 500, multiLegRatingPct: 94.0 }
    );
    const simMaxDep = simulateWelcomeBonus(
      betsson.simulationModel,
      DEFAULT_SIMULATION_SCENARIOS.realistic,
      { deposit: 2000 }
    );
    expect(simGood.netProfit).toBeGreaterThan(100);
    expect(simBad.netProfit).toBeLessThan(0);
    expect(simGood.breakEvenLegRatingPct).not.toBeNull();
    expect(simGood.breakEvenLegRatingPct!).toBeGreaterThan(94.5);
    expect(simGood.breakEvenLegRatingPct!).toBeLessThan(96.0);
    expect(simMaxDep.deadlineAssessment.pressureRatio).toBeGreaterThan(
      simGood.deadlineAssessment.pressureRatio
    );
    expect(simMaxDep.deadlineAssessment.level).toBe('unfeasible');
  });

  it('rileva la scadenza critica/impraticabile su NetBet (100€ vs 200€ in 5gg) e PokerStars Sport (160€ vs 400€ in 7gg)', () => {
    const netbet = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === 'netbet_it')!;
    const nb100 = simulateWelcomeBonus(netbet.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic, {
      deposit: 100,
    });
    const nb200 = simulateWelcomeBonus(netbet.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic, {
      deposit: 200,
    });
    expect(nb100.deadlineAssessment.level).toBe('critical');
    expect(nb200.deadlineAssessment.level).toBe('unfeasible');

    const ps = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === 'pokerstars_it')!;
    expect(ps.category).toBe('sport');
    const ps160 = simulateWelcomeBonus(ps.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic, {
      deposit: 160,
    });
    const ps400 = simulateWelcomeBonus(ps.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic, {
      deposit: 400,
    });
    expect(ps160.netProfit).toBeGreaterThan(40);
    expect(ps160.deadlineAssessment.level).toBe('tight');
    expect(ps400.deadlineAssessment.pressureRatio).toBeGreaterThan(ps160.deadlineAssessment.pressureRatio);
    expect(ps400.deadlineAssessment.level).toBe('unfeasible');
  });

  it('riflette i T&C aggiornati su Gioco Digitale (bonus 1x su 5 eventi) e l’esclusione di Betfair dopo stop ZBETEX', () => {
    const gd = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === 'giocodigitale_it')!;
    const gdSim = simulateWelcomeBonus(gd.simulationModel, DEFAULT_SIMULATION_SCENARIOS.realistic);
    expect(gdSim.netProfit).toBeGreaterThan(135);
    expect(gdSim.netProfit).toBeLessThan(160);

    const bfExcluded = EXCLUDED_WELCOME_SITES.find((e) => e.sourceId === 'betfair_exchange');
    expect(bfExcluded).toBeDefined();
    expect(bfExcluded?.relatedSourceIds).toContain('betfair_sportsbook');
  });

  it('mantiene coerente il profitto SNAI e 888sport tra catalogo e dettaglio con rollover variabile', () => {
    for (const srcId of ['snai_it', '888sport_it'] as const) {
      const guide = WELCOME_BONUS_GUIDES.find((g) => g.sourceId === srcId)!;
      const catalogSim = simulateThreeScenarios(guide.simulationModel);
      const detailSimDefault = simulateThreeScenarios(guide.simulationModel, {
        deposit: guide.simulationModel.defaultDeposit,
        rolloverMultiplier: guide.simulationModel.variableRollover?.defaultValue,
      });
      expect(detailSimDefault.realistic.netProfit).toBe(catalogSim.realistic.netProfit);
      expect(detailSimDefault.conservative.netProfit).toBe(catalogSim.conservative.netProfit);
      expect(detailSimDefault.optimal.netProfit).toBe(catalogSim.optimal.netProfit);
    }
  });
});
