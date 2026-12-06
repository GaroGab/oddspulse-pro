import React, { useCallback, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  ArrowRight,
  BookmarkPlus,
  Calculator,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Gift,
  Minus,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  calculatePuntaPunta,
  calculateSingleMatch,
  computeAutoPuntaPuntaRolloverRating,
  computeAutoRolloverRating,
} from '../../shared/math';
import { getBookmakerSuggestions, todayIso } from '../../shared/profitTracker';
import type {
  BetMode,
  RolloverWalletRule,
  ScrapeSnapshot,
  TrackedBet,
} from '../../shared/types';
import { formatEuro, formatOdds, formatPct, ratingTone } from '../utils/format';
import { playCopyTick } from '../utils/sound';
import { getSliderProgressStyle } from '../utils/a11y';
import { AnimatedNumber } from './AnimatedNumber';
import { PayoffEquilibriumBar } from './MotionPrimitives';
import { NumericInput } from './NumericInput';
import { RolloverParamsPanel } from './RolloverParamsPanel';
import { SlidingPillTrack } from './SlidingPillTrack';
import { TrackerSaveDialog } from './calculator/TrackerSaveDialog';

interface CalculatorViewProps {
  defaultStake: number;
  defaultCommission: number;
  soundEnabled: boolean;
  snapshot?: ScrapeSnapshot;
  onSaveTrackedBet: (bet: Omit<TrackedBet, 'id' | 'createdAt'>) => void;
}

const MODES: Array<{
  id: BetMode;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'normal',
    label: 'Normale',
    badge: 'Qualificante',
    description: 'Puntata con denaro reale (scommessa qualificante o surebet).',
  },
  {
    id: 'snr',
    label: 'Freebet SNR',
    badge: 'Stake Not Returned',
    description:
      'Freebet o Fun Bonus dove la puntata NON viene restituita in caso di vincita (resa migliore a quote alte).',
  },
  {
    id: 'sr',
    label: 'Bonus SR',
    badge: 'Stake Returned',
    description:
      'Real Bonus o credito bonus dove anche l’importo della puntata viene restituito.',
  },
  {
    id: 'rf',
    label: 'Rimborso RF',
    badge: 'Risk-Free / Cashback',
    description:
      'Scommessa con soldi reali che rimborsa un bonus o cashback in caso di perdita.',
  },
  {
    id: 'rollover',
    label: 'Rollover',
    badge: 'Sblocco Bonus',
    description:
      'Bonus a rigioco: bilancia la copertura considerando Saldo Reale, Bonus, Rollover rimanente e Rating stimato.',
  },
];

const QUICK_STAKES = [10, 20, 25, 50, 100, 200, 500];

const COMMISSION_PRESETS = [
  { label: '0%', value: 0, hint: 'Promo 0%' },
  { label: '2%', value: 2, hint: 'Smarkets / Promo' },
  { label: '4.5%', value: 4.5, hint: 'Betfair EX IT' },
  { label: '5%', value: 5, hint: 'Betflag EX IT' },
];

const RETENTION_PRESETS = [
  { label: '65%', value: 65 },
  { label: '70%', value: 70 },
  { label: '75%', value: 75 },
  { label: '80%', value: 80 },
  { label: '100% Cash', value: 100 },
];

const BALANCE_PRESETS = [
  { label: 'Underlay', val: -1 },
  { label: 'Bilanciato', val: 0 },
  { label: 'Overlay', val: 1 },
] as const;

function getBalanceStatusLabel(balanceBias: number): string {
  if (balanceBias === 0) return 'Bilanciato (0%)';
  if (balanceBias < 0) return `Underlay ${Math.round(Math.abs(balanceBias) * 100)}%`;
  return `Overlay ${Math.round(balanceBias * 100)}%`;
}

function getStrategyShortLabel(balanceBias: number): string {
  if (Math.abs(balanceBias) < 0.05) return 'Bilanciato';
  if (Math.abs(balanceBias + 1) < 0.05) return 'Underlay';
  if (Math.abs(balanceBias - 1) < 0.05) return 'Overlay';
  return getBalanceStatusLabel(balanceBias);
}

interface KpiTileProps {
  label: string;
  children: React.ReactNode;
}

const KpiTile: React.FC<KpiTileProps> = ({ label, children }) => (
  <div className="rounded-xl border border-slate-800/85 bg-slate-950/65 px-3 py-2">
    <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
      {label}
    </div>
    <div className="mt-0.5 tabular-nums">{children}</div>
  </div>
);

interface StakeInputSectionProps {
  inputId: string;
  label: string;
  stake: number;
  onChangeStake: (v: number) => void;
  onQuickStake: (amt: number) => void;
}

const StakeInputSection: React.FC<StakeInputSectionProps> = ({
  inputId,
  label,
  stake,
  onChangeStake,
  onQuickStake,
}) => (
  <div>
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={inputId} className="text-xs font-semibold text-slate-200">
        {label}
      </label>
      <span className="text-[10px] font-medium text-slate-400">Importi rapidi</span>
    </div>

    <div className="relative mt-1.5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-brand-300"
      >
        €
      </span>
      <NumericInput
        id={inputId}
        data-testid="standalone-stake-input"
        min={0}
        value={stake}
        onChange={onChangeStake}
        placeholder="50"
        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 py-2 pl-8 pr-3 font-mono text-base font-extrabold tabular-nums text-white focus:border-brand-400 focus:outline-none"
      />
    </div>

    <div className="mt-2 flex flex-wrap gap-1.5">
      {QUICK_STAKES.map((amt) => {
        const isActive = Math.abs(stake - amt) < 0.01;
        return (
          <button
            key={amt}
            type="button"
            aria-pressed={isActive}
            onClick={() => onQuickStake(amt)}
            className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums transition ${
              isActive
                ? 'border-brand-400/50 bg-brand-400/20 text-brand-200'
                : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-white'
            }`}
          >
            €{amt}
          </button>
        );
      })}
    </div>
  </div>
);

interface RefundParamsSectionProps {
  idPrefix: string;
  stake: number;
  matchStakeLabel: string;
  title: string;
  refundAmount: number;
  refundRetention: number;
  effectiveRefundValue: number;
  onChangeRefundAmount: (v: number) => void;
  onChangeRefundRetention: (v: number) => void;
}

const RefundParamsSection: React.FC<RefundParamsSectionProps> = ({
  idPrefix,
  stake,
  matchStakeLabel,
  title,
  refundAmount,
  refundRetention,
  effectiveRefundValue,
  onChangeRefundAmount,
  onChangeRefundRetention,
}) => (
  <div className="space-y-2.5 rounded-xl border border-accent-500/35 bg-accent-500/10 p-3.5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-xs font-bold text-accent-200">
        <ShieldCheck className="h-4 w-4 text-accent-300" aria-hidden="true" />
        {title}
      </span>
      <span className="rounded-md border border-accent-400/35 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-emerald-300">
        Valore reale: {formatEuro(effectiveRefundValue)}
      </span>
    </div>

    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`${idPrefix}-refund`}
            className="text-[11px] font-medium text-accent-200"
          >
            Importo Rimborso (€)
          </label>
          <button
            type="button"
            onClick={() => onChangeRefundAmount(stake)}
            className="text-[10px] font-semibold text-brand-300 hover:underline"
          >
            {matchStakeLabel}
          </button>
        </div>
        <NumericInput
          id={`${idPrefix}-refund`}
          data-testid="standalone-refund-input"
          min={0}
          value={refundAmount}
          onChange={onChangeRefundAmount}
          placeholder="50"
          className="mt-1 w-full rounded-lg border border-accent-500/35 bg-slate-950/90 px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-white focus:border-accent-400 focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-retention`}
          className="text-[11px] font-medium text-accent-200"
        >
          Ritenzione / Conversione Bonus (%)
        </label>
        <NumericInput
          id={`${idPrefix}-retention`}
          data-testid="standalone-retention-input"
          min={0}
          max={100}
          value={refundRetention}
          onChange={onChangeRefundRetention}
          placeholder="70"
          className="mt-1 w-full rounded-lg border border-accent-500/35 bg-slate-950/90 px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-white focus:border-accent-400 focus:outline-none"
        />
      </div>
    </div>

    <div className="flex flex-wrap gap-1.5">
      {RETENTION_PRESETS.map((rp) => {
        const isActive = Math.abs(refundRetention - rp.value) < 0.05;
        return (
          <button
            key={rp.label}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChangeRefundRetention(rp.value)}
            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums transition ${
              isActive
                ? 'border-accent-400/60 bg-accent-400/25 text-white'
                : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-white'
            }`}
          >
            {rp.label}
          </button>
        );
      })}
    </div>
  </div>
);

interface BalanceBiasCardProps {
  balanceBias: number;
  onChange: (bias: number) => void;
  subtitle: string;
  underlayHint: string;
  overlayHint: string;
  testIdPrefix?: string;
}

const BalanceBiasCard: React.FC<BalanceBiasCardProps> = ({
  balanceBias,
  onChange,
  subtitle,
  underlayHint,
  overlayHint,
  testIdPrefix = 'balance',
}) => {
  const [open, setOpen] = useState(false);
  const statusLabel = getBalanceStatusLabel(balanceBias);
  const contentId = `${testIdPrefix}-content`;

  return (
    <div className="glass-panel rounded-2xl p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid={`${testIdPrefix}-toggle`}
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((prev) => !prev)}
          className="flex min-w-0 items-center gap-2 rounded-lg py-0.5 pr-1 text-left transition hover:text-brand-200"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-brand-300" aria-hidden="true" />
          <span className="text-xs font-bold text-white">Bilanciamento</span>
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
              balanceBias === 0
                ? 'border-slate-700/80 bg-slate-900/90 text-slate-300'
                : 'border-brand-400/45 bg-brand-500/15 text-brand-200'
            }`}
          >
            {statusLabel}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-brand-300' : ''
            }`}
          />
        </button>

        {/* 1-click Strategy Presets directly accessible without expanding the fine slider */}
        <div role="group" aria-label="Preset strategia bilanciamento" className="flex shrink-0 gap-1">
          {BALANCE_PRESETS.map((preset) => {
            const isActive = Math.abs(balanceBias - preset.val) < 0.05;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={isActive}
                data-testid={`${testIdPrefix}-preset-${preset.label.toLowerCase()}`}
                onClick={() => onChange(preset.val)}
                className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${
                  isActive
                    ? 'border-brand-400/50 bg-brand-400/20 text-brand-200'
                    : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-700 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key={contentId}
            id={contentId}
            data-testid={contentId}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-3 border-t border-slate-800/80 pt-3">
              <div className="mb-1.5 text-[11px] text-slate-400">{subtitle}</div>
              <input
                type="range"
                aria-label="Bilanciamento fine Underlay o Overlay"
                min={-1}
                max={1}
                step={0.05}
                value={balanceBias}
                style={getSliderProgressStyle(balanceBias, -1, 1)}
                data-testid={`${testIdPrefix}-slider`}
                onChange={(e) => onChange(parseFloat(e.target.value))}
                className="pulse-slider w-full"
              />
              <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                <span>{underlayHint}</span>
                <span className="font-mono font-semibold tabular-nums text-brand-300">
                  {statusLabel}
                </span>
                <span>{overlayHint}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface StrategyComparisonAccordionProps {
  open: boolean;
  activeStrategyLabel: string;
  onToggle: () => void;
  children: React.ReactNode;
}

const StrategyComparisonAccordion: React.FC<StrategyComparisonAccordionProps> = ({
  open,
  activeStrategyLabel,
  onToggle,
  children,
}) => (
  <div className="glass-panel rounded-2xl p-3">
    <button
      type="button"
      data-testid="strategy-comparison-toggle"
      aria-expanded={open}
      aria-controls="strategy-comparison-content"
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-2 text-left transition hover:text-brand-200"
    >
      <span className="flex min-w-0 items-center gap-2">
        <TrendingUp className="h-3.5 w-3.5 shrink-0 text-accent-300" aria-hidden="true" />
        <span className="text-xs font-bold text-white">Confronto Strategie</span>
        <span className="rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
          Attiva: {activeStrategyLabel}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="hidden text-[10px] text-slate-400 sm:inline">
          {open ? 'Nascondi tabella' : 'Mostra 3 scenari'}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-brand-300' : ''
          }`}
        />
      </span>
    </button>

    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="strategy-comparison-content"
          id="strategy-comparison-content"
          data-testid="strategy-comparison-content"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className="mt-3 border-t border-slate-800/80 pt-3">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

interface PbStrategyRowItem {
  id: string;
  label: string;
  bias: number;
  res: ReturnType<typeof calculateSingleMatch>;
}

interface PbStrategyComparisonCardProps {
  rows: PbStrategyRowItem[];
  balanceBias: number;
  onSelectBias: (bias: number) => void;
}

const PbStrategyComparisonCard: React.FC<PbStrategyComparisonCardProps> = ({
  rows,
  balanceBias,
  onSelectBias,
}) => (
  <div>
    <div className="mb-2 text-[11px] text-slate-400">
      Seleziona uno scenario per applicarlo subito ai calcoli:
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <caption className="visually-hidden">
          Confronto strategie Punta-Banca tra Underlay, Bilanciato e Overlay
        </caption>
        <thead>
          <tr className="border-b border-slate-800/80 text-[10px] uppercase tracking-wider text-slate-400">
            <th scope="col" className="pb-2 pr-2">
              Strategia
            </th>
            <th scope="col" className="px-2 pb-2 text-right">
              Bancata
            </th>
            <th scope="col" className="px-2 pb-2 text-right">
              Resp.
            </th>
            <th scope="col" className="px-2 pb-2 text-right">
              Vince Book
            </th>
            <th scope="col" className="pb-2 pl-2 text-right">
              Vince Exch
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {rows.map((row) => {
            const isActive = Math.abs(balanceBias - row.bias) < 0.05;
            return (
              <tr
                key={row.id}
                onClick={() => onSelectBias(row.bias)}
                className={`table-row-interactive cursor-pointer transition-colors ${
                  isActive ? 'bg-brand-500/15 text-white' : 'text-slate-300 hover:bg-slate-800/40'
                }`}
              >
                <th scope="row" className="py-1.5 pr-2 font-normal">
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBias(row.bias);
                    }}
                    className="flex items-center gap-1.5 rounded px-1 py-0.5 text-left font-semibold transition hover:text-brand-200"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isActive ? 'bg-brand-300' : 'bg-slate-600'
                      }`}
                    />
                    {row.label}
                  </button>
                </th>
                <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-white">
                  {formatEuro(row.res.layStake)}
                </td>
                <td className="px-2 py-2 text-right font-mono tabular-nums text-rose-300">
                  {formatEuro(row.res.liability)}
                </td>
                <td
                  className={`px-2 py-2 text-right font-mono font-bold tabular-nums ${
                    row.res.bookieWinProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatEuro(row.res.bookieWinProfit, true)}
                </td>
                <td
                  className={`py-2 pl-2 text-right font-mono font-bold tabular-nums ${
                    row.res.exchangeWinProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatEuro(row.res.exchangeWinProfit, true)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);

interface PpStrategyRowItem {
  id: string;
  label: string;
  bias: number;
  res: ReturnType<typeof calculatePuntaPunta>;
}

interface PpStrategyComparisonCardProps {
  rows: PpStrategyRowItem[];
  balanceBias: number;
  onSelectBias: (bias: number) => void;
}

const PpStrategyComparisonCard: React.FC<PpStrategyComparisonCardProps> = ({
  rows,
  balanceBias,
  onSelectBias,
}) => (
  <div>
    <div className="mb-2 text-[11px] text-slate-400">
      Seleziona uno scenario per applicarlo subito alle coperture:
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <caption className="visually-hidden">
          Confronto strategie Punta-Punta tra Underlay, Bilanciato e Overlay
        </caption>
        <thead>
          <tr className="border-b border-slate-800/80 text-[10px] uppercase tracking-wider text-slate-400">
            <th scope="col" className="pb-2 pr-2">
              Strategia
            </th>
            <th scope="col" className="px-2 pb-2 text-right">
              Punta 1
            </th>
            <th scope="col" className="px-2 pb-2 text-right">
              Coperture
            </th>
            <th scope="col" className="px-2 pb-2 text-right">
              Vince P1
            </th>
            <th scope="col" className="pb-2 pl-2 text-right">
              Vince Cop.
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {rows.map((row) => {
            const isActive = Math.abs(balanceBias - row.bias) < 0.05;
            const p1Profit = row.res.profits[0] ?? 0;
            const hedgeProfit = row.res.profits[1] ?? 0;
            return (
              <tr
                key={row.id}
                data-testid={`pp-strategy-row-${row.id}`}
                onClick={() => onSelectBias(row.bias)}
                className={`table-row-interactive cursor-pointer transition-colors ${
                  isActive ? 'bg-brand-500/15 text-white' : 'text-slate-300 hover:bg-slate-800/40'
                }`}
              >
                <th scope="row" className="py-1.5 pr-2 font-normal">
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBias(row.bias);
                    }}
                    className="flex items-center gap-1.5 rounded px-1 py-0.5 text-left font-semibold transition hover:text-brand-200"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isActive ? 'bg-brand-300' : 'bg-slate-600'
                      }`}
                    />
                    {row.label}
                  </button>
                </th>
                <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-blue-200">
                  {formatEuro(row.res.stakes[0] ?? 0)}
                </td>
                <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-white">
                  {formatEuro(row.res.hedgeTotal)}
                </td>
                <td
                  className={`px-2 py-2 text-right font-mono font-bold tabular-nums ${
                    p1Profit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatEuro(p1Profit, true)}
                </td>
                <td
                  className={`py-2 pl-2 text-right font-mono font-bold tabular-nums ${
                    hedgeProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatEuro(hedgeProfit, true)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);

export const CalculatorView: React.FC<CalculatorViewProps> = React.memo(
  ({ defaultStake, defaultCommission, soundEnabled, snapshot, onSaveTrackedBet }) => {
    const initialCommPct = Math.round(defaultCommission * 1000) / 10;
    const baseStake = defaultStake || 50;

    const [calcType, setCalcType] = useState<'punta-banca' | 'punta-punta'>('punta-banca');
    const [mode, setMode] = useState<BetMode>('normal');
    const [stake, setStake] = useState<number>(baseStake);
    const [backOdds, setBackOdds] = useState<number>(2.0);
    const [layOdds, setLayOdds] = useState<number>(2.04);
    const [commissionPct, setCommissionPct] = useState<number>(initialCommPct || 4.5);
    const [refundAmount, setRefundAmount] = useState<number>(baseStake);
    const [refundRetention, setRefundRetention] = useState<number>(70);
    const [balanceBias, setBalanceBias] = useState<number>(0);

    // Rollover state
    const [realBalance, setRealBalance] = useState<number>(baseStake);
    const [bonusBalance, setBonusBalance] = useState<number>(baseStake);
    const [rolloverRemaining, setRolloverRemaining] = useState<number>(baseStake * 6);
    const [autoEstimatedRating, setAutoEstimatedRating] = useState<boolean>(true);
    const [manualEstimatedRating, setManualEstimatedRating] = useState<number>(96);
    const [rolloverWalletRule, setRolloverWalletRule] = useState<RolloverWalletRule>('mixed');

    // Punta-Punta state
    const [ppOutcomesCount, setPpOutcomesCount] = useState<2 | 3 | 4>(2);
    const [ppAnchorMode, setPpAnchorMode] = useState<'leg0' | 'total'>('leg0');
    const [ppOdds, setPpOdds] = useState<[number, number, number, number]>([2.0, 2.05, 3.4, 4.5]);
    const [copiedLegIdx, setCopiedLegIdx] = useState<number | null>(null);

    // Profit Tracker Save Modal state (opened only when user clicks "Salva nel Tracker Profitti")
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [customLabel, setCustomLabel] = useState<string>('');
    const [trackerBookmaker, setTrackerBookmaker] = useState<string>('');
    const [trackerDate, setTrackerDate] = useState<string>(() => todayIso());
    const [trackerStatus, setTrackerStatus] = useState<'pending' | 'settled'>('pending');

    const [copiedLay, setCopiedLay] = useState(false);
    const [copiedSummary, setCopiedSummary] = useState(false);
    const [savedFeedback, setSavedFeedback] = useState(false);
    const [statusAnnouncement, setStatusAnnouncement] = useState('');
    const [showStrategies, setShowStrategies] = useState(false);
    const bookmakerSuggestions = useMemo(() => getBookmakerSuggestions([]), []);

    const activeModeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

    const activePpOdds = useMemo(
      () => ppOdds.slice(0, ppOutcomesCount),
      [ppOdds, ppOutcomesCount]
    );

    const pbAutoRatingInfo = useMemo(() => {
      if (mode !== 'rollover' || calcType !== 'punta-banca') {
        return { estimatedRating: 96, source: 'default' as const, sampleCount: 0 };
      }
      return computeAutoRolloverRating({
        rows: snapshot?.rows,
        currentBackOdds: backOdds,
        currentLayOdds: layOdds,
        currentCommission: commissionPct / 100,
      });
    }, [mode, calcType, snapshot?.rows, backOdds, layOdds, commissionPct]);

    const ppAutoRatingInfo = useMemo(() => {
      if (mode !== 'rollover' || calcType !== 'punta-punta') {
        return { estimatedRating: 95, source: 'default' as const, sampleCount: 0 };
      }
      return computeAutoPuntaPuntaRolloverRating({
        dutcherRows: snapshot?.dutcherRows,
        currentOdds: activePpOdds,
      });
    }, [mode, calcType, snapshot?.dutcherRows, activePpOdds]);

    const effectivePbRating = autoEstimatedRating
      ? pbAutoRatingInfo.estimatedRating
      : manualEstimatedRating;
    const effectivePpRating = autoEstimatedRating
      ? ppAutoRatingInfo.estimatedRating
      : manualEstimatedRating;

    const calc = useMemo(
      () =>
        calculateSingleMatch({
          mode,
          stake,
          backOdds,
          layOdds,
          commission: commissionPct / 100,
          refundAmount,
          refundRetention,
          realBalance,
          bonusBalance,
          rolloverRemaining,
          estimatedRating: effectivePbRating,
          rolloverWalletRule,
          balanceBias,
        }),
      [
        mode,
        stake,
        backOdds,
        layOdds,
        commissionPct,
        refundAmount,
        refundRetention,
        realBalance,
        bonusBalance,
        rolloverRemaining,
        effectivePbRating,
        rolloverWalletRule,
        balanceBias,
      ]
    );

    const ppCalc = useMemo(
      () =>
        calculatePuntaPunta({
          mode,
          stake,
          odds: activePpOdds,
          anchorMode: mode === 'normal' ? ppAnchorMode : 'leg0',
          refundAmount,
          refundRetention,
          realBalance,
          bonusBalance,
          rolloverRemaining,
          estimatedRating: effectivePpRating,
          rolloverWalletRule,
          balanceBias,
        }),
      [
        mode,
        stake,
        activePpOdds,
        ppAnchorMode,
        refundAmount,
        refundRetention,
        realBalance,
        bonusBalance,
        rolloverRemaining,
        effectivePpRating,
        rolloverWalletRule,
        balanceBias,
      ]
    );

    const updatePpOdds = (idx: number, val: number) => {
      setPpOdds((prev) => {
        const next = [...prev] as [number, number, number, number];
        next[idx] = val;
        return next;
      });
    };

    const strategyRows = useMemo(() => {
      if (calcType !== 'punta-banca') return [];
      const strategies = [
        { id: 'underlay', label: 'Underlay', bias: -1 },
        { id: 'balanced', label: 'Bilanciato', bias: 0 },
        { id: 'overlay', label: 'Overlay', bias: 1 },
      ];
      return strategies.map((s) => ({
        ...s,
        res: calculateSingleMatch({
          mode,
          stake,
          backOdds,
          layOdds,
          commission: commissionPct / 100,
          refundAmount,
          refundRetention,
          realBalance,
          bonusBalance,
          rolloverRemaining,
          estimatedRating: effectivePbRating,
          rolloverWalletRule,
          balanceBias: s.bias,
        }),
      }));
    }, [
      calcType,
      mode,
      stake,
      backOdds,
      layOdds,
      commissionPct,
      refundAmount,
      refundRetention,
      realBalance,
      bonusBalance,
      rolloverRemaining,
      effectivePbRating,
      rolloverWalletRule,
    ]);

    const ppStrategyRows = useMemo(() => {
      if (calcType !== 'punta-punta') return [];
      const strategies = [
        { id: 'underlay', label: 'Underlay', bias: -1 },
        { id: 'balanced', label: 'Bilanciato', bias: 0 },
        { id: 'overlay', label: 'Overlay', bias: 1 },
      ];
      return strategies.map((s) => ({
        ...s,
        res: calculatePuntaPunta({
          mode,
          stake,
          odds: activePpOdds,
          anchorMode: mode === 'normal' ? ppAnchorMode : 'leg0',
          refundAmount,
          refundRetention,
          realBalance,
          bonusBalance,
          rolloverRemaining,
          estimatedRating: effectivePpRating,
          rolloverWalletRule,
          balanceBias: s.bias,
        }),
      }));
    }, [
      calcType,
      mode,
      stake,
      activePpOdds,
      ppAnchorMode,
      refundAmount,
      refundRetention,
      realBalance,
      bonusBalance,
      rolloverRemaining,
      effectivePpRating,
      rolloverWalletRule,
    ]);

    const effectiveRefundValue = useMemo(
      () => (mode === 'rf' ? (Math.max(0, refundAmount) * Math.max(0, refundRetention)) / 100 : 0),
      [mode, refundAmount, refundRetention]
    );

    const bookieReturnPart = useMemo(() => {
      if (stake <= 0 || backOdds <= 1) return 0;
      return mode === 'sr' ? stake * backOdds : stake * (backOdds - 1);
    }, [mode, stake, backOdds]);

    const exchangeNetWinPart = useMemo(() => {
      return calc.layStake * (1 - commissionPct / 100);
    }, [calc.layStake, commissionPct]);

    const pbBackImpliedPct = backOdds > 1 ? 100 / backOdds : 0;
    const pbLayImpliedPct = layOdds > 1 ? 100 / layOdds : 0;
    const pbOddsSpread = layOdds - backOdds;

    const activeCommPreset = useMemo(
      () => COMMISSION_PRESETS.find((p) => Math.abs(commissionPct - p.value) < 0.05) ?? null,
      [commissionPct]
    );

    const ppProfitSpread = useMemo(() => {
      if (ppCalc.profits.length < 2) return { min: 0, max: 0, diff: 0 };
      const min = Math.min(...ppCalc.profits);
      const max = Math.max(...ppCalc.profits);
      return { min, max, diff: Math.abs(max - min) };
    }, [ppCalc.profits]);

    const canSave =
      calcType === 'punta-banca'
        ? stake > 0 && backOdds > 1 && layOdds > 1
        : stake > 0 && activePpOdds.every((o) => o > 1);

    const stepOdds = (current: number, delta: number, setter: (v: number) => void) => {
      const next = Math.max(1.01, Math.round((current + delta) * 100) / 100);
      setter(next);
    };

    const handleSwapPbOdds = () => {
      const prevBack = backOdds;
      setBackOdds(layOdds);
      setLayOdds(prevBack);
    };

    const handleQuickStake = (amt: number) => {
      setStake(amt);
      if (mode === 'rf') setRefundAmount(amt);
    };

    const handleReset = () => {
      setMode('normal');
      setStake(baseStake);
      setBackOdds(2.0);
      setLayOdds(2.04);
      setCommissionPct(initialCommPct || 4.5);
      setRefundAmount(baseStake);
      setRefundRetention(70);
      setRealBalance(baseStake);
      setBonusBalance(baseStake);
      setRolloverRemaining(baseStake * 6);
      setAutoEstimatedRating(true);
      setManualEstimatedRating(96);
      setRolloverWalletRule('mixed');
      setBalanceBias(0);
      setPpOutcomesCount(2);
      setPpAnchorMode('leg0');
      setPpOdds([2.0, 2.05, 3.4, 4.5]);
      setCustomLabel('');
      setTrackerBookmaker('');
      setTrackerDate(todayIso());
      setTrackerStatus('pending');
      setSavedFeedback(false);
      setSaveDialogOpen(false);
    };

    const handleCopyLegStake = async (idx: number, amount: number) => {
      try {
        await navigator.clipboard.writeText(amount.toFixed(2));
        setCopiedLegIdx(idx);
        setStatusAnnouncement(`Importo Punta ${idx + 1} copiato: ${formatEuro(amount)}`);
        if (soundEnabled) playCopyTick();
        setTimeout(() => setCopiedLegIdx((cur) => (cur === idx ? null : cur)), 1500);
      } catch {
        // Ignore clipboard permission errors
      }
    };

    const handleCopyLay = async () => {
      try {
        await navigator.clipboard.writeText(calc.layStake.toFixed(2));
        setCopiedLay(true);
        setStatusAnnouncement(`Importo da bancare copiato: ${formatEuro(calc.layStake)}`);
        if (soundEnabled) playCopyTick();
        setTimeout(() => setCopiedLay(false), 1600);
      } catch {
        // Ignore clipboard permission errors
      }
    };

    const handleCopySummary = async () => {
      const rolloverSuffix =
        mode === 'rollover'
          ? ` | Real €${realBalance.toFixed(2)} + Bonus €${bonusBalance.toFixed(2)} | Rollover €${rolloverRemaining.toFixed(2)}→€${(calc.rollover?.rolloverAfter ?? Math.max(0, rolloverRemaining - stake)).toFixed(2)} @ ${(calcType === 'punta-punta' ? effectivePpRating : effectivePbRating).toFixed(1)}%`
          : '';
      const summary =
        calcType === 'punta-punta'
          ? `[Punta-Punta • ${activeModeMeta.label}] ${activePpOdds
              .map((o, i) => `P${i + 1}: €${(ppCalc.stakes[i] ?? 0).toFixed(2)} @ ${o.toFixed(2)}`)
              .join(' | ')}${rolloverSuffix} | Esborso €${ppCalc.totalCashOutlay.toFixed(
              2
            )} | Rating ${ppCalc.rating.toFixed(2)}% | Profitto ${formatEuro(
              ppCalc.guaranteedProfit,
              true
            )}`
          : `[Punta-Banca • ${activeModeMeta.label}] Puntata €${stake.toFixed(
              2
            )} @ ${backOdds.toFixed(2)} | Banca €${calc.layStake.toFixed(
              2
            )} @ ${layOdds.toFixed(2)} (Comm ${commissionPct}%)${rolloverSuffix} | Resp €${calc.liability.toFixed(
              2
            )} | Rating ${calc.rating.toFixed(2)}% | Profitto ${formatEuro(
              calc.expectedProfit,
              true
            )}`;
      try {
        await navigator.clipboard.writeText(summary);
        setCopiedSummary(true);
        setStatusAnnouncement('Riepilogo completo copiato negli appunti');
        if (soundEnabled) playCopyTick();
        setTimeout(() => setCopiedSummary(false), 1800);
      } catch {
        // Ignore clipboard permission errors
      }
    };

    const defaultAutoLabel =
      calcType === 'punta-punta'
        ? `Punta-Punta (${activeModeMeta.label} • ${ppOutcomesCount} Esiti)`
        : `Calcolo Libero (${activeModeMeta.label})`;

    const dialogSummaryLine =
      calcType === 'punta-punta'
        ? `${ppOutcomesCount} Esiti · Esborso ${formatEuro(ppCalc.totalCashOutlay)}`
        : `Punta ${formatEuro(stake)} @ ${formatOdds(backOdds)} · Banca ${formatEuro(
            calc.layStake
          )} @ ${formatOdds(layOdds)}`;

    const handleOpenSaveDialog = () => {
      if (!canSave) return;
      setSavedFeedback(false);
      setSaveDialogOpen(true);
    };

    const handleCloseSaveDialog = useCallback(() => {
      setSaveDialogOpen(false);
    }, []);

    const handleConfirmSave = () => {
      if (!canSave) return;
      const saveDate = trackerDate || todayIso();
      if (calcType === 'punta-punta') {
        onSaveTrackedBet({
          date: saveDate,
          entryKind: 'bet',
          eventName: customLabel.trim() || defaultAutoLabel,
          league: 'Calcolatore Punta-Punta',
          sport: 'football',
          marketLabel: `${ppOutcomesCount} Esiti • ${activeModeMeta.label}`,
          selectionLabel:
            mode === 'rollover'
              ? `Rollover €${rolloverRemaining.toFixed(0)}→€${(ppCalc.rollover?.rolloverAfter ?? 0).toFixed(0)} • Real €${realBalance} + Bonus €${bonusBalance}`
              : activePpOdds.map((o, i) => `P${i + 1} @${o.toFixed(2)}`).join(' / '),
          type: 'dutcher',
          mode,
          bookmakerName: trackerBookmaker.trim() || 'Bookmaker 1',
          exchangeName: `${ppOutcomesCount - 1} Book Copertura`,
          stake: ppCalc.stakes[0] ?? stake,
          backOdds: ppOdds[0],
          layOdds: ppOdds[1],
          layStake: ppCalc.hedgeTotal,
          liability: ppCalc.totalCashOutlay,
          commission: 0,
          expectedProfit: ppCalc.guaranteedProfit,
          rating: ppCalc.rating,
          status: trackerStatus,
          realizedProfit: ppCalc.guaranteedProfit,
        });
      } else {
        onSaveTrackedBet({
          date: saveDate,
          entryKind: 'bet',
          eventName: customLabel.trim() || defaultAutoLabel,
          league: 'Calcolatore Bonus',
          sport: 'football',
          marketLabel: activeModeMeta.label,
          selectionLabel:
            mode === 'rf'
              ? `Rimborso €${refundAmount} (${refundRetention}%)`
              : mode === 'rollover'
              ? `Rollover €${rolloverRemaining.toFixed(0)}→€${(calc.rollover?.rolloverAfter ?? 0).toFixed(0)} • Real €${realBalance} + Bonus €${bonusBalance}`
              : `Punta @${backOdds.toFixed(2)} / Banca @${layOdds.toFixed(2)}`,
          type: 'single',
          mode,
          bookmakerName: trackerBookmaker.trim() || 'Bookmaker',
          exchangeName: `Exchange (${commissionPct}%)`,
          stake,
          backOdds,
          layOdds,
          layStake: calc.layStake,
          liability: calc.liability,
          commission: commissionPct / 100,
          expectedProfit: calc.expectedProfit,
          rating: calc.rating,
          status: trackerStatus,
          realizedProfit: calc.expectedProfit,
        });
      }
      setSaveDialogOpen(false);
      setSavedFeedback(true);
      setStatusAnnouncement('Operazione salvata nel Profit Tracker');
      if (soundEnabled) playCopyTick();
      setTimeout(() => setSavedFeedback(false), 2200);
    };

    const activeStrategyLabel = getStrategyShortLabel(balanceBias);

    return (
      <div className="calc-view-shell flex h-full min-h-0 flex-col overflow-hidden">
        <div role="status" aria-live="polite" className="visually-hidden">
          {statusAnnouncement}
        </div>

        <div className="scroll-shadow-y min-h-0 flex-1 space-y-2.5 overflow-y-auto [scrollbar-gutter:stable] pb-1.5 pr-1">
          {/* Top Header Card + Mode Selector */}
          <section aria-label="Configurazione calcolatore" className="glass-panel rounded-2xl p-3">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-300 to-accent-400 text-slate-950 shadow-glow">
                  {calcType === 'punta-punta' ? (
                    <Scale className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Calculator className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-base font-bold text-white">
                      Calcolatore Bonus &amp; Quote Libere
                    </h1>
                    <span className="shrink-0 whitespace-nowrap rounded-md border border-brand-400/35 bg-brand-400/15 px-2 py-0.5 font-mono text-[10px] font-bold text-brand-200">
                      {calcType === 'punta-punta' ? 'PUNTA-PUNTA' : 'PUNTA-BANCA'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {calcType === 'punta-punta'
                      ? 'Coperture multi-esito su 2, 3 o 4 bookmaker senza Exchange.'
                      : 'Calcolo immediato di bancata, responsabilità, rating e flussi netti.'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <SlidingPillTrack
                  activeKey={calcType}
                  measureDep={calcType}
                  pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400 shadow-glow"
                  className="flex shrink-0 items-center rounded-xl border border-slate-800 bg-slate-950/95 p-1"
                >
                  <button
                    type="button"
                    data-pill-key="punta-banca"
                    data-testid="calc-type-punta-banca"
                    onClick={() => setCalcType('punta-banca')}
                    className={`relative z-10 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      calcType === 'punta-banca'
                        ? 'text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Calculator className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Punta - Banca
                  </button>
                  <button
                    type="button"
                    data-pill-key="punta-punta"
                    data-testid="calc-type-punta-punta"
                    onClick={() => setCalcType('punta-punta')}
                    className={`relative z-10 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      calcType === 'punta-punta'
                        ? 'text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Punta - Punta
                  </button>
                </SlidingPillTrack>

                <button
                  type="button"
                  onClick={handleReset}
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-brand-400/40 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Ripristina
                </button>
              </div>
            </div>

            {/* Bonus Mode Segmented Selector */}
            <SlidingPillTrack
              activeKey={mode}
              measureDep={calcType}
              pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400 shadow-glow"
              className="calc-view-mode-track mt-2 rounded-xl border border-slate-800/90 bg-slate-950/90 p-1"
            >
              {MODES.map((m) => {
                const isSelected = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-pill-key={m.id}
                    data-testid={`standalone-mode-${m.id}`}
                    onClick={() => setMode(m.id)}
                    className={`relative z-10 flex flex-col items-center justify-center rounded-lg px-2.5 py-1 text-center transition ${
                      isSelected
                        ? 'text-slate-950'
                        : 'text-slate-400 hover:bg-slate-900/90 hover:text-slate-100'
                    }`}
                  >
                    <span className="text-xs font-extrabold">{m.label}</span>
                    <span
                      className={`text-[9px] font-semibold uppercase tracking-wider ${
                        isSelected ? 'text-slate-900/80' : 'text-slate-500'
                      }`}
                    >
                      {m.badge}
                    </span>
                  </button>
                );
              })}
            </SlidingPillTrack>

            {/* Compact Mode Guidance Bar */}
            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-slate-800/70 bg-slate-950/50 px-3 py-1 text-[11px] text-slate-300">
              <Gift className="h-3.5 w-3.5 shrink-0 text-brand-300" aria-hidden="true" />
              <span>
                <strong className="text-brand-200">{activeModeMeta.label}:</strong>{' '}
                {activeModeMeta.description}
                {calcType === 'punta-punta' && (
                  <span className="ml-1 font-medium text-emerald-300">
                    · Copertura su {ppOutcomesCount} bookmaker.
                  </span>
                )}
              </span>
            </div>
          </section>

          {/* Main 2-Column Calculator Grid (Container-Query Driven) */}
          {calcType === 'punta-banca' ? (
            <div key="punta-banca" className="view-enter calc-view-grid">
              {/* LEFT COLUMN: Inputs & Balance Strategy */}
              <div className="min-w-0 space-y-2.5">
                <section
                  aria-labelledby="pb-params-heading"
                  className="glass-panel space-y-2.5 rounded-2xl p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="pb-params-heading"
                      className="text-[11px] font-bold uppercase tracking-wider text-slate-400"
                    >
                      Parametri Scommessa
                    </h2>
                    <span className="font-mono text-[10px] tabular-nums text-slate-400">
                      Implicite {pbBackImpliedPct.toFixed(1)}% / {pbLayImpliedPct.toFixed(1)}%
                    </span>
                  </div>

                  <StakeInputSection
                    inputId="standalone-stake"
                    label={
                      mode === 'snr'
                        ? 'Valore Freebet SNR (€)'
                        : mode === 'sr'
                        ? 'Valore Bonus SR (€)'
                        : mode === 'rollover'
                        ? 'Puntata Rollover (€)'
                        : 'Puntata Bookmaker (€)'
                    }
                    stake={stake}
                    onChangeStake={setStake}
                    onQuickStake={handleQuickStake}
                  />

                  {/* Back & Lay Odds with micro-steppers and quick swap */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Quote di Confronto
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            pbOddsSpread < -0.005
                              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                              : pbOddsSpread <= 0.08
                              ? 'border-brand-400/35 bg-brand-500/10 text-brand-200'
                              : 'border-slate-700/80 bg-slate-900/80 text-slate-300'
                          }`}
                        >
                          Scarto {pbOddsSpread >= 0 ? '+' : ''}
                          {pbOddsSpread.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={handleSwapPbOdds}
                          data-tooltip="Scambia Quota Punta e Quota Banca"
                          aria-label="Scambia Quota Punta e Quota Banca"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-brand-400/45 hover:text-white"
                        >
                          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                          Scambia
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-3">
                        <label
                          htmlFor="standalone-back-odds"
                          className="flex items-center justify-between text-xs font-semibold text-blue-300"
                        >
                          <span>Quota Punta</span>
                          <span className="font-mono text-[10px] text-blue-300/80">
                            BOOK · BACK
                          </span>
                        </label>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Diminuisci quota punta"
                            data-tooltip="Clic: -0,05 · Shift+Clic: -0,01"
                            onClick={(e) =>
                              stepOdds(backOdds, e.shiftKey ? -0.01 : -0.05, setBackOdds)
                            }
                            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/30 bg-slate-950/80 text-blue-300 transition hover:bg-blue-500/20"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <NumericInput
                            id="standalone-back-odds"
                            data-testid="standalone-back-input"
                            min={1.01}
                            value={backOdds}
                            onChange={setBackOdds}
                            placeholder="2.00"
                            className="w-full rounded-lg border border-blue-500/35 bg-slate-950/90 px-2.5 py-1.5 text-center font-mono text-base font-extrabold tabular-nums text-blue-100 focus:border-blue-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Aumenta quota punta"
                            data-tooltip="Clic: +0,05 · Shift+Clic: +0,01"
                            onClick={(e) =>
                              stepOdds(backOdds, e.shiftKey ? 0.01 : 0.05, setBackOdds)
                            }
                            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/30 bg-slate-950/80 text-blue-300 transition hover:bg-blue-500/20"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3">
                        <label
                          htmlFor="standalone-lay-odds"
                          className="flex items-center justify-between text-xs font-semibold text-rose-300"
                        >
                          <span>Quota Banca</span>
                          <span className="font-mono text-[10px] text-rose-300/80">
                            EXCH · LAY
                          </span>
                        </label>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Diminuisci quota banca"
                            data-tooltip="Clic: -0,05 · Shift+Clic: -0,01"
                            onClick={(e) =>
                              stepOdds(layOdds, e.shiftKey ? -0.01 : -0.05, setLayOdds)
                            }
                            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-slate-950/80 text-rose-300 transition hover:bg-rose-500/20"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <NumericInput
                            id="standalone-lay-odds"
                            data-testid="standalone-lay-input"
                            min={1.01}
                            value={layOdds}
                            onChange={setLayOdds}
                            placeholder="2.04"
                            className="w-full rounded-lg border border-rose-500/35 bg-slate-950/90 px-2.5 py-1.5 text-center font-mono text-base font-extrabold tabular-nums text-rose-100 focus:border-rose-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Aumenta quota banca"
                            data-tooltip="Clic: +0,05 · Shift+Clic: +0,01"
                            onClick={(e) =>
                              stepOdds(layOdds, e.shiftKey ? 0.01 : 0.05, setLayOdds)
                            }
                            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-slate-950/80 text-rose-300 transition hover:bg-rose-500/20"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Exchange Commission */}
                  <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="standalone-comm"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Commissione Exchange (%)
                        </label>
                        {activeCommPreset && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                            {activeCommPreset.hint}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {COMMISSION_PRESETS.map((p) => {
                          const isActive = Math.abs(commissionPct - p.value) < 0.05;
                          return (
                            <button
                              key={p.label}
                              type="button"
                              aria-pressed={isActive}
                              data-tooltip={p.hint}
                              onClick={() => setCommissionPct(p.value)}
                              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums transition ${
                                isActive
                                  ? 'border-amber-400/45 bg-amber-400/20 text-amber-200'
                                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <NumericInput
                        id="standalone-comm"
                        data-testid="standalone-comm-input"
                        min={0}
                        max={20}
                        value={commissionPct}
                        onChange={setCommissionPct}
                        placeholder="4.5"
                        className="w-24 rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-amber-300 focus:border-brand-400 focus:outline-none"
                      />
                      <span className="text-[11px] text-slate-400">
                        Applicata solo in caso di vincita sull&apos;Exchange
                      </span>
                    </div>
                  </div>

                  {/* Extra Rimborso RF Parameters */}
                  <AnimatePresence initial={false}>
                    {mode === 'rf' && (
                      <motion.div
                        key="standalone-pb-rf"
                        data-testid="standalone-rf-panel"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <RefundParamsSection
                          idPrefix="standalone"
                          stake={stake}
                          matchStakeLabel="= Puntata"
                          title="Parametri Rimborso / Cashback (RF)"
                          refundAmount={refundAmount}
                          refundRetention={refundRetention}
                          effectiveRefundValue={effectiveRefundValue}
                          onChangeRefundAmount={setRefundAmount}
                          onChangeRefundRetention={setRefundRetention}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Extra Rollover Parameters */}
                  <AnimatePresence initial={false}>
                    {mode === 'rollover' && (
                      <motion.div
                        key="standalone-pb-rollover"
                        data-testid="standalone-rollover-panel"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <RolloverParamsPanel
                          stake={stake}
                          realBalance={realBalance}
                          bonusBalance={bonusBalance}
                          rolloverRemaining={rolloverRemaining}
                          estimatedRating={effectivePbRating}
                          autoEstimatedRating={autoEstimatedRating}
                          autoRatingInfo={pbAutoRatingInfo}
                          walletRule={rolloverWalletRule}
                          rolloverDetails={calc.rollover}
                          onChangeStake={setStake}
                          onChangeRealBalance={setRealBalance}
                          onChangeBonusBalance={setBonusBalance}
                          onChangeRolloverRemaining={setRolloverRemaining}
                          onChangeEstimatedRating={setManualEstimatedRating}
                          onToggleAutoRating={setAutoEstimatedRating}
                          onChangeWalletRule={setRolloverWalletRule}
                          testIdPrefix="pb-rollover"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                {/* Balance Strategy Card (1-click presets + expandable fine slider) */}
                <BalanceBiasCard
                  balanceBias={balanceBias}
                  onChange={setBalanceBias}
                  subtitle="Sposta il profitto verso Bookmaker o Exchange regolando la bancata."
                  underlayHint="Underlay (Banca meno)"
                  overlayHint="Overlay (Banca di più)"
                  testIdPrefix="pb-balance"
                />
              </div>

              {/* RIGHT COLUMN: Hero Action, Cashflow Equilibrium & Strategy Comparison */}
              <div className="min-w-0 space-y-2.5">
                {/* Hero Result Banner */}
                <section
                  aria-label="Importo consigliato da bancare"
                  className="relative overflow-hidden rounded-2xl border border-brand-400/40 bg-gradient-to-br from-brand-500/15 via-[var(--bg-modal-solid)] to-accent-500/15 p-3.5 shadow-glow"
                >
                  <div className="aurora-bar absolute inset-x-0 top-0 h-[2px]" />

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-brand-300">
                          Importo da Bancare sull&apos;Exchange
                        </span>
                        {calc.rating >= 100 && mode === 'normal' && (
                          <span className="surebet-badge rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold text-brand-100">
                            SUREBET
                          </span>
                        )}
                        {calc.rating >= 70 && mode === 'snr' && (
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                            ALTA CONVERSIONE
                          </span>
                        )}
                        {mode === 'rollover' && calc.rollover?.completesRolloverOnThisBet && (
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                            SBLOCCO DIRETTO
                          </span>
                        )}
                        {mode === 'rollover' &&
                          !calc.rollover?.completesRolloverOnThisBet &&
                          calc.expectedProfit > 0 && (
                            <span className="rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                              EV POSITIVO
                            </span>
                          )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                        <AnimatedNumber
                          value={calc.layStake}
                          durationMs={200}
                          flashOnChange
                          formatter={(v) => formatEuro(v)}
                          className="calc-view-hero-amount font-mono font-extrabold tabular-nums text-white"
                        />
                        <span className="rounded-md border border-rose-400/30 bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-rose-200">
                          @ {formatOdds(layOdds)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyLay}
                      className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        copiedLay
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-brand-400/45 bg-brand-400/20 text-brand-100 hover:bg-brand-400/30'
                      }`}
                    >
                      {copiedLay ? (
                        <Check
                          className="h-4 w-4 animate-pop-check text-emerald-300"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      {copiedLay ? 'Copiato!' : 'Copia Bancata'}
                    </button>
                  </div>

                  {/* Guided 2-Step Execution Flow */}
                  <div className="calc-view-step-flow mt-2.5 rounded-xl border border-slate-800/85 bg-slate-950/65 p-2 text-[11px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-500/20 font-mono text-[10px] font-extrabold text-blue-200">
                        1
                      </span>
                      <span className="truncate text-slate-300">
                        Punta{' '}
                        <strong className="font-mono tabular-nums text-white">
                          {formatEuro(stake)}
                        </strong>{' '}
                        <span className="font-mono tabular-nums text-blue-300">
                          @{formatOdds(backOdds)}
                        </span>{' '}
                        Bookmaker
                      </span>
                    </div>

                    <ArrowRight
                      aria-hidden="true"
                      className="calc-view-step-arrow h-3.5 w-3.5 shrink-0 text-slate-500"
                    />

                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/20 font-mono text-[10px] font-extrabold text-rose-200">
                        2
                      </span>
                      <span className="truncate text-slate-300">
                        Banca{' '}
                        <strong className="font-mono tabular-nums text-white">
                          {formatEuro(calc.layStake)}
                        </strong>{' '}
                        <span className="font-mono tabular-nums text-rose-300">
                          @{formatOdds(layOdds)}
                        </span>{' '}
                        Exchange
                      </span>
                    </div>
                  </div>

                  {/* 4 Crisp KPI Mini-Cards */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <KpiTile label="Responsabilità">
                      <AnimatedNumber
                        value={calc.liability}
                        durationMs={200}
                        formatter={(v) => formatEuro(v)}
                        className="block font-mono text-sm font-extrabold text-rose-300"
                      />
                    </KpiTile>

                    <KpiTile label={mode === 'rollover' ? 'Profitto Stimato' : 'Profitto Medio'}>
                      <AnimatedNumber
                        value={calc.expectedProfit}
                        durationMs={200}
                        formatter={(v) => formatEuro(v, true)}
                        className={`block font-mono text-sm font-extrabold ${
                          calc.expectedProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      />
                    </KpiTile>

                    <KpiTile
                      label={
                        mode === 'rollover'
                          ? bonusBalance > 0
                            ? 'Estrazione Bonus'
                            : 'Rating Rollover'
                          : 'Rating Netto'
                      }
                    >
                      <AnimatedNumber
                        value={calc.rating}
                        durationMs={200}
                        formatter={(v) => formatPct(v)}
                        className={`block font-mono text-sm font-extrabold ${ratingTone(
                          calc.rating,
                          mode
                        )}`}
                      />
                    </KpiTile>

                    <KpiTile label={mode === 'rollover' ? 'Rating Singola' : 'Rating Lordo'}>
                      <span className="block font-mono text-sm font-bold text-slate-200">
                        {formatPct(
                          mode === 'rollover'
                            ? calc.rollover?.matchRating ?? calc.rawRating
                            : calc.rawRating
                        )}
                      </span>
                    </KpiTile>
                  </div>
                </section>

                {/* Outcome Equilibrium & Cashflow Breakdown */}
                <section
                  aria-labelledby="pb-outcomes-heading"
                  className="glass-panel space-y-2.5 rounded-2xl p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="pb-outcomes-heading"
                      className="flex items-center gap-1.5 text-xs font-bold text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
                      Simulazione Esito Finale &amp; Flusso di Cassa
                    </h2>
                    <span className="rounded-md border border-slate-800 bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-300">
                      Comm. {commissionPct}%
                    </span>
                  </div>

                  {/* Unified Payoff Equilibrium Visual */}
                  <PayoffEquilibriumBar
                    leftLabel="Bookmaker"
                    leftProfit={calc.bookieWinProfit}
                    rightLabel="Exchange"
                    rightProfit={calc.exchangeWinProfit}
                  />

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {/* Bookmaker Wins Card */}
                    <div className="rounded-xl border border-blue-500/25 border-t-2 border-t-blue-400/65 bg-slate-950/75 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-blue-300">Se vince Bookmaker</span>
                        <AnimatedNumber
                          value={calc.bookieWinProfit}
                          durationMs={200}
                          formatter={(v) => formatEuro(v, true)}
                          className={`font-mono text-sm font-extrabold tabular-nums ${
                            calc.bookieWinProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        />
                      </div>
                      <div className="mt-2 space-y-1 text-[11px]">
                        <div className="flex justify-between gap-2 text-slate-400">
                          <span>{mode === 'sr' ? 'Ritorno Bonus SR' : 'Vincita Bookmaker'}</span>
                          <span className="font-mono tabular-nums text-emerald-300">
                            +{formatEuro(bookieReturnPart)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 text-slate-400">
                          <span>Responsabilità Exchange</span>
                          <span className="font-mono tabular-nums text-rose-300">
                            -{formatEuro(calc.liability)}
                          </span>
                        </div>
                        {mode === 'rollover' && calc.rollover && (
                          <>
                            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                              <span className="truncate">
                                Rollover ({formatEuro(calc.rollover.rolloverAfter)} @{' '}
                                {calc.rollover.estimatedRating}%)
                              </span>
                              <span className="shrink-0 font-mono tabular-nums text-amber-300">
                                {calc.rollover.futureRolloverCostIfWin > 0.005
                                  ? `-${formatEuro(calc.rollover.futureRolloverCostIfWin)}`
                                  : '€0,00 (Chiuso)'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                              <span>Saldo Bookmaker</span>
                              <span className="font-mono tabular-nums text-slate-200">
                                {formatEuro(calc.rollover.bookieBalanceIfWin)}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Exchange Wins Card */}
                    <div className="rounded-xl border border-amber-500/25 border-t-2 border-t-amber-400/65 bg-slate-950/75 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-300">Se vince Exchange</span>
                        <AnimatedNumber
                          value={calc.exchangeWinProfit}
                          durationMs={200}
                          formatter={(v) => formatEuro(v, true)}
                          className={`font-mono text-sm font-extrabold tabular-nums ${
                            calc.exchangeWinProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        />
                      </div>
                      <div className="mt-2 space-y-1 text-[11px]">
                        <div className="flex justify-between gap-2 text-slate-400">
                          <span>Bancata netta (-{commissionPct}%)</span>
                          <span className="font-mono tabular-nums text-emerald-300">
                            +{formatEuro(exchangeNetWinPart)}
                          </span>
                        </div>
                        {(mode === 'normal' || mode === 'rf') && (
                          <div className="flex justify-between gap-2 text-slate-400">
                            <span>Puntata Bookmaker</span>
                            <span className="font-mono tabular-nums text-rose-300">
                              -{formatEuro(stake)}
                            </span>
                          </div>
                        )}
                        {mode === 'rollover' && calc.rollover && (
                          <>
                            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                              <span>Puntata Bookmaker</span>
                              <span className="font-mono tabular-nums text-rose-300">
                                -{formatEuro(stake)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                              <span>Rollover residuo</span>
                              <span className="font-mono tabular-nums text-emerald-300">
                                {calc.rollover.clearsRolloverOnLose
                                  ? '€0,00 (Sbloccato!)'
                                  : `-${formatEuro(calc.rollover.futureRolloverCostIfLose)}`}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                              <span>Saldo Bookmaker</span>
                              <span className="font-mono tabular-nums text-slate-200">
                                {formatEuro(calc.rollover.bookieBalanceIfLose)}
                              </span>
                            </div>
                          </>
                        )}
                        {mode === 'rf' && (
                          <div className="flex justify-between gap-2 text-slate-400">
                            <span>Rimborso stimato ({refundRetention}%)</span>
                            <span className="font-mono tabular-nums text-accent-300">
                              +{formatEuro(effectiveRefundValue)}
                            </span>
                          </div>
                        )}
                        {(mode === 'snr' || mode === 'sr') && (
                          <div className="flex justify-between gap-2 text-slate-400">
                            <span>Costo puntata bonus</span>
                            <span className="font-mono tabular-nums text-slate-400">€0,00</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Strategy Comparison Table (Punta-Banca) */}
                <StrategyComparisonAccordion
                  open={showStrategies}
                  activeStrategyLabel={activeStrategyLabel}
                  onToggle={() => setShowStrategies((prev) => !prev)}
                >
                  <PbStrategyComparisonCard
                    rows={strategyRows}
                    balanceBias={balanceBias}
                    onSelectBias={setBalanceBias}
                  />
                </StrategyComparisonAccordion>
              </div>
            </div>
          ) : (
            /* ==================== PUNTA - PUNTA MODE ==================== */
            <div key="punta-punta" className="view-enter calc-view-grid">
              {/* LEFT COLUMN: Outcomes, Stake, Bookmaker Odds & Strategy */}
              <div className="min-w-0 space-y-2.5">
                <section
                  aria-labelledby="pp-params-heading"
                  className="glass-panel space-y-2.5 rounded-2xl p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="pp-params-heading"
                      className="text-[11px] font-bold uppercase tracking-wider text-slate-400"
                    >
                      Parametri Punta-Punta
                    </h2>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        ppCalc.impliedProbSum > 0 && ppCalc.impliedProbSum < 1
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700/80 bg-slate-900/80 text-slate-300'
                      }`}
                    >
                      Lavagna {formatPct(ppCalc.impliedProbSum * 100)}
                    </span>
                  </div>

                  {/* Top Bar: Outcomes Count + Anchor Mode */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Numero Esiti (Coperture)
                      </div>
                      <SlidingPillTrack
                        activeKey={String(ppOutcomesCount)}
                        measureDep={`${calcType}-${ppOutcomesCount}`}
                        pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400 shadow-glow"
                        className="mt-1 flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-0.5"
                      >
                        {([2, 3, 4] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            data-pill-key={String(cnt)}
                            data-testid={`pp-outcomes-${cnt}`}
                            onClick={() => setPpOutcomesCount(cnt)}
                            className={`relative z-10 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                              ppOutcomesCount === cnt
                                ? 'text-slate-950'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {cnt} Esiti
                          </button>
                        ))}
                      </SlidingPillTrack>
                    </div>

                    <AnimatePresence initial={false}>
                      {mode === 'normal' && (
                        <motion.div
                          key="pp-anchor-wrap"
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        >
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Ancora Puntata
                          </div>
                          <SlidingPillTrack
                            activeKey={ppAnchorMode}
                            measureDep={`${calcType}-${mode}-${ppAnchorMode}`}
                            pillClassName="rounded-lg border border-brand-400/50 bg-brand-400/20"
                            className="mt-1 flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-0.5"
                          >
                            <button
                              type="button"
                              data-pill-key="leg0"
                              data-testid="pp-anchor-leg0"
                              onClick={() => setPpAnchorMode('leg0')}
                              className={`relative z-10 rounded-lg border border-transparent px-2.5 py-1 text-[11px] font-bold transition ${
                                ppAnchorMode === 'leg0'
                                  ? 'text-brand-200'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Fissa Punta 1
                            </button>
                            <button
                              type="button"
                              data-pill-key="total"
                              data-testid="pp-anchor-total"
                              onClick={() => setPpAnchorMode('total')}
                              className={`relative z-10 rounded-lg border border-transparent px-2.5 py-1 text-[11px] font-bold transition ${
                                ppAnchorMode === 'total'
                                  ? 'text-brand-200'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Budget Totale
                            </button>
                          </SlidingPillTrack>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <StakeInputSection
                    inputId="pp-stake"
                    label={
                      mode === 'normal' && ppAnchorMode === 'total'
                        ? 'Budget Totale (€)'
                        : mode === 'snr'
                        ? 'Valore Freebet SNR — Punta 1 (€)'
                        : mode === 'sr'
                        ? 'Valore Bonus SR — Punta 1 (€)'
                        : mode === 'rollover'
                        ? 'Puntata Rollover — Punta 1 (€)'
                        : 'Puntata 1 — Bookmaker Promo (€)'
                    }
                    stake={stake}
                    onChangeStake={setStake}
                    onQuickStake={handleQuickStake}
                  />

                  {/* Odds Inputs Grid (2..4 Outcomes) */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <AnimatePresence initial={false}>
                      {activePpOdds.map((oddsVal, idx) => {
                        const palette =
                          idx === 0
                            ? {
                                title:
                                  mode === 'normal' && ppAnchorMode === 'total'
                                    ? 'Quota Punta 1'
                                    : 'Quota Punta 1 (Principale)',
                                box: 'border-blue-500/35 bg-blue-950/20',
                                label: 'text-blue-300',
                                tag: 'text-blue-300/80',
                                btn: 'border-blue-500/30 text-blue-300 hover:bg-blue-500/20',
                                input: 'border-blue-500/35 text-blue-100 focus:border-blue-400',
                              }
                            : idx === 1
                            ? {
                                title: 'Quota Punta 2 (Copertura)',
                                box: 'border-emerald-500/35 bg-emerald-950/20',
                                label: 'text-emerald-300',
                                tag: 'text-emerald-300/80',
                                btn: 'border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20',
                                input:
                                  'border-emerald-500/35 text-emerald-100 focus:border-emerald-400',
                              }
                            : idx === 2
                            ? {
                                title: 'Quota Punta 3 (Copertura)',
                                box: 'border-amber-500/35 bg-amber-950/20',
                                label: 'text-amber-300',
                                tag: 'text-amber-300/80',
                                btn: 'border-amber-500/30 text-amber-300 hover:bg-amber-500/20',
                                input: 'border-amber-500/35 text-amber-100 focus:border-amber-400',
                              }
                            : {
                                title: 'Quota Punta 4 (Copertura)',
                                box: 'border-rose-500/35 bg-rose-950/20',
                                label: 'text-rose-300',
                                tag: 'text-rose-300/80',
                                btn: 'border-rose-500/30 text-rose-300 hover:bg-rose-500/20',
                                input: 'border-rose-500/35 text-rose-100 focus:border-rose-400',
                              };

                        return (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -6, scale: 0.98 }}
                            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                            className={`rounded-xl border p-2.5 ${palette.box}`}
                          >
                            <label
                              htmlFor={`pp-odds-input-${idx}`}
                              className={`flex items-center justify-between text-[11px] font-semibold ${palette.label}`}
                            >
                              <span className="truncate">{palette.title}</span>
                              <span className={`font-mono text-[10px] ${palette.tag}`}>
                                P{idx + 1}
                              </span>
                            </label>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Diminuisci quota punta ${idx + 1}`}
                                data-tooltip="Clic: -0,05 · Shift+Clic: -0,01"
                                onClick={(e) =>
                                  stepOdds(oddsVal, e.shiftKey ? -0.01 : -0.05, (next) =>
                                    updatePpOdds(idx, next)
                                  )
                                }
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-slate-950/80 transition ${palette.btn}`}
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <NumericInput
                                id={`pp-odds-input-${idx}`}
                                data-testid={`pp-odds-${idx}`}
                                min={1.01}
                                value={oddsVal}
                                onChange={(val) => updatePpOdds(idx, val)}
                                placeholder="2.00"
                                className={`w-full rounded-lg border bg-slate-950/90 px-2 py-1 text-center font-mono text-sm font-extrabold tabular-nums focus:outline-none ${palette.input}`}
                              />
                              <button
                                type="button"
                                aria-label={`Aumenta quota punta ${idx + 1}`}
                                data-tooltip="Clic: +0,05 · Shift+Clic: +0,01"
                                onClick={(e) =>
                                  stepOdds(oddsVal, e.shiftKey ? 0.01 : 0.05, (next) =>
                                    updatePpOdds(idx, next)
                                  )
                                }
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-slate-950/80 transition ${palette.btn}`}
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>

                  {/* Extra Rimborso RF Parameters */}
                  <AnimatePresence initial={false}>
                    {mode === 'rf' && (
                      <motion.div
                        key="standalone-pp-rf"
                        data-testid="standalone-rf-panel"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <RefundParamsSection
                          idPrefix="pp"
                          stake={stake}
                          matchStakeLabel="= Punta 1"
                          title="Rimborso se Punta 1 è Perdente (RF)"
                          refundAmount={refundAmount}
                          refundRetention={refundRetention}
                          effectiveRefundValue={effectiveRefundValue}
                          onChangeRefundAmount={setRefundAmount}
                          onChangeRefundRetention={setRefundRetention}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Extra Rollover Parameters (Punta-Punta) */}
                  <AnimatePresence initial={false}>
                    {mode === 'rollover' && (
                      <motion.div
                        key="standalone-pp-rollover"
                        data-testid="standalone-pp-rollover-panel"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <RolloverParamsPanel
                          stake={stake}
                          realBalance={realBalance}
                          bonusBalance={bonusBalance}
                          rolloverRemaining={rolloverRemaining}
                          estimatedRating={effectivePpRating}
                          autoEstimatedRating={autoEstimatedRating}
                          autoRatingInfo={ppAutoRatingInfo}
                          walletRule={rolloverWalletRule}
                          rolloverDetails={ppCalc.rollover}
                          onChangeStake={setStake}
                          onChangeRealBalance={setRealBalance}
                          onChangeBonusBalance={setBonusBalance}
                          onChangeRolloverRemaining={setRolloverRemaining}
                          onChangeEstimatedRating={setManualEstimatedRating}
                          onToggleAutoRating={setAutoEstimatedRating}
                          onChangeWalletRule={setRolloverWalletRule}
                          testIdPrefix="pp-rollover"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                {/* Balance Strategy Card */}
                <BalanceBiasCard
                  balanceBias={balanceBias}
                  onChange={setBalanceBias}
                  subtitle="Sposta il profitto verso Punta 1 o Coperture modificando gli importi."
                  underlayHint="Underlay (Copri meno)"
                  overlayHint="Overlay (Copri di più)"
                  testIdPrefix="pp-balance"
                />
              </div>

              {/* RIGHT COLUMN: Hero Hedge Stakes, Outcome Simulation & Strategy Comparison */}
              <div className="min-w-0 space-y-2.5">
                {/* Hero Stakes Banner */}
                <section
                  aria-label="Importi consigliati da puntare"
                  className="relative overflow-hidden rounded-2xl border border-brand-400/40 bg-gradient-to-br from-brand-500/15 via-[var(--bg-modal-solid)] to-accent-500/15 p-3.5 shadow-glow"
                >
                  <div className="aurora-bar absolute inset-x-0 top-0 h-[2px]" />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand-300">
                        Importi da Puntare (Copertura Punta-Punta)
                      </span>
                      {ppCalc.rating >= 100 && mode === 'normal' && (
                        <span className="surebet-badge rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-300">
                          SUREBET
                        </span>
                      )}
                      {ppCalc.rating >= 70 && mode === 'snr' && (
                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                          ALTA CONVERSIONE
                        </span>
                      )}
                      {mode === 'rollover' && ppCalc.rollover?.completesRolloverOnThisBet && (
                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                          SBLOCCO DIRETTO
                        </span>
                      )}
                      {mode === 'rollover' &&
                        !ppCalc.rollover?.completesRolloverOnThisBet &&
                        ppCalc.guaranteedProfit > 0 && (
                          <span className="rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                            EV POSITIVO
                          </span>
                        )}
                    </div>
                  </div>

                  {/* Individual Legs List */}
                  <div className="mt-2.5 space-y-2">
                    {activePpOdds.map((o, idx) => {
                      const legStake = ppCalc.stakes[idx] ?? 0;
                      const isPromoLeg = idx === 0 && (mode === 'snr' || mode === 'sr');
                      return (
                        <div
                          key={idx}
                          data-testid={`pp-result-leg-${idx}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                                idx === 0
                                  ? 'border-blue-400/40 bg-blue-500/20 text-blue-200'
                                  : idx === 1
                                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                                  : idx === 2
                                  ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                                  : 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                              }`}
                            >
                              Punta {idx + 1}
                            </span>
                            <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
                              @ {formatOdds(o)}
                            </span>
                            <span className="hidden text-[10px] text-slate-500 sm:inline">
                              {idx === 0 ? 'Principale' : 'Copertura'}
                            </span>
                            {isPromoLeg && (
                              <span className="rounded border border-accent-400/40 bg-accent-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-accent-200">
                                {mode === 'snr' ? 'FREEBET' : 'BONUS SR'}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-2.5">
                            <AnimatedNumber
                              value={legStake}
                              durationMs={200}
                              formatter={(v) => formatEuro(v)}
                              className="font-mono text-lg font-extrabold tabular-nums text-white"
                            />
                            <button
                              type="button"
                              aria-label={`Copia importo Punta ${idx + 1}`}
                              onClick={() => void handleCopyLegStake(idx, legStake)}
                              className="flex items-center gap-1 rounded-lg border border-brand-400/35 bg-brand-400/15 px-2.5 py-1 text-[11px] font-bold text-brand-100 transition hover:bg-brand-400/25"
                            >
                              {copiedLegIdx === idx ? (
                                <Check
                                  className="h-3 w-3 animate-pop-check text-emerald-300"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              )}
                              {copiedLegIdx === idx ? 'Copiato' : 'Copia'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 4 Crisp KPI Mini-Cards */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <KpiTile label="Esborso Reale">
                      <AnimatedNumber
                        value={ppCalc.totalCashOutlay}
                        durationMs={200}
                        formatter={(v) => formatEuro(v)}
                        className="block font-mono text-sm font-extrabold text-white"
                      />
                    </KpiTile>

                    <KpiTile label={mode === 'rollover' ? 'Profitto Stimato' : 'Profitto Medio'}>
                      <AnimatedNumber
                        value={ppCalc.guaranteedProfit}
                        durationMs={200}
                        formatter={(v) => formatEuro(v, true)}
                        className={`block font-mono text-sm font-extrabold ${
                          ppCalc.guaranteedProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      />
                    </KpiTile>

                    <KpiTile
                      label={
                        mode === 'rollover'
                          ? bonusBalance > 0
                            ? 'Estrazione Bonus'
                            : 'Rating Rollover'
                          : 'Rating Netto'
                      }
                    >
                      <AnimatedNumber
                        value={ppCalc.rating}
                        durationMs={200}
                        formatter={(v) => formatPct(v)}
                        className={`block font-mono text-sm font-extrabold ${ratingTone(
                          ppCalc.rating,
                          mode
                        )}`}
                      />
                    </KpiTile>

                    <KpiTile label="Lavagna">
                      <span
                        className={`block font-mono text-sm font-bold ${
                          ppCalc.impliedProbSum > 0 && ppCalc.impliedProbSum < 1
                            ? 'text-emerald-400'
                            : 'text-slate-200'
                        }`}
                      >
                        {formatPct(ppCalc.impliedProbSum * 100)}
                      </span>
                    </KpiTile>
                  </div>
                </section>

                {/* Per-Outcome Profit Breakdown */}
                <section
                  aria-labelledby="pp-outcomes-heading"
                  className="glass-panel space-y-2.5 rounded-2xl p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="pp-outcomes-heading"
                      className="flex items-center gap-1.5 text-xs font-bold text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
                      Simulazione Esito Finale per Bookmaker
                    </h2>
                    <span className="rounded-md border border-slate-800 bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                      {ppOutcomesCount} Esiti
                    </span>
                  </div>

                  {ppOutcomesCount === 2 ? (
                    <PayoffEquilibriumBar
                      leftLabel="Punta 1"
                      leftProfit={ppCalc.profits[0] ?? 0}
                      rightLabel="Punta 2"
                      rightProfit={ppCalc.profits[1] ?? 0}
                    />
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-[11px]">
                      <span className="text-slate-400">
                        Range esiti:{' '}
                        <strong className="font-mono tabular-nums text-slate-200">
                          {formatEuro(ppProfitSpread.min, true)}
                        </strong>{' '}
                        /{' '}
                        <strong className="font-mono tabular-nums text-slate-200">
                          {formatEuro(ppProfitSpread.max, true)}
                        </strong>
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                          ppProfitSpread.diff <= 0.15
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-brand-500/15 text-brand-200'
                        }`}
                      >
                        {ppProfitSpread.diff <= 0.15
                          ? 'Perfetto Equilibrio'
                          : `Scarto ${formatEuro(ppProfitSpread.diff)}`}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {activePpOdds.map((_, idx) => {
                      const netProfit = ppCalc.profits[idx] ?? 0;
                      const grossReturn = ppCalc.returns[idx] ?? 0;
                      const isRfBonusLeg = mode === 'rf' && idx > 0;
                      const topAccent =
                        idx === 0
                          ? 'border-t-blue-400/65'
                          : idx === 1
                          ? 'border-t-emerald-400/65'
                          : idx === 2
                          ? 'border-t-amber-400/65'
                          : 'border-t-rose-400/65';
                      return (
                        <div
                          key={idx}
                          data-testid={`pp-outcome-card-${idx}`}
                          className={`rounded-xl border border-slate-800/90 border-t-2 ${topAccent} bg-slate-950/75 p-3`}
                        >
                          <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                            <span className="text-xs font-bold text-slate-200">
                              Se vince Punta {idx + 1}
                            </span>
                            <AnimatedNumber
                              value={netProfit}
                              durationMs={200}
                              formatter={(v) => formatEuro(v, true)}
                              className={`font-mono text-sm font-extrabold tabular-nums ${
                                netProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            />
                          </div>

                          <div className="mt-2 space-y-0.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                              <span>Ritorno Bookmaker</span>
                              <span className="font-mono tabular-nums text-emerald-300">
                                +{formatEuro(grossReturn)}
                              </span>
                            </div>
                            {isRfBonusLeg && (
                              <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                                <span>Rimborso ({refundRetention}%)</span>
                                <span className="font-mono tabular-nums text-accent-300">
                                  +{formatEuro(ppCalc.effectiveRefund)}
                                </span>
                              </div>
                            )}
                            {mode === 'rollover' && ppCalc.rollover ? (
                              <>
                                <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                                  <span>Coperture esterne</span>
                                  <span className="font-mono tabular-nums text-rose-300">
                                    -{formatEuro(ppCalc.hedgeTotal)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                                  <span>Rollover residuo</span>
                                  <span className="font-mono tabular-nums text-amber-300">
                                    {idx === 0
                                      ? ppCalc.rollover.futureRolloverCostIfWin > 0.005
                                        ? `-${formatEuro(ppCalc.rollover.futureRolloverCostIfWin)}`
                                        : '€0,00 (Chiuso)'
                                      : ppCalc.rollover.clearsRolloverOnLose
                                      ? '€0,00 (Sbloccato!)'
                                      : `-${formatEuro(ppCalc.rollover.futureRolloverCostIfLose)}`}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-400">
                                <span>Spesa Reale Totale</span>
                                <span className="font-mono tabular-nums text-rose-300">
                                  -{formatEuro(ppCalc.totalCashOutlay)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Strategy Comparison Table (Punta-Punta) */}
                <StrategyComparisonAccordion
                  open={showStrategies}
                  activeStrategyLabel={activeStrategyLabel}
                  onToggle={() => setShowStrategies((prev) => !prev)}
                >
                  <PpStrategyComparisonCard
                    rows={ppStrategyRows}
                    balanceBias={balanceBias}
                    onSelectBias={setBalanceBias}
                  />
                </StrategyComparisonAccordion>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div data-testid="standalone-sticky-actions" className="shrink-0 pt-2 pr-1">
          <div className="glass-panel grid grid-cols-1 gap-2 rounded-2xl border-brand-400/25 p-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="standalone-save-tracker"
              onClick={handleOpenSaveDialog}
              disabled={!canSave}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                savedFeedback
                  ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                  : 'bg-gradient-to-r from-brand-300 to-accent-400 text-slate-950 shadow-glow hover:brightness-110'
              }`}
            >
              {savedFeedback ? (
                <Check className="h-4 w-4 animate-pop-check" aria-hidden="true" />
              ) : (
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              )}
              {savedFeedback ? 'Salvato nel Tracker!' : 'Salva nel Tracker Profitti'}
            </button>

            <button
              type="button"
              data-testid="standalone-copy-summary"
              onClick={handleCopySummary}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700/90 bg-slate-900/90 px-4 py-2 text-xs font-bold text-slate-200 transition hover:border-brand-400/45 hover:text-white"
            >
              {copiedSummary ? (
                <ClipboardCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 text-brand-300" aria-hidden="true" />
              )}
              {copiedSummary ? 'Riepilogo Copiato!' : 'Copia Riepilogo Completo'}
            </button>
          </div>
        </div>

        {/* Profit Tracker Details Modal (shown ONLY after clicking "Salva nel Tracker Profitti") */}
        <TrackerSaveDialog
          open={saveDialogOpen}
          calcType={calcType}
          mode={mode}
          modeLabel={activeModeMeta.label}
          summaryLine={dialogSummaryLine}
          expectedProfit={
            calcType === 'punta-punta' ? ppCalc.guaranteedProfit : calc.expectedProfit
          }
          rating={calcType === 'punta-punta' ? ppCalc.rating : calc.rating}
          trackerStatus={trackerStatus}
          trackerBookmaker={trackerBookmaker}
          trackerDate={trackerDate}
          customLabel={customLabel}
          defaultAutoLabel={defaultAutoLabel}
          bookmakerSuggestions={bookmakerSuggestions}
          onChangeStatus={setTrackerStatus}
          onChangeBookmaker={setTrackerBookmaker}
          onChangeDate={setTrackerDate}
          onChangeLabel={setCustomLabel}
          onConfirm={handleConfirmSave}
          onClose={handleCloseSaveDialog}
        />
      </div>
    );
  }
);
