import React from 'react';
import {
  Building2,
  CheckCircle2,
  Home,
  Landmark,
  Minus,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { BOARD_TILE_MAP, COLOR_GROUP_META } from '../games/monopoly/boardData';
import {
  canBuildHouseOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  getUnmortgageCost,
  ownsFullColorGroup,
} from '../games/monopoly/monopolyEngine';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import { formatCurrency } from '../utils/formatters';

interface DeedModalProps {
  tileId: number | null;
  state: MonopolyGameState;
  rules: MonopolyHouseRules;
  viewingPlayerId: string;
  onClose: () => void;
  onAction: (action: MonopolyAction) => void;
}

export const DeedModal: React.FC<DeedModalProps> = ({
  tileId,
  state,
  rules,
  viewingPlayerId,
  onClose,
  onAction,
}) => {
  if (tileId === null) return null;
  const tile = BOARD_TILE_MAP[tileId];
  if (!tile) return null;

  const prop = state.properties[tileId];
  const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
  const isOwner = prop?.ownerId === viewingPlayerId;
  const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
  const isMonopoly =
    owner && tile.group && tile.kind === 'property'
      ? ownsFullColorGroup(state, owner.id, tile.group)
      : false;

  const buildCheck = isOwner
    ? canBuildHouseOnTile(state, viewingPlayerId, tileId, rules)
    : { allowed: false };
  const sellCheck = isOwner
    ? canSellHouseOnTile(state, viewingPlayerId, tileId, rules)
    : { allowed: false };
  const mortgageCheck = isOwner
    ? canMortgageTile(state, viewingPlayerId, tileId)
    : { allowed: false };
  const unmortgageCost = getUnmortgageCost(tileId);
  const viewingPlayer = state.players.find((p) => p.id === viewingPlayerId);
  const canUnmortgage =
    isOwner && prop?.isMortgaged && (viewingPlayer?.cash ?? 0) >= unmortgageCost;

  const playersHere = state.players.filter((p) => !p.isBankrupt && p.position === tileId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${tile.name} details`}
        className="animate-card-reveal relative w-full max-w-sm overflow-hidden rounded-2xl border border-slate-600/80 bg-[#f9faf7] text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close deed modal"
          className="absolute top-3 right-3 z-10 rounded-full bg-slate-950/25 p-1 text-white transition hover:bg-slate-950/45"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Deed Color Header */}
        <div
          style={{
            backgroundColor: groupMeta?.hex ?? '#1e293b',
            color: groupMeta?.textHex ?? '#ffffff',
          }}
          className="border-b-2 border-slate-900/20 px-5 pt-5 pb-4 text-center"
        >
          <p className="text-[10px] font-bold tracking-[0.22em] uppercase opacity-85">
            {tile.kind === 'property'
              ? 'Title Deed'
              : tile.kind === 'station'
              ? 'London Railway'
              : tile.kind === 'utility'
              ? 'Public Utility'
              : 'Board Space'}
          </p>
          <h3 className="font-display mt-1 text-2xl font-extrabold tracking-tight">
            {tile.name}
          </h3>
          {tile.price && (
            <p className="font-mono-num mt-1 text-xs font-bold opacity-90">
              Purchase Price {formatCurrency(tile.price)}
            </p>
          )}
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Owner Status Bar */}
          {(tile.kind === 'property' || tile.kind === 'station' || tile.kind === 'utility') && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">Owner</span>
              {owner ? (
                <div className="flex items-center gap-2">
                  <span
                    style={{ backgroundColor: owner.color }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                  <span className="text-xs font-bold text-slate-900">
                    {owner.token} {owner.name}
                  </span>
                  {prop?.isMortgaged && (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 uppercase">
                      Mortgaged
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-xs font-bold text-emerald-700">Available from Bank</span>
              )}
            </div>
          )}

          {/* Street Rent Schedule */}
          {tile.kind === 'property' && tile.rentTiers && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5">
                <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  Rent Schedule
                </span>
                {isMonopoly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" /> Full Set (2× base)
                  </span>
                )}
              </div>
              <div className="space-y-1 text-xs">
                {[
                  { label: 'Site Only', value: tile.rentTiers[0], active: !isMonopoly && (prop?.houses ?? 0) === 0 && !!owner },
                  { label: 'Full Colour Set', value: tile.rentTiers[0] * 2, active: isMonopoly && (prop?.houses ?? 0) === 0 },
                  { label: 'With 1 House', value: tile.rentTiers[1], active: prop?.houses === 1 },
                  { label: 'With 2 Houses', value: tile.rentTiers[2], active: prop?.houses === 2 },
                  { label: 'With 3 Houses', value: tile.rentTiers[3], active: prop?.houses === 3 },
                  { label: 'With 4 Houses', value: tile.rentTiers[4], active: prop?.houses === 4 },
                  { label: 'With Hotel', value: tile.rentTiers[5], active: (prop?.houses ?? 0) >= 5 },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between rounded-md px-2 py-1 ${
                      row.active && !prop?.isMortgaged
                        ? 'bg-emerald-50 font-bold text-emerald-900 ring-1 ring-emerald-300'
                        : 'text-slate-700'
                    }`}
                  >
                    <span>{row.label}</span>
                    <span className="font-mono-num font-semibold">{formatCurrency(row.value)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                <div>
                  House / Hotel Cost:{' '}
                  <strong className="font-mono-num text-slate-900">
                    {formatCurrency(tile.houseCost ?? 0)}
                  </strong>
                </div>
                <div className="text-right">
                  Mortgage Value:{' '}
                  <strong className="font-mono-num text-slate-900">
                    {formatCurrency(tile.mortgageValue ?? 0)}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Station Rent Schedule */}
          {tile.kind === 'station' && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs">
              <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Station Rent
              </p>
              <div className="space-y-1 text-slate-700">
                <div className="flex justify-between"><span>1 Station Owned</span><strong className="font-mono-num">£25</strong></div>
                <div className="flex justify-between"><span>2 Stations Owned</span><strong className="font-mono-num">£50</strong></div>
                <div className="flex justify-between"><span>3 Stations Owned</span><strong className="font-mono-num">£100</strong></div>
                <div className="flex justify-between"><span>4 Stations Owned</span><strong className="font-mono-num">£200</strong></div>
              </div>
              <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                Mortgage Value: <strong className="font-mono-num text-slate-800">{formatCurrency(tile.mortgageValue ?? 100)}</strong>
              </p>
            </div>
          )}

          {/* Utility Rent Schedule */}
          {tile.kind === 'utility' && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700 shadow-2xs">
              <p className="mb-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Utility Multiplier
              </p>
              <p>1 Utility owned: <strong>4×</strong> amount shown on dice.</p>
              <p className="mt-1">Both Utilities owned: <strong>10×</strong> amount shown on dice.</p>
              <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                Mortgage Value: <strong className="font-mono-num text-slate-800">{formatCurrency(tile.mortgageValue ?? 75)}</strong>
              </p>
            </div>
          )}

          {/* Special Spaces Info */}
          {tile.kind === 'free_parking' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-center">
              <p className="text-xs font-semibold text-emerald-800">
                {rules.freeParkingJackpot
                  ? 'All taxes and bank fines collect here until someone lands directly on Free Parking!'
                  : 'Free Parking Jackpot is OFF for this room. Take a breather!'}
              </p>
              {rules.freeParkingJackpot && (
                <p className="font-mono-num mt-1.5 text-2xl font-extrabold text-emerald-900">
                  {formatCurrency(state.freeParkingPot)}
                </p>
              )}
            </div>
          )}

          {tile.kind === 'go' && (
            <p className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
              Collect <strong>£200</strong> every time you pass GO.
              {rules.doubleGoOnExactLanding
                ? ' House Rule ON: Landing directly on GO pays £400!'
                : ''}
            </p>
          )}

          {tile.kind === 'tax' && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <Landmark className="h-5 w-5 shrink-0 text-rose-600" />
              <span>
                Landing here costs <strong className="font-mono-num">{formatCurrency(tile.taxAmount ?? 100)}</strong>.
                {rules.freeParkingJackpot ? ' Added to Free Parking Jackpot!' : ''}
              </span>
            </div>
          )}

          {(tile.kind === 'jail' || tile.kind === 'go_to_jail') && (
            <div className="flex items-center gap-2.5 rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-900">
              <ShieldAlert className="h-5 w-5 shrink-0 text-orange-600" />
              <span>
                {tile.kind === 'jail'
                  ? 'Passing through is free (Just Visiting). Inmates can pay £50 bail, use a Jail Free card, or roll doubles within 3 turns.'
                  : 'Go directly to Jail. Do not pass GO, do not collect £200.'}
              </span>
            </div>
          )}

          {(tile.kind === 'chance' || tile.kind === 'community_chest') && (
            <p className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
              Landing here automatically draws the top {tile.name} card and resolves its effect in the activity log.
            </p>
          )}

          {/* Players currently here */}
          {playersHere.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Here now:</span>
              {playersHere.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800"
                >
                  {p.token} {p.name}
                </span>
              ))}
            </div>
          )}

          {/* Owner Controls */}
          {isOwner && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              {tile.kind === 'property' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!buildCheck.allowed}
                    title={buildCheck.reason}
                    onClick={() =>
                      onAction({ type: 'BUILD_HOUSE', playerId: viewingPlayerId, tileId })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {(prop?.houses ?? 0) === 4 ? 'Hotel' : 'Build'} ({formatCurrency(tile.houseCost ?? 0)})
                  </button>
                  <button
                    type="button"
                    disabled={!sellCheck.allowed}
                    title={sellCheck.reason}
                    onClick={() =>
                      onAction({ type: 'SELL_HOUSE', playerId: viewingPlayerId, tileId })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Minus className="h-3.5 w-3.5" />
                    Sell (+{formatCurrency(Math.floor((tile.houseCost ?? 0) / 2))})
                  </button>
                </div>
              )}

              {prop?.isMortgaged ? (
                <button
                  type="button"
                  disabled={!canUnmortgage}
                  onClick={() =>
                    onAction({ type: 'UNMORTGAGE_PROPERTY', playerId: viewingPlayerId, tileId })
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-45"
                >
                  <Home className="h-3.5 w-3.5" />
                  Unmortgage for {formatCurrency(unmortgageCost)}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!mortgageCheck.allowed}
                  title={mortgageCheck.reason}
                  onClick={() =>
                    onAction({ type: 'MORTGAGE_PROPERTY', playerId: viewingPlayerId, tileId })
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Mortgage (+{formatCurrency(tile.mortgageValue ?? 0)})
                </button>
              )}

              {!buildCheck.allowed && tile.kind === 'property' && buildCheck.reason && (
                <p className="text-center text-[11px] text-slate-500">{buildCheck.reason}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
