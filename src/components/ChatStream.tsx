import React, { useEffect, useMemo, useRef } from 'react';
import { BellRing } from 'lucide-react';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
  TradeOffer,
} from '../games/monopoly/types';
import type { ActivityEvent, ChatMessage } from '../types/core';
import { formatRelativeTime } from '../utils/formatters';
import { ActiveTurnCard } from './ActiveTurnCard';
import { ChatGameCard, ReactionRow } from './ChatGameCard';

type TimelineItem =
  | { kind: 'event'; id: string; timestamp: string; order: number; event: ActivityEvent }
  | { kind: 'chat'; id: string; timestamp: string; order: number; message: ChatMessage };

function getDayBucketLabel(iso: string, currentDayNumber: number): string {
  const diffHours = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (diffHours < 18) return `Today • Day ${currentDayNumber}`;
  if (diffHours < 42) return `Yesterday • Day ${Math.max(1, currentDayNumber - 1)}`;
  return 'Earlier in the game';
}

interface ChatStreamProps {
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  activityLog: ActivityEvent[];
  chatMessages: ChatMessage[];
  viewingPlayerId: string;
  isDemo: boolean;
  whatsappNudgeUrl: string | null;
  isRolling: boolean;
  isSeatLocked: boolean;
  freshEventIds: Set<string>;
  onAction: (action: MonopolyAction) => { ok: boolean; error?: string };
  onToggleReaction: (targetKind: 'event' | 'chat', itemId: string, emoji: string) => void;
  onSwitchToActive: (playerId: string) => void;
  onInspectTile: (tileId: number) => void;
  onOpenManage: () => void;
  onOpenTrade: () => void;
  onCounterTrade: (trade: TradeOffer) => void;
  onNudge: () => void;
}

export const ChatStream: React.FC<ChatStreamProps> = ({
  state,
  rules,
  activityLog,
  chatMessages,
  viewingPlayerId,
  isDemo,
  whatsappNudgeUrl,
  isRolling,
  isSeatLocked,
  freshEventIds,
  onAction,
  onToggleReaction,
  onSwitchToActive,
  onInspectTile,
  onOpenManage,
  onOpenTrade,
  onCounterTrade,
  onNudge,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const playersById = useMemo(
    () => Object.fromEntries(state.players.map((p) => [p.id, p])),
    [state.players]
  );

  // Merge game events + family chat into one chronological feed (oldest -> newest)
  const timeline = useMemo<TimelineItem[]>(() => {
    // Note: activityLog is stored newest-first in state, so reverse index for tie-breaking
    const eventItems: TimelineItem[] = activityLog.map((evt, idx) => ({
      kind: 'event',
      id: evt.id,
      timestamp: evt.timestamp,
      order: activityLog.length - idx,
      event: evt,
    }));
    const chatItems: TimelineItem[] = chatMessages.map((msg, idx) => ({
      kind: 'chat',
      id: msg.id,
      timestamp: msg.timestamp,
      order: 10_000 + idx,
      message: msg,
    }));

    return [...eventItems, ...chatItems].sort((a, b) => {
      const diff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      if (Math.abs(diff) > 15) return diff;
      return a.order - b.order;
    });
  }, [activityLog, chatMessages]);

  // Scroll to latest card or message cleanly (instant on first mount so turn card is never clipped)
  const hasScrolledInitially = useRef(false);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: hasScrolledInitially.current ? 'smooth' : 'auto',
      block: 'end',
    });
    hasScrolledInitially.current = true;
  }, [timeline.length, state.turn.phase, state.turn.activePlayerId, isRolling]);

  return (
    <div
      id="family-chat-stream"
      className="custom-scroll relative flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(30,41,59,0.5)_0%,_rgba(15,23,42,0.98)_72%)] px-3 py-4 sm:px-6"
    >
      <div className="mx-auto flex max-w-xl flex-col gap-3 pb-8">
        {timeline.map((item, idx) => {
          const prev = idx > 0 ? timeline[idx - 1] : null;
          const bucket = getDayBucketLabel(item.timestamp, state.turn.dayNumber);
          const prevBucket = prev
            ? getDayBucketLabel(prev.timestamp, state.turn.dayNumber)
            : null;
          const showDayDivider = bucket !== prevBucket;

          return (
            <React.Fragment key={item.id}>
              {showDayDivider && (
                <div className="my-1.5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-800" />
                  <span className="rounded-full border border-slate-800 bg-slate-900/90 px-3 py-0.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    {bucket}
                  </span>
                  <div className="h-px flex-1 bg-slate-800" />
                </div>
              )}

              {item.kind === 'event' ? (
                <ChatGameCard
                  event={item.event}
                  state={state}
                  viewingPlayerId={viewingPlayerId}
                  isFresh={freshEventIds.has(item.event.id)}
                  onInspectTile={onInspectTile}
                  onAction={onAction}
                  onCounterTrade={onCounterTrade}
                  onReact={(emoji) => onToggleReaction('event', item.event.id, emoji)}
                />
              ) : (() => {
                const msg = item.message;
                const isMine = msg.senderId === viewingPlayerId;
                const sender = playersById[msg.senderId];

                if (msg.isNudge) {
                  return (
                    <div className="flex justify-center">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3.5 py-1.5 text-xs font-semibold text-amber-200">
                        <BellRing className="h-3.5 w-3.5 text-amber-400" />
                        <span>{msg.text}</span>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    className={`animate-card-reveal flex items-end gap-2 ${
                      isMine ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {!isMine && (
                      <div
                        style={{ borderColor: msg.senderColor }}
                        className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 bg-slate-900 text-sm shadow-sm"
                        title={msg.senderName}
                      >
                        {sender?.token ?? msg.senderName.slice(0, 1)}
                      </div>
                    )}

                    <div
                      className={`max-w-[82%] rounded-2xl border px-3.5 py-2.5 shadow-md ${
                        isMine
                          ? 'rounded-br-md border-emerald-500/35 bg-emerald-950/75 text-emerald-50'
                          : 'rounded-bl-md border-slate-700/75 bg-[#1b273b] text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span
                          style={{ color: isMine ? '#6ee7b7' : msg.senderColor }}
                          className="text-[11px] font-extrabold"
                        >
                          {isMine ? 'You' : msg.senderName}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {formatRelativeTime(msg.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-snug">{msg.text}</p>
                      <ReactionRow
                        reactions={msg.reactions}
                        viewingPlayerId={viewingPlayerId}
                        onReact={(emoji) => onToggleReaction('chat', msg.id, emoji)}
                      />
                    </div>
                  </div>
                );
              })()}
            </React.Fragment>
          );
        })}

        {/* Live Interactive Turn Card right at the bottom of the group chat */}
        <div className="pt-2">
          <ActiveTurnCard
            state={state}
            rules={rules}
            viewingPlayerId={viewingPlayerId}
            isDemo={isDemo}
            whatsappNudgeUrl={whatsappNudgeUrl}
            isRolling={isRolling}
            isSeatLocked={isSeatLocked}
            onAction={onAction}
            onSwitchToActive={onSwitchToActive}
            onOpenManage={onOpenManage}
            onOpenTrade={onOpenTrade}
            onInspectTile={onInspectTile}
            onNudge={onNudge}
          />
        </div>

        <div ref={bottomRef} />
      </div>
    </div>
  );
};
