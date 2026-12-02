import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Dices,
  Flame,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppSettings } from '../../../shared/types';
import {
  runMonteCarloSimulation,
  type MonteCarloStakingMode,
} from '../../../shared/valueBettingMath';
import { formatEuro } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { SpotlightCard } from '../MotionPrimitives';
import { NumericInput } from '../NumericInput';
import { SlidingPillTrack } from '../SlidingPillTrack';

interface ValueSimulatorViewProps {
  settings: AppSettings;
}

const SIM_PRESETS = [
  {
    id: 'adm_conservativo',
    label: 'ADM Conservativo',
    desc: 'Edge +3.5% · Quota 2.15 · Quarter Kelly (Cap 2.5%)',
    numBets: 500,
    avgEdgePct: 3.5,
    avgOdds: 2.15,
    stakingMode: 'kelly' as MonteCarloStakingMode,
    kellyFraction: 0.25,
    stakePct: 2.5,
  },
  {
    id: 'bilanciato_pro',
    label: 'Bilanciato Pro',
    desc: 'Edge +4.5% · Quota 2.35 · 0.30x Kelly · 1.000 bet',
    numBets: 1000,
    avgEdgePct: 4.5,
    avgOdds: 2.35,
    stakingMode: 'kelly' as MonteCarloStakingMode,
    kellyFraction: 0.3,
    stakePct: 3,
  },
  {
    id: 'alta_varianza',
    label: 'Alta Varianza (Quote Alte)',
    desc: 'Edge +5.0% · Quota 3.80 · 0.20x Kelly · 800 bet',
    numBets: 800,
    avgEdgePct: 5.0,
    avgOdds: 3.8,
    stakingMode: 'kelly' as MonteCarloStakingMode,
    kellyFraction: 0.2,
    stakePct: 2,
  },
  {
    id: 'flat_betting',
    label: 'Stake Fisso 2%',
    desc: 'Edge +4.0% · Quota 2.20 · Flat 2% Bankroll · 600 bet',
    numBets: 600,
    avgEdgePct: 4.0,
    avgOdds: 2.2,
    stakingMode: 'flat_pct' as MonteCarloStakingMode,
    kellyFraction: 0.25,
    stakePct: 2,
  },
];

export const ValueSimulatorView: React.FC<ValueSimulatorViewProps> = ({ settings }) => {
  const [initialBankroll, setInitialBankroll] = useState<number>(settings.valueBankroll || 1000);
  const [numBets, setNumBets] = useState<number>(600);
  const [avgEdgePct, setAvgEdgePct] = useState<number>(4.0);
  const [avgOdds, setAvgOdds] = useState<number>(2.25);
  const [heterogeneousOdds, setHeterogeneousOdds] = useState<boolean>(true);
  const [stakingMode, setStakingMode] = useState<MonteCarloStakingMode>('kelly');
  const [kellyFraction, setKellyFraction] = useState<number>(settings.valueKellyFraction || 0.25);
  const [stakePct, setStakePct] = useState<number>(settings.valueMaxStakePct || 3);
  const [flatStakeEur, setFlatStakeEur] = useState<number>(20);
  const [simulations, setSimulations] = useState<number>(400);
  const [showSamplePaths, setShowSamplePaths] = useState<boolean>(true);
  const [seed, setSeed] = useState<number>(20261130);

  const sim = useMemo(
    () =>
      runMonteCarloSimulation({
        initialBankroll,
        numBets,
        avgEdgePct,
        avgOdds,
        heterogeneousOdds,
        stakingMode,
        kellyFraction,
        stakePct,
        flatStakeEur,
        simulations,
        seed,
      }),
    [
      initialBankroll,
      numBets,
      avgEdgePct,
      avgOdds,
      heterogeneousOdds,
      stakingMode,
      kellyFraction,
      stakePct,
      flatStakeEur,
      simulations,
      seed,
    ]
  );

  const { summary } = sim;
  const medianProfit = summary.medianFinalBankroll - summary.initialBankroll;
  const highRiskWarning =
    summary.riskOfRuinPct >= 5 || summary.probDrawdown50Pct >= 15 || (stakingMode === 'kelly' && kellyFraction > 0.65);

  return (
    <div
      data-testid="value-simulator-view"
      className="scroll-shadow-y h-full min-h-0 space-y-3.5 overflow-y-auto [scrollbar-gutter:stable] pr-1 pb-4"
    >
      {/* Header */}
      <header className="glass-panel flex flex-col gap-3 rounded-2xl px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/45 bg-gradient-to-br from-violet-500/25 to-emerald-500/20 text-violet-300">
            <Activity className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-base font-bold text-white">
              Simulatore Varianza &amp; Monte Carlo
            </h1>
            <p className="text-[11px] text-slate-400">
              Stress-testa {simulations} traiettorie del bankroll su {numBets.toLocaleString('it-IT')} Value Bet per prevedere drawdown, downswing e Risk of Ruin
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {SIM_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.desc}
              onClick={() => {
                setNumBets(p.numBets);
                setAvgEdgePct(p.avgEdgePct);
                setAvgOdds(p.avgOdds);
                setStakingMode(p.stakingMode);
                setKellyFraction(p.kellyFraction);
                setStakePct(p.stakePct);
              }}
              className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-violet-400/45 hover:text-violet-200"
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            data-testid="vb-sim-rerun-btn"
            onClick={() => setSeed((s) => (s * 1664525 + 1013904223) >>> 0)}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Nuova Simulazione
          </button>
        </div>
      </header>

      {/* Controls Grid */}
      <section className="glass-panel grid grid-cols-2 gap-3 rounded-2xl p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <label className="text-[10px] font-semibold uppercase text-slate-400">
            Bankroll Iniziale (€)
          </label>
          <NumericInput
            value={initialBankroll}
            min={50}
            max={500000}
            allowDecimal={false}
            onChange={setInitialBankroll}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-white"
          />
        </div>

        <div>
          <label className="text-[10px] font-semibold uppercase text-slate-400">
            Numero Scommesse
          </label>
          <NumericInput
            value={numBets}
            min={50}
            max={5000}
            allowDecimal={false}
            onChange={setNumBets}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-white"
          />
        </div>

        <div>
          <label className="text-[10px] font-semibold uppercase text-slate-400">
            Edge Medio (+EV%)
          </label>
          <NumericInput
            value={avgEdgePct}
            min={0}
            max={25}
            onChange={setAvgEdgePct}
            className="mt-1 w-full rounded-lg border border-emerald-400/40 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-300"
          />
        </div>

        <div>
          <label className="text-[10px] font-semibold uppercase text-slate-400">
            Quota Media
          </label>
          <NumericInput
            value={avgOdds}
            min={1.15}
            max={12}
            onChange={setAvgOdds}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-sky-300"
          />
        </div>

        <div className="col-span-2">
          <label className="text-[10px] font-semibold uppercase text-slate-400">
            Strategia di Staking
          </label>
          <SlidingPillTrack
            activeKey={stakingMode}
            className="mt-1 grid grid-cols-3 rounded-lg border border-slate-800 bg-slate-950 p-0.5"
            pillClassName="rounded-md bg-violet-500/25 border border-violet-400/45"
          >
            {(
              [
                { k: 'kelly', l: 'Kelly Fraz.' },
                { k: 'flat_pct', l: 'Flat % BR' },
                { k: 'flat_eur', l: 'Flat €' },
              ] as const
            ).map((m) => (
              <button
                key={m.k}
                type="button"
                data-pill-key={m.k}
                onClick={() => setStakingMode(m.k)}
                className={`relative z-10 rounded-md py-1 text-[11px] font-bold transition-colors ${
                  stakingMode === m.k ? 'text-violet-100' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.l}
              </button>
            ))}
          </SlidingPillTrack>
        </div>

        {stakingMode === 'kelly' && (
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-400">
              Moltiplicatore Kelly
            </label>
            <NumericInput
              value={kellyFraction}
              min={0.05}
              max={1.5}
              onChange={setKellyFraction}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-white"
            />
          </div>
        )}

        {stakingMode !== 'flat_eur' ? (
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-400">
              {stakingMode === 'kelly' ? 'Cap Max (% BR)' : 'Stake Fisso (% BR)'}
            </label>
            <NumericInput
              value={stakePct}
              min={0.25}
              max={20}
              onChange={setStakePct}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-white"
            />
          </div>
        ) : (
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-400">
              Stake Fisso (€)
            </label>
            <NumericInput
              value={flatStakeEur}
              min={1}
              max={10000}
              onChange={setFlatStakeEur}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-white"
            />
          </div>
        )}

        <div>
          <label className="text-[10px] font-semibold uppercase text-slate-400">
            Percorsi Simulati
          </label>
          <NumericInput
            value={simulations}
            min={100}
            max={1000}
            allowDecimal={false}
            onChange={setSimulations}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-bold text-white"
          />
        </div>

        <div className="col-span-2 flex flex-wrap items-end gap-2">
          <button
            type="button"
            onClick={() => setHeterogeneousOdds((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              heterogeneousOdds
                ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            <Dices className="mr-1 inline h-3.5 w-3.5" />
            Quote eterogenee: {heterogeneousOdds ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => setShowSamplePaths((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              showSamplePaths
                ? 'border-violet-400/45 bg-violet-500/15 text-violet-200'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            Percorsi campione: {showSamplePaths ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      {highRiskWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/45 bg-amber-500/12 px-4 py-2.5 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <strong>Profilo ad alta volatilità rilevato:</strong> la probabilità di un drawdown superiore al 50% è del{' '}
            <span className="font-mono font-bold">{summary.probDrawdown50Pct.toFixed(1)}%</span> (Risk of Ruin{' '}
            <span className="font-mono font-bold">{summary.riskOfRuinPct.toFixed(1)}%</span>). Considera di abbassare la frazione Kelly a 0.20x–0.25x o ridurre il Cap % per proteggere il bankroll.
          </div>
        </div>
      )}

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-6">
        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
            <span>Mediana (P50)</span>
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div
            data-testid="vb-sim-median-bankroll"
            className="mt-1 font-mono text-lg font-black text-emerald-300"
          >
            <AnimatedNumber
              value={summary.medianFinalBankroll}
              formatter={(v) => formatEuro(v)}
            />
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            {formatEuro(medianProfit, true)} ({((medianProfit / summary.initialBankroll) * 100).toFixed(0)}%)
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
            <span>Prob. Profitto</span>
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <div
            className={`mt-1 font-mono text-lg font-black ${
              summary.probProfitPct >= 80
                ? 'text-emerald-300'
                : summary.probProfitPct >= 60
                ? 'text-amber-300'
                : 'text-rose-300'
            }`}
          >
            {summary.probProfitPct.toFixed(1)}%
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            Raddoppio: {summary.probDoublePct.toFixed(1)}%
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
            <span>5° Perc. (Sfortuna)</span>
            <TrendingDown className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <div
            className={`mt-1 font-mono text-lg font-black ${
              summary.p5FinalBankroll >= summary.initialBankroll ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {formatEuro(summary.p5FinalBankroll)}
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            P95: {formatEuro(summary.p95FinalBankroll)}
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
            <span>Max Drawdown</span>
            <Flame className="h-3.5 w-3.5 text-rose-400" />
          </div>
          <div className="mt-1 font-mono text-lg font-black text-rose-300">
            -{summary.medianMaxDrawdownPct.toFixed(1)}%
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            P95 peggiore: -{summary.p95MaxDrawdownPct.toFixed(1)}%
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            Prob. DD ≥25% / RoR
          </div>
          <div className="mt-1 font-mono text-lg font-black text-white">
            {summary.probDrawdown25Pct.toFixed(1)}%
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            Rovina (&lt;5%): {summary.riskOfRuinPct.toFixed(1)}%
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            Serie Perdente Max
          </div>
          <div className="mt-1 font-mono text-lg font-black text-violet-300">
            {summary.longestLosingStreakMedian} bet
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            Caso P95: {summary.longestLosingStreakP95} di fila
          </div>
        </SpotlightCard>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Fan Chart Percentiles */}
        <div className="glass-panel rounded-2xl p-4 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Cono di Varianza del Bankroll (Percentili P5 · P25 · P50 · P75 · P95)
              </h2>
              <p className="text-[11px] text-slate-400">
                La fascia centrale contiene il 50% dei possibili futuri (P25–P75); la fascia esterna il 90% (P5–P95).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1 text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Mediana P50
              </span>
              <span className="flex items-center gap-1 text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> P95 / P5
              </span>
              <span className="flex items-center gap-1 text-amber-300">
                <span className="h-0.5 w-3 bg-amber-400" /> EV Teorico
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={sim.points} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="vbP95Grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="vbP75Grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis
                  dataKey="bet"
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  tickFormatter={(v: number) => `#${v}`}
                  interval="preserveStartEnd"
                  minTickGap={34}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  tickFormatter={(v: number) => `€${Math.round(v)}`}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0b1220',
                    border: '1px solid rgba(52,211,153,0.35)',
                    borderRadius: 12,
                    fontSize: 11,
                  }}
                  labelFormatter={(l) => `Dopo ${l} scommesse`}
                  formatter={(value: number, name: string) => {
                    const labels: Record<string, string> = {
                      p95: '95° Percentile (Ottimo)',
                      p75: '75° Percentile',
                      p50: 'Mediana (P50)',
                      p25: '25° Percentile',
                      p5: '5° Percentile (Sfortuna)',
                      evLine: 'EV Teorico',
                      sample0: 'Percorso #1',
                      sample1: 'Percorso #2',
                      sample2: 'Percorso #3',
                    };
                    return [formatEuro(value), labels[name] ?? name];
                  }}
                />
                <ReferenceLine
                  y={initialBankroll}
                  stroke="rgba(148,163,184,0.45)"
                  strokeDasharray="4 4"
                />
                <Area type="monotone" dataKey="p95" stroke="#38bdf8" strokeWidth={1.3} fill="url(#vbP95Grad)" isAnimationActive={false} />
                <Area type="monotone" dataKey="p75" stroke="#34d399" strokeWidth={1.2} strokeOpacity={0.6} fill="url(#vbP75Grad)" isAnimationActive={false} />
                <Line type="monotone" dataKey="p25" stroke="#34d399" strokeWidth={1.2} strokeOpacity={0.55} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="p5" stroke="#f59e0b" strokeWidth={1.6} dot={false} isAnimationActive={false} />
                {showSamplePaths && (
                  <>
                    <Line type="monotone" dataKey="sample0" stroke="rgba(192,132,252,0.55)" strokeWidth={1} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="sample1" stroke="rgba(244,114,182,0.5)" strokeWidth={1} dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="sample2" stroke="rgba(96,165,250,0.45)" strokeWidth={1} dot={false} isAnimationActive={false} />
                  </>
                )}
                <Line type="monotone" dataKey="evLine" stroke="#fbbf24" strokeWidth={1.8} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="p50" stroke="#34d399" strokeWidth={2.8} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Final Bankroll Histogram + Break-Even Sample Size */}
        <div className="flex flex-col gap-3.5 lg:col-span-4">
          <div className="glass-panel flex-1 rounded-2xl p-4">
            <h2 className="text-xs font-bold text-white">Distribuzione Bankroll Finale</h2>
            <p className="mb-2 text-[10px] text-slate-400">
              Verde = chiusura in profitto (&gt;{formatEuro(initialBankroll)}), Rosso = chiusura in perdita.
            </p>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sim.histogram} margin={{ top: 4, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 9 }} interval={2} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 9 }} tickFormatter={(v: number) => `${v}%`} />
                  <Tooltip
                    contentStyle={{
                      background: '#0b1220',
                      border: '1px solid rgba(148,163,184,0.3)',
                      borderRadius: 10,
                      fontSize: 11,
                    }}
                    formatter={(v: number) => [`${v.toFixed(1)}% dei casi`, 'Frequenza']}
                  />
                  <Bar dataKey="pct" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    {sim.histogram.map((bin, idx) => (
                      <Cell
                        key={idx}
                        fill={bin.isProfit ? 'rgba(52, 211, 153, 0.78)' : 'rgba(244, 63, 94, 0.72)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Sparkles className="h-3.5 w-3.5 text-brand-300" />
              Scommesse per Convergenza (+{avgEdgePct.toFixed(1)}% EV · @{avgOdds.toFixed(2)})
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono">
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2">
                <div className="text-[9px] text-slate-400">80% Profitto</div>
                <div className="mt-0.5 text-sm font-black text-amber-300">
                  {summary.betsFor80PctProfit.toLocaleString('it-IT')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2">
                <div className="text-[9px] text-slate-400">90% Profitto</div>
                <div className="mt-0.5 text-sm font-black text-sky-300">
                  {summary.betsFor90PctProfit.toLocaleString('it-IT')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2">
                <div className="text-[9px] text-slate-400">95% Profitto</div>
                <div className="mt-0.5 text-sm font-black text-emerald-300">
                  {summary.betsFor95PctProfit.toLocaleString('it-IT')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
