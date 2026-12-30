import React, { useState } from 'react';
import {
  AlertTriangle,
  Gavel,
  HelpCircle,
  KeyRound,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META, LONDON_BOARD_TILES } from '../games/monopoly/boardData';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import { formatCurrency } from '../utils/formatters';
import { BoardTile } from './BoardTile';
import { DiceDisplay } from './DiceDisplay';

interface BoardGridProps {
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  viewingPlayerId: string;
  selectedTileId: number | null;
  isRolling: boolean;
  showTerritoryWash?: boolean;
  highlightOwnerId?: string | null;
  onSelectTile: (tileId: number) => void;
  onAction: (action: MonopolyAction) => void;
  onOpenManage: () => void;
}

export const BoardGrid: React.FC<BoardGridProps> = ({
  state,
  rules,
  viewingPlayerId,
  selectedTileId,
  isRolling,
  showTerritoryWash = false,
  highlightOwnerId = null,
  onSelectTile,
  onAction,
  onOpenManage,
}) => {
  const [auctionBidInput, setAuctionBidInput] = useState<string>('50');

  const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
  const viewingPlayer = state.players.find((p) => p.id === viewingPlayerId);
  const isViewingActive = viewingPlayerId === state.turn.activePlayerId;

  const playersByTile: Record<number, typeof state.players> = {};
  for (const player of state.players) {
    if (player.isBankrupt) continue;
    if (!playersByTile[player.position]) playersByTile[player.position] = [];
    playersByTile[player.position].push(player);
  }

  const playersById = Object.fromEntries(state.players.map((p) => [p.id, p]));
  const lastRoller = state.lastDice ? playersById[state.lastDice.rolledByPlayerId] : null;

  const pendingTile = state.pendingDecision
    ? BOARD_TILE_MAP[state.pendingDecision.tileId]
    : null;
  const auctionTile = state.pendingAuction
    ? BOARD_TILE_MAP[state.pendingAuction.tileId]
    : null;
  const viewingAuctionBid =
    state.pendingAuction && viewingPlayerId
      ? state.pendingAuction.bids[viewingPlayerId]
      : undefined;

  const creditorName =
    state.pendingDebt?.creditorId === 'bank'
      ? 'the Bank'
      : state.pendingDebt
      ? playersById[state.pendingDebt.creditorId]?.name ?? 'Owner'
      : '';

  const winner = state.winnerId ? playersById[state.winnerId] : null;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(100%,calc(100vh-11.5rem))] select-none">
      {/* Crisp dark bevel frame around the bright London board */}
      <div className="h-full w-full rounded-2xl bg-[#102024] p-1.5 shadow-[0_24px_60px_-15px_rgba(2,6,23,0.9),0_0_0_1px_rgba(148,163,184,0.18)] sm:p-2">
        <div
          className="grid h-full w-full overflow-hidden rounded-xl border border-[#1a2c32] bg-[#1a2c32]"
          style={{
            gridTemplateColumns: '1.52fr repeat(9, 1fr) 1.52fr',
            gridTemplateRows: '1.52fr repeat(9, 1fr) 1.52fr',
          }}
        >
          {/* 40 perimeter tiles */}
          {LONDON_BOARD_TILES.map((tile) => {
            const prop = state.properties[tile.id];
            const owner = prop?.ownerId ? playersById[prop.ownerId] : undefined;
            const isDimmed = Boolean(
              showTerritoryWash && highlightOwnerId && owner?.id !== highlightOwnerId
            );
            return (
              <BoardTile
                key={tile.id}
                tile={tile}
                propertyState={prop}
                owner={owner}
                playersHere={playersByTile[tile.id] ?? []}
                isActivePlayerTile={activePlayer?.position === tile.id && !activePlayer.isBankrupt}
                isSelected={selectedTileId === tile.id}
                showTerritoryWash={showTerritoryWash}
                isHighlightedOwner={Boolean(
                  showTerritoryWash && highlightOwnerId && owner?.id === highlightOwnerId
                )}
                isDimmed={isDimmed}
                onSelect={onSelectTile}
              />
            );
          })}

          {/* Center Tabletop Area */}
          <div className="board-center-surface relative col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-between overflow-hidden p-2.5 sm:p-4">
            {/* Decorative inner hairline border */}
            <div className="pointer-events-none absolute inset-2 rounded-lg border border-[#1b3a32]/15" />

            {/* Top row: Community Chest stack (left) & Free Parking pot pill (right) */}
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              {/* Community Chest Visual Card Stack */}
              <div className="group relative -rotate-6 transition-transform hover:rotate-0">
                <div className="absolute top-1 left-1 h-full w-full rounded-lg border border-sky-900/30 bg-sky-700/70" />
                <div className="relative flex w-16 flex-col items-center rounded-lg border border-sky-200/70 bg-gradient-to-br from-sky-500 to-blue-700 px-1.5 py-1 text-center text-white shadow-md sm:w-24 sm:px-2 sm:py-2">
                  <Sparkles className="h-3 w-3 text-sky-100 sm:h-4 sm:w-4" />
                  <span className="mt-0.5 text-[6.5px] leading-tight font-extrabold tracking-wider uppercase sm:text-[8px]">
                    Community
                    <br />
                    Chest
                  </span>
                </div>
              </div>

              {/* Free Parking Jackpot badge on board */}
              {rules.freeParkingJackpot && (
                <button
                  type="button"
                  onClick={() => onSelectTile(20)}
                  className="flex flex-col items-end rounded-lg border border-emerald-900/20 bg-white/75 px-2.5 py-1 text-right shadow-xs backdrop-blur-xs transition hover:bg-white"
                >
                  <span className="text-[8px] font-bold tracking-wider text-emerald-800 uppercase">
                    Free Parking Pot
                  </span>
                  <span className="font-mono-num text-xs font-extrabold text-slate-900 sm:text-sm">
                    {formatCurrency(state.freeParkingPot)}
                  </span>
                </button>
              )}
            </div>

            {/* Centerpiece: Classic Logo + Dice + Contextual Prompt Banner */}
            <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-2 sm:gap-3">
              {/* Brand Emblem */}
              <div className="text-center">
                <div className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#122026] bg-gradient-to-r from-red-600 via-red-600 to-rose-700 px-3 py-0.5 shadow-[0_4px_12px_rgba(185,28,28,0.28)] sm:px-4 sm:py-1">
                  <span className="font-display text-xs font-extrabold tracking-wide text-white uppercase sm:text-base">
                    Family Tycoon
                  </span>
                </div>
                <p className="mt-1 text-[9px] font-bold tracking-[0.22em] text-[#1c3932]/75 uppercase">
                  London Edition • Async Board
                </p>
              </div>

              {/* Latest Dice */}
              {state.lastDice ? (
                <DiceDisplay
                  die1={state.lastDice.die1}
                  die2={state.lastDice.die2}
                  isDouble={state.lastDice.isDouble}
                  rolling={isRolling}
                  rolledByName={lastRoller?.name}
                />
              ) : (
                <DiceDisplay die1={6} die2={4} rolling={isRolling} rolledByName="Ready to roll" />
              )}

              {/* Contextual Action Banner */}
              {winner && state.turn.phase === 'GAME_OVER' && (
                <div className="w-full rounded-xl border border-amber-400 bg-slate-900/95 p-3 text-center text-white shadow-xl">
                  <div className="flex items-center justify-center gap-1.5 text-amber-300">
                    <Trophy className="h-4 w-4" />
                    <span className="text-xs font-extrabold tracking-wider uppercase">
                      Champion Crowned
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold">
                    {winner.token} {winner.name} wins Family Tycoon!
                  </p>
                </div>
              )}

              {state.turn.phase === 'POST_ROLL_ACTION' && pendingTile && state.pendingDecision && (
                <div className="animate-card-reveal w-full rounded-xl border border-slate-700/80 bg-slate-900/95 p-2.5 text-white shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {pendingTile.group && (
                        <span
                          style={{ backgroundColor: COLOR_GROUP_META[pendingTile.group].hex }}
                          className="h-3.5 w-3.5 shrink-0 rounded-sm ring-1 ring-white/50"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">
                          Buy {pendingTile.name}?
                        </p>
                        <p className="font-mono-num text-[11px] text-emerald-300">
                          {formatCurrency(state.pendingDecision.price)}
                        </p>
                      </div>
                    </div>
                    {isViewingActive ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onAction({ type: 'BUY_PROPERTY', playerId: viewingPlayerId })
                          }
                          disabled={(viewingPlayer?.cash ?? 0) < state.pendingDecision.price}
                          className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          Buy
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAction({ type: 'PASS_PROPERTY', playerId: viewingPlayerId })
                          }
                          className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700"
                        >
                          {rules.auctionsEnabled ? 'Auction' : 'Pass'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] font-semibold text-amber-300">
                        Waiting on {activePlayer?.name}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {state.turn.phase === 'DEBT_RESOLUTION' && state.pendingDebt && (
                <div className="animate-card-reveal w-full rounded-xl border border-rose-500/70 bg-slate-900/95 p-2.5 text-white shadow-xl">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-rose-200">
                        {activePlayer?.name} owes {formatCurrency(state.pendingDebt.amount)} to{' '}
                        {creditorName}
                      </p>
                      <p className="text-[10px] text-slate-300">
                        {state.pendingDebt.reason} • Cash:{' '}
                        <span className="font-mono-num font-bold text-white">
                          {formatCurrency(activePlayer?.cash ?? 0)}
                        </span>
                      </p>
                      {isViewingActive && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onAction({ type: 'PAY_DEBT', playerId: viewingPlayerId })
                            }
                            disabled={(activePlayer?.cash ?? 0) < state.pendingDebt.amount}
                            className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                          >
                            Pay {formatCurrency(state.pendingDebt.amount)}
                          </button>
                          <button
                            type="button"
                            onClick={onOpenManage}
                            className="rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-600"
                          >
                            Mortgage / Sell
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onAction({ type: 'DECLARE_BANKRUPTCY', playerId: viewingPlayerId })
                            }
                            className="rounded-lg border border-rose-500/60 bg-rose-950/60 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/80"
                          >
                            Bankrupt
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {state.turn.phase === 'AUCTION_PENDING' && state.pendingAuction && auctionTile && (
                <div className="animate-card-reveal w-full rounded-xl border border-amber-500/70 bg-slate-900/95 p-2.5 text-white shadow-xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Gavel className="h-3.5 w-3.5 text-amber-400" />
                      <span className="text-xs font-bold">Auction: {auctionTile.name}</span>
                    </div>
                    <span className="font-mono-num text-[10px] text-amber-300">
                      {Object.keys(state.pendingAuction.bids).length}/
                      {state.pendingAuction.eligiblePlayerIds.length} bids in
                    </span>
                  </div>

                  {viewingAuctionBid ? (
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
                      <span>
                        Your bid:{' '}
                        <strong className="text-emerald-300">
                          {viewingAuctionBid.amount === null
                            ? 'Passed'
                            : formatCurrency(viewingAuctionBid.amount)}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onAction({ type: 'FINALIZE_AUCTION', actorId: viewingPlayerId })
                        }
                        className="rounded-md bg-amber-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400"
                      >
                        Close Auction Now
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={10}
                        max={viewingPlayer?.cash ?? 0}
                        step={10}
                        value={auctionBidInput}
                        onChange={(e) => setAuctionBidInput(e.target.value)}
                        className="font-mono-num w-20 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onAction({
                            type: 'SUBMIT_AUCTION_BID',
                            playerId: viewingPlayerId,
                            amount: Math.max(10, Number(auctionBidInput) || 10),
                          })
                        }
                        className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        Bid £
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAction({
                            type: 'SUBMIT_AUCTION_BID',
                            playerId: viewingPlayerId,
                            amount: null,
                          })
                        }
                        className="rounded-md bg-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-600"
                      >
                        Pass
                      </button>
                    </div>
                  )}
                </div>
              )}

              {state.turn.phase === 'ROLL_REQUIRED' &&
                activePlayer?.inJail &&
                isViewingActive && (
                  <div className="animate-card-reveal w-full rounded-xl border border-orange-500/60 bg-slate-900/95 p-2.5 text-white shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5 text-orange-400" />
                        <span className="text-xs font-bold">
                          In Jail (Attempt {activePlayer.jailTurns + 1}/3)
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onAction({ type: 'PAY_JAIL_FINE', playerId: viewingPlayerId })
                          }
                          disabled={activePlayer.cash < 50}
                          className="rounded-md bg-amber-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                        >
                          Pay £50
                        </button>
                        {activePlayer.getOutOfJailCards > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onAction({ type: 'USE_JAIL_CARD', playerId: viewingPlayerId })
                            }
                            className="rounded-md bg-emerald-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-emerald-400"
                          >
                            Use Card
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

              {state.turn.phase === 'ROLL_REQUIRED' && state.extraRollEarned && isViewingActive && (
                <div className="rounded-full bg-amber-500/95 px-3 py-1 text-[11px] font-extrabold text-slate-950 shadow-md">
                  Doubles! Roll again, {activePlayer?.name}!
                </div>
              )}
            </div>

            {/* Bottom row: Subtle tip (left) & Chance visual card stack (right) */}
            <div className="relative z-10 flex w-full items-end justify-between gap-2">
              <div className="hidden rounded-md bg-white/55 px-2 py-1 text-[10px] font-semibold text-slate-700 backdrop-blur-xs sm:block">
                Click any tile to inspect Title Deed
              </div>

              {/* Chance Visual Card Stack */}
              <div className="group relative rotate-6 transition-transform hover:rotate-0">
                <div className="absolute top-1 left-1 h-full w-full rounded-lg border border-orange-900/30 bg-orange-700/70" />
                <div className="relative flex w-16 flex-col items-center rounded-lg border border-amber-200/80 bg-gradient-to-br from-amber-500 to-orange-600 px-1.5 py-1 text-center text-white shadow-md sm:w-24 sm:px-2 sm:py-2">
                  <HelpCircle className="h-3 w-3 text-amber-100 sm:h-4 sm:w-4" />
                  <span className="mt-0.5 text-[6.5px] leading-tight font-extrabold tracking-wider uppercase sm:text-[8px]">
                    Chance
                  </span>
                </div>
              </div>
            </div>

            {/* Floating Drawn Card Reveal (centered cleanly above the felt without colliding with stacks) */}
            {state.lastDrawnCard && (
              <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-950/35 p-3 backdrop-blur-[1px]">
                <div className="animate-card-reveal relative w-full max-w-[260px] rounded-xl border-2 border-slate-900/85 bg-[#fffdf8] p-3 text-left text-slate-900 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'DISMISS_CARD' })}
                    className="absolute top-2 right-2 rounded-md p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    aria-label="Dismiss card"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider uppercase ${
                      state.lastDrawnCard.card.deck === 'chance'
                        ? 'bg-orange-100 text-orange-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {state.lastDrawnCard.card.deck === 'chance' ? 'Chance' : 'Community Chest'}
                  </span>
                  <p className="font-display mt-1.5 text-sm font-extrabold text-slate-900">
                    {state.lastDrawnCard.card.title}
                  </p>
                  <p className="mt-1 text-xs leading-snug text-slate-600">
                    {state.lastDrawnCard.card.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'DISMISS_CARD' })}
                    className="mt-2.5 w-full rounded-lg bg-slate-900 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800"
                  >
                    Got it
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
