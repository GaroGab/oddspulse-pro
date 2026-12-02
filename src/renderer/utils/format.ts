import { parseTimestampMs } from '../../shared/dateRange';
import type { SportKey } from '../../shared/types';

const EURO_NUMBER_FMT = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const EVENT_TIME_FMT = new Intl.DateTimeFormat('it-IT', {
  hour: '2-digit',
  minute: '2-digit',
});
const EVENT_DATE_FMT = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
});

export function formatEuro(val: number, withSign = false): string {
  const abs = EURO_NUMBER_FMT.format(Math.abs(val));
  if (val < -0.004) return `-€${abs}`;
  if (withSign && val > 0.004) return `+€${abs}`;
  return `€${abs}`;
}

export function formatOdds(val: number): string {
  return val.toFixed(2);
}

export function formatPct(val: number): string {
  return `${val.toFixed(2)}%`;
}

export function formatEventTime(iso: string): { date: string; time: string; relative: string } {
  const ts = parseTimestampMs(iso);
  if (Number.isNaN(ts)) {
    return { date: '--/--', time: '--:--', relative: '' };
  }
  const dt = new Date(ts);
  const now = new Date();
  const diffMs = ts - now.getTime();
  const diffMin = Math.round(diffMs / 60000);

  const time = EVENT_TIME_FMT.format(dt);
  const isToday =
    dt.getDate() === now.getDate() &&
    dt.getMonth() === now.getMonth() &&
    dt.getFullYear() === now.getFullYear();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    dt.getDate() === tomorrow.getDate() &&
    dt.getMonth() === tomorrow.getMonth() &&
    dt.getFullYear() === tomorrow.getFullYear();

  const date = isToday
    ? 'Oggi'
    : isTomorrow
    ? 'Domani'
    : EVENT_DATE_FMT.format(dt);

  let relative = '';
  if (diffMin <= 0) {
    relative = 'LIVE / Iniziata';
  } else if (diffMin < 60) {
    relative = `tra ${diffMin}m`;
  } else if (diffMin < 1440) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    relative = m > 0 ? `tra ${h}h ${m}m` : `tra ${h}h`;
  } else {
    const d = Math.floor(diffMin / 1440);
    relative = `tra ${d}g`;
  }

  return { date, time, relative };
}

export function formatGap(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function sportLabel(sport: SportKey): string {
  switch (sport) {
    case 'football':
      return 'Calcio';
    case 'tennis':
      return 'Tennis';
    case 'basketball':
      return 'Basket';
  }
}

export function formatQuoteAge(
  updatedAt: number | undefined,
  nowMs = Date.now()
): { label: string; ageSec: number; tone: 'fresh' | 'aging' | 'stale' } {
  if (!updatedAt || !Number.isFinite(updatedAt)) {
    return { label: '--', ageSec: 0, tone: 'fresh' };
  }
  const ageSec = Math.max(0, Math.floor((nowMs - updatedAt) / 1000));
  const tone: 'fresh' | 'aging' | 'stale' =
    ageSec < 45 ? 'fresh' : ageSec < 180 ? 'aging' : 'stale';

  if (ageSec < 10) return { label: 'Live', ageSec, tone };
  if (ageSec < 60) return { label: `${ageSec}s`, ageSec, tone };
  const mins = Math.floor(ageSec / 60);
  const secs = ageSec % 60;
  if (mins < 60) {
    return { label: secs >= 10 && mins < 5 ? `${mins}m ${secs}s` : `${mins}m`, ageSec, tone };
  }
  const hrs = Math.floor(mins / 60);
  return { label: `${hrs}h`, ageSec, tone };
}

export function ratingTone(
  rating: number,
  mode: 'normal' | 'snr' | 'sr' | 'rf' | 'rollover' = 'normal'
): string {
  if (mode === 'snr' || mode === 'rollover') {
    if (rating >= 75) return 'text-emerald-400';
    if (rating >= 60) return 'text-emerald-400';
    if (rating >= 40) return 'text-amber-300';
    return 'text-rose-400';
  }
  if (rating >= 95) return 'text-emerald-400';
  if (rating >= 90) return 'text-amber-300';
  return 'text-rose-400';
}

/** Abbrevia "Exchange" in "Ex." per le colonne compatte dell'Oddsmatcher. */
export function formatExchangeShortName(name: string): string {
  return name.replace(/\bExchange\b/gi, 'Ex.');
}
