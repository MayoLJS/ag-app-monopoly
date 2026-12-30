import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Handshake,
  KeyRound,
  RefreshCw,
  Scale,
  Sparkles,
  X,
} from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META } from '../games/monopoly/boardData';
import { getOwnedTileIds, hasHousesInGroup } from '../games/monopoly/monopolyEngine';
import {
  evaluateTradeFairness,
  findSmartTradeSuggestions,
  type SmartTradeSuggestion,
} from '../games/monopoly/tradeIntelligence';
import type { MonopolyAction, MonopolyGameState, TradeOffer } from '../games/monopoly/types';
import { formatCurrency, formatRelativeTime } from '../utils/formatters';

interface TradeModalProps {
  isOpen: boolean;
  state: MonopolyGameState;
  viewingPlayerId: string;
  initialTargetPlayerId?: string | null;
  initialCounterTrade?: TradeOffer | null;
  onClose: () => void;
  onAction: (action: MonopolyAction) => { ok: boolean; error?: string };
}

export const TradeModal: React.FC<TradeModalProps> = ({
  isOpen,
  state,
  viewingPlayerId,
  initialTargetPlayerId,
  initialCounterTrade,
  onClose,
  onAction,
}) => {
  const otherPlayers = state.players.filter(
    (p) => p.id !== viewingPlayerId && !p.isBankrupt
  );
  const viewingPlayer = state.players.find((p) => p.id === viewingPlayerId);

  const pendingTradesForMe = state.trades.filter(
    (t) =>
      t.status === 'pending' &&
      (t.toPlayerId === viewingPlayerId || t.fromPlayerId === viewingPlayerId)
  );

  const [tab, setTab] = useState<'inbox' | 'compose'>(
    initialCounterTrade || initialTargetPlayerId
      ? 'compose'
      : pendingTradesForMe.length > 0
      ? 'inbox'
      : 'compose'
  );
  const [targetId, setTargetId] = useState<string>(
    initialCounterTrade?.fromPlayerId ?? initialTargetPlayerId ?? otherPlayers[0]?.id ?? ''
  );
  const [offerTileIds, setOfferTileIds] = useState<number[]>(
    initialCounterTrade ? [...initialCounterTrade.requestTileIds] : []
  );
  const [requestTileIds, setRequestTileIds] = useState<number[]>(
    initialCounterTrade ? [...initialCounterTrade.offerTileIds] : []
  );
  const [offerCash, setOfferCash] = useState<number>(initialCounterTrade?.requestCash ?? 0);
  const [requestCash, setRequestCash] = useState<number>(initialCounterTrade?.offerCash ?? 0);
  const [offerJailCards, setOfferJailCards] = useState<number>(
    initialCounterTrade?.requestJailCards ?? 0
  );
  const [requestJailCards, setRequestJailCards] = useState<number>(
    initialCounterTrade?.offerJailCards ?? 0
  );
  const [note, setNote] = useState<string>(
    initialCounterTrade ? 'Countering your offer — how about this?' : ''
  );
  const [replacesTradeId, setReplacesTradeId] = useState<string | undefined>(
    initialCounterTrade?.id
  );

  const smartSuggestions = useMemo(
    () => findSmartTradeSuggestions(state, viewingPlayerId),
    [state, viewingPlayerId]
  );

  const targetPlayer = otherPlayers.find((p) => p.id === targetId) ?? otherPlayers[0];

  const draftFairness = targetPlayer
    ? evaluateTradeFairness(state, {
        fromPlayerId: viewingPlayerId,
        toPlayerId: targetPlayer.id,
        offerTileIds,
        offerCash,
        offerJailCards,
        requestTileIds,
        requestCash,
        requestJailCards,
      })
    : null;

  if (!isOpen || !viewingPlayer) return null;

  const myTiles = getOwnedTileIds(state, viewingPlayerId);
  const theirTiles = targetPlayer ? getOwnedTileIds(state, targetPlayer.id) : [];

  const applySuggestion = (s: SmartTradeSuggestion) => {
    setTargetId(s.targetPlayerId);
    setOfferTileIds(s.offerTileIds);
    setOfferCash(s.offerCash);
    setOfferJailCards(0);
    setRequestTileIds(s.requestTileIds);
    setRequestCash(s.requestCash);
    setRequestJailCards(0);
    setNote(s.note);
    setReplacesTradeId(undefined);
    setTab('compose');
  };

  const toggleTile = (list: number[], setList: (v: number[]) => void, id: number) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const resetForm = () => {
    setOfferTileIds([]);
    setRequestTileIds([]);
    setOfferCash(0);
    setRequestCash(0);
    setOfferJailCards(0);
    setRequestJailCards(0);
    setNote('');
    setReplacesTradeId(undefined);
  };

  const startCounter = (trade: TradeOffer) => {
    setTargetId(trade.fromPlayerId);
    setOfferTileIds([...trade.requestTileIds]);
    setOfferCash(trade.requestCash);
    setOfferJailCards(trade.requestJailCards);
    setRequestTileIds([...trade.offerTileIds]);
    setRequestCash(trade.offerCash);
    setRequestJailCards(trade.offerJailCards);
    setNote(`Countering your offer — how about this?`);
    setReplacesTradeId(trade.id);
    setTab('compose');
  };

  const handlePropose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPlayer) return;
    const res = onAction({
      type: 'PROPOSE_TRADE',
      fromPlayerId: viewingPlayerId,
      toPlayerId: targetPlayer.id,
      offerTileIds,
      offerCash,
      offerJailCards,
      requestTileIds,
      requestCash,
      requestJailCards,
      note,
      replacesTradeId,
    });
    if (res.ok) {
      resetForm();
      setTab('inbox');
    }
  };

  const playersById = Object.fromEntries(state.players.map((p) => [p.id, p]));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Async Family Trades"
        className="animate-card-reveal flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#141e30] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
              <Handshake className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Async Family Trades</h2>
              <p className="text-xs text-slate-400">
                Negotiate, accept, or counter anytime — even between turns
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-900/50 px-5 pt-2">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`border-b-2 px-4 py-2 text-xs font-bold transition ${
              tab === 'inbox'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Open Offers ({pendingTradesForMe.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setReplacesTradeId(undefined);
              setTab('compose');
            }}
            className={`border-b-2 px-4 py-2 text-xs font-bold transition ${
              tab === 'compose'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {replacesTradeId ? 'Counter Offer' : 'New Proposal'}
          </button>
        </div>

        {/* Content */}
        <div className="custom-scroll flex-1 overflow-y-auto p-5">
          {tab === 'inbox' ? (
            <div className="space-y-3">
              {pendingTradesForMe.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 py-10 text-center">
                  <p className="text-sm text-slate-400">
                    No open trade offers involving {viewingPlayer.name}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('compose')}
                    className="mt-3 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Create a Trade Offer
                  </button>
                </div>
              ) : (
                pendingTradesForMe.map((trade) => {
                  const from = playersById[trade.fromPlayerId];
                  const to = playersById[trade.toPlayerId];
                  const isIncoming = trade.toPlayerId === viewingPlayerId;

                  return (
                    <div
                      key={trade.id}
                      className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          {from?.token} {from?.name}{' '}
                          <ArrowLeftRight className="mx-1 inline h-3.5 w-3.5 text-slate-400" />{' '}
                          {to?.token} {to?.name}
                        </span>
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          {isIncoming ? 'Incoming' : 'Sent'} • {formatRelativeTime(trade.createdAt)}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                          <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                            {from?.name} Offers
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {trade.offerTileIds.map((tid) => {
                              const tile = BOARD_TILE_MAP[tid];
                              const hex = tile.group ? COLOR_GROUP_META[tile.group].hex : '#64748b';
                              return (
                                <span
                                  key={tid}
                                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs font-semibold text-white"
                                >
                                  <span style={{ backgroundColor: hex }} className="h-2.5 w-2.5 rounded-xs" />
                                  {tile.name}
                                </span>
                              );
                            })}
                            {trade.offerCash > 0 && (
                              <span className="font-mono-num rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-300">
                                {formatCurrency(trade.offerCash)}
                              </span>
                            )}
                            {trade.offerJailCards > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 text-xs font-bold text-amber-300">
                                <KeyRound className="h-3 w-3" /> {trade.offerJailCards} Jail Card
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                          <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                            For {to?.name}&apos;s
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {trade.requestTileIds.map((tid) => {
                              const tile = BOARD_TILE_MAP[tid];
                              const hex = tile.group ? COLOR_GROUP_META[tile.group].hex : '#64748b';
                              return (
                                <span
                                  key={tid}
                                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs font-semibold text-white"
                                >
                                  <span style={{ backgroundColor: hex }} className="h-2.5 w-2.5 rounded-xs" />
                                  {tile.name}
                                </span>
                              );
                            })}
                            {trade.requestCash > 0 && (
                              <span className="font-mono-num rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-300">
                                {formatCurrency(trade.requestCash)}
                              </span>
                            )}
                            {trade.requestJailCards > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 text-xs font-bold text-amber-300">
                                <KeyRound className="h-3 w-3" /> {trade.requestJailCards} Jail Card
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {trade.note && (
                        <p className="mt-2.5 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-300 italic">
                          &ldquo;{trade.note}&rdquo;
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                        {isIncoming ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onAction({
                                  type: 'DECLINE_TRADE',
                                  playerId: viewingPlayerId,
                                  tradeId: trade.id,
                                })
                              }
                              className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                            >
                              Decline
                            </button>
                            <button
                              type="button"
                              onClick={() => startCounter(trade)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> Counter
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAction({
                                  type: 'ACCEPT_TRADE',
                                  playerId: viewingPlayerId,
                                  tradeId: trade.id,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                            >
                              <Check className="h-3.5 w-3.5" /> Accept Trade
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onAction({
                                type: 'CANCEL_TRADE',
                                playerId: viewingPlayerId,
                                tradeId: trade.id,
                              })
                            }
                            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Withdraw Offer
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <form onSubmit={handlePropose} className="space-y-4">
              {/* 1-Tap Smart Trade Suggestions */}
              {smartSuggestions.length > 0 && !replacesTradeId && (
                <div className="rounded-xl border border-amber-400/35 bg-gradient-to-br from-amber-500/10 via-slate-900/70 to-teal-500/10 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Smart Deal Ideas (1-Tap Fill)
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {smartSuggestions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => applySuggestion(s)}
                        className="rounded-xl border border-slate-700/80 bg-slate-950/75 px-3 py-2 text-left transition hover:border-amber-400/70 hover:bg-slate-900"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-xs font-extrabold text-white">
                            {s.headline}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.2 text-[9px] font-extrabold uppercase ${
                              s.kind === 'win_win'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-400/20 text-amber-300'
                            }`}
                          >
                            {s.kind === 'win_win' ? 'Win-Win' : 'Set Builder'}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">{s.subtitle}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Target player selector */}
              <div>
                <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Trade Partner
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {otherPlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setTargetId(p.id);
                        setRequestTileIds([]);
                        setRequestCash(0);
                        setRequestJailCards(0);
                      }}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        targetPlayer?.id === p.id
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span>{p.token}</span>
                      <span>{p.name}</span>
                      <span className="font-mono-num text-[11px] text-slate-400">
                        {formatCurrency(p.cash)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {targetPlayer && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Left: Your offer */}
                  <div className="space-y-3 rounded-xl border border-slate-700/80 bg-slate-900/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-300">
                        You Offer ({viewingPlayer.name})
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400">
                        Max {formatCurrency(viewingPlayer.cash)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {myTiles.length === 0 && (
                        <span className="text-xs text-slate-500">No properties owned</span>
                      )}
                      {myTiles.map((tid) => {
                        const tile = BOARD_TILE_MAP[tid];
                        const locked =
                          tile.group && tile.kind === 'property'
                            ? hasHousesInGroup(state, tile.group)
                            : false;
                        const selected = offerTileIds.includes(tid);
                        const hex = tile.group ? COLOR_GROUP_META[tile.group].hex : '#64748b';
                        return (
                          <button
                            key={tid}
                            type="button"
                            disabled={locked}
                            title={locked ? 'Sell houses on this colour set before trading' : tile.name}
                            onClick={() => toggleTile(offerTileIds, setOfferTileIds, tid)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              selected
                                ? 'border-emerald-400 bg-emerald-500/20 text-white'
                                : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                            } disabled:cursor-not-allowed disabled:opacity-35`}
                          >
                            <span style={{ backgroundColor: hex }} className="h-2.5 w-2.5 rounded-xs" />
                            {tile.shortName}
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400">
                        Cash to Offer (£)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={viewingPlayer.cash}
                        step={10}
                        value={offerCash}
                        onChange={(e) => setOfferCash(Math.max(0, Number(e.target.value) || 0))}
                        className="font-mono-num mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    {viewingPlayer.getOutOfJailCards > 0 && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-200">
                        <input
                          type="checkbox"
                          checked={offerJailCards > 0}
                          onChange={(e) => setOfferJailCards(e.target.checked ? 1 : 0)}
                          className="accent-emerald-500"
                        />
                        Include Get Out of Jail Free Card
                      </label>
                    )}
                  </div>

                  {/* Right: Requested */}
                  <div className="space-y-3 rounded-xl border border-slate-700/80 bg-slate-900/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-300">
                        You Request ({targetPlayer.name})
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400">
                        Max {formatCurrency(targetPlayer.cash)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {theirTiles.length === 0 && (
                        <span className="text-xs text-slate-500">No properties owned</span>
                      )}
                      {theirTiles.map((tid) => {
                        const tile = BOARD_TILE_MAP[tid];
                        const locked =
                          tile.group && tile.kind === 'property'
                            ? hasHousesInGroup(state, tile.group)
                            : false;
                        const selected = requestTileIds.includes(tid);
                        const hex = tile.group ? COLOR_GROUP_META[tile.group].hex : '#64748b';
                        return (
                          <button
                            key={tid}
                            type="button"
                            disabled={locked}
                            title={locked ? 'Houses must be sold before trading' : tile.name}
                            onClick={() => toggleTile(requestTileIds, setRequestTileIds, tid)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              selected
                                ? 'border-amber-400 bg-amber-500/20 text-white'
                                : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-slate-500'
                            } disabled:cursor-not-allowed disabled:opacity-35`}
                          >
                            <span style={{ backgroundColor: hex }} className="h-2.5 w-2.5 rounded-xs" />
                            {tile.shortName}
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400">
                        Cash to Request (£)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={targetPlayer.cash}
                        step={10}
                        value={requestCash}
                        onChange={(e) => setRequestCash(Math.max(0, Number(e.target.value) || 0))}
                        className="font-mono-num mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    {targetPlayer.getOutOfJailCards > 0 && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-200">
                        <input
                          type="checkbox"
                          checked={requestJailCards > 0}
                          onChange={(e) => setRequestJailCards(e.target.checked ? 1 : 0)}
                          className="accent-amber-500"
                        />
                        Request Get Out of Jail Free Card
                      </label>
                    )}
                  </div>
                </div>
              )}

              {/* Live Deal Fairness Meter */}
              {draftFairness && targetPlayer && (
                <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                      <Scale className="h-3.5 w-3.5 text-teal-400" />
                      Deal Fairness Meter
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        draftFairness.fromGivesValue + draftFairness.toGivesValue === 0
                          ? 'bg-slate-800 text-slate-400'
                          : draftFairness.verdict === 'balanced'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : draftFairness.verdict === 'slight_edge'
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {draftFairness.label}
                    </span>
                  </div>

                  {draftFairness.fromGivesValue + draftFairness.toGivesValue > 0 && (
                    <>
                      <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div className="absolute top-0 bottom-0 left-1/2 z-10 w-0.5 -translate-x-1/2 bg-white/50" />
                        <div
                          style={{ width: `${Math.max(6, Math.min(94, draftFairness.meterPercent))}%` }}
                          className={`h-full rounded-full transition-all duration-200 ${
                            draftFairness.verdict === 'balanced'
                              ? 'bg-emerald-400'
                              : draftFairness.verdict === 'slight_edge'
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                          }`}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                        <span>
                          Your package:{' '}
                          <strong className="font-mono-num text-slate-200">
                            ~{formatCurrency(draftFairness.fromGivesValue)}
                          </strong>
                        </span>
                        <span>
                          {targetPlayer.name}&apos;s package:{' '}
                          <strong className="font-mono-num text-slate-200">
                            ~{formatCurrency(draftFairness.toGivesValue)}
                          </strong>
                        </span>
                      </div>
                    </>
                  )}

                  {(draftFairness.completesForFrom.length > 0 ||
                    draftFairness.completesForTo.length > 0) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {draftFairness.completesForFrom.map((grp) => (
                        <span
                          key={`cf-${grp}`}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300"
                        >
                          <Sparkles className="h-2.5 w-2.5" /> Completes your{' '}
                          {COLOR_GROUP_META[grp].label} set!
                        </span>
                      ))}
                      {draftFairness.completesForTo.map((grp) => (
                        <span
                          key={`ct-${grp}`}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300"
                        >
                          <Sparkles className="h-2.5 w-2.5" /> Completes {targetPlayer.name}&apos;s{' '}
                          {COLOR_GROUP_META[grp].label} set
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-slate-400">
                  Note to Family Member (optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Sweetening the deal so you finish your Pink set!"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    onClose();
                  }}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                >
                  {replacesTradeId ? 'Send Counter-Offer' : 'Send Trade Offer'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
