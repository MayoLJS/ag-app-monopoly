import React from 'react';
import { Building2, CheckCircle2, Home, Minus, Plus, X } from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META } from '../games/monopoly/boardData';
import {
  canBuildHouseOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  getOwnedTileIds,
  getUnmortgageCost,
  ownsFullColorGroup,
} from '../games/monopoly/monopolyEngine';
import type {
  ColorGroup,
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import { formatCurrency } from '../utils/formatters';

interface ManagePropertiesModalProps {
  isOpen: boolean;
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  viewingPlayerId: string;
  onClose: () => void;
  onAction: (action: MonopolyAction) => void;
}

export const ManagePropertiesModal: React.FC<ManagePropertiesModalProps> = ({
  isOpen,
  state,
  rules,
  viewingPlayerId,
  onClose,
  onAction,
}) => {
  if (!isOpen) return null;

  const player = state.players.find((p) => p.id === viewingPlayerId);
  if (!player) return null;

  const ownedTileIds = getOwnedTileIds(state, viewingPlayerId);

  const grouped = ownedTileIds.reduce<Record<string, number[]>>((acc, id) => {
    const grp = BOARD_TILE_MAP[id]?.group ?? 'other';
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(id);
    return acc;
  }, {});

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage Deeds and Houses"
        className="animate-card-reveal flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#141e30] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                {player.token} {player.name}&apos;s Deeds &amp; Development
              </h2>
              <p className="text-xs text-slate-400">
                Cash on hand:{' '}
                <strong className="font-mono-num text-emerald-300">
                  {formatCurrency(player.cash)}
                </strong>{' '}
                • {ownedTileIds.length} properties owned
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property manager"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="custom-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {ownedTileIds.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 py-10 text-center text-sm text-slate-400">
              You don&apos;t own any London deeds yet. Roll the dice or make a family trade!
            </div>
          ) : (
            Object.entries(grouped).map(([groupKey, ids]) => {
              const meta = COLOR_GROUP_META[groupKey as ColorGroup];
              const isFullSet =
                meta &&
                groupKey !== 'station' &&
                groupKey !== 'utility' &&
                ownsFullColorGroup(state, viewingPlayerId, groupKey as ColorGroup);

              return (
                <div
                  key={groupKey}
                  className="overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/60"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 bg-slate-800/60 px-3.5 py-2">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: meta?.hex ?? '#64748b' }}
                        className="h-3.5 w-3.5 rounded-sm ring-1 ring-white/30"
                      />
                      <span className="text-xs font-bold text-white">
                        {meta?.label ?? 'Properties'} ({ids.length}/{meta?.tileIds.length ?? ids.length})
                      </span>
                    </div>
                    {isFullSet && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Monopoly Ready to Build
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-800/80">
                    {ids.map((tileId) => {
                      const tile = BOARD_TILE_MAP[tileId];
                      const prop = state.properties[tileId];
                      const buildCheck = canBuildHouseOnTile(state, viewingPlayerId, tileId, rules);
                      const sellCheck = canSellHouseOnTile(state, viewingPlayerId, tileId, rules);
                      const mortCheck = canMortgageTile(state, viewingPlayerId, tileId);
                      const unmortCost = getUnmortgageCost(tileId);

                      return (
                        <div
                          key={tileId}
                          className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-100">{tile.name}</span>
                              {prop.isMortgaged && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 uppercase">
                                  Mortgaged
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                              {tile.kind === 'property' ? (
                                <span>
                                  {prop.houses === 0
                                    ? 'No buildings'
                                    : prop.houses === 5
                                    ? '🏨 1 Hotel'
                                    : `🏠 ${prop.houses} ${prop.houses === 1 ? 'House' : 'Houses'}`}
                                </span>
                              ) : (
                                <span>Value {formatCurrency(tile.price ?? 0)}</span>
                              )}
                              {tile.houseCost && (
                                <span className="font-mono-num text-slate-500">
                                  • Build {formatCurrency(tile.houseCost)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {tile.kind === 'property' && (
                              <>
                                <button
                                  type="button"
                                  disabled={!buildCheck.allowed}
                                  title={buildCheck.reason ?? 'Build house/hotel'}
                                  onClick={() =>
                                    onAction({
                                      type: 'BUILD_HOUSE',
                                      playerId: viewingPlayerId,
                                      tileId,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {prop.houses === 4 ? 'Hotel' : 'House'}
                                </button>
                                <button
                                  type="button"
                                  disabled={!sellCheck.allowed}
                                  title={sellCheck.reason ?? 'Sell building'}
                                  onClick={() =>
                                    onAction({
                                      type: 'SELL_HOUSE',
                                      playerId: viewingPlayerId,
                                      tileId,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                  Sell
                                </button>
                              </>
                            )}

                            {prop.isMortgaged ? (
                              <button
                                type="button"
                                disabled={player.cash < unmortCost}
                                onClick={() =>
                                  onAction({
                                    type: 'UNMORTGAGE_PROPERTY',
                                    playerId: viewingPlayerId,
                                    tileId,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
                              >
                                <Home className="h-3.5 w-3.5" />
                                Lift ({formatCurrency(unmortCost)})
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!mortCheck.allowed}
                                title={mortCheck.reason}
                                onClick={() =>
                                  onAction({
                                    type: 'MORTGAGE_PROPERTY',
                                    playerId: viewingPlayerId,
                                    tileId,
                                  })
                                }
                                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                Mortgage (+{formatCurrency(tile.mortgageValue ?? 0)})
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
