import React, { useCallback, useRef } from 'react';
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
  onClick,
  onKeyDown,
  role,
  tabIndex,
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

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented || !interactive || !onClick) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick(e as unknown as React.MouseEvent<HTMLDivElement>);
      }
    },
    [interactive, onClick, onKeyDown]
  );

  return (
    <div
      ref={ref}
      role={interactive ? role ?? 'button' : role}
      tabIndex={interactive ? tabIndex ?? 0 : tabIndex}
      onMouseMove={handleMouseMove}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={`glass-card spotlight-card ${interactive ? 'cursor-pointer active:scale-[0.99]' : ''} ${className}`}
      {...rest}
    >
      <div className="relative z-10 h-full">{children}</div>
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
