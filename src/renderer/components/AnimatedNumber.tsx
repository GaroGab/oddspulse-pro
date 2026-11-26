import React, { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  formatter?: (val: number) => string;
  className?: string;
  durationMs?: number;
  flashOnChange?: boolean;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  formatter = (v) => v.toFixed(2),
  className = '',
  durationMs = 420,
  flashOnChange = false,
}) => {
  const [display, setDisplay] = useState(value);
  const [deltaFlash, setDeltaFlash] = useState<'up' | 'down' | null>(null);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (Math.abs(endVal - startVal) < 0.0001) {
      setDisplay(endVal);
      return;
    }

    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    if (flashOnChange) {
      setDeltaFlash(endVal > startVal ? 'up' : 'down');
      flashTimer = setTimeout(() => setDeltaFlash(null), 700);
    }

    let raf = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        prevRef.current = endVal;
        setDisplay(endVal);
      }
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      if (flashTimer) clearTimeout(flashTimer);
      prevRef.current = endVal;
    };
  }, [value, durationMs, flashOnChange]);

  const flashCls =
    deltaFlash === 'up'
      ? 'drop-shadow-[0_0_10px_rgba(16,185,129,0.55)]'
      : deltaFlash === 'down'
      ? 'drop-shadow-[0_0_10px_rgba(244,63,94,0.5)]'
      : '';

  return (
    <span className={`tabular-nums transition-[filter] duration-300 ${flashCls} ${className}`}>
      {formatter(display)}
    </span>
  );
};
