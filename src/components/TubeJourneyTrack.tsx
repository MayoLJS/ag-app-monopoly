import React, { useEffect, useMemo, useState } from 'react';
import { BOARD_TILE_MAP, COLOR_GROUP_META } from '../games/monopoly/boardData';
import { formatCurrency } from '../utils/formatters';
import { playPassGo, playTokenHop } from '../utils/soundEffects';

interface TubeJourneyTrackProps {
  fromTileId: number;
  toTileId: number;
  steps: number;
  playerToken: string;
  playerColor: string;
  passedGo?: boolean;
  goAmount?: number;
  animate?: boolean;
  onInspectTile: (tileId: number) => void;
}

/**
 * Spacious, chat-native London Underground-style route visualization.
 * When `animate` is true (on a freshly rolled card), hops the player token
 * stop-by-stop across the line with rising wooden pawn audio & GO payday flash.
 */
export const TubeJourneyTrack: React.FC<TubeJourneyTrackProps> = ({
  fromTileId,
  toTileId,
  steps,
  playerToken,
  playerColor,
  passedGo = false,
  goAmount = 200,
  animate = false,
  onInspectTile,
}) => {
  const safeSteps = Math.max(1, Math.min(12, steps));

  // Build ordered list of tile IDs from start (idx 0) to destination (idx safeSteps)
  const routeTileIds = useMemo(() => {
    const ids: number[] = [];
    for (let i = 0; i <= safeSteps; i += 1) {
      ids.push((fromTileId + i) % 40);
    }
    // Ensure final stop reflects actual destination if card/teleport differed
    if (ids[ids.length - 1] !== toTileId) {
      ids[ids.length - 1] = toTileId;
    }
    return ids;
  }, [fromTileId, toTileId, safeSteps]);

  const [animatedStep, setAnimatedStep] = useState<number>(animate ? 0 : safeSteps);
  const [goFlash, setGoFlash] = useState(false);

  useEffect(() => {
    if (!animate) return;

    const timers: number[] = [];
    const stepMs = safeSteps >= 9 ? 82 : 98;

    for (let step = 1; step <= safeSteps; step += 1) {
      const id = window.setTimeout(() => {
        setAnimatedStep(step);
        const tileId = routeTileIds[step];
        if (tileId === 0 && passedGo) {
          setGoFlash(true);
          playPassGo();
        } else {
          playTokenHop(step);
        }
      }, step * stepMs);
      timers.push(id);
    }

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [animate, safeSteps, routeTileIds, passedGo]);

  const activeStep = animate ? animatedStep : safeSteps;
  const currentTileId = routeTileIds[Math.min(activeStep, routeTileIds.length - 1)] ?? toTileId;
  const currentTile = BOARD_TILE_MAP[currentTileId];
  const fromTile = BOARD_TILE_MAP[fromTileId];
  const toTile = BOARD_TILE_MAP[toTileId];
  const toGroup = toTile?.group ? COLOR_GROUP_META[toTile.group] : null;
  const hasArrived = activeStep >= safeSteps;
  const progressPct = safeSteps > 0 ? (activeStep / safeSteps) * 100 : 100;

  return (
    <div className="rounded-xl border border-slate-700/75 bg-slate-950/70 px-3 py-2.5">
      {/* Top route summary */}
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-400">
        <span className="truncate">{fromTile?.shortName ?? 'Start'}</span>
        <span className="font-mono-num shrink-0 text-emerald-300/90">
          {hasArrived ? `${safeSteps} stops` : `Stop ${activeStep}/${safeSteps}…`}
        </span>
      </div>

      {/* London Tube Line with animated hopping token */}
      <div className="relative mt-6 mb-2.5 flex items-center justify-between px-1">
        {/* Base Tube track */}
        <div className="absolute right-2 left-2 h-[3px] rounded-full bg-slate-800" />
        {/* Lit progress track */}
        <div
          style={{
            width: `calc(${progressPct}% - 4px)`,
            backgroundColor: hasArrived && toGroup ? toGroup.hex : '#10b981',
          }}
          className="absolute left-2 h-[3px] rounded-full transition-all duration-100 ease-out"
        />

        {routeTileIds.map((tileId, idx) => {
          const tile = BOARD_TILE_MAP[tileId];
          const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
          const isStart = idx === 0;
          const isEnd = idx === routeTileIds.length - 1;
          const isCurrent = idx === activeStep;
          const isPassed = idx < activeStep;
          const isGoStop = tileId === 0 && !isStart;

          return (
            <div key={`${tileId}-${idx}`} className="relative z-10 flex flex-col items-center">
              {/* Hopping player token above active dot */}
              {isCurrent && (
                <span
                  key={`tok-${activeStep}`}
                  style={{
                    borderColor: playerColor,
                    boxShadow: `0 2px 10px ${playerColor}88`,
                  }}
                  className="animate-tube-hop absolute -top-6 flex h-5 w-5 items-center justify-center rounded-full border-2 bg-slate-950 text-[11px] leading-none"
                >
                  {playerToken}
                </span>
              )}

              {/* Tube Roundel / Stop Dot */}
              <span
                title={tile?.name}
                style={{
                  backgroundColor: isGoStop
                    ? '#f59e0b'
                    : isEnd && hasArrived && group
                    ? group.hex
                    : isPassed || isCurrent
                    ? '#34d399'
                    : '#1e293b',
                  borderColor: isEnd
                    ? '#ffffff'
                    : isGoStop
                    ? '#fde68a'
                    : isPassed || isCurrent
                    ? '#6ee7b7'
                    : '#475569',
                }}
                className={`rounded-full border-2 transition-all duration-150 ${
                  isEnd
                    ? 'h-3.5 w-3.5 shadow-[0_0_10px_rgba(255,255,255,0.45)]'
                    : isGoStop
                    ? 'h-3 w-3 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                    : isStart
                    ? 'h-2.5 w-2.5'
                    : 'h-2 w-2'
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Live destination street pill (updates as token hops, clickable on arrival) */}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onInspectTile(toTileId)}
          className="group flex min-w-0 flex-1 items-center gap-2 text-left transition hover:opacity-90"
        >
          {hasArrived && toGroup ? (
            <span
              style={{ backgroundColor: toGroup.hex }}
              className="h-3.5 w-3.5 shrink-0 rounded-sm ring-1 ring-white/50"
            />
          ) : (
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400/70" />
          )}
          <span
            className={`font-display truncate text-sm font-extrabold transition-colors ${
              hasArrived ? 'text-white group-hover:text-emerald-300' : 'text-slate-300'
            }`}
          >
            {hasArrived ? toTile?.name : currentTile?.shortName ?? toTile?.name}
          </span>
        </button>

        {passedGo && (hasArrived || goFlash) && (
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 ${
              goFlash ? 'animate-token-pop' : ''
            }`}
          >
            🏁 GO <span className="font-mono-num">+{formatCurrency(goAmount)}</span>
          </span>
        )}
      </div>
    </div>
  );
};
