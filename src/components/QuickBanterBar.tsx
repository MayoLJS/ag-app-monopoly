import React, { useMemo } from 'react';
import type { MonopolyGameState } from '../games/monopoly/types';
import type { ActivityEvent } from '../types/core';

interface QuickBanterBarProps {
  state: MonopolyGameState;
  activityLog: ActivityEvent[];
  viewingPlayerId: string;
  onSendQuickMessage: (text: string) => void;
}

/**
 * Single-row, context-aware 1-tap family banter chips tucked neatly above
 * the chat composer so waiting players can tease, react, and spark trades effortlessly.
 */
export const QuickBanterBar: React.FC<QuickBanterBarProps> = ({
  state,
  activityLog,
  viewingPlayerId,
  onSendQuickMessage,
}) => {
  const chips = useMemo(() => {
    const list: string[] = [];
    const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
    const isMyTurn = state.turn.activePlayerId === viewingPlayerId;
    const latestEvent = activityLog[0];
    const hasPendingTrade = state.trades.some((t) => t.status === 'pending');
    const anyoneInJail = state.players.some((p) => p.inJail && !p.isBankrupt);

    if (state.turn.phase === 'AUCTION_PENDING') {
      list.push('Going once… 🔨', "Don't outbid me! 👀");
    }

    if (latestEvent?.type === 'rent') {
      list.push('Pay up! 💸', 'Ouch, brutal rent! 😱');
    } else if (latestEvent?.type === 'build') {
      list.push('Hotel alert! 🏨', 'Staying far away from that street 👀');
    } else if (latestEvent?.type === 'purchase' && latestEvent.meta?.completedSet) {
      list.push('Monopoly alert! 🔥');
    }

    if (anyoneInJail) {
      list.push('Enjoy the cell! 🔒');
    }

    if (hasPendingTrade) {
      list.push("Let's make a deal 🤝");
    }

    if (!isMyTurn && activePlayer) {
      list.push(`Your roll, ${activePlayer.name}! 🎲`);
    }

    const fallbacks = [
      'Open to trades 🤝',
      'Good roll! 🔥',
      'Watch out for my set 👀',
      'Pay up! 💸',
      'Pass GO, collect £200! 🏁',
    ];

    for (const msg of fallbacks) {
      if (list.length >= 5) break;
      if (!list.includes(msg)) list.push(msg);
    }

    return list.slice(0, 5);
  }, [state, activityLog, viewingPlayerId]);

  return (
    <div
      id="quick-banter-bar"
      className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
    >
      {chips.map((text) => (
        <button
          key={text}
          type="button"
          onClick={() => onSendQuickMessage(text)}
          className="shrink-0 rounded-full border border-slate-700/80 bg-slate-900/85 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-emerald-500/50 hover:bg-slate-800 hover:text-white active:scale-95"
        >
          {text}
        </button>
      ))}
    </div>
  );
};
