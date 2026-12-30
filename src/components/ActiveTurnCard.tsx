import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Dice5,
  Gavel,
  Handshake,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Sparkles,
  Trophy,
  UserCheck,
  Zap,
} from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META, STREET_COLOR_GROUPS } from '../games/monopoly/boardData';
import { canBuildHouseOnTile, ownsFullColorGroup } from '../games/monopoly/monopolyEngine';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import { formatCurrency, formatTimeRemaining } from '../utils/formatters';
import { TactileDie } from './DiceDisplay';
import { NextStopsPreview } from './NextStopsPreview';

interface ActiveTurnCardProps {
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  viewingPlayerId: string;
  isDemo: boolean;
  whatsappNudgeUrl: string | null;
  isRolling: boolean;
  isSeatLocked: boolean;
  onAction: (action: MonopolyAction) => { ok: boolean; error?: string };
  onSwitchToActive: (playerId: string) => void;
  onOpenManage: () => void;
  onOpenTrade: () => void;
  onInspectTile: (tileId: number) => void;
  onNudge: () => void;
}

export const ActiveTurnCard: React.FC<ActiveTurnCardProps> = ({
  state,
  rules,
  viewingPlayerId,
  isDemo,
  whatsappNudgeUrl,
  isRolling,
  isSeatLocked,
  onAction,
  onSwitchToActive,
  onOpenManage,
  onOpenTrade,
  onInspectTile,
  onNudge,
}) => {
  const [auctionBidInput, setAuctionBidInput] = useState('50');

  const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
  const viewingPlayer = state.players.find((p) => p.id === viewingPlayerId);
  const isMyTurn = viewingPlayerId === state.turn.activePlayerId && !viewingPlayer?.isBankrupt;
  const timeLeft = formatTimeRemaining(state.turn.turnDeadlineAt);

  // 1. Game Over Champion Card
  if (state.turn.phase === 'GAME_OVER') {
    const winner = state.players.find((p) => p.id === state.winnerId);
    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md rounded-2xl border-2 border-amber-400/70 bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-950 p-5 text-center shadow-2xl">
        <Trophy className="mx-auto h-8 w-8 text-amber-400" />
        <h3 className="font-display mt-2 text-xl font-extrabold text-white">
          {winner?.token} {winner?.name} is the Family Tycoon!
        </h3>
        <p className="mt-1 text-xs text-slate-300">
          Congratulations on dominating London after {state.turn.turnNumber} turns.
        </p>
      </div>
    );
  }

  // 2. Async Sealed Auction Card (actionable by ANY non-bankrupt player!)
  if (state.turn.phase === 'AUCTION_PENDING' && state.pendingAuction) {
    const tile = BOARD_TILE_MAP[state.pendingAuction.tileId];
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const myBid = state.pendingAuction.bids[viewingPlayerId];
    const bidsIn = Object.keys(state.pendingAuction.bids).length;
    const totalEligible = state.pendingAuction.eligiblePlayerIds.length;
    const isEligible = state.pendingAuction.eligiblePlayerIds.includes(viewingPlayerId);

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md overflow-hidden rounded-2xl border-2 border-amber-400/70 bg-[#152033] shadow-2xl">
        <div
          style={{
            backgroundColor: group?.hex ?? '#d97706',
            color: group?.textHex ?? '#ffffff',
          }}
          className="flex items-center justify-between px-4 py-2.5"
        >
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase">
            <Gavel className="h-3.5 w-3.5" /> Family Sealed Auction
          </span>
          <span className="font-mono-num rounded-full bg-black/25 px-2 py-0.5 text-[11px] font-bold">
            {bidsIn}/{totalEligible} bids in
          </span>
        </div>
        <div className="p-4">
          <h4 className="font-display text-lg font-extrabold text-white">{tile?.name}</h4>
          <p className="text-xs text-slate-400">
            Standard price {formatCurrency(tile?.price ?? 0)} • Highest sealed bid wins!
          </p>

          {!isEligible ? (
            <p className="mt-3 text-xs text-slate-400">Spectating active family auction.</p>
          ) : myBid ? (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2.5 text-xs">
              <span className="text-slate-300">
                Your sealed bid:{' '}
                <strong className="font-mono-num text-emerald-300">
                  {myBid.amount === null ? 'Passed' : formatCurrency(myBid.amount)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onAction({ type: 'FINALIZE_AUCTION', actorId: viewingPlayerId })}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300"
              >
                Close Auction
              </button>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2">
              <input
                type="number"
                min={10}
                max={viewingPlayer?.cash ?? 0}
                step={10}
                value={auctionBidInput}
                onChange={(e) => setAuctionBidInput(e.target.value)}
                className="font-mono-num w-24 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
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
                className="flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Place Sealed Bid (£)
              </button>
              <button
                type="button"
                onClick={() =>
                  onAction({ type: 'SUBMIT_AUCTION_BID', playerId: viewingPlayerId, amount: null })
                }
                className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Pass
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. Not your turn — sleek waiting status card (AI thinking state OR WhatsApp Nudge + Push Ping)
  if (!isMyTurn && activePlayer) {
    const activeTile = BOARD_TILE_MAP[activePlayer.position];
    const isSpectator = !isDemo && !viewingPlayer;
    const canQuickSwitch = isDemo && !isSeatLocked;
    const isAiTurn = Boolean(activePlayer.isAi);
    const aiLevelLabel = activePlayer.aiDifficulty
      ? activePlayer.aiDifficulty.charAt(0).toUpperCase() + activePlayer.aiDifficulty.slice(1)
      : 'AI';

    return (
      <div
        className={`animate-card-reveal mx-auto w-full max-w-md rounded-2xl border p-3.5 shadow-lg ${
          isAiTurn
            ? 'border-sky-400/45 bg-gradient-to-br from-[#16243a] to-[#111927]'
            : 'border-amber-500/35 bg-gradient-to-br from-[#1d2536] to-[#131b2b]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              style={{ borderColor: activePlayer.color }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-slate-950 text-base"
            >
              {activePlayer.token}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p
                  className={`truncate text-xs font-extrabold ${
                    isAiTurn ? 'text-sky-200' : 'text-amber-200'
                  }`}
                >
                  {isAiTurn
                    ? `${activePlayer.name} is making a move…`
                    : isSpectator
                    ? `Spectating • ${activePlayer.name}'s turn`
                    : `Waiting on ${activePlayer.name}'s turn`}
                </p>
                {isAiTurn && (
                  <span className="shrink-0 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-300 uppercase">
                    {aiLevelLabel} AI
                  </span>
                )}
              </div>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <MapPin className={`h-3 w-3 ${isAiTurn ? 'text-sky-400' : 'text-amber-400'}`} />
                {activeTile?.name}
                {!isAiTurn && timeLeft && (
                  <>
                    <span>•</span>
                    <Clock className="h-3 w-3" /> {timeLeft}
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {isAiTurn ? (
          isRolling ? (
            <div className="mt-3 flex items-center justify-center gap-3 rounded-xl border border-sky-400/35 bg-slate-950/75 py-3">
              <TactileDie value={state.lastDice?.die1 ?? 5} rolling size="sm" seedOffset={2} />
              <TactileDie value={state.lastDice?.die2 ?? 4} rolling size="sm" seedOffset={5} />
              <span className="animate-pulse text-xs font-bold text-sky-300">
                {activePlayer.name} rolling…
              </span>
            </div>
          ) : (
            <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/55 px-3 py-2 text-[11px] text-slate-300">
              <span className="h-2 w-2 animate-ping rounded-full bg-sky-400" />
              <span>Playing automatically — your turn is coming right up!</span>
            </div>
          )
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canQuickSwitch && (
              <button
                type="button"
                id="card-switch-player-btn"
                onClick={() => onSwitchToActive(activePlayer.id)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/25"
              >
                <UserCheck className="h-3.5 w-3.5" /> Play as {activePlayer.name}
              </button>
            )}

            {whatsappNudgeUrl && (
              <a
                href={whatsappNudgeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-110"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp {activePlayer.name}
              </a>
            )}

            <button
              type="button"
              onClick={onNudge}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
            >
              <BellRing className="h-3.5 w-3.5 text-amber-400" /> Push Ping
            </button>

            {!isSpectator && (
              <button
                type="button"
                onClick={onOpenTrade}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
              >
                <Handshake className="h-3.5 w-3.5 text-teal-400" /> Trade
              </button>
            )}
          </div>
        )}

        {/* Collapsible Tube preview of YOUR next stops so waiting players stay engaged */}
        {viewingPlayer && !viewingPlayer.isBankrupt && (
          <NextStopsPreview
            state={state}
            rules={rules}
            playerId={viewingPlayerId}
            defaultExpanded={false}
            onInspectTile={onInspectTile}
          />
        )}
      </div>
    );
  }

  if (!viewingPlayer) return null;

  // 4. YOUR TURN — POST_ROLL_ACTION: Interactive London Title Deed ("Do you wanna buy?")
  if (state.turn.phase === 'POST_ROLL_ACTION' && state.pendingDecision) {
    const tile = BOARD_TILE_MAP[state.pendingDecision.tileId];
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const price = state.pendingDecision.price;
    const canAfford = viewingPlayer.cash >= price;

    // Count how many in this colour group player already owns
    const ownedInGroup = group
      ? group.tileIds.filter((id) => state.properties[id]?.ownerId === viewingPlayerId).length
      : 0;
    const totalInGroup = group?.tileIds.length ?? 0;
    const wouldCompleteSet = group !== null && totalInGroup > 0 && ownedInGroup === totalInGroup - 1;

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md overflow-hidden rounded-2xl border-2 border-emerald-400/80 bg-[#f9faf7] text-slate-900 shadow-[0_16px_40px_-10px_rgba(16,185,129,0.45)]">
        {/* Authentic London Deed Header */}
        <div
          style={{
            backgroundColor: group?.hex ?? '#1e293b',
            color: group?.textHex ?? '#ffffff',
          }}
          className="px-4 py-3 text-center"
        >
          <p className="text-[10px] font-extrabold tracking-[0.22em] uppercase opacity-90">
            Unowned {tile?.kind === 'station' ? 'Station' : tile?.kind === 'utility' ? 'Utility' : 'London Street'} • For Sale!
          </p>
          <h3 className="font-display mt-0.5 text-2xl font-extrabold tracking-tight">
            {tile?.name}
          </h3>
        </div>

        <div className="p-4">
          {wouldCompleteSet && (
            <div className="mb-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/70 bg-gradient-to-r from-amber-50 via-yellow-50 to-emerald-50 px-3 py-1.5 text-xs font-extrabold text-amber-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Buying this completes your {group?.label} set!
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
            <div>
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Purchase Price
              </span>
              <p className="font-mono-num text-xl font-extrabold text-slate-900">
                {formatCurrency(price)}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Your Cash
              </span>
              <p
                className={`font-mono-num text-sm font-extrabold ${
                  canAfford ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatCurrency(viewingPlayer.cash)}
              </p>
              {group && (
                <p className="text-[10px] font-semibold text-slate-500">
                  You own {ownedInGroup}/{totalInGroup} {group.label}
                </p>
              )}
            </div>
          </div>

          {/* Quick Rent Snapshot */}
          {tile?.kind === 'property' && tile.rentTiers && (
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
              <div className="rounded-lg bg-slate-100 px-2 py-1.5">
                <span className="block text-[9px] font-bold text-slate-500 uppercase">Base Rent</span>
                <strong className="font-mono-num text-slate-900">{formatCurrency(tile.rentTiers[0])}</strong>
              </div>
              <div className="rounded-lg bg-slate-100 px-2 py-1.5">
                <span className="block text-[9px] font-bold text-slate-500 uppercase">1 House</span>
                <strong className="font-mono-num text-slate-900">{formatCurrency(tile.rentTiers[1])}</strong>
              </div>
              <div className="rounded-lg bg-slate-100 px-2 py-1.5">
                <span className="block text-[9px] font-bold text-slate-500 uppercase">Hotel</span>
                <strong className="font-mono-num text-slate-900">{formatCurrency(tile.rentTiers[5])}</strong>
              </div>
            </div>
          )}

          {tile?.kind === 'station' && (
            <p className="mt-2 text-center text-xs font-medium text-slate-600">
              Rent scales with stations owned: <strong>£25 → £50 → £100 → £200</strong>
            </p>
          )}

          {tile?.kind === 'utility' && (
            <p className="mt-2 text-center text-xs font-medium text-slate-600">
              Rent is <strong>4× dice roll</strong> (or <strong>10×</strong> if you own both utilities)
            </p>
          )}

          {/* Decision Buttons */}
          <div className="mt-3.5 flex items-center gap-2">
            <button
              type="button"
              id="card-buy-property-btn"
              disabled={!canAfford}
              onClick={() => onAction({ type: 'BUY_PROPERTY', playerId: viewingPlayerId })}
              className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              Buy for {formatCurrency(price)}
            </button>
            <button
              type="button"
              id="card-pass-property-btn"
              onClick={() => onAction({ type: 'PASS_PROPERTY', playerId: viewingPlayerId })}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
            >
              {rules.auctionsEnabled ? 'Auction' : 'Pass'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. YOUR TURN — DEBT_RESOLUTION
  if (state.turn.phase === 'DEBT_RESOLUTION' && state.pendingDebt) {
    const debt = state.pendingDebt;
    const creditor =
      debt.creditorId === 'bank'
        ? 'the Bank'
        : state.players.find((p) => p.id === debt.creditorId)?.name ?? 'Owner';
    const shortBy = Math.max(0, debt.amount - viewingPlayer.cash);

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md rounded-2xl border-2 border-rose-500/80 bg-gradient-to-br from-rose-950/90 via-slate-900 to-slate-950 p-4 shadow-2xl">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-extrabold text-rose-200">
              You owe {formatCurrency(debt.amount)} to {creditor}
            </h4>
            <p className="mt-0.5 text-xs text-slate-300">
              {debt.reason} • Your cash:{' '}
              <strong className="font-mono-num text-white">{formatCurrency(viewingPlayer.cash)}</strong>
              {shortBy > 0 && (
                <span className="ml-1 font-bold text-rose-300">
                  (Need {formatCurrency(shortBy)} more)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={shortBy > 0}
            onClick={() => onAction({ type: 'PAY_DEBT', playerId: viewingPlayerId })}
            className="flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
          >
            Pay {formatCurrency(debt.amount)}
          </button>
          <button
            type="button"
            onClick={onOpenManage}
            className="rounded-xl bg-slate-700 px-3 py-2 text-xs font-bold text-white hover:bg-slate-600"
          >
            Mortgage / Sell
          </button>
          <button
            type="button"
            onClick={() => onAction({ type: 'DECLARE_BANKRUPTCY', playerId: viewingPlayerId })}
            className="rounded-xl border border-rose-500/60 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900"
          >
            Bankrupt
          </button>
        </div>
      </div>
    );
  }

  // 6. YOUR TURN — ROLL_REQUIRED (Normal or In Jail)
  if (state.turn.phase === 'ROLL_REQUIRED') {
    const currentTile = BOARD_TILE_MAP[viewingPlayer.position];

    if (viewingPlayer.inJail) {
      return (
        <div className="animate-card-reveal mx-auto w-full max-w-md rounded-2xl border-2 border-orange-400/75 bg-gradient-to-br from-orange-950/75 via-[#182234] to-[#111927] p-4 shadow-xl">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-white">
                You&apos;re in Jail, {viewingPlayer.name} (Attempt {viewingPlayer.jailTurns + 1}/3)
              </h4>
              <p className="text-xs text-slate-300">
                Pay £50 bail, use a Jail Free card, or roll doubles to break out.
              </p>
            </div>
          </div>

          {isRolling ? (
            <div className="mt-3.5 flex flex-col items-center gap-2 rounded-xl border border-orange-400/40 bg-slate-950/75 py-4">
              <div className="flex items-center gap-4">
                <TactileDie value={state.lastDice?.die1 ?? 4} rolling size="lg" seedOffset={2} />
                <TactileDie value={state.lastDice?.die2 ?? 4} rolling size="lg" seedOffset={5} />
              </div>
              <span className="animate-pulse text-xs font-extrabold tracking-wide text-orange-300">
                Rolling for doubles…
              </span>
            </div>
          ) : (
            <div className="mt-3.5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isRolling}
                onClick={() => onAction({ type: 'ROLL_DICE', playerId: viewingPlayerId })}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Dice5 className="h-4 w-4" /> Roll for Doubles
              </button>
              <button
                type="button"
                disabled={viewingPlayer.cash < 50}
                onClick={() => onAction({ type: 'PAY_JAIL_FINE', playerId: viewingPlayerId })}
                className="rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
              >
                Pay £50
              </button>
              {viewingPlayer.getOutOfJailCards > 0 && (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'USE_JAIL_CARD', playerId: viewingPlayerId })}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Use Card
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-br from-emerald-950/55 via-[#162235] to-[#111927] p-4 shadow-[0_14px_34px_-12px_rgba(16,185,129,0.45)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              style={{ borderColor: viewingPlayer.color }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-slate-950 text-base"
            >
              {viewingPlayer.token}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold tracking-wide text-emerald-300 uppercase">
                {state.extraRollEarned ? 'Doubles Bonus Roll!' : 'Your Turn to Roll'}
              </p>
              <p className="truncate text-xs text-slate-300">
                Currently at{' '}
                <button
                  type="button"
                  onClick={() => onInspectTile(viewingPlayer.position)}
                  className="font-bold text-white underline decoration-slate-500 underline-offset-2 hover:text-emerald-300"
                >
                  {currentTile?.name}
                </button>{' '}
                • Cash{' '}
                <strong className="font-mono-num text-emerald-300">
                  {formatCurrency(viewingPlayer.cash)}
                </strong>
              </p>
            </div>
          </div>
        </div>

        {/* First Lap Before Buying notice */}
        {rules.requireFirstLapBeforeBuying && (viewingPlayer.lapsCompleted ?? 0) < 1 && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/12 px-3 py-1.5 text-[11px] font-bold text-sky-200">
            <span>🏁</span>
            <span>Lap 1 warm-up — complete one full round past GO to unlock buying!</span>
          </div>
        )}

        {/* High-tension warning on 2 consecutive doubles */}
        {viewingPlayer.consecutiveDoubles === 2 && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200">
            <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>2nd consecutive double — one more double sends you straight to Jail!</span>
          </div>
        )}

        {/* Inline Live 3D Roll Theatre OR Pre-Roll Tube Preview + CTA */}
        {isRolling ? (
          <div className="mt-3.5 flex flex-col items-center gap-2.5 rounded-xl border border-emerald-400/40 bg-slate-950/80 py-5 shadow-inner">
            <div className="flex items-center gap-4">
              <TactileDie value={state.lastDice?.die1 ?? 6} rolling size="lg" seedOffset={1} />
              <TactileDie value={state.lastDice?.die2 ?? 5} rolling size="lg" seedOffset={4} />
            </div>
            <span className="animate-pulse text-xs font-extrabold tracking-wide text-emerald-300">
              Rolling across London…
            </span>
          </div>
        ) : (
          <>
            <NextStopsPreview
              state={state}
              rules={rules}
              playerId={viewingPlayerId}
              defaultExpanded
              onInspectTile={onInspectTile}
            />

            <button
              type="button"
              id="card-roll-dice-btn"
              disabled={isRolling}
              onClick={() => onAction({ type: 'ROLL_DICE', playerId: viewingPlayerId })}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              <Dice5 className="h-5 w-5" />
              {state.extraRollEarned ? 'ROLL DOUBLES AGAIN' : 'ROLL DICE'}
            </button>
          </>
        )}
      </div>
    );
  }

  // 7. YOUR TURN — TURN_COMPLETE: Inline "Build on Your Monopolies?" + End Turn!
  const buildableMonopolies = STREET_COLOR_GROUPS.filter((grp) =>
    ownsFullColorGroup(state, viewingPlayerId, grp)
  );
  const buildableTiles = buildableMonopolies.flatMap((grp) =>
    COLOR_GROUP_META[grp].tileIds
      .map((tileId) => ({
        tileId,
        tile: BOARD_TILE_MAP[tileId],
        prop: state.properties[tileId],
        check: canBuildHouseOnTile(state, viewingPlayerId, tileId, rules),
      }))
      .filter((item) => item.check.allowed)
  );

  const nextActive = (() => {
    const idx = state.players.findIndex((p) => p.id === viewingPlayerId);
    for (let o = 1; o <= state.players.length; o += 1) {
      const cand = state.players[(idx + o) % state.players.length];
      if (!cand.isBankrupt) return cand;
    }
    return null;
  })();

  return (
    <div className="animate-card-reveal mx-auto w-full max-w-md rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-br from-[#162830] via-[#152134] to-[#111927] p-4 shadow-[0_14px_34px_-12px_rgba(16,185,129,0.4)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
          <h4 className="text-sm font-extrabold text-white">
            {buildableTiles.length > 0 ? 'Want to build before ending your turn?' : 'Ready to wrap up your turn?'}
          </h4>
        </div>
        <span className="font-mono-num text-xs font-bold text-emerald-300">
          {formatCurrency(viewingPlayer.cash)}
        </span>
      </div>

      {/* Inline Quick-Build Monopoly Streets */}
      {buildableTiles.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {buildableTiles.slice(0, 3).map(({ tileId, tile, prop }) => {
            const group = tile.group ? COLOR_GROUP_META[tile.group] : null;
            return (
              <div
                key={tileId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-950/65 px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: group?.hex ?? '#10b981' }}
                    className="h-3.5 w-3.5 shrink-0 rounded-sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{tile.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {prop.houses === 0 ? 'No houses' : `${prop.houses} ${prop.houses === 1 ? 'house' : 'houses'}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAction({ type: 'BUILD_HOUSE', playerId: viewingPlayerId, tileId })
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
                >
                  <Plus className="h-3 w-3" />
                  {prop.houses === 4 ? 'Hotel' : 'House'} ({formatCurrency(tile.houseCost ?? 0)})
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          id="card-end-turn-btn"
          onClick={() => onAction({ type: 'END_TURN', playerId: viewingPlayerId })}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98]"
        >
          <Check className="h-4.5 w-4.5" />
          End Turn {nextActive ? `→ ${nextActive.name}` : ''}
        </button>
        <button
          type="button"
          onClick={onOpenManage}
          title="Manage Deeds"
          className="rounded-xl border border-slate-700 bg-slate-800/80 p-2.5 text-slate-200 hover:bg-slate-700"
        >
          <Building2 className="h-4 w-4 text-emerald-400" />
        </button>
        <button
          type="button"
          onClick={onOpenTrade}
          title="Propose Trade"
          className="rounded-xl border border-slate-700 bg-slate-800/80 p-2.5 text-slate-200 hover:bg-slate-700"
        >
          <Handshake className="h-4 w-4 text-teal-400" />
        </button>
      </div>
    </div>
  );
};
