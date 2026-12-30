import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Handshake, Sparkles } from 'lucide-react';
import type { MonopolyGameState } from '../games/monopoly/types';
import type { ActivityEvent } from '../types/core';
import { formatCurrency } from '../utils/formatters';

interface CatchUpDigestProps {
  roomCode: string;
  state: MonopolyGameState;
  activityLog: ActivityEvent[];
  viewingPlayerId: string;
  onOpenTrade: () => void;
}

function getStorageKey(roomCode: string, playerId: string): string {
  return `family-tycoon:seen:${roomCode}:${playerId}`;
}

function readSeenAt(roomCode: string, playerId: string): string | null {
  try {
    return window.localStorage.getItem(getStorageKey(roomCode, playerId));
  } catch {
    return null;
  }
}

function writeSeenAt(roomCode: string, playerId: string, iso: string): void {
  try {
    window.localStorage.setItem(getStorageKey(roomCode, playerId), iso);
  } catch {
    // Ignore storage quota/privacy errors
  }
}

/**
 * Compact, dismissible "While You Were Away" async digest banner.
 * Summarizes missed rolls, deeds, builds, rent swings, and pending trades
 * so returning family members catch up in 3 seconds without scrolling 25 cards.
 */
export const CatchUpDigest: React.FC<CatchUpDigestProps> = ({
  roomCode,
  state,
  activityLog,
  viewingPlayerId,
  onOpenTrade,
}) => {
  const [seenAtByKey, setSeenAtByKey] = useState<Record<string, string | null>>({});
  const [expanded, setExpanded] = useState(false);

  const storageKey = getStorageKey(roomCode, viewingPlayerId);
  const lastSeenIso =
    storageKey in seenAtByKey ? seenAtByKey[storageKey] : readSeenAt(roomCode, viewingPlayerId);

  const digest = useMemo(() => {
    const seenMs = lastSeenIso ? new Date(lastSeenIso).getTime() : null;

    // Events since last seen (or recent notable events if first visit to an ongoing room)
    const relevantEvents = seenMs
      ? activityLog.filter(
          (e) =>
            new Date(e.timestamp).getTime() > seenMs &&
            e.actorId !== viewingPlayerId &&
            e.type !== 'system'
        )
      : activityLog
          .filter((e) => e.actorId !== viewingPlayerId && e.type !== 'system' && e.type !== 'turn')
          .slice(0, 8);

    const incomingTrades = state.trades.filter(
      (t) =>
        t.status === 'pending' &&
        t.toPlayerId === viewingPlayerId &&
        (!seenMs || new Date(t.createdAt).getTime() > seenMs)
    );

    if (relevantEvents.length === 0 && incomingTrades.length === 0) {
      return null;
    }

    let rolls = 0;
    let purchases = 0;
    let builds = 0;
    let totalRent = 0;
    const bullets: string[] = [];

    for (const evt of relevantEvents) {
      if (evt.type === 'roll') rolls += 1;
      if (evt.type === 'purchase') purchases += 1;
      if (evt.type === 'build') builds += 1;
      if (evt.type === 'rent' && evt.amount) totalRent += evt.amount;

      if (bullets.length < 4 && (evt.type === 'purchase' || evt.type === 'build' || evt.type === 'rent' || evt.type === 'trade' || evt.type === 'jail' || evt.type === 'card')) {
        bullets.push(evt.message);
      }
    }

    const parts: string[] = [];
    if (rolls > 0) parts.push(`${rolls} ${rolls === 1 ? 'roll' : 'rolls'}`);
    if (purchases > 0) parts.push(`${purchases} ${purchases === 1 ? 'deed' : 'deeds'}`);
    if (builds > 0) parts.push(`${builds} ${builds === 1 ? 'build' : 'builds'}`);
    if (totalRent > 0) parts.push(`${formatCurrency(totalRent)} rent`);
    if (incomingTrades.length > 0) {
      parts.push(`${incomingTrades.length} trade waiting`);
    }

    if (parts.length === 0) return null;

    return {
      isFirstVisitRecap: !seenMs,
      summaryLine: parts.join(' • '),
      bullets,
      incomingTradesCount: incomingTrades.length,
    };
  }, [activityLog, lastSeenIso, state.trades, viewingPlayerId]);

  if (!digest) return null;

  const handleMarkCaughtUp = () => {
    const nowIso = new Date().toISOString();
    writeSeenAt(roomCode, viewingPlayerId, nowIso);
    setSeenAtByKey((prev) => ({ ...prev, [storageKey]: nowIso }));
    setExpanded(false);
  };

  return (
    <div
      id="catch-up-digest-bar"
      className="z-20 shrink-0 border-b border-indigo-400/25 bg-gradient-to-r from-[#17213a]/95 via-[#16243b]/95 to-[#132433]/95 px-3 py-2 backdrop-blur-md sm:px-5"
    >
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold tracking-wider text-indigo-300 uppercase">
                {digest.isFirstVisitRecap ? 'Recent Game Recap' : 'While You Were Away'}
              </p>
              <p className="truncate text-xs font-semibold text-slate-100">{digest.summaryLine}</p>
            </div>
            {digest.bullets.length > 0 && (
              <span className="shrink-0 text-slate-400">
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </span>
            )}
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {digest.incomingTradesCount > 0 && (
              <button
                type="button"
                onClick={onOpenTrade}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2 py-1 text-[10px] font-extrabold text-amber-200 transition hover:bg-amber-400/30"
              >
                <Handshake className="h-3 w-3 text-amber-300" />
                Review
              </button>
            )}
            <button
              type="button"
              id="catch-up-dismiss-btn"
              onClick={handleMarkCaughtUp}
              title="Mark caught up"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] font-bold text-slate-200 transition hover:bg-slate-700"
            >
              <Check className="h-3 w-3 text-emerald-400" />
              Got it
            </button>
          </div>
        </div>

        {expanded && digest.bullets.length > 0 && (
          <ul className="mt-2 space-y-1 border-t border-slate-700/60 pt-2 text-[11px] text-slate-300">
            {digest.bullets.map((line, i) => (
              <li key={i} className="flex items-start gap-1.5 leading-snug">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
