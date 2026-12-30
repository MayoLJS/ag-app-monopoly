import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BellRing,
  Building2,
  Coins,
  Dice5,
  Gavel,
  Handshake,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { ActivityEvent, ActivityEventType, ChatMessage } from '../types/core';
import { formatRelativeTime } from '../utils/formatters';

interface ActivityFeedProps {
  events: ActivityEvent[];
  chatMessages: ChatMessage[];
  viewingPlayerName: string;
  onSendChat: (text: string) => void;
  onInspectTile?: (tileId: number) => void;
}

function getEventIcon(type: ActivityEventType) {
  switch (type) {
    case 'roll':
      return <Dice5 className="h-3.5 w-3.5 text-sky-400" />;
    case 'purchase':
      return <Coins className="h-3.5 w-3.5 text-emerald-400" />;
    case 'rent':
    case 'tax':
      return <Coins className="h-3.5 w-3.5 text-rose-400" />;
    case 'build':
    case 'mortgage':
      return <Building2 className="h-3.5 w-3.5 text-amber-400" />;
    case 'card':
      return <Sparkles className="h-3.5 w-3.5 text-orange-400" />;
    case 'jail':
    case 'bankruptcy':
      return <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />;
    case 'trade':
      return <Handshake className="h-3.5 w-3.5 text-teal-400" />;
    case 'auction':
      return <Gavel className="h-3.5 w-3.5 text-amber-300" />;
    case 'nudge':
      return <BellRing className="h-3.5 w-3.5 text-amber-400" />;
    default:
      return <Activity className="h-3.5 w-3.5 text-slate-400" />;
  }
}

export const ActivityFeed: React.FC<ActivityFeedProps> = ({
  events,
  chatMessages,
  viewingPlayerName,
  onSendChat,
  onInspectTile,
}) => {
  const [draft, setDraft] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendChat(draft);
    setDraft('');
  };

  return (
    <aside className="slate-panel flex h-full flex-col overflow-hidden rounded-2xl border border-slate-700/60">
      {/* Top 65%: Async Activity Recap Feed */}
      <div className="flex min-h-0 flex-[65] flex-col border-b border-slate-700/70">
        <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-bold tracking-wider text-slate-200 uppercase">
              Activity Recap
            </h2>
          </div>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div className="relative min-h-0 flex-1">
          <div className="custom-scroll h-full space-y-2 overflow-y-auto p-3 pb-6">
            {events.map((evt) => (
              <div
                key={evt.id}
                onClick={() => evt.tileId !== undefined && onInspectTile?.(evt.tileId)}
                className={`flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/55 p-2.5 transition ${
                  evt.tileId !== undefined
                    ? 'cursor-pointer hover:border-slate-600 hover:bg-slate-800/70'
                    : ''
                }`}
              >
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/90">
                  {getEventIcon(evt.type)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-slate-200">{evt.message}</p>
                  <span className="mt-0.5 block text-[10px] font-medium text-slate-500">
                    {formatRelativeTime(evt.timestamp)}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#131d30] to-transparent" />
        </div>
      </div>

      {/* Bottom 35%: Quick Family Chat */}
      <div className="flex min-h-0 flex-[35] flex-col bg-slate-950/35">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
            <h3 className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
              Family Chat
            </h3>
          </div>
          <span className="text-[10px] text-slate-500">as {viewingPlayerName}</span>
        </div>

        <div className="custom-scroll flex-1 space-y-2 overflow-y-auto px-3 py-2">
          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl px-2.5 py-1.5 text-xs ${
                msg.isNudge
                  ? 'border border-amber-500/35 bg-amber-500/10 text-amber-200'
                  : 'bg-slate-800/75 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  style={{ color: msg.senderColor }}
                  className="text-[11px] font-bold"
                >
                  {msg.senderName}
                </span>
                <span className="text-[9px] text-slate-500">
                  {formatRelativeTime(msg.timestamp)}
                </span>
              </div>
              <p className="mt-0.5 leading-snug text-slate-200">{msg.text}</p>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-1.5 border-t border-slate-800/80 p-2"
        >
          <input
            type="text"
            id="family-chat-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message the family..."
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send chat message"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </aside>
  );
};
