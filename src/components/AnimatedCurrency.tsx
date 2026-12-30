import React, { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '../utils/formatters';

interface AnimatedCurrencyProps {
  value: number;
  className?: string;
  showDelta?: boolean;
  deltaPosition?: 'above' | 'inline';
}

interface FloatingDelta {
  id: number;
  amount: number;
}

/**
 * Smooth odometer-style currency display with optional floating +£ / -£ delta chips.
 * Keeps tabular numerals rock-steady while making every payday or rent hit feel alive.
 */
export const AnimatedCurrency: React.FC<AnimatedCurrencyProps> = ({
  value,
  className = '',
  showDelta = true,
  deltaPosition = 'above',
}) => {
  const [displayValue, setDisplayValue] = useState(value);
  const [delta, setDelta] = useState<FloatingDelta | null>(null);
  const prevValueRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = prevValueRef.current;
    if (startVal === value) return;

    const diff = value - startVal;
    prevValueRef.current = value;

    if (showDelta && Math.abs(diff) > 0) {
      setDelta({ id: Date.now() + Math.random(), amount: diff });
    }

    const duration = Math.min(560, Math.max(260, Math.abs(diff) * 0.9));
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startVal + diff * eased));

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [value, showDelta]);

  useEffect(() => {
    if (!delta) return;
    const timer = window.setTimeout(() => setDelta(null), 1600);
    return () => window.clearTimeout(timer);
  }, [delta]);

  return (
    <span className="relative inline-flex items-center">
      <span className={`font-mono-num ${className}`}>{formatCurrency(displayValue)}</span>
      {delta && (
        <span
          key={delta.id}
          className={`animate-float-delta pointer-events-none font-mono-num whitespace-nowrap rounded-full px-1.5 py-0.2 text-[10px] font-extrabold shadow-lg ${
            deltaPosition === 'above'
              ? 'absolute -top-4 right-0 z-30'
              : 'ml-1.5'
          } ${
            delta.amount > 0
              ? 'border border-emerald-400/60 bg-emerald-950/95 text-emerald-300'
              : 'border border-rose-400/60 bg-rose-950/95 text-rose-300'
          }`}
        >
          {delta.amount > 0 ? `+${formatCurrency(delta.amount)}` : formatCurrency(delta.amount)}
        </span>
      )}
    </span>
  );
};
