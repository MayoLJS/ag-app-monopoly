import React from 'react';
import { Map, X } from 'lucide-react';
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
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Map className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                London Board Map • {roomName}
              </h2>
              <p className="text-[11px] text-slate-400">
                Day {state.turn.dayNumber} • Turn {state.turn.turnNumber}
                {rules.freeParkingJackpot && (
                  <> • Free Parking Pot: {formatCurrency(state.freeParkingPot)}</>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close board map"
            className="rounded-xl border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto p-2.5 sm:p-4">
          <BoardGrid
            state={state}
            rules={rules}
            viewingPlayerId={viewingPlayerId}
            selectedTileId={selectedTileId}
            isRolling={isRolling}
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
