import React from 'react';

interface DieProps {
  value: number;
  rolling?: boolean;
  highlightDouble?: boolean;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const SingleDie: React.FC<DieProps> = ({ value, rolling, highlightDouble }) => {
  const safeVal = Math.max(1, Math.min(6, value));
  const activePips = PIP_LAYOUTS[safeVal] ?? [4];

  return (
    <div
      className={`relative grid h-11 w-11 grid-cols-3 grid-rows-3 place-items-center rounded-xl border-2 bg-gradient-to-br from-white via-[#fafaf7] to-[#e7e5dc] p-1.5 shadow-[0_4px_10px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.95)] transition-transform ${
        highlightDouble ? 'border-amber-500 ring-2 ring-amber-400/50' : 'border-slate-300/90'
      } ${rolling ? 'animate-dice-tumble' : ''}`}
      aria-label={`Die showing ${safeVal}`}
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const visible = activePips.includes(idx);
        return (
          <span
            key={idx}
            className={`h-2 w-2 rounded-full transition-opacity ${
              visible
                ? safeVal === 1
                  ? 'bg-red-600 shadow-[inset_0_1px_1px_rgba(0,0,0,0.45)]'
                  : 'bg-slate-900 shadow-[inset_0_1px_1px_rgba(0,0,0,0.5)]'
                : 'opacity-0'
            }`}
          />
        );
      })}
    </div>
  );
};

interface DiceDisplayProps {
  die1: number;
  die2: number;
  isDouble?: boolean;
  rolling?: boolean;
  rolledByName?: string;
}

export const DiceDisplay: React.FC<DiceDisplayProps> = ({
  die1,
  die2,
  isDouble,
  rolling,
  rolledByName,
}) => {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-2.5">
        <SingleDie value={die1} rolling={rolling} highlightDouble={isDouble} />
        <SingleDie value={die2} rolling={rolling} highlightDouble={isDouble} />
      </div>
      <div className="flex items-center gap-1.5 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-slate-100 shadow-sm backdrop-blur-xs">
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
      </div>
    </div>
  );
};
