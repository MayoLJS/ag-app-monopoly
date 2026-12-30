import React, { useState } from 'react';
import { ArrowUpDown, Clock, Crown, KeyRound, ShieldAlert, Skull } from 'lucide-react';
import {
  COLOR_GROUP_META,
  STREET_COLOR_GROUPS,
} from '../games/monopoly/boardData';
import { getOwnedTileIds, getPlayerNetWorth } from '../games/monopoly/monopolyEngine';
import type { MonopolyGameState } from '../games/monopoly/types';
import { formatTimeRemaining } from '../utils/formatters';
import { AnimatedCurrency } from './AnimatedCurrency';

interface LeaderboardProps {
  state: MonopolyGameState;
  viewingPlayerId: string;
  requireFirstLapBeforeBuying?: boolean;
  onSelectPlayer: (playerId: string) => void;
  onQuickTradeWith: (playerId: string) => void;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({
  state,
  viewingPlayerId,
  requireFirstLapBeforeBuying = false,
  onSelectPlayer,
  onQuickTradeWith,
}) => {
  const [sortBy, setSortBy] = useState<'turn' | 'net_worth'>('turn');

  const playersSorted = [...state.players].sort((a, b) => {
    if (sortBy === 'net_worth') {
      return getPlayerNetWorth(state, b.id) - getPlayerNetWorth(state, a.id);
    }
    return 0;
  });

  const timeRemaining = formatTimeRemaining(state.turn.turnDeadlineAt);

  return (
    <aside className="slate-panel flex h-full flex-col overflow-hidden rounded-2xl border border-slate-700/60">
      <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Crown className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-bold tracking-wider text-slate-200 uppercase">
            Family Standings
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setSortBy((s) => (s === 'turn' ? 'net_worth' : 'turn'))}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
          title="Toggle sort order"
        >
          <ArrowUpDown className="h-3 w-3" />
          {sortBy === 'turn' ? 'Turn Order' : 'Net Worth'}
        </button>
      </div>

      <div className="custom-scroll flex-1 space-y-2.5 overflow-y-auto p-3">
        {playersSorted.map((player) => {
          const isActive = player.id === state.turn.activePlayerId && !player.isBankrupt;
          const isViewing = player.id === viewingPlayerId;
          const isOnFirstLap = requireFirstLapBeforeBuying && (player.lapsCompleted ?? 0) < 1;
          const ownedIds = getOwnedTileIds(state, player.id);
          const netWorth = getPlayerNetWorth(state, player.id);
          const pendingIncomingTrades = state.trades.filter(
            (t) => t.status === 'pending' && t.toPlayerId === player.id
          ).length;

          // Build color group mini-dots
          const ownedGroups = [...STREET_COLOR_GROUPS, 'station', 'utility'].filter((grp) =>
            COLOR_GROUP_META[grp as keyof typeof COLOR_GROUP_META].tileIds.some(
              (tid) => state.properties[tid]?.ownerId === player.id
            )
          );

          return (
            <div
              key={player.id}
              onClick={() => onSelectPlayer(player.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectPlayer(player.id);
              }}
              className={`group relative cursor-pointer rounded-xl border p-2.5 transition-all ${
                player.isBankrupt
                  ? 'border-slate-800 bg-slate-900/50 opacity-55'
                  : isActive
                  ? 'border-emerald-400/80 bg-slate-800/95 shadow-[0_0_20px_-4px_rgba(16,185,129,0.45)]'
                  : isViewing
                  ? 'border-sky-500/60 bg-slate-800/80'
                  : 'border-slate-700/60 bg-slate-900/55 hover:border-slate-600 hover:bg-slate-800/75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Avatar + token badge */}
                  <div className="relative shrink-0">
                    <div
                      style={{
                        backgroundColor: `${player.color}24`,
                        borderColor: player.color,
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-extrabold text-white"
                    >
                      {player.initials}
                    </div>
                    <span className="absolute -right-1 -bottom-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-slate-950 text-[11px] ring-1 ring-slate-700">
                      {player.token}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="truncate text-sm font-bold text-white">
                        {player.name}
                      </span>
                      {isViewing && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-300 uppercase">
                          You
                        </span>
                      )}
                      {player.isAi && (
                        <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold text-violet-300 uppercase">
                          {player.aiDifficulty ?? 'AI'}
                        </span>
                      )}
                      {isOnFirstLap && !player.isBankrupt && (
                        <span
                          title="Must complete Lap 1 past GO before buying properties"
                          className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300"
                        >
                          🏁 Lap 1
                        </span>
                      )}
                    </div>
                    <p className="font-mono-num text-[11px] text-slate-400">
                      Net <AnimatedCurrency value={netWorth} showDelta={false} /> • {ownedIds.length}{' '}
                      {ownedIds.length === 1 ? 'deed' : 'deeds'}
                    </p>
                  </div>
                </div>

                {/* Cash balance */}
                <div className="text-right shrink-0">
                  <p className="text-sm font-extrabold text-emerald-300">
                    <AnimatedCurrency value={player.cash} showDelta />
                  </p>
                  {player.getOutOfJailCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-300">
                      <KeyRound className="h-2.5 w-2.5" />
                      {player.getOutOfJailCards} Jail Card
                    </span>
                  )}
                </div>
              </div>

              {/* Owned color group mini-dots */}
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {ownedGroups.length > 0 ? (
                    ownedGroups.map((grp) => {
                      const meta = COLOR_GROUP_META[grp as keyof typeof COLOR_GROUP_META];
                      const count = meta.tileIds.filter(
                        (tid) => state.properties[tid]?.ownerId === player.id
                      ).length;
                      const fullSet = count === meta.tileIds.length;
                      return (
                        <span
                          key={grp}
                          title={`${meta.label}: ${count}/${meta.tileIds.length}${
                            fullSet ? ' (Monopoly!)' : ''
                          }`}
                          style={{ backgroundColor: meta.hex }}
                          className={`inline-flex h-3 items-center justify-center rounded-full px-1 text-[8px] font-extrabold ${
                            fullSet ? 'ring-1 ring-white' : 'opacity-80'
                          }`}
                        >
                          <span style={{ color: meta.textHex }}>{count}</span>
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-[10px] text-slate-500">No properties yet</span>
                  )}
                </div>

                {!player.isBankrupt && player.id !== viewingPlayerId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickTradeWith(player.id);
                    }}
                    className="rounded-md bg-slate-700/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 opacity-90 transition hover:bg-emerald-500 hover:text-slate-950"
                  >
                    Trade
                  </button>
                )}
              </div>

              {/* Status Pills */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {player.isBankrupt && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                    <Skull className="h-3 w-3" /> Bankrupt
                  </span>
                )}
                {isActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    Action Required
                  </span>
                )}
                {isActive && timeRemaining && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-700/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    <Clock className="h-2.5 w-2.5 text-amber-300" /> {timeRemaining}
                  </span>
                )}
                {player.inJail && !player.isBankrupt && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold text-orange-300">
                    <ShieldAlert className="h-2.5 w-2.5" /> In Jail
                  </span>
                )}
                {pendingIncomingTrades > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    {pendingIncomingTrades} Trade Offer{pendingIncomingTrades > 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
