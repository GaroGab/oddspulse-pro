import React, { useCallback, useId, useRef } from 'react';
import type { BetMode } from '../../shared/types';
import { formatEuro } from '../utils/format';

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  interactive?: boolean;
}

/**
 * Glassmorphic surface with zero-rerender CSS custom property cursor spotlight
 * and tactile hover elevation.
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  interactive = false,
  onMouseMove,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--spot-x', `${Math.round(e.clientX - rect.left)}px`);
        el.style.setProperty('--spot-y', `${Math.round(e.clientY - rect.top)}px`);
      }
      onMouseMove?.(e);
    },
    [onMouseMove]
  );

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`glass-card spotlight-card ${interactive ? 'cursor-pointer active:scale-[0.99]' : ''} ${className}`}
      {...rest}
    >
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

interface RadialRatingGaugeProps {
  value: number;
  mode?: BetMode;
  size?: number;
  strokeWidth?: number;
  label?: string;
  className?: string;
}

/**
 * Animated SVG circular gauge for Rating % / Bonus Extraction %.
 * Pure SVG stroke-dashoffset transition — crisp at any DPI and deadlock-free.
 */
export const RadialRatingGauge: React.FC<RadialRatingGaugeProps> = ({
  value,
  mode = 'normal',
  size = 62,
  strokeWidth = 5.5,
  label,
  className = '',
}) => {
  const gradId = useId();
  const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0;

  // Scale full ring according to bet mode (SNR/Rollover target ~85%, Normal/SR/RF target ~102%)
  const scaleMax = mode === 'snr' || mode === 'rollover' ? 90 : 104;
  const minFloor = mode === 'snr' || mode === 'rollover' ? 20 : 65;
  const normalized =
    safeVal <= 0
      ? 0
      : Math.max(0.06, Math.min(1, (safeVal - minFloor) / Math.max(1, scaleMax - minFloor)));

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - normalized);

  const isTop =
    mode === 'snr' || mode === 'rollover' ? safeVal >= 75 : safeVal >= 100;
  const isGood =
    mode === 'snr' || mode === 'rollover' ? safeVal >= 60 : safeVal >= 95;

  const stopColors = isTop
    ? ['#fcd34d', '#34d399']
    : isGood
    ? ['#34d399', '#38bdf8']
    : ['#fbbf24', '#fb7185'];

  const valueTextClass =
    size < 48
      ? safeVal >= 100
        ? 'text-[8.5px] tracking-tighter'
        : 'text-[9.5px] tracking-tight'
      : size < 58
      ? safeVal >= 100
        ? 'text-[9.5px] tracking-tighter'
        : 'text-[10.5px] tracking-tight'
      : safeVal >= 100
      ? 'text-[10.5px] tracking-tight'
      : 'text-[11.5px]';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      aria-hidden="true"
    >
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={stopColors[0]} />
            <stop offset="100%" stopColor={stopColors[1]} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          style={{
            transition: 'stroke-dashoffset 460ms cubic-bezier(0.22, 1, 0.36, 1)',
            filter: isTop ? 'drop-shadow(0 0 6px rgba(52, 211, 153, 0.55))' : undefined,
          }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-1 text-center">
        <span
          className={`font-mono ${valueTextClass} font-extrabold leading-none tabular-nums ${
            isTop ? 'text-brand-200' : isGood ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          {safeVal > 0 ? `${safeVal.toFixed(1)}%` : '--'}
        </span>
        {label && size >= 54 && (
          <span className="mt-0.5 text-[7px] font-bold uppercase tracking-wider text-slate-400">
            {label}
          </span>
        )}
      </div>
    </div>
  );
};

interface LiveTelemetryWaveProps {
  active?: boolean;
  tone?: 'brand' | 'emerald' | 'amber';
  className?: string;
}

/**
 * Compact 4-bar animated equalizer waveform indicating live engine activity.
 */
export const LiveTelemetryWave: React.FC<LiveTelemetryWaveProps> = ({
  active = true,
  tone = 'brand',
  className = '',
}) => {
  const barColor =
    tone === 'emerald'
      ? 'bg-emerald-400'
      : tone === 'amber'
      ? 'bg-amber-400'
      : 'bg-brand-300';

  const delays = ['0ms', '180ms', '90ms', '270ms'];
  const idleHeights = ['h-1.5', 'h-2.5', 'h-2', 'h-1.5'];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-3.5 items-end gap-[2px] ${className}`}
    >
      {delays.map((delay, i) => (
        <span
          key={i}
          style={active ? { animationDelay: delay } : undefined}
          className={`w-[2.5px] rounded-full transition-all duration-200 ${barColor} ${
            active ? 'h-3 telemetry-bar' : `${idleHeights[i]} opacity-45`
          }`}
        />
      ))}
    </span>
  );
};

interface RadarScannerIconProps {
  active?: boolean;
  size?: number;
  className?: string;
}

/**
 * Animated miniature radar sweep dial for Radar Rating & Scraper Telemetry headers.
 */
export const RadarScannerIcon: React.FC<RadarScannerIconProps> = ({
  active = true,
  size = 38,
  className = '',
}) => {
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-brand-400/45 bg-slate-950/90 shadow-glow ${className}`}
      aria-hidden="true"
    >
      {/* Concentric target rings */}
      <span className="absolute inset-1.5 rounded-full border border-brand-400/25" />
      <span className="absolute inset-3 rounded-full border border-brand-400/20" />
      {/* Crosshair */}
      <span className="absolute inset-x-1 top-1/2 h-px -translate-y-1/2 bg-brand-400/15" />
      <span className="absolute inset-y-1 left-1/2 w-px -translate-x-1/2 bg-brand-400/15" />
      {/* Rotating conic radar sweep */}
      {active && <span className="radar-conic-beam absolute inset-0.5 rounded-full" />}
      {/* Center blip */}
      <span
        className={`relative z-10 h-2 w-2 rounded-full ${
          active
            ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
            : 'bg-brand-300/70'
        }`}
      />
    </div>
  );
};

interface PayoffEquilibriumBarProps {
  leftLabel: string;
  leftProfit: number;
  rightLabel: string;
  rightProfit: number;
  className?: string;
}

/**
 * Visual tug-of-war equilibrium meter comparing outcome profits (e.g. Bookmaker vs Exchange).
 */
export const PayoffEquilibriumBar: React.FC<PayoffEquilibriumBarProps> = ({
  leftLabel,
  leftProfit,
  rightLabel,
  rightProfit,
  className = '',
}) => {
  const absL = Math.abs(leftProfit);
  const absR = Math.abs(rightProfit);
  const total = absL + absR;
  const leftShare = total < 0.001 ? 50 : Math.max(15, Math.min(85, (absL / total) * 100));
  const diff = Math.abs(leftProfit - rightProfit);
  const isBalanced = diff <= 0.15;

  return (
    <div className={`rounded-xl border border-slate-800/80 bg-slate-950/70 p-2.5 ${className}`}>
      <div className="mb-1.5 flex items-center justify-between text-[10px]">
        <span className="font-semibold text-blue-300">
          {leftLabel}:{' '}
          <strong className="font-mono text-white">{formatEuro(leftProfit, true)}</strong>
        </span>
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
            isBalanced
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-brand-500/15 text-brand-200'
          }`}
        >
          {isBalanced ? 'Perfetto Equilibrio' : `Scarto ${formatEuro(diff)}`}
        </span>
        <span className="font-semibold text-amber-300">
          {rightLabel}:{' '}
          <strong className="font-mono text-white">{formatEuro(rightProfit, true)}</strong>
        </span>
      </div>
      <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-slate-900">
        <div
          style={{ width: `${leftShare}%`, transition: 'width 280ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          className={`h-full ${
            leftProfit >= -0.005
              ? 'bg-gradient-to-r from-blue-500 to-emerald-400'
              : 'bg-gradient-to-r from-blue-600 to-rose-500'
          }`}
        />
        <div className="w-[2px] shrink-0 bg-slate-950" />
        <div
          style={{
            width: `${100 - leftShare}%`,
            transition: 'width 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={`h-full ${
            rightProfit >= -0.005
              ? 'bg-gradient-to-r from-emerald-400 to-amber-400'
              : 'bg-gradient-to-r from-rose-500 to-amber-500'
          }`}
        />
      </div>
    </div>
  );
};
