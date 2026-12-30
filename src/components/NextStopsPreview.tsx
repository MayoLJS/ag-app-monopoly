import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, ShieldAlert, Sparkles, TrainFront } from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META } from '../games/monopoly/boardData';
import { calculateRent } from '../games/monopoly/monopolyEngine';
import type { MonopolyGameState, MonopolyHouseRules } from '../games/monopoly/types';
import { formatCurrency } from '../utils/formatters';

interface NextStopsPreviewProps {
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  playerId: string;
  defaultExpanded?: boolean;
  onInspectTile: (tileId: number) => void;
}

type StopTone = 'danger' | 'opportunity' | 'card' | 'safe';

interface StopOutlook {
  roll: number;
  tileId: number;
  shortName: string;
  colorHex: string | null;
  tone: StopTone;
  badgeText: string;
  riskAmount: number;
  isHotZone: boolean;
  isUnowned: boolean;
}

/**
 * Chat-native "Next Stops Ahead" London Tube preview.
 * Gives full tactical visibility of rolls +2 through +12 without ever needing
 * to open a cramped full-board view on mobile.
 */
export const NextStopsPreview: React.FC<NextStopsPreviewProps> = ({
  state,
  rules,
  playerId,
  defaultExpanded = true,
  onInspectTile,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const player = state.players.find((p) => p.id === playerId);
  const playersById = useMemo(
    () => Object.fromEntries(state.players.map((p) => [p.id, p])),
    [state.players]
  );

  const stops = useMemo<StopOutlook[]>(() => {
    if (!player) return [];
    const list: StopOutlook[] = [];

    for (let roll = 2; roll <= 12; roll += 1) {
      const tileId = (player.position + roll) % 40;
      const tile = BOARD_TILE_MAP[tileId];
      if (!tile) continue;

      const prop = state.properties[tileId];
      const group = tile.group ? COLOR_GROUP_META[tile.group] : null;
      const isHotZone = roll >= 6 && roll <= 8;

      let tone: StopTone = 'safe';
      let badgeText = 'Safe';
      let riskAmount = 0;
      let isUnowned = false;

      if (tile.kind === 'go') {
        const bonus = rules.doubleGoOnExactLanding ? 400 : 200;
        tone = 'opportunity';
        badgeText = `+${formatCurrency(bonus)}`;
      } else if (tile.kind === 'free_parking') {
        if (rules.freeParkingJackpot && state.freeParkingPot > 0) {
          tone = 'opportunity';
          badgeText = `Pot ${formatCurrency(state.freeParkingPot)}`;
        } else {
          tone = 'safe';
          badgeText = 'Rest';
        }
      } else if (tile.kind === 'go_to_jail') {
        tone = 'danger';
        badgeText = 'Jail! 🚨';
        riskAmount = 50;
      } else if (tile.kind === 'jail') {
        tone = 'safe';
        badgeText = 'Visiting';
      } else if (tile.kind === 'tax') {
        const tax = tile.taxAmount ?? 100;
        tone = 'danger';
        badgeText = `−${formatCurrency(tax)}`;
        riskAmount = tax;
      } else if (tile.kind === 'chance') {
        tone = 'card';
        badgeText = 'Chance ❓';
      } else if (tile.kind === 'community_chest') {
        tone = 'card';
        badgeText = 'Chest ✨';
      } else if (tile.price !== undefined) {
        if (!prop?.ownerId) {
          tone = 'opportunity';
          badgeText = `Buy ${formatCurrency(tile.price)}`;
          isUnowned = true;
        } else if (prop.ownerId === playerId) {
          tone = 'safe';
          badgeText = 'Yours ✓';
        } else if (prop.isMortgaged) {
          tone = 'safe';
          badgeText = 'Mortgaged';
        } else {
          const rent = calculateRent(state, tileId, roll);
          const owner = playersById[prop.ownerId];
          tone = 'danger';
          riskAmount = rent;
          badgeText = `${owner?.token ?? ''} −${formatCurrency(rent)}`;
        }
      }

      list.push({
        roll,
        tileId,
        shortName: tile.shortName,
        colorHex: group?.hex ?? null,
        tone,
        badgeText,
        riskAmount,
        isHotZone,
        isUnowned,
      });
    }

    return list;
  }, [player, state, rules, playerId, playersById]);

  if (!player || player.inJail || stops.length === 0) return null;

  const maxRiskStop = stops.reduce<StopOutlook | null>(
    (best, cur) => (cur.riskAmount > (best?.riskAmount ?? 0) ? cur : best),
    null
  );
  const unownedCount = stops.filter((s) => s.isUnowned).length;
  const hotZoneDanger = stops.some((s) => s.isHotZone && s.tone === 'danger');

  return (
    <div className="mt-3 rounded-xl border border-slate-700/75 bg-slate-950/60">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-900/60"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <TrainFront className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="text-[11px] font-extrabold text-slate-200">Next Stops (+2–12)</span>
          {maxRiskStop && maxRiskStop.riskAmount > 0 ? (
            <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
              <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">
                Max −{formatCurrency(maxRiskStop.riskAmount)} (+{maxRiskStop.roll})
              </span>
            </span>
          ) : unownedCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              <Sparkles className="h-2.5 w-2.5" />
              {unownedCount} for sale
            </span>
          ) : (
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
              Clear stretch
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-slate-800/80 px-2.5 pt-2 pb-2.5">
          <div className="mb-1.5 flex items-center justify-between px-0.5 text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Flame
                className={`h-3 w-3 ${hotZoneDanger ? 'text-rose-400' : 'text-amber-400'}`}
              />
              <span>
                <strong className="text-slate-200">+6, +7, +8</strong> = 44% odds
              </span>
            </span>
            <span>Tap any stop to inspect</span>
          </div>

          <div className="no-scrollbar relative flex items-stretch gap-1.5 overflow-x-auto pb-0.5">
            {stops.map((stop) => {
              const toneBorder =
                stop.tone === 'danger'
                  ? 'border-rose-500/45 bg-rose-950/35 hover:border-rose-400/75'
                  : stop.tone === 'opportunity'
                  ? 'border-emerald-500/40 bg-emerald-950/30 hover:border-emerald-400/75'
                  : stop.tone === 'card'
                  ? 'border-amber-500/35 bg-amber-950/25 hover:border-amber-400/65'
                  : 'border-slate-700/75 bg-slate-900/70 hover:border-slate-500';

              const badgeStyle =
                stop.tone === 'danger'
                  ? 'text-rose-300'
                  : stop.tone === 'opportunity'
                  ? 'text-emerald-300'
                  : stop.tone === 'card'
                  ? 'text-amber-300'
                  : 'text-slate-400';

              return (
                <button
                  key={stop.roll}
                  type="button"
                  onClick={() => onInspectTile(stop.tileId)}
                  className={`relative flex min-w-[84px] shrink-0 flex-col justify-between overflow-hidden rounded-xl border px-2 py-1.5 text-left transition active:scale-[0.98] ${toneBorder} ${
                    stop.isHotZone ? 'ring-1 ring-amber-400/35' : ''
                  }`}
                >
                  {/* Top street colour accent stripe */}
                  {stop.colorHex && (
                    <span
                      style={{ backgroundColor: stop.colorHex }}
                      className="absolute inset-x-0 top-0 h-1"
                    />
                  )}

                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span
                      className={`font-mono-num rounded px-1 py-0.2 text-[9px] font-extrabold ${
                        stop.isHotZone
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-slate-800/90 text-slate-300'
                      }`}
                    >
                      +{stop.roll}
                    </span>
                    {stop.isHotZone && (
                      <Flame className="h-2.5 w-2.5 text-amber-400" aria-label="High probability" />
                    )}
                  </div>

                  <p className="mt-1 truncate text-[11px] font-bold text-white">
                    {stop.shortName}
                  </p>
                  <p className={`font-mono-num mt-0.5 truncate text-[10px] font-extrabold ${badgeStyle}`}>
                    {stop.badgeText}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
