import React, { useState } from 'react';
import { Layers, Map, X } from 'lucide-react';
import { getOwnedTileIds } from '../games/monopoly/monopolyEngine';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import { formatCurrency } from '../utils/formatters';
import { BoardGrid } from './BoardGrid';

interface BoardMapModalProps {
  isOpen: boolean;
  roomName: string;
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  viewingPlayerId: string;
  selectedTileId: number | null;
  isRolling: boolean;
  onClose: () => void;
  onSelectTile: (tileId: number) => void;
  onAction: (action: MonopolyAction) => void;
  onOpenManage: () => void;
}

export const BoardMapModal: React.FC<BoardMapModalProps> = ({
  isOpen,
  roomName,
  state,
  rules,
  viewingPlayerId,
  selectedTileId,
  isRolling,
  onClose,
  onSelectTile,
  onAction,
  onOpenManage,
}) => {
  const [showTerritoryWash, setShowTerritoryWash] = useState(true);
  const [highlightOwnerId, setHighlightOwnerId] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="London Board Map"
        className="animate-card-reveal flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#121c2e] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Map className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-white">
                London Board Map • {roomName}
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                Day {state.turn.dayNumber} • Turn {state.turn.turnNumber}
                {rules.freeParkingJackpot && (
                  <> • Pot: {formatCurrency(state.freeParkingPot)}</>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              id="map-territory-wash-btn"
              onClick={() => {
                setShowTerritoryWash((v) => !v);
                setHighlightOwnerId(null);
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                showTerritoryWash
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
              title="Toggle owner colour wash across London streets"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{showTerritoryWash ? 'Territory: ON' : 'Territory: OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close board map"
              className="rounded-xl border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Interactive Territory Legend Strip (tap any player to spotlight their London empire) */}
        {showTerritoryWash && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-slate-950/60 px-3.5 py-2 sm:px-4">
            <span className="shrink-0 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Empires:
            </span>
            {state.players
              .filter((p) => !p.isBankrupt)
              .map((p) => {
                const count = getOwnedTileIds(state, p.id).length;
                const isHighlighted = highlightOwnerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setHighlightOwnerId((cur) => (cur === p.id ? null : p.id))
                    }
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                      isHighlighted
                        ? 'border-white bg-slate-800 text-white shadow-md'
                        : 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: p.color }}
                      className="h-2.5 w-2.5 rounded-full ring-1 ring-white/40"
                    />
                    <span>
                      {p.token} {p.name}
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">({count})</span>
                  </button>
                );
              })}
            {highlightOwnerId && (
              <button
                type="button"
                onClick={() => setHighlightOwnerId(null)}
                className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white"
              >
                Show All
              </button>
            )}
          </div>
        )}

        <div className="flex flex-1 items-center justify-center overflow-auto p-2.5 sm:p-4">
          <BoardGrid
            state={state}
            rules={rules}
            viewingPlayerId={viewingPlayerId}
            selectedTileId={selectedTileId}
            isRolling={isRolling}
            showTerritoryWash={showTerritoryWash}
            highlightOwnerId={highlightOwnerId}
            onSelectTile={onSelectTile}
            onAction={onAction}
            onOpenManage={() => {
              onClose();
              onOpenManage();
            }}
          />
        </div>
      </div>
    </div>
  );
};
