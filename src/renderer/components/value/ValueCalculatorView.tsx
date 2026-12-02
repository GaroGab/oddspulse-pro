import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Calculator,
  Check,
  Copy,
  Download,
  Layers,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppSettings,
  DevigMethod,
  StealthRoundingStep,
  ValueBetRecord,
} from '../../../shared/types';
import {
  DEVIG_METHODS,
  americanToDecimalOdds,
  calculateClv,
  calculateKelly,
  calculateSkillSignificanceHomogeneous,
  computeEvPctFromFairOdds,
  convertFromDecimalOdds,
  devigAllMethods,
  devigOdds,
} from '../../../shared/valueBettingMath';
import { computeValueTrackerAnalytics } from '../../../shared/valueTracker';
import { formatEuro, formatOdds } from '../../utils/format';
import { playCopyTick } from '../../utils/sound';
import { NumericInput } from '../NumericInput';
import { SlidingPillTrack } from '../SlidingPillTrack';

type CalcSubTab = 'devig' | 'kelly' | 'clv' | 'skill';

interface ValueCalculatorViewProps {
  settings: AppSettings;
  valueBets: ValueBetRecord[];
  soundEnabled: boolean;
}

interface MultiBetRow {
  id: string;
  label: string;
  softOdds: number;
  fairOdds: number;
}

const DEVIG_PRESETS = [
  { id: '2way_bal', label: '2-Way Bilanciato', labels: ['Over 2.5', 'Under 2.5'], odds: [1.91, 1.91], soft: 2.08 },
  { id: '3way_1x2', label: 'Calcio 1X2 Sbilanciato', labels: ['Casa (1)', 'Pareggio (X)', 'Trasferta (2)'], odds: [1.45, 4.7, 7.5], soft: 1.54 },
  { id: 'tennis_h2h', label: 'Tennis H2H', labels: ['Giocatore 1', 'Giocatore 2'], odds: [1.35, 3.35], soft: 3.75 },
  { id: '3way_eq', label: 'Calcio 1X2 Equilibrato', labels: ['Casa (1)', 'Pareggio (X)', 'Trasferta (2)'], odds: [2.45, 3.25, 3.1], soft: 2.65 },
];

export const ValueCalculatorView: React.FC<ValueCalculatorViewProps> = ({
  settings,
  valueBets,
  soundEnabled,
}) => {
  const [subTab, setSubTab] = useState<CalcSubTab>('devig');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // --- Tab 1: Devigging ---
  const [devigLabels, setDevigLabels] = useState<string[]>(['Casa (1)', 'Pareggio (X)', 'Trasferta (2)']);
  const [devigOddsArr, setDevigOddsArr] = useState<number[]>([1.45, 4.7, 7.5]);
  const [targetOutcomeIdx, setTargetOutcomeIdx] = useState<number>(0);
  const [softOfferOdds, setSoftOfferOdds] = useState<number>(1.55);
  const [selectedMethod, setSelectedMethod] = useState<DevigMethod>(settings.valueDefaultDevig || 'shin');

  // --- Tab 2: Kelly & Simultaneous ---
  const [kellyBankroll, setKellyBankroll] = useState<number>(settings.valueBankroll || 1000);
  const [kellySoftOdds, setKellySoftOdds] = useState<number>(2.35);
  const [kellyFairOdds, setKellyFairOdds] = useState<number>(2.2);
  const [kellyFraction, setKellyFraction] = useState<number>(settings.valueKellyFraction || 0.25);
  const [kellyMaxCapPct, setKellyMaxCapPct] = useState<number>(settings.valueMaxStakePct || 3);
  const [kellyStealth, setKellyStealth] = useState<StealthRoundingStep>(settings.valueStealthRounding ?? 5);
  const [simultaneousCount, setSimultaneousCount] = useState<number>(1);
  const [multiBets, setMultiBets] = useState<MultiBetRow[]>([
    { id: 'mb1', label: 'Serie A · Casa 1', softOdds: 2.25, fairOdds: 2.12 },
    { id: 'mb2', label: 'Premier · Over 2.5', softOdds: 1.98, fairOdds: 1.88 },
    { id: 'mb3', label: 'ATP · Underdog H2H', softOdds: 3.1, fairOdds: 2.88 },
  ]);

  // --- Tab 3: CLV & Converter ---
  const [clvPlacedOdds, setClvPlacedOdds] = useState<number>(2.25);
  const [clvClosingOdds, setClvClosingOdds] = useState<number>(2.05);
  const [clvOpp1, setClvOpp1] = useState<number>(1.88);
  const [clvOpp2, setClvOpp2] = useState<number>(0);
  const [clvDevigMethod, setClvDevigMethod] = useState<DevigMethod>('shin');
  const [convDecimal, setConvDecimal] = useState<number>(2.15);
  const [convAmericanDraft, setConvAmericanDraft] = useState<string>('+115');

  // --- Tab 4: Buchdahl Skill vs Luck ---
  const [skillBetsCount, setSkillBetsCount] = useState<number>(600);
  const [skillAvgOdds, setSkillAvgOdds] = useState<number>(2.25);
  const [skillRealizedYield, setSkillRealizedYield] = useState<number>(4.8);
  const [skillExpectedYield, setSkillExpectedYield] = useState<number>(4.0);

  const handleCopy = (id: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    if (soundEnabled) playCopyTick();
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
  };

  // --- Computed: Devig ---
  const allDevig = useMemo(() => devigAllMethods(devigOddsArr), [devigOddsArr]);
  const primaryDevig = allDevig[selectedMethod];
  const safeTargetIdx = Math.min(targetOutcomeIdx, Math.max(0, devigOddsArr.length - 1));
  const targetFairOdds = primaryDevig.valid ? primaryDevig.fairOdds[safeTargetIdx] ?? 2 : 2;
  const targetEvPct = computeEvPctFromFairOdds(softOfferOdds, targetFairOdds);
  const targetKellyPreview = useMemo(
    () =>
      calculateKelly({
        softOdds: softOfferOdds,
        fairOdds: targetFairOdds,
        bankroll: settings.valueBankroll || 1000,
        kellyFraction: settings.valueKellyFraction || 0.25,
        maxStakePct: settings.valueMaxStakePct || 3,
        stealthRounding: settings.valueStealthRounding ?? 5,
      }),
    [
      softOfferOdds,
      targetFairOdds,
      settings.valueBankroll,
      settings.valueKellyFraction,
      settings.valueMaxStakePct,
      settings.valueStealthRounding,
    ]
  );

  // --- Computed: Kelly & Growth Curve ---
  const kellyRes = useMemo(
    () =>
      calculateKelly({
        softOdds: kellySoftOdds,
        fairOdds: kellyFairOdds,
        bankroll: kellyBankroll,
        kellyFraction,
        maxStakePct: kellyMaxCapPct,
        stealthRounding: kellyStealth,
        simultaneousBets: simultaneousCount,
      }),
    [
      kellySoftOdds,
      kellyFairOdds,
      kellyBankroll,
      kellyFraction,
      kellyMaxCapPct,
      kellyStealth,
      simultaneousCount,
    ]
  );

  const kellyGrowthCurve = useMemo(() => {
    const p = kellyFairOdds > 1.005 ? 1 / kellyFairOdds : 0.5;
    const b = Math.max(0.05, kellySoftOdds - 1);
    const ev = p * kellySoftOdds - 1;
    const fullK = ev > 0 ? ev / b : 0;
    const pts: Array<{ multLabel: string; mult: number; growthPct: number; stakePct: number }> = [];
    for (let i = 0; i <= 20; i++) {
      const m = i * 0.1; // 0.0x to 2.0x
      const f = Math.min(0.95, fullK * m);
      const g =
        f > 0 && f < 1
          ? (p * Math.log(1 + f * b) + (1 - p) * Math.log(Math.max(1e-9, 1 - f))) * 100
          : 0;
      pts.push({
        multLabel: `${m.toFixed(1)}x`,
        mult: m,
        growthPct: Math.round(g * 1000) / 1000,
        stakePct: Math.round(f * 10000) / 100,
      });
    }
    return pts;
  }, [kellySoftOdds, kellyFairOdds]);

  const multiBetCalcs = useMemo(() => {
    const n = Math.max(1, multiBets.length);
    return multiBets.map((row) => {
      const calc = calculateKelly({
        softOdds: row.softOdds,
        fairOdds: row.fairOdds,
        bankroll: kellyBankroll,
        kellyFraction,
        maxStakePct: kellyMaxCapPct,
        stealthRounding: kellyStealth,
        simultaneousBets: n,
      });
      return { row, calc };
    });
  }, [multiBets, kellyBankroll, kellyFraction, kellyMaxCapPct, kellyStealth]);

  const multiTotalStake = multiBetCalcs.reduce((acc, x) => acc + x.calc.recommendedStake, 0);
  const multiTotalEv = multiBetCalcs.reduce((acc, x) => acc + x.calc.expectedProfit, 0);

  // --- Computed: CLV & Converter ---
  const clvResult = useMemo(() => {
    const opp: number[] = [];
    if (clvOpp1 > 1.01) opp.push(clvOpp1);
    if (clvOpp2 > 1.01) opp.push(clvOpp2);
    return calculateClv({
      placedOdds: clvPlacedOdds,
      closingOdds: clvClosingOdds,
      opposingClosingOdds: opp,
      devigMethod: clvDevigMethod,
    });
  }, [clvPlacedOdds, clvClosingOdds, clvOpp1, clvOpp2, clvDevigMethod]);

  const convertedOdds = useMemo(() => convertFromDecimalOdds(convDecimal), [convDecimal]);

  // --- Computed: Buchdahl Skill vs Luck ---
  const trackerAnalytics = useMemo(
    () => computeValueTrackerAnalytics(valueBets, settings.valueBankroll || 1000),
    [valueBets, settings.valueBankroll]
  );

  const skillResult = useMemo(
    () =>
      calculateSkillSignificanceHomogeneous({
        numBets: skillBetsCount,
        avgOdds: skillAvgOdds,
        realizedYieldPct: skillRealizedYield,
        expectedYieldPct: skillExpectedYield,
      }),
    [skillBetsCount, skillAvgOdds, skillRealizedYield, skillExpectedYield]
  );

  const handleImportTrackerStats = () => {
    if (trackerAnalytics.settledBetsCount < 2) return;
    setSkillBetsCount(trackerAnalytics.settledBetsCount);
    setSkillAvgOdds(trackerAnalytics.avgOdds || 2.1);
    setSkillRealizedYield(trackerAnalytics.realizedYieldPct);
    setSkillExpectedYield(trackerAnalytics.expectedYieldPct);
  };

  return (
    <div
      data-testid="value-calculator-view"
      className="scroll-shadow-y h-full min-h-0 space-y-3.5 overflow-y-auto [scrollbar-gutter:stable] pr-1 pb-4"
    >
      {/* Header + Sub-tabs */}
      <header className="glass-panel flex flex-col gap-3 rounded-2xl px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/45 bg-gradient-to-br from-sky-500/25 to-emerald-500/20 text-sky-300">
            <Calculator className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-base font-bold text-white">
              Calcolatore Quantitativo Value Betting
            </h1>
            <p className="text-[11px] text-slate-400">
              Devigging a 5 modelli (Shin/Power/OR), Criterio di Kelly, Closing Line Value (CLV) e Test Statistico Buchdahl
            </p>
          </div>
        </div>

        <SlidingPillTrack
          activeKey={subTab}
          className="inline-flex shrink-0 items-stretch rounded-xl border border-slate-800 bg-slate-950/90 p-1"
          pillClassName="rounded-lg border border-emerald-400/45 bg-emerald-500/20"
        >
          {(
            [
              { id: 'devig', label: 'No-Vig & Devig', icon: <Scale className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'kelly', label: 'Kelly & Bankroll', icon: <Target className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'clv', label: 'CLV & Quote', icon: <TrendingUp className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'skill', label: 'Skill vs Fortuna', icon: <Award className="h-3.5 w-3.5 shrink-0" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-pill-key={t.id}
              data-testid={`vb-calc-tab-${t.id}`}
              onClick={() => setSubTab(t.id)}
              className={`relative z-10 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                subTab === t.id ? 'text-emerald-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </SlidingPillTrack>
      </header>

      {/* ===================================================================
          TAB 1: DEVIGGING & NO-VIG FAIR ODDS
          =================================================================== */}
      {subTab === 'devig' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Market Odds Input */}
          <div className="space-y-3.5 lg:col-span-5">
            <div className="glass-panel rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Quote Mercato Sharp (es. Pinnacle)
                </h2>
                <div className="flex items-center gap-1">
                  {devigOddsArr.length < 6 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDevigLabels((prev) => [...prev, `Esito ${prev.length + 1}`]);
                        setDevigOddsArr((prev) => [...prev, 4.0]);
                      }}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-emerald-400/50 hover:text-emerald-200"
                    >
                      <Plus className="h-3 w-3" /> Esito
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Market Presets */}
              <div className="mb-3 flex flex-wrap gap-1.5">
                {DEVIG_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setDevigLabels(p.labels);
                      setDevigOddsArr(p.odds);
                      setTargetOutcomeIdx(p.id === 'tennis_h2h' ? 1 : 0);
                      setSoftOfferOdds(p.soft);
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-950/90 px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-sky-400/45 hover:text-sky-200"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {devigOddsArr.map((odd, idx) => {
                  const isTarget = idx === safeTargetIdx;
                  const impl = odd > 1 ? (1 / odd) * 100 : 0;
                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-2 rounded-xl border p-2 transition ${
                        isTarget
                          ? 'border-emerald-400/50 bg-emerald-500/10'
                          : 'border-slate-800 bg-slate-950/75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setTargetOutcomeIdx(idx)}
                        title="Imposta come esito target da confrontare col Bookmaker Soft"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[10px] font-bold ${
                          isTarget
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {idx + 1}
                      </button>
                      <input
                        type="text"
                        value={devigLabels[idx] ?? `Esito ${idx + 1}`}
                        onChange={(e) =>
                          setDevigLabels((prev) =>
                            prev.map((lbl, i) => (i === idx ? e.target.value : lbl))
                          )
                        }
                        className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white focus:outline-none"
                      />
                      <NumericInput
                        value={odd}
                        min={1.01}
                        max={250}
                        onChange={(v) =>
                          setDevigOddsArr((prev) => prev.map((x, i) => (i === idx ? v : x)))
                        }
                        data-testid={`vb-devig-odd-${idx}`}
                        className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs font-bold text-white focus:border-sky-400 focus:outline-none"
                      />
                      <span className="w-12 text-right font-mono text-[10px] text-slate-400">
                        {impl.toFixed(1)}%
                      </span>
                      {devigOddsArr.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDevigLabels((prev) => prev.filter((_, i) => i !== idx));
                            setDevigOddsArr((prev) => prev.filter((_, i) => i !== idx));
                            if (safeTargetIdx >= devigOddsArr.length - 1) setTargetOutcomeIdx(0);
                          }}
                          className="rounded p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Overround summary */}
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-800/90 bg-slate-950/90 p-2.5 text-center font-mono">
                <div>
                  <div className="text-[9px] uppercase text-slate-500">Lavagna (S)</div>
                  <div className="text-xs font-bold text-white">
                    {(primaryDevig.booksum * 100).toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-slate-500">Overround (Vig)</div>
                  <div
                    className={`text-xs font-bold ${
                      primaryDevig.overroundPct <= 4
                        ? 'text-emerald-300'
                        : primaryDevig.overroundPct <= 7
                        ? 'text-amber-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {primaryDevig.overroundPct >= 0 ? '+' : ''}
                    {primaryDevig.overroundPct.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-slate-500">Margine Reale</div>
                  <div className="text-xs font-bold text-sky-300">
                    {primaryDevig.marginPct.toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Soft Bookmaker Odds EV Check */}
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Verifica +EV su Bookmaker Soft
                </h2>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  Esito: {devigLabels[safeTargetIdx]}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Quota trovata sul Soft
                  </label>
                  <NumericInput
                    value={softOfferOdds}
                    min={1.01}
                    max={250}
                    onChange={setSoftOfferOdds}
                    data-testid="vb-devig-soft-odds"
                    className="mt-1 w-full rounded-xl border border-emerald-400/45 bg-slate-950 px-3 py-2 font-mono text-base font-black text-white focus:border-emerald-300 focus:outline-none"
                  />
                </div>
                <div
                  className={`flex flex-col justify-center rounded-xl border p-3 ${
                    targetEvPct > 0
                      ? 'border-emerald-400/45 bg-emerald-500/15'
                      : 'border-rose-500/40 bg-rose-500/12'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase text-slate-300">
                    EV% ({DEVIG_METHODS.find((m) => m.id === selectedMethod)?.shortLabel})
                  </div>
                  <div
                    data-testid="vb-devig-ev-result"
                    className={`font-mono text-xl font-black ${
                      targetEvPct > 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {targetEvPct >= 0 ? '+' : ''}
                    {targetEvPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs">
                <span className="text-slate-400">
                  Fair Odds: <strong className="font-mono text-sky-300">@{targetFairOdds.toFixed(3)}</strong>
                </span>
                <span className="text-slate-400">
                  Kelly ({settings.valueKellyFraction || 0.25}x su {formatEuro(settings.valueBankroll || 1000)}):{' '}
                  <strong className="font-mono text-emerald-300">
                    {formatEuro(targetKellyPreview.recommendedStake)}
                  </strong>
                </span>
                <span className="text-slate-400">
                  EV €:{' '}
                  <strong className="font-mono text-brand-200">
                    {formatEuro(targetKellyPreview.expectedProfit, true)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Right: 5-Model Comparison Table */}
          <div className="space-y-3.5 lg:col-span-7">
            <div className="glass-panel rounded-2xl p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Confronto Completo 5 Modelli No-Vig
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Clicca un modello per impostarlo come attivo; nota come Shin e Power correggono gli sfavoriti rispetto al Moltiplicativo.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Modello Devig</th>
                      {devigLabels.map((lbl, i) => (
                        <th
                          key={i}
                          className={`px-2 py-2 text-right ${
                            i === safeTargetIdx ? 'text-emerald-300' : ''
                          }`}
                        >
                          {lbl}
                        </th>
                      ))}
                      <th className="py-2 pl-3 text-right">EV% su @{formatOdds(softOfferOdds)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {DEVIG_METHODS.map((meta) => {
                      const res = allDevig[meta.id];
                      const active = selectedMethod === meta.id;
                      const fOddTarget = res.valid ? res.fairOdds[safeTargetIdx] ?? 0 : 0;
                      const ev = fOddTarget > 1 ? computeEvPctFromFairOdds(softOfferOdds, fOddTarget) : 0;
                      return (
                        <tr
                          key={meta.id}
                          onClick={() => setSelectedMethod(meta.id)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-sky-500/12' : 'hover:bg-slate-900/60'
                          }`}
                        >
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-1.5 font-bold text-white">
                              <span>{meta.shortLabel}</span>
                              {meta.id === 'shin' && (
                                <span className="rounded bg-emerald-500/20 px-1 py-0.5 font-mono text-[9px] text-emerald-300">
                                  PRO
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {res.modelParamLabel
                                ? `${res.modelParamLabel}: ${res.modelParam}`
                                : 'Proporzionale lineare'}
                            </div>
                          </td>
                          {devigOddsArr.map((_, i) => (
                            <td
                              key={i}
                              className={`px-2 py-2.5 text-right font-mono ${
                                i === safeTargetIdx ? 'bg-emerald-500/[0.05]' : ''
                              }`}
                            >
                              <div className="font-bold text-white">
                                @{res.valid ? (res.fairOdds[i] ?? 0).toFixed(2) : '—'}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {res.valid ? `${((res.fairProbs[i] ?? 0) * 100).toFixed(2)}%` : '—'}
                              </div>
                            </td>
                          ))}
                          <td className="py-2.5 pl-3 text-right font-mono">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-xs font-black ${
                                ev > 0
                                  ? 'border-emerald-400/45 bg-emerald-500/18 text-emerald-300'
                                  : 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                              }`}
                            >
                              {ev >= 0 ? '+' : ''}
                              {ev.toFixed(2)}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Active Model Explanation Card */}
            <div className="glass-card rounded-2xl p-4">
              {(() => {
                const info = DEVIG_METHODS.find((m) => m.id === selectedMethod)!;
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-sky-300">{info.label}</span>
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        Ideale per: {info.bestFor}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">{info.description}</p>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 2: KELLY CRITERION & SIMULTANEOUS BETS
          =================================================================== */}
      {subTab === 'kelly' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Inputs */}
            <div className="glass-panel space-y-3 rounded-2xl p-4 lg:col-span-5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Parametri Criterio di Kelly
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Bankroll Value (€)
                  </label>
                  <NumericInput
                    value={kellyBankroll}
                    min={50}
                    max={1000000}
                    onChange={setKellyBankroll}
                    data-testid="vb-kelly-bankroll"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Cap Massimo (% BR)
                  </label>
                  <NumericInput
                    value={kellyMaxCapPct}
                    min={0.5}
                    max={25}
                    onChange={setKellyMaxCapPct}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Quota Bookmaker Soft
                  </label>
                  <NumericInput
                    value={kellySoftOdds}
                    min={1.02}
                    max={200}
                    onChange={setKellySoftOdds}
                    data-testid="vb-kelly-soft-odds"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Fair Odds No-Vig
                  </label>
                  <NumericInput
                    value={kellyFairOdds}
                    min={1.02}
                    max={200}
                    onChange={setKellyFairOdds}
                    data-testid="vb-kelly-fair-odds"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-sky-300 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Moltiplicatore Kelly ({kellyFraction}x)
                </label>
                <div className="mt-1 grid grid-cols-5 gap-1">
                  {[
                    { v: 0.125, l: '1/8 (0.125)' },
                    { v: 0.25, l: '1/4 (0.25)' },
                    { v: 0.33, l: '1/3 (0.33)' },
                    { v: 0.5, l: '1/2 (0.50)' },
                    { v: 1.0, l: 'Full (1.0)' },
                  ].map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => setKellyFraction(opt.v)}
                      className={`rounded-lg border py-1.5 font-mono text-[10px] font-bold transition ${
                        Math.abs(kellyFraction - opt.v) < 0.01
                          ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Arrotondamento Stealth
                  </label>
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {([0, 1, 5, 10] as StealthRoundingStep[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setKellyStealth(st)}
                        className={`rounded-lg border py-1 font-mono text-[10px] font-bold transition ${
                          kellyStealth === st
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                        }`}
                      >
                        {st === 0 ? 'Esatto' : `€${st}`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-slate-400">
                    Scommesse Simultanee
                  </label>
                  <NumericInput
                    value={simultaneousCount}
                    min={1}
                    max={30}
                    allowDecimal={false}
                    onChange={setSimultaneousCount}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Results & Growth Curve */}
            <div className="space-y-3.5 lg:col-span-7">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-400/45 bg-emerald-500/12 p-3">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-emerald-200/80">
                    <span>Puntata Stealth</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('kelly_stake', String(kellyRes.recommendedStake))}
                      className="text-emerald-300 hover:text-white"
                    >
                      {copiedId === 'kelly_stake' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </div>
                  <div
                    data-testid="vb-kelly-recommended-stake"
                    className="mt-1 font-mono text-xl font-black text-emerald-200"
                  >
                    {formatEuro(kellyRes.recommendedStake)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-300">
                    Esatto {formatEuro(kellyRes.exactStake)}
                  </div>
                </div>

                <div className="glass-card rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">EV% / Edge</div>
                  <div
                    className={`mt-1 font-mono text-xl font-black ${
                      kellyRes.evPct > 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {kellyRes.evPct >= 0 ? '+' : ''}
                    {kellyRes.evPct.toFixed(2)}%
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    EV €: {formatEuro(kellyRes.expectedProfit, true)}
                  </div>
                </div>

                <div className="glass-card rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    Full vs Applicato
                  </div>
                  <div className="mt-1 font-mono text-lg font-black text-white">
                    {kellyRes.cappedPct.toFixed(2)}%
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    Full Kelly: {kellyRes.fullKellyPct.toFixed(2)}%
                  </div>
                </div>

                <div className="glass-card rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    Crescita Log G(f)
                  </div>
                  <div className="mt-1 font-mono text-lg font-black text-sky-300">
                    +{kellyRes.expectedLogGrowthPct.toFixed(3)}%
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">per singola bet</div>
                </div>
              </div>

              {/* Kelly Growth Rate Curve Chart */}
              <div className="glass-panel rounded-2xl p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-white">
                      Curva di Crescita Logaritmica G(f) — Perché evitare Overbetting (&gt; 1.0x)
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      A 0.25x–0.50x catturi gran parte della crescita massima con una frazione della varianza; sopra 2.0x il rendimento composto diventa negativo.
                    </p>
                  </div>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={kellyGrowthCurve} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="multLabel" tick={{ fill: '#94a3b8', fontSize: 10 }} interval={3} />
                      <YAxis
                        tick={{ fill: '#94a3b8', fontSize: 10 }}
                        tickFormatter={(v: number) => `${v.toFixed(2)}%`}
                      />
                      <Tooltip
                        contentStyle={{
                          background: '#0f172a',
                          border: '1px solid rgba(52,211,153,0.4)',
                          borderRadius: 10,
                          fontSize: 11,
                        }}
                        formatter={(val: number, name: string) => [
                          name === 'growthPct' ? `${val.toFixed(3)}%` : `${val.toFixed(2)}% BR`,
                          name === 'growthPct' ? 'Crescita G(f)' : 'Stake % Bankroll',
                        ]}
                      />
                      <ReferenceLine y={0} stroke="rgba(244,63,94,0.5)" strokeDasharray="3 3" />
                      <ReferenceLine x="1.0x" stroke="rgba(251,191,36,0.6)" strokeDasharray="3 3" />
                      <Line
                        type="monotone"
                        dataKey="growthPct"
                        stroke="#34d399"
                        strokeWidth={2.5}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Bet Simultaneous Exposure Planner */}
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                  <Layers className="h-4 w-4 text-emerald-300" />
                  Pianificatore Scommesse Simultanee ({multiBets.length} bet in parallelo)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Riduce automaticamente lo stake di ciascuna scommessa per controllare il drawdown complessivo quando piazzi più partite nello stesso orario.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-200">
                  Esposizione: <strong>{formatEuro(multiTotalStake)}</strong> (
                  {kellyBankroll > 0 ? ((multiTotalStake / kellyBankroll) * 100).toFixed(1) : '0.0'}% BR) · EV{' '}
                  <strong className="text-emerald-300">{formatEuro(multiTotalEv, true)}</strong>
                </span>
                {multiBets.length < 10 && (
                  <button
                    type="button"
                    onClick={() =>
                      setMultiBets((prev) => [
                        ...prev,
                        {
                          id: `mb_${Date.now()}`,
                          label: `Partita #${prev.length + 1}`,
                          softOdds: 2.15,
                          fairOdds: 2.02,
                        },
                      ])
                    }
                    className="flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" /> Aggiungi
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              {multiBetCalcs.map(({ row, calc }, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs"
                >
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setMultiBets((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                      )
                    }
                    className="col-span-4 bg-transparent font-semibold text-white focus:outline-none"
                  />
                  <div className="col-span-2 flex items-center gap-1">
                    <span className="text-[10px] text-slate-500">Soft</span>
                    <NumericInput
                      value={row.softOdds}
                      min={1.02}
                      max={100}
                      onChange={(v) =>
                        setMultiBets((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, softOdds: v } : x))
                        )
                      }
                      className="w-16 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right font-mono text-xs text-white"
                    />
                  </div>
                  <div className="col-span-2 flex items-center gap-1">
                    <span className="text-[10px] text-slate-500">Fair</span>
                    <NumericInput
                      value={row.fairOdds}
                      min={1.02}
                      max={100}
                      onChange={(v) =>
                        setMultiBets((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, fairOdds: v } : x))
                        )
                      }
                      className="w-16 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right font-mono text-xs text-sky-300"
                    />
                  </div>
                  <div className="col-span-1 text-right font-mono font-bold text-emerald-300">
                    {calc.evPct >= 0 ? '+' : ''}
                    {calc.evPct.toFixed(1)}%
                  </div>
                  <div className="col-span-2 text-right font-mono font-bold text-white">
                    {formatEuro(calc.recommendedStake)}{' '}
                    <span className="text-[10px] font-normal text-brand-300">
                      ({formatEuro(calc.expectedProfit, true)})
                    </span>
                  </div>
                  <div className="col-span-1 text-right">
                    {multiBets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setMultiBets((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 3: CLV CALCULATOR & ODDS CONVERTER
          =================================================================== */}
      {subTab === 'clv' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="glass-panel space-y-4 rounded-2xl p-4 lg:col-span-7">
            <div>
              <h2 className="text-sm font-bold text-white">
                Calcolatore Closing Line Value (CLV Grezzo &amp; No-Vig)
              </h2>
              <p className="text-[11px] text-slate-400">
                Inserisci la quota piazzata e la linea di chiusura di Pinnacle (o Exchange). Aggiungendo le quote di chiusura degli esiti opposti rimuovi il vig alla chiusura per il vero No-Vig CLV.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Quota Piazzata
                </label>
                <NumericInput
                  value={clvPlacedOdds}
                  min={1.01}
                  max={200}
                  onChange={setClvPlacedOdds}
                  data-testid="vb-clv-placed"
                  className="mt-1 w-full rounded-lg border border-emerald-400/45 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Chiusura Sharp
                </label>
                <NumericInput
                  value={clvClosingOdds}
                  min={1.01}
                  max={200}
                  onChange={setClvClosingOdds}
                  data-testid="vb-clv-closing"
                  className="mt-1 w-full rounded-lg border border-sky-400/45 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-sky-200"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Esito Opposto 1 (opt)
                </label>
                <NumericInput
                  value={clvOpp1}
                  min={0}
                  max={200}
                  onChange={setClvOpp1}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-slate-200"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Esito Opposto 2 (3-way)
                </label>
                <NumericInput
                  value={clvOpp2}
                  min={0}
                  max={200}
                  onChange={setClvOpp2}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-slate-200"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DEVIG_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setClvDevigMethod(m.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                    clvDevigMethod === m.id
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div
                className={`rounded-xl border p-3.5 ${
                  clvResult.noVigClvPct > 0
                    ? 'border-emerald-400/50 bg-emerald-500/15'
                    : 'border-rose-500/40 bg-rose-500/12'
                }`}
              >
                <div className="text-[10px] font-semibold uppercase text-slate-300">
                  No-Vig CLV% (Vero Edge)
                </div>
                <div
                  data-testid="vb-clv-novig-result"
                  className={`mt-1 font-mono text-2xl font-black ${
                    clvResult.noVigClvPct > 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {clvResult.noVigClvPct >= 0 ? '+' : ''}
                  {clvResult.noVigClvPct.toFixed(2)}%
                </div>
                <div className="mt-0.5 text-[10px] text-slate-300">
                  {clvResult.beatClosingLine
                    ? 'Hai battuto la Closing Line!'
                    : 'Sotto la Closing Line Fair'}
                </div>
              </div>

              <div className="glass-card rounded-xl p-3.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  Fair Odds di Chiusura
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-sky-300">
                  @{clvResult.closingFairOdds.toFixed(3)}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                  Overround chiusura: {clvResult.closingOverroundPct.toFixed(2)}%
                </div>
              </div>

              <div className="glass-card rounded-xl p-3.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  CLV Grezzo (con Vig)
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-white">
                  {clvResult.rawClvPct >= 0 ? '+' : ''}
                  {clvResult.rawClvPct.toFixed(2)}%
                </div>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  Confronto diretto senza devig
                </div>
              </div>
            </div>
          </div>

          {/* Odds Converter */}
          <div className="glass-panel space-y-4 rounded-2xl p-4 lg:col-span-5">
            <div>
              <h2 className="text-sm font-bold text-white">Convertitore Quote Universale</h2>
              <p className="text-[11px] text-slate-400">
                Conversione istantanea tra quote Decimali (EU/ADM), Americane (US), Frazionarie (UK) e Probabilità Implicita.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Quota Decimale (EU)
                </label>
                <NumericInput
                  value={convDecimal}
                  min={1.01}
                  max={500}
                  onChange={(v) => {
                    setConvDecimal(v);
                    setConvAmericanDraft(convertFromDecimalOdds(v).american);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Quota Americana (US)
                </label>
                <input
                  type="text"
                  value={convAmericanDraft}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setConvAmericanDraft(txt);
                    const parsed = parseInt(txt.replace('+', ''), 10);
                    if (Number.isFinite(parsed) && Math.abs(parsed) >= 100) {
                      setConvDecimal(americanToDecimalOdds(parsed));
                    }
                  }}
                  placeholder="+115 o -120"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="glass-card rounded-xl p-3">
                <div className="text-[10px] uppercase text-slate-400">Probabilità Implicita</div>
                <div className="mt-1 font-mono text-xl font-black text-emerald-300">
                  {convertedOdds.impliedProbPct.toFixed(2)}%
                </div>
              </div>
              <div className="glass-card rounded-xl p-3">
                <div className="text-[10px] uppercase text-slate-400">Frazionaria (UK)</div>
                <div className="mt-1 font-mono text-xl font-black text-brand-200">
                  {convertedOdds.fractional}
                </div>
              </div>
              <div className="glass-card rounded-xl p-3">
                <div className="text-[10px] uppercase text-slate-400">Americana (US)</div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-300">
                  {convertedOdds.american}
                </div>
              </div>
              <div className="glass-card rounded-xl p-3">
                <div className="text-[10px] uppercase text-slate-400">Break-Even Win Rate</div>
                <div className="mt-1 font-mono text-lg font-bold text-white">
                  {convertedOdds.impliedProbPct.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 4: BUCHDAHL SKILL VS LUCK SIGNIFICANCE ANALYZER
          =================================================================== */}
      {subTab === 'skill' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="glass-panel space-y-4 rounded-2xl p-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Test di Significatività (Joseph Buchdahl)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Verifica se il tuo Yield è statisticamente spiegabile con l’abilità o se rientra nel rumore del caso.
                </p>
              </div>
            </div>

            {trackerAnalytics.settledBetsCount >= 2 && (
              <button
                type="button"
                onClick={handleImportTrackerStats}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                Importa dal mio Tracker Value ({trackerAnalytics.settledBetsCount} bet chiuse · Yield{' '}
                {trackerAnalytics.realizedYieldPct >= 0 ? '+' : ''}
                {trackerAnalytics.realizedYieldPct.toFixed(2)}%)
              </button>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Numero Scommesse (N)
                </label>
                <NumericInput
                  value={skillBetsCount}
                  min={2}
                  max={100000}
                  allowDecimal={false}
                  onChange={setSkillBetsCount}
                  data-testid="vb-skill-n"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Quota Media Decimale
                </label>
                <NumericInput
                  value={skillAvgOdds}
                  min={1.05}
                  max={30}
                  onChange={setSkillAvgOdds}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Yield Realizzato (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={skillRealizedYield}
                  onChange={(e) => setSkillRealizedYield(parseFloat(e.target.value) || 0)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  EV / CLV Atteso (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={skillExpectedYield}
                  onChange={(e) => setSkillExpectedYield(parseFloat(e.target.value) || 0)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-bold text-sky-300 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3.5 lg:col-span-7">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="glass-card rounded-xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Z-Score (vs 0%)</div>
                <div
                  data-testid="vb-skill-zscore"
                  className={`mt-1 font-mono text-2xl font-black ${
                    skillResult.zScoreVsZero >= 1.65
                      ? 'text-emerald-300'
                      : skillResult.zScoreVsZero > 0
                      ? 'text-amber-300'
                      : 'text-rose-300'
                  }`}
                >
                  {skillResult.zScoreVsZero >= 0 ? '+' : ''}
                  {skillResult.zScoreVsZero.toFixed(2)}σ
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  SE: ±{skillResult.stdDevYieldPct.toFixed(2)}%
                </div>
              </div>

              <div className="glass-card rounded-xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">p-Value (Fortuna)</div>
                <div className="mt-1 font-mono text-2xl font-black text-sky-300">
                  {skillResult.pValueVsZero < 0.0001
                    ? '<0.0001'
                    : skillResult.pValueVsZero.toFixed(4)}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  {(skillResult.pValueVsZero * 100).toFixed(2)}% chance
                </div>
              </div>

              <div className="glass-card rounded-xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Probabilità 1 su X</div>
                <div className="mt-1 font-mono text-2xl font-black text-brand-200">
                  1 su {skillResult.oneInX.toLocaleString('it-IT')}
                </div>
                <div className="text-[10px] text-slate-400">che sia puro caso</div>
              </div>

              <div className="glass-card rounded-xl p-3.5">
                <div className="text-[10px] uppercase text-slate-400">Scostamento da EV</div>
                <div className="mt-1 font-mono text-2xl font-black text-white">
                  {skillResult.zScoreVsEv >= 0 ? '+' : ''}
                  {skillResult.zScoreVsEv.toFixed(2)}σ
                </div>
                <div className="text-[10px] text-slate-400">
                  {skillResult.zScoreVsEv >= 0 ? 'Sopra attesa (hot)' : 'Sotto attesa (cold)'}
                </div>
              </div>
            </div>

            <div
              className={`rounded-2xl border p-4 ${
                skillResult.verdict === 'elite' || skillResult.verdict === 'significant'
                  ? 'border-emerald-400/45 bg-emerald-500/12'
                  : skillResult.verdict === 'promising'
                  ? 'border-amber-400/40 bg-amber-500/12'
                  : 'border-slate-700 bg-slate-900/75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  Verdetto Statistico
                </span>
                <span className="rounded-md bg-slate-950/80 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  {skillResult.verdictLabel}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                  <div className="text-[10px] uppercase text-slate-400">
                    Campione per p &lt; 0.05 (95% conf.)
                  </div>
                  <div className="mt-1 font-mono text-lg font-black text-white">
                    {skillResult.betsNeededForP05.toLocaleString('it-IT')} bet
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                  <div className="text-[10px] uppercase text-slate-400">
                    Campione per p &lt; 0.01 (99% conf.)
                  </div>
                  <div className="mt-1 font-mono text-lg font-black text-sky-300">
                    {skillResult.betsNeededForP01.toLocaleString('it-IT')} bet
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
