import React from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  Building2,
  Check,
  CheckCircle2,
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
import type { MonopolyAction, MonopolyGameState, MonopolyPlayer, TradeOffer } from '../games/monopoly/types';
import type { ActivityEvent } from '../types/core';
import { formatCurrency, formatRelativeTime } from '../utils/formatters';

const QUICK_REACTIONS = ['🔥', '😂', '😱', '👏'] as const;

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const MiniDie: React.FC<{ value: number; isDouble?: boolean }> = ({ value, isDouble }) => {
  const safeVal = Math.max(1, Math.min(6, value));
  const pips = PIP_LAYOUTS[safeVal] ?? [4];
  return (
    <div
      className={`grid h-9 w-9 grid-cols-3 grid-rows-3 place-items-center rounded-lg border-2 bg-gradient-to-br from-white via-[#fafaf6] to-[#e6e3d8] p-1 shadow-[0_3px_8px_rgba(2,6,23,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] ${
        isDouble ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-slate-300'
      }`}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${
            pips.includes(i)
              ? safeVal === 1
                ? 'bg-red-600'
                : 'bg-slate-900'
              : 'opacity-0'
          }`}
        />
      ))}
    </div>
  );
};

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
  const activeEntries = Object.entries(reactions ?? {}).filter(([, ids]) => ids.length > 0);
  const isLight = surface === 'light';
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      {activeEntries.map(([emoji, ids]) => {
        const reacted = ids.includes(viewingPlayerId);
        return (
          <button
            key={emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReact(emoji);
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition ${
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
      <div className="flex items-center gap-0.5 opacity-65 transition hover:opacity-100">
        {QUICK_REACTIONS.filter((e) => !(reactions && reactions[e]?.length)).map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReact(emoji);
            }}
            aria-label={`React with ${emoji}`}
            className={`rounded-full px-1 py-0.5 text-[11px] transition hover:scale-125 ${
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
  onInspectTile: (tileId: number) => void;
  onAction: (action: MonopolyAction) => { ok: boolean; error?: string };
  onCounterTrade: (trade: TradeOffer) => void;
  onReact: (emoji: string) => void;
}

export const ChatGameCard: React.FC<ChatGameCardProps> = ({
  event,
  state,
  viewingPlayerId,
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
    return (
      <div className="my-2 flex justify-center">
        <div
          className={`inline-flex max-w-[92%] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
            event.type === 'nudge'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
              : 'border-slate-700/70 bg-slate-900/70 text-slate-400'
          }`}
        >
          {event.type === 'nudge' && <BellRing className="h-3 w-3 text-amber-400" />}
          <span className="text-center">{event.message}</span>
          <span className="text-[10px] text-slate-500">• {formatRelativeTime(event.timestamp)}</span>
        </div>
      </div>
    );
  }

  // 2. Dice & Movement Journey Card
  if (event.type === 'roll' && typeof meta.die1 === 'number' && typeof meta.die2 === 'number') {
    const die1 = meta.die1 as number;
    const die2 = meta.die2 as number;
    const total = (meta.total as number) ?? die1 + die2;
    const isDouble = Boolean(meta.isDouble);
    const fromTile =
      typeof meta.fromTileId === 'number' ? BOARD_TILE_MAP[meta.fromTileId] : undefined;
    const toTile =
      typeof meta.toTileId === 'number'
        ? BOARD_TILE_MAP[meta.toTileId]
        : event.tileId !== undefined
        ? BOARD_TILE_MAP[event.tileId]
        : undefined;
    const toGroup = toTile?.group ? COLOR_GROUP_META[toTile.group] : null;
    const passedGo = Boolean(meta.passedGo);
    const goAmount = (meta.goAmount as number) ?? 200;

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-gradient-to-br from-[#1b273b] via-[#152033] to-[#111927] p-3.5 shadow-[0_10px_28px_-10px_rgba(2,6,23,0.8)]">
          {/* Header */}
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
                  <span className="ml-1.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-amber-300 uppercase">
                    Doubles!
                  </span>
                )}
              </div>
            </div>
            <span className="text-[10px] text-slate-500">{formatRelativeTime(event.timestamp)}</span>
          </div>

          {/* Dice + Route Visual */}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex shrink-0 items-center gap-1.5">
              <MiniDie value={die1} isDouble={isDouble} />
              <MiniDie value={die2} isDouble={isDouble} />
            </div>

            <div className="min-w-0 flex-1 rounded-xl border border-slate-700/70 bg-slate-950/65 px-3 py-2">
              {fromTile && (
                <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
                  <span className="truncate">{fromTile.shortName}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-emerald-400" />
                  <span className="font-mono-num shrink-0 text-slate-300">{total} spaces</span>
                </div>
              )}
              {toTile && (
                <button
                  type="button"
                  onClick={() => onInspectTile(toTile.id)}
                  className="mt-1 flex w-full items-center gap-2 text-left transition hover:opacity-85"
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
              )}
            </div>
          </div>

          {passedGo && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              <span>🏁 Passed GO</span>
              <span className="font-mono-num">+{formatCurrency(goAmount)}</span>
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

  // 3. London Title Deed Purchase Card
  if (event.type === 'purchase' && meta.kind === 'purchase' && event.tileId !== undefined) {
    const tile = BOARD_TILE_MAP[event.tileId];
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const completedSet = Boolean(meta.completedSet);

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div
          onClick={() => tile && onInspectTile(tile.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && tile) onInspectTile(tile.id);
          }}
          className="cursor-pointer overflow-hidden rounded-2xl border border-slate-600/80 bg-[#f8faf6] text-slate-900 shadow-[0_12px_28px_-10px_rgba(2,6,23,0.85)] transition hover:brightness-[1.02]"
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
          <div className="p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-extrabold tracking-tight text-slate-900">
                  {tile?.name}
                </h4>
                <p className="text-xs font-semibold text-slate-600">
                  Bought by{' '}
                  <strong className="text-slate-900">
                    {actor?.token} {actor?.name}
                  </strong>
                </p>
              </div>
              <span className="text-[10px] font-medium text-slate-400">
                {formatRelativeTime(event.timestamp)}
              </span>
            </div>

            {completedSet && (
              <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Full Colour Set Complete — Ready to Build!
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
    );
  }

  // 4. Chance & Community Chest Illustrated Card
  if (event.type === 'card' && meta.kind === 'card') {
    const isChance = meta.deck === 'chance';
    const cardTitle = (meta.cardTitle as string) ?? (isChance ? 'Chance' : 'Community Chest');
    const cardText = (meta.cardText as string) ?? event.message;
    const delta = typeof meta.delta === 'number' ? meta.delta : undefined;

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div
          className={`overflow-hidden rounded-2xl border p-4 shadow-[0_12px_30px_-10px_rgba(2,6,23,0.85)] ${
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

  // 5. Rent & Tax Receipt Card
  if ((event.type === 'rent' || event.type === 'tax') && event.amount && event.amount > 0) {
    const isTax = event.type === 'tax';
    const tile = event.tileId !== undefined ? BOARD_TILE_MAP[event.tileId] : undefined;
    const group = tile?.group ? COLOR_GROUP_META[tile.group] : null;
    const creditorName = (meta.creditorName as string) ?? 'Bank';
    const creditorToken = (meta.creditorToken as string) ?? '🏦';
    const toFreeParking = Boolean(meta.toFreeParking);

    return (
      <div className="animate-card-reveal mx-auto w-full max-w-md">
        <div className="overflow-hidden rounded-2xl border border-rose-500/35 bg-gradient-to-br from-[#231928] via-[#1c1a2c] to-[#151c2d] p-3.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                {isTax ? <Landmark className="h-4 w-4" /> : <Receipt className="h-4 w-4" />}
              </div>
              <div>
                <p className="text-xs font-extrabold text-rose-200">
                  {isTax ? 'Tax Paid' : 'Auto-Rent Paid'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {actor?.token} {actor?.name} → {isTax ? '🏦 Bank' : `${creditorToken} ${creditorName}`}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="font-mono-num text-base font-extrabold text-rose-400">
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
          className="cursor-pointer rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-[#162729] to-[#172234] p-3.5 shadow-lg transition hover:border-emerald-400/50"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={{ backgroundColor: group?.hex ?? '#10b981' }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              >
                <Building2 className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">{event.message}</p>
                <div className="mt-1 flex items-center gap-1">
                  {houses >= 5 ? (
                    <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      🏨 HOTEL
                    </span>
                  ) : (
                    Array.from({ length: Math.max(0, houses) }).map((_, i) => (
                      <span key={i} className="text-xs leading-none">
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

      return (
        <div className="animate-card-reveal mx-auto w-full max-w-md">
          <div className="overflow-hidden rounded-2xl border border-teal-400/45 bg-gradient-to-br from-[#142a32] via-[#152236] to-[#111b2c] p-3.5 shadow-[0_12px_30px_-10px_rgba(2,6,23,0.85)]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-300">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {from?.token} {from?.name} ⇄ {to?.token} {to?.name}
              </span>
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
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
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
        className={`rounded-2xl border p-3 shadow-md ${
          isJail
            ? 'border-orange-500/45 bg-gradient-to-r from-orange-950/60 to-slate-900/90'
            : isBankrupt
            ? 'border-rose-500/50 bg-rose-950/50'
            : isAuction
            ? 'border-amber-500/40 bg-amber-950/35'
            : 'border-slate-700/70 bg-slate-900/75'
        }`}
      >
        <div className="flex items-start gap-2.5">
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
        <ReactionRow
          reactions={event.reactions}
          viewingPlayerId={viewingPlayerId}
          onReact={onReact}
        />
      </div>
    </div>
  );
};
