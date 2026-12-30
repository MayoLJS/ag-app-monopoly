import React, { useEffect, useState } from 'react';

export interface TactileDieProps {
  value: number;
  rolling?: boolean;
  settled?: boolean;
  highlightDouble?: boolean;
  size?: 'sm' | 'md' | 'lg';
  seedOffset?: number;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; pip: string }> = {
  sm: { box: 'h-9 w-9 rounded-lg p-1', pip: 'h-1.5 w-1.5' },
  md: { box: 'h-11 w-11 rounded-xl p-1.5', pip: 'h-2 w-2' },
  lg: { box: 'h-14 w-14 rounded-2xl p-2', pip: 'h-2.5 w-2.5' },
};

export const TactileDie: React.FC<TactileDieProps> = ({
  value,
  rolling = false,
  settled = false,
  highlightDouble = false,
  size = 'md',
  seedOffset = 0,
}) => {
  const [cyclingFace, setCyclingFace] = useState<number>(value);

  // Rapidly cycle pip faces while tumbling in 3D for authentic roll suspense
  useEffect(() => {
    if (!rolling) return;
    let tick = seedOffset;
    const interval = window.setInterval(() => {
      tick += 1;
      setCyclingFace(((tick * 7 + Math.floor(Math.random() * 5)) % 6) + 1);
    }, 72);
    return () => window.clearInterval(interval);
  }, [rolling, seedOffset]);

  const displayedVal = Math.max(1, Math.min(6, rolling ? cyclingFace : value));
  const activePips = PIP_LAYOUTS[displayedVal] ?? [4];
  const dims = SIZE_CLASSES[size];

  return (
    <div className="dice-stage">
      <div
        className={`relative grid grid-cols-3 grid-rows-3 place-items-center border-2 bg-gradient-to-br from-white via-[#fcfbf7] to-[#e4e0d3] shadow-[0_6px_14px_rgba(15,23,42,0.42),inset_0_1.5px_0_rgba(255,255,255,0.98),inset_0_-2px_3px_rgba(148,163,184,0.35)] transition-transform ${dims.box} ${
          highlightDouble && !rolling
            ? 'border-amber-400 ring-2 ring-amber-400/55 animate-doubles-burst'
            : 'border-slate-300/95'
        } ${rolling ? 'animate-dice-tumble' : settled ? 'animate-dice-settle' : ''}`}
        aria-label={rolling ? 'Rolling die' : `Die showing ${displayedVal}`}
      >
        {Array.from({ length: 9 }).map((_, idx) => {
          const visible = activePips.includes(idx);
          return (
            <span
              key={idx}
              className={`rounded-full transition-opacity duration-75 ${dims.pip} ${
                visible
                  ? displayedVal === 1
                    ? 'bg-red-600 shadow-[inset_0_1px_1px_rgba(0,0,0,0.45)]'
                    : 'bg-slate-900 shadow-[inset_0_1px_1px_rgba(0,0,0,0.55)]'
                  : 'opacity-0'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

interface DiceDisplayProps {
  die1: number;
  die2: number;
  isDouble?: boolean;
  rolling?: boolean;
  settled?: boolean;
  rolledByName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const DiceDisplay: React.FC<DiceDisplayProps> = ({
  die1,
  die2,
  isDouble,
  rolling,
  settled,
  rolledByName,
  size = 'md',
}) => {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-3">
        <TactileDie
          value={die1}
          rolling={rolling}
          settled={settled}
          highlightDouble={isDouble}
          size={size}
          seedOffset={1}
        />
        <TactileDie
          value={die2}
          rolling={rolling}
          settled={settled}
          highlightDouble={isDouble}
          size={size}
          seedOffset={4}
        />
      </div>
      <div className="flex items-center gap-1.5 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-slate-100 shadow-sm backdrop-blur-xs">
        {rolling ? (
          <span className="font-mono-num animate-pulse text-amber-300">Rolling…</span>
        ) : (
          <>
            <span className="font-mono-num text-emerald-300">
              {die1} + {die2} = {die1 + die2}
            </span>
            {isDouble && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold tracking-wide text-amber-300 uppercase">
                Doubles
              </span>
            )}
            {rolledByName && !isDouble && (
              <span className="text-slate-300/90">• {rolledByName}</span>
            )}
          </>
        )}
      </div>
    </div>
  );
};
