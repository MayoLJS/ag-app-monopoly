import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BellRing,
  Building2,
  Check,
  Flame,
  Gavel,
  HelpCircle,
  KeyRound,
  Landmark,
  Lock,
  Receipt,
  RefreshCw,
  Skull,
  Sparkles,
} from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META } from '../games/monopoly/boardData';
import { evaluateTradeFairness } from '../games/monopoly/tradeIntelligence';
import type { MonopolyAction, MonopolyGameState, MonopolyPlayer, TradeOffer } from '../games/monopoly/types';
import type { ActivityEvent } from '../types/core';
import { formatCurrency, formatRelativeTime } from '../utils/formatters';
import { TactileDie } from './DiceDisplay';
import { TubeJourneyTrack } from './TubeJourneyTrack';

const QUICK_REACTIONS = ['🔥', '💸', '😂', '😱', '👏'] as const;

interface ReactionRowProps {
  reactions?: Record<string, string[]>;
  viewingPlayerId: string;
  surface?: 'dark' | 'light';
  onReact: (emoji: string) => void;
}

export const ReactionRow: React.FC<ReactionRowProps> = ({
  reactions,
  viewingPlayerId,
  surface = 'dark',
  onReact,
}) => {
  const [poppedEmoji, setPoppedEmoji] = useState<string | null>(null);
  const activeEntries = Object.entries(reactions ?? {}).filter(([, ids]) => ids.length > 0);
  const isLight = surface === 'light';

  const handleReactClick = (e: React.MouseEvent, emoji: string) => {
    e.stopPropagation();
    setPoppedEmoji(emoji);
    window.setTimeout(() => setPoppedEmoji((cur) => (cur === emoji ? null : cur)), 280);
    onReact(emoji);
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      {activeEntries.map(([emoji, ids]) => {
        const reacted = ids.includes(viewingPlayerId);
        return (
          <button
            key={emoji}
            type="button"
            onClick={(e) => handleReactClick(e, emoji)}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
              poppedEmoji === emoji ? 'animate-reaction-pop' : ''
            } ${
              isLight
                ? reacted
                  ? 'border-emerald-600/60 bg-emerald-100 text-emerald-900'
                  : 'border-slate-300 bg-slate-100 text-slate-800 hover:border-slate-400'
                : reacted
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500'
            }`}
          >
            <span>{emoji}</span>
            <span className="font-mono-num text-[10px]">{ids.length}</span>
          </button>
        );
      })}
      <div className="flex items-center gap-0.5 opacity-70 transition hover:opacity-100">
        {QUICK_REACTIONS.filter((e) => !(reactions && reactions[e]?.length)).map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={(e) => handleReactClick(e, emoji)}
            aria-label={`React with ${emoji}`}
            className={`rounded-full px-1 py-0.5 text-[11px] transition hover:scale-125 active:scale-95 ${
              isLight ? 'hover:bg-slate-200/80' : 'hover:bg-slate-800'
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};

interface ChatGameCardProps {
  event: ActivityEvent;
  state: MonopolyGameState;
  viewingPlayerId: string;
  isFresh?: boolean;
  onInspectTile: (tileId: number) => void;
  onAction: (action: MonopolyAction) => { ok: boolean; error?: string };
  onCounterTrade: (trade: TradeOffer) => void;
  onReact: (emoji: string) => void;
}

export const ChatGameCard: React.FC<ChatGameCardProps> = ({
  event,
  state,
  viewingPlayerId,
  isFresh = false,
  onInspectTile,
  onAction,
  onCounterTrade,
  onReact,
}) => {
  const playersById: Record<string, MonopolyPlayer> = Object.fromEntries(
    state.players.map((p) => [p.id, p])
  );
  const actor = event.actorId ? playersById[event.actorId] : undefined;
  const meta = event.meta ?? {};

  // 1. Subtle centered pill for turn handoffs, system notices, and nudges
  if (event.type === 'turn' || event.type === 'system' || event.type === 'nudge') {
    const isLong = event.message.length > 72;
    return (
      <div className="my-2 flex justify-center">
        <div
          className={`inline-flex max-w-[94%] ${
            isLong
              ? 'flex-col items-center gap-1 rounded-2xl px-3.5 py-2'
              : 'flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full px-3 py-1'
          } border text-[11px] font-semibold ${
            event.type === 'nudge'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
              : 'border-slate-700/70 bg-slate-900/70 text-slate-400'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-center leading-snug">
            {event.type === 'nudge' && <BellRing className="h-3 w-3 shrink-0 text-amber-400" />}
            <span>{event.message}</span>
          </span>
          <span className="shrink-0 whitespace-nowrap text-[10px] text-slate-500">
            {isLong ? formatRelativeTime(event.timestamp) : `• ${formatRelativeTime(event.timestamp)}`}
          </span>
        </div>
      </div>
    );
  }

  // 2. Dice & Animated London Tube Movement Journey Card
  if (event.type === 'roll' && typeof meta.die1 === 'number' && typeof meta.die2 === 'number') {
    const die1 = meta.die1 as number;
    const die2 = meta.die2 as number;
    const total = (meta.total as number) ?? die1 + die2;
    const isDouble = Boolean(meta.isDouble);
    const fromTileId = typeof meta.fromTileId === 'number' ? (meta.fromTileId as number) : undefined;
    const toTileId =
      typeof meta.toTileId === 'number'
        ? (meta.toTileId as number)
        : event.tileId !== undefined
        ? event.tileId
        : undefined;
    const toTile = toTileId !== undefined ? BOARD_TILE_MAP[toTileId] : undefined;
    const toGroup = toTile?.group ? COLOR_GROUP_META[toTile.group] : null;
    const passedGo = Boolean(meta.passedGo);
    const goAmount = (meta.goAmount as number) ?? 200;

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div
          className={`overflow-hidden rounded-2xl border bg-gradient-to-br from-[#1b273b] via-[#152033] to-[#111927] p-3.5 shadow-[0_10px_28px_-10px_rgba(2,6,23,0.8)] ${
            isDouble ? 'border-amber-400/55' : 'border-slate-700/80'
          }`}
        >
          {/* Header + Tactile Dice */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {actor && (
                <span
                  style={{ borderColor: actor.color }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 bg-slate-950 text-sm"
                >
                  {actor.token}
                </span>
              )}
              <div className="min-w-0">
                <span className="text-xs font-extrabold text-white">
                  {actor?.name ?? 'Player'} rolled{' '}
                  <span className="font-mono-num text-emerald-300">{total}</span>
                </span>
                {isDouble && (
                  <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-amber-300 uppercase">
                    <Sparkles className="h-2.5 w-2.5" /> Doubles!
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <TactileDie value={die1} settled={isFresh} highlightDouble={isDouble} size="sm" />
              <TactileDie value={die2} settled={isFresh} highlightDouble={isDouble} size="sm" />
            </div>
          </div>

          {/* Spacious London Tube Journey Track */}
          <div className="mt-3">
            {fromTileId !== undefined && toTileId !== undefined ? (
              <TubeJourneyTrack
                fromTileId={fromTileId}
                toTileId={toTileId}
                steps={total}
                playerToken={actor?.token ?? '🎲'}
                playerColor={actor?.color ?? '#10b981'}
                passedGo={passedGo}
                goAmount={goAmount}
                animate={isFresh}
                onInspectTile={onInspectTile}
              />
            ) : toTile ? (
              <button
                type="button"
                onClick={() => onInspectTile(toTile.id)}
                className="flex w-full items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/65 px-3 py-2 text-left transition hover:opacity-90"
              >
                {toGroup && (
                  <span
                    style={{ backgroundColor: toGroup.hex }}
                    className="h-3.5 w-3.5 shrink-0 rounded-sm ring-1 ring-white/40"
                  />
                )}
                <span className="font-display truncate text-sm font-extrabold text-white">
                  {toTile.name}
                </span>
              </button>
            ) : null}
          </div>

          <div className="mt-1 flex items-center justify-between">
            <ReactionRow
              reactions={event.reactions}
              viewingPlayerId={viewingPlayerId}
              onReact={onReact}
            />
            <span className="mt-2 shrink-0 text-[10px] text-slate-500">
              {formatRelativeTime(event.timestamp)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 3. London Title Deed Purchase Card with SOLD Stamp & Monopoly Celebration
  if (event.type === 'purchase' && meta.kind === 'purchase' && event.tileId !== undefined) {
    const tile = BOARD_TILE_MAP[event.tileId];
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const completedSet = Boolean(meta.completedSet);

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div
          className={`rounded-2xl p-[1.5px] ${
            completedSet
              ? 'monopoly-shimmer-border shadow-[0_14px_34px_-10px_rgba(251,191,36,0.5)]'
              : ''
          }`}
        >
          <div
            onClick={() => tile && onInspectTile(tile.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && tile) onInspectTile(tile.id);
            }}
            className="relative cursor-pointer overflow-hidden rounded-[15px] border border-slate-600/80 bg-[#f8faf6] text-slate-900 shadow-[0_12px_28px_-10px_rgba(2,6,23,0.85)] transition hover:brightness-[1.02]"
          >
            <div
              style={{
                backgroundColor: group?.hex ?? '#1e293b',
                color: group?.textHex ?? '#ffffff',
              }}
              className="flex items-center justify-between px-4 py-2"
            >
              <span className="text-[10px] font-extrabold tracking-[0.2em] uppercase opacity-90">
                Title Deed Acquired
              </span>
              <span className="font-mono-num rounded-full bg-black/20 px-2 py-0.5 text-xs font-extrabold">
                {formatCurrency(event.amount ?? tile?.price ?? 0)}
              </span>
            </div>
            <div className="relative p-3.5">
              {/* Crisp angled SOLD rubber stamp */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-2.5 right-3 rounded-md border-2 border-emerald-700/75 bg-emerald-50/90 px-2 py-0.5 text-[10px] font-black tracking-[0.22em] text-emerald-800 uppercase shadow-xs ${
                  isFresh ? 'animate-deed-stamp' : '-rotate-11 opacity-85'
                }`}
              >
                SOLD
              </div>

              <div className="flex items-center justify-between gap-2 pr-14">
                <div>
                  <h4 className="font-display text-lg font-extrabold tracking-tight text-slate-900">
                    {tile?.name}
                  </h4>
                  <p className="text-xs font-semibold text-slate-600">
                    Bought by{' '}
                    <strong className="text-slate-900">
                      {actor?.token} {actor?.name}
                    </strong>{' '}
                    <span className="font-normal text-slate-400">
                      • {formatRelativeTime(event.timestamp)}
                    </span>
                  </p>
                </div>
              </div>

              {completedSet && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/70 bg-gradient-to-r from-amber-100 to-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-900 shadow-xs">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" /> Full Colour Set Complete — Ready to Build!
                </div>
              )}

              <div className="mt-1">
                <ReactionRow
                  reactions={event.reactions}
                  viewingPlayerId={viewingPlayerId}
                  surface="light"
                  onReact={onReact}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. Chance & Community Chest Illustrated Card (3D flip reveal on fresh draw!)
  if (event.type === 'card' && meta.kind === 'card') {
    const isChance = meta.deck === 'chance';
    const cardTitle = (meta.cardTitle as string) ?? (isChance ? 'Chance' : 'Community Chest');
    const cardText = (meta.cardText as string) ?? event.message;
    const delta = typeof meta.delta === 'number' ? meta.delta : undefined;

    return (
      <div className="card-flip-perspective mx-auto w-full max-w-md">
        <div
          className={`${
            isFresh ? 'animate-card-flip-3d' : 'animate-card-reveal'
          } overflow-hidden rounded-2xl border p-4 shadow-[0_12px_30px_-10px_rgba(2,6,23,0.85)] ${
            isChance
              ? 'border-amber-300/60 bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 text-slate-950'
              : 'border-sky-300/60 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-widest uppercase ${
                isChance ? 'bg-slate-950/15 text-slate-950' : 'bg-white/15 text-white'
              }`}
            >
              {isChance ? <HelpCircle className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
              {isChance ? 'Chance Card' : 'Community Chest'}
            </span>
            <span className={`text-[10px] font-semibold ${isChance ? 'text-slate-900/75' : 'text-sky-100/80'}`}>
              {actor?.token} {actor?.name} • {formatRelativeTime(event.timestamp)}
            </span>
          </div>

          <h4 className="font-display mt-2.5 text-lg font-extrabold tracking-tight">
            {cardTitle}
          </h4>
          <p className={`mt-0.5 text-xs leading-relaxed font-medium ${isChance ? 'text-slate-950/85' : 'text-sky-50/90'}`}>
            {cardText}
          </p>

          {delta !== undefined && (
            <div
              className={`font-mono-num mt-2.5 inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                isChance ? 'bg-slate-950 text-amber-300' : 'bg-slate-950/35 text-white'
              }`}
            >
              {delta >= 0 ? `+${formatCurrency(delta)}` : formatCurrency(delta)}
            </div>
          )}

          <div className="mt-1">
            <ReactionRow
              reactions={event.reactions}
              viewingPlayerId={viewingPlayerId}
              onReact={onReact}
            />
          </div>
        </div>
      </div>
    );
  }

  // 5. Rent & Tax Receipt Card (with subtle impact shake on heavy rent!)
  if ((event.type === 'rent' || event.type === 'tax') && event.amount && event.amount > 0) {
    const isTax = event.type === 'tax';
    const isHeavy = event.amount >= 200;
    const tile = event.tileId !== undefined ? BOARD_TILE_MAP[event.tileId] : undefined;
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const creditorName = (meta.creditorName as string) ?? 'Bank';
    const creditorToken = (meta.creditorToken as string) ?? '🏦';
    const toFreeParking = Boolean(meta.toFreeParking);

    return (
      <div
        className={`mx-auto w-full max-w-md ${
          isFresh && isHeavy ? 'animate-rent-shake' : 'animate-card-reveal'
        }`}
      >
        <div
          className={`overflow-hidden rounded-2xl border bg-gradient-to-br from-[#231928] via-[#1c1a2c] to-[#151c2d] p-3.5 shadow-lg ${
            isHeavy
              ? 'border-rose-500/65 shadow-[0_12px_30px_-10px_rgba(244,63,94,0.4)]'
              : 'border-rose-500/35'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                {isTax ? <Landmark className="h-4 w-4" /> : <Receipt className="h-4 w-4" />}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold text-rose-200">
                    {isTax ? 'Tax Paid' : 'Auto-Rent Paid'}
                  </p>
                  {isHeavy && !isTax && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1.5 py-0.2 text-[9px] font-extrabold text-rose-300 uppercase">
                      <Flame className="h-2.5 w-2.5" /> Big Hit
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  {actor?.token} {actor?.name} → {isTax ? '🏦 Bank' : `${creditorToken} ${creditorName}`}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span
                className={`font-mono-num text-base font-extrabold text-rose-400 ${
                  isFresh ? 'animate-token-pop inline-block' : ''
                }`}
              >
                -{formatCurrency(event.amount)}
              </span>
              <p className="text-[10px] text-slate-500">{formatRelativeTime(event.timestamp)}</p>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-700/80 pt-2 text-[11px]">
            {tile ? (
              <button
                type="button"
                onClick={() => onInspectTile(tile.id)}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-200 hover:text-white"
              >
                {group && (
                  <span style={{ backgroundColor: group.hex }} className="h-2.5 w-2.5 rounded-xs" />
                )}
                {tile.name}
              </button>
            ) : (
              <span className="text-slate-400">{(meta.reason as string) ?? event.message}</span>
            )}
            {toFreeParking && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                🅿️ Added to Free Parking Pot
              </span>
            )}
          </div>

          <ReactionRow
            reactions={event.reactions}
            viewingPlayerId={viewingPlayerId}
            onReact={onReact}
          />
        </div>
      </div>
    );
  }

  // 6. House / Hotel Development Card
  if (event.type === 'build' && event.tileId !== undefined) {
    const tile = BOARD_TILE_MAP[event.tileId];
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const houses = typeof meta.houses === 'number' ? meta.houses : state.properties[event.tileId]?.houses ?? 1;

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div
          onClick={() => tile && onInspectTile(tile.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && tile) onInspectTile(tile.id);
          }}
          className="cursor-pointer rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-[#162729] to-[#172234] p-3.5 shadow-lg transition hover:border-emerald-400/55"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={{ backgroundColor: group?.hex ?? '#10b981' }}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                  isFresh ? 'animate-token-pop' : ''
                }`}
              >
                <Building2 className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">{event.message}</p>
                <div className="mt-1 flex items-center gap-1">
                  {houses >= 5 ? (
                    <span
                      className={`rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white ${
                        isFresh ? 'animate-token-pop' : ''
                      }`}
                    >
                      🏨 HOTEL
                    </span>
                  ) : (
                    Array.from({ length: Math.max(0, houses) }).map((_, i) => (
                      <span
                        key={i}
                        className={`text-xs leading-none ${isFresh ? 'animate-token-pop' : ''}`}
                      >
                        🏠
                      </span>
                    ))
                  )}
                  <span className="ml-1 text-[10px] text-slate-400">
                    {formatRelativeTime(event.timestamp)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <ReactionRow
            reactions={event.reactions}
            viewingPlayerId={viewingPlayerId}
            onReact={onReact}
          />
        </div>
      </div>
    );
  }

  // 7. Inline Interactive Trade Offer Card!
  if (event.type === 'trade' && typeof meta.tradeId === 'string') {
    const trade = state.trades.find((t) => t.id === meta.tradeId);
    if (trade) {
      const from = playersById[trade.fromPlayerId];
      const to = playersById[trade.toPlayerId];
      const isRecipient = trade.toPlayerId === viewingPlayerId;
      const isSender = trade.fromPlayerId === viewingPlayerId;
      const fairness = evaluateTradeFairness(state, trade);

      const handleQuickCounterMoreCash = (extraCash: number) => {
        if (!from) return;
        const requestedCash = Math.min(from.cash, trade.offerCash + extraCash);
        onAction({
          type: 'PROPOSE_TRADE',
          fromPlayerId: viewingPlayerId,
          toPlayerId: trade.fromPlayerId,
          offerTileIds: [...trade.requestTileIds],
          offerCash: trade.requestCash,
          offerJailCards: trade.requestJailCards,
          requestTileIds: [...trade.offerTileIds],
          requestCash: requestedCash,
          requestJailCards: trade.offerJailCards,
          note: `Make it +${formatCurrency(extraCash)} more cash and we have a deal!`,
          replacesTradeId: trade.id,
        });
      };

      const canAsk50 = Boolean(from && from.cash >= trade.offerCash + 50);
      const canAsk100 = Boolean(from && from.cash >= trade.offerCash + 100);

      return (
        <div className="animate-card-reveal mx-auto w-full max-w-md">
          <div className="overflow-hidden rounded-2xl border border-teal-400/45 bg-gradient-to-br from-[#142a32] via-[#152236] to-[#111b2c] p-3.5 shadow-[0_12px_30px_-10px_rgba(2,6,23,0.85)]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-300">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {from?.token} {from?.name} ⇄ {to?.token} {to?.name}
              </span>
              <div className="flex items-center gap-1.5">
                {fairness.fromGivesValue + fairness.toGivesValue > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                      fairness.verdict === 'balanced'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : fairness.verdict === 'slight_edge'
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    ⚖️ {fairness.label}
                  </span>
                )}
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    trade.status === 'pending'
                      ? 'bg-amber-400/20 text-amber-300'
                      : trade.status === 'accepted'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-700 text-slate-400'
                  }`}
                >
                  {trade.status}
                </span>
              </div>
            </div>

            {(fairness.completesForFrom.length > 0 || fairness.completesForTo.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {fairness.completesForFrom.map((grp) => (
                  <span
                    key={`from-${grp}`}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200"
                  >
                    <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                    Completes {from?.name}&apos;s {COLOR_GROUP_META[grp].label} set
                  </span>
                ))}
                {fairness.completesForTo.map((grp) => (
                  <span
                    key={`to-${grp}`}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
                  >
                    <Sparkles className="h-2.5 w-2.5 text-emerald-300" />
                    Completes {to?.name}&apos;s {COLOR_GROUP_META[grp].label} set
                  </span>
                ))}
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-2.5">
                <p className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                  {from?.name} Gives
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {trade.offerTileIds.map((tid) => {
                    const t = BOARD_TILE_MAP[tid];
                    const hex = t.group ? COLOR_GROUP_META[t.group].hex : '#64748b';
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onInspectTile(tid)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-slate-700"
                      >
                        <span style={{ backgroundColor: hex }} className="h-2 w-2 rounded-xs" />
                        {t.shortName}
                      </button>
                    );
                  })}
                  {trade.offerCash > 0 && (
                    <span className="font-mono-num rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      {formatCurrency(trade.offerCash)}
                    </span>
                  )}
                  {trade.offerJailCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      <KeyRound className="h-2.5 w-2.5" /> Jail Card
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-2.5">
                <p className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                  {to?.name} Gives
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {trade.requestTileIds.map((tid) => {
                    const t = BOARD_TILE_MAP[tid];
                    const hex = t.group ? COLOR_GROUP_META[t.group].hex : '#64748b';
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onInspectTile(tid)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-slate-700"
                      >
                        <span style={{ backgroundColor: hex }} className="h-2 w-2 rounded-xs" />
                        {t.shortName}
                      </button>
                    );
                  })}
                  {trade.requestCash > 0 && (
                    <span className="font-mono-num rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      {formatCurrency(trade.requestCash)}
                    </span>
                  )}
                  {trade.requestJailCards > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      <KeyRound className="h-2.5 w-2.5" /> Jail Card
                    </span>
                  )}
                </div>
              </div>
            </div>

            {trade.note && (
              <p className="mt-2 rounded-lg bg-slate-900/75 px-2.5 py-1.5 text-[11px] text-slate-300 italic">
                &ldquo;{trade.note}&rdquo;
              </p>
            )}

            {trade.status === 'pending' && isRecipient && (
              <div className="mt-3 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onAction({ type: 'ACCEPT_TRADE', playerId: viewingPlayerId, tradeId: trade.id })
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onCounterTrade(trade)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/30"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Counter
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAction({ type: 'DECLINE_TRADE', playerId: viewingPlayerId, tradeId: trade.id })
                    }
                    className="rounded-xl border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Decline
                  </button>
                </div>

                {(canAsk50 || canAsk100) && (
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="font-semibold text-slate-400">Quick counter:</span>
                    {canAsk50 && (
                      <button
                        type="button"
                        onClick={() => handleQuickCounterMoreCash(50)}
                        className="rounded-full border border-teal-500/40 bg-teal-500/10 px-2 py-0.5 font-bold text-teal-200 transition hover:bg-teal-500/25"
                      >
                        Ask +£50
                      </button>
                    )}
                    {canAsk100 && (
                      <button
                        type="button"
                        onClick={() => handleQuickCounterMoreCash(100)}
                        className="rounded-full border border-teal-500/40 bg-teal-500/10 px-2 py-0.5 font-bold text-teal-200 transition hover:bg-teal-500/25"
                      >
                        Ask +£100
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {trade.status === 'pending' && isSender && (
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onAction({ type: 'CANCEL_TRADE', playerId: viewingPlayerId, tradeId: trade.id })
                  }
                  className="text-[11px] font-semibold text-rose-300 hover:underline"
                >
                  Withdraw Offer
                </button>
              </div>
            )}

            <ReactionRow
              reactions={event.reactions}
              viewingPlayerId={viewingPlayerId}
              onReact={onReact}
            />
          </div>
        </div>
      );
    }
  }

  // 8. Jail, Auction, Bankruptcy & Fallback Compact Card
  const isJail = event.type === 'jail';
  const isBankrupt = event.type === 'bankruptcy';
  const isAuction = event.type === 'auction';

  return (
    <div className="animate-card-reveal mx-auto w-full max-w-md">
      <div
        className={`relative overflow-hidden rounded-2xl border p-3 shadow-md ${
          isJail
            ? 'border-orange-500/55 bg-gradient-to-r from-orange-950/65 to-slate-900/95'
            : isBankrupt
            ? 'border-rose-500/50 bg-rose-950/50'
            : isAuction
            ? 'border-amber-500/40 bg-amber-950/35'
            : 'border-slate-700/70 bg-slate-900/75'
        }`}
      >
        {/* Decorative dropping jail bars accent on Jail cards */}
        {isJail && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-3 flex items-stretch gap-2 opacity-20 ${
              isFresh ? 'animate-jail-bars' : ''
            }`}
          >
            <span className="w-[3px] rounded-full bg-orange-300" />
            <span className="w-[3px] rounded-full bg-orange-300" />
            <span className="w-[3px] rounded-full bg-orange-300" />
            <span className="w-[3px] rounded-full bg-orange-300" />
          </div>
        )}

        <div className="relative z-10 flex items-start gap-2.5">
          <div
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              isJail
                ? 'bg-orange-500/20 text-orange-400'
                : isBankrupt
                ? 'bg-rose-500/20 text-rose-400'
                : isAuction
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {isJail ? (
              <Lock className="h-3.5 w-3.5" />
            ) : isBankrupt ? (
              <Skull className="h-3.5 w-3.5" />
            ) : isAuction ? (
              <Gavel className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs leading-relaxed font-semibold text-slate-100">{event.message}</p>
            <span className="mt-0.5 block text-[10px] text-slate-500">
              {formatRelativeTime(event.timestamp)}
            </span>
          </div>
        </div>
        <div className="relative z-10">
          <ReactionRow
            reactions={event.reactions}
            viewingPlayerId={viewingPlayerId}
            onReact={onReact}
          />
        </div>
      </div>
    </div>
  );
};
