import React from 'react';
import {
  ArrowDownLeft,
  Car,
  Droplets,
  HelpCircle,
  Landmark,
  Lightbulb,
  Lock,
  ShieldAlert,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import { COLOR_GROUP_META, getTileGridPosition } from '../games/monopoly/boardData';
import type { BoardTileData, MonopolyPlayer, PropertyState } from '../games/monopoly/types';

interface BoardTileProps {
  tile: BoardTileData;
  propertyState?: PropertyState;
  owner?: MonopolyPlayer;
  playersHere: MonopolyPlayer[];
  isActivePlayerTile: boolean;
  isSelected: boolean;
  showTerritoryWash?: boolean;
  isHighlightedOwner?: boolean;
  isDimmed?: boolean;
  onSelect: (tileId: number) => void;
}

const BuildingMarkers: React.FC<{ houses: number; horizontal: boolean }> = ({
  houses,
  horizontal,
}) => {
  if (houses <= 0) return null;

  if (houses >= 5) {
    return (
      <div className="flex items-center justify-center" title="Hotel">
        <svg viewBox="0 0 18 14" className="h-2.5 w-3 drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)] sm:h-3 sm:w-3.5">
          <path d="M1 6L9 1L17 6V13H1V6Z" fill="#dc2626" stroke="#fff7ed" strokeWidth="1.3" />
          <rect x="6.5" y="7.5" width="5" height="5.5" fill="#fef08a" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center gap-[1px] ${
        horizontal ? 'flex-row' : 'flex-col'
      }`}
      title={`${houses} ${houses === 1 ? 'house' : 'houses'}`}
    >
      {Array.from({ length: houses }).map((_, i) => (
        <svg
          key={i}
          viewBox="0 0 12 11"
          className="h-2 w-2 drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] sm:h-2.5 sm:w-2.5"
        >
          <path d="M1 5.5L6 1L11 5.5V10.5H1V5.5Z" fill="#16a34a" stroke="#f0fdf4" strokeWidth="1.1" />
        </svg>
      ))}
    </div>
  );
};

const PlayerTokensCluster: React.FC<{ players: MonopolyPlayer[]; compact?: boolean }> = ({
  players,
  compact,
}) => {
  if (players.length === 0) return null;
  const sizeClass =
    players.length > 2 || compact
      ? 'h-3.5 w-3.5 text-[8px] sm:h-5 sm:w-5 sm:text-[11px]'
      : 'h-4.5 w-4.5 text-[10px] sm:h-6 sm:w-6 sm:text-[13px]';

  return (
    <div className="pointer-events-none flex flex-wrap items-center justify-center gap-0.5">
      {players.map((p) => (
        <span
          key={p.id}
          title={`${p.name}${p.inJail ? ' (In Jail)' : ''}`}
          style={{
            borderColor: p.color,
            boxShadow: `0 2px 6px rgba(15,23,42,0.55), 0 0 0 1.5px ${p.color}`,
          }}
          className={`animate-token-pop inline-flex items-center justify-center rounded-full border bg-white/95 leading-none ${sizeClass}`}
        >
          {p.token}
        </span>
      ))}
    </div>
  );
};

export const BoardTile: React.FC<BoardTileProps> = ({
  tile,
  propertyState,
  owner,
  playersHere,
  isActivePlayerTile,
  isSelected,
  showTerritoryWash = false,
  isHighlightedOwner = false,
  isDimmed = false,
  onSelect,
}) => {
  const { row, col, side } = getTileGridPosition(tile.id);
  const groupMeta = tile.group ? COLOR_GROUP_META[tile.group] : null;
  const isMortgaged = propertyState?.isMortgaged ?? false;
  const houses = propertyState?.houses ?? 0;

  const gridStyle: React.CSSProperties = {
    gridRowStart: row,
    gridColumnStart: col,
  };

  // 4 iconic corner squares
  if (side === 'corner') {
    const jailedPlayers = tile.id === 10 ? playersHere.filter((p) => p.inJail) : [];
    const visitingPlayers = tile.id === 10 ? playersHere.filter((p) => !p.inJail) : playersHere;

    return (
      <button
        type="button"
        id={`board-tile-${tile.id}`}
        style={gridStyle}
        onClick={() => onSelect(tile.id)}
        aria-label={tile.name}
        className={`group relative flex h-full w-full flex-col items-center justify-between overflow-hidden border border-[#1a2c32]/85 bg-[#ecf5ea] p-1 text-[#122026] transition-all hover:z-30 hover:bg-white hover:shadow-lg focus:outline-none ${
          isActivePlayerTile ? 'z-10 ring-2 ring-emerald-500 ring-inset' : ''
        } ${isSelected ? 'z-20 ring-2 ring-amber-500 ring-inset' : ''}`}
      >
        {tile.id === 0 && (
          <div className="flex h-full w-full flex-col items-center justify-between py-0.5">
            <span className="text-center text-[5.5px] leading-tight font-extrabold tracking-tight text-slate-700 uppercase sm:text-[7.5px]">
              Pass GO
              <span className="block font-mono-num text-emerald-700">+£200</span>
            </span>
            <span className="font-display text-xs font-extrabold tracking-tight text-red-600 sm:text-lg">
              GO
            </span>
            <ArrowDownLeft className="h-3 w-3 text-red-600 sm:h-4 sm:w-4" strokeWidth={2.6} />
          </div>
        )}

        {tile.id === 10 && (
          <div className="relative flex h-full w-full flex-col items-end justify-between">
            <div className="flex h-[68%] w-[68%] flex-col items-center justify-center rounded-bl-md border-b border-l border-[#1a2c32]/75 bg-gradient-to-br from-orange-400 to-orange-500 p-0.5 text-white shadow-inner">
              <Lock className="h-2.5 w-2.5 opacity-95 sm:h-3.5 sm:w-3.5" />
              <span className="text-[5.5px] font-extrabold tracking-wide uppercase sm:text-[7px]">
                In Jail
              </span>
              {jailedPlayers.length > 0 && (
                <div className="mt-0.5">
                  <PlayerTokensCluster players={jailedPlayers} compact />
                </div>
              )}
            </div>
            <span className="w-full text-left text-[5px] leading-none font-bold tracking-tight text-slate-600 uppercase sm:text-[6.5px]">
              Visiting
            </span>
          </div>
        )}

        {tile.id === 20 && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-br from-emerald-50/80 to-white">
            <Car className="h-3.5 w-3.5 text-red-600 sm:h-5 sm:w-5" strokeWidth={2.2} />
            <span className="text-center text-[6px] leading-[1.05] font-extrabold tracking-tight text-slate-800 uppercase sm:text-[8px]">
              Free
              <br />
              Parking
            </span>
          </div>
        )}

        {tile.id === 30 && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-br from-rose-50 to-amber-50/75">
            <ShieldAlert className="h-3.5 w-3.5 text-blue-900 sm:h-5 sm:w-5" strokeWidth={2.2} />
            <span className="text-center text-[6px] leading-[1.05] font-extrabold tracking-tight text-slate-900 uppercase sm:text-[8px]">
              Go To
              <br />
              Jail
            </span>
          </div>
        )}

        {visitingPlayers.length > 0 && (
          <div className="absolute inset-x-0 bottom-0.5 flex justify-center">
            <PlayerTokensCluster players={visitingPlayers} compact={tile.id === 10} />
          </div>
        )}
      </button>
    );
  }

  // Side tiles: True flex-based color band + body layout so text & color bands NEVER overlap!
  const isVerticalSide = side === 'left' || side === 'right';
  const bandIsHorizontal = side === 'top' || side === 'bottom';

  const containerFlexClass =
    side === 'bottom'
      ? 'flex-col'
      : side === 'top'
      ? 'flex-col-reverse'
      : side === 'left'
      ? 'flex-row-reverse'
      : 'flex-row';

  const bandSizeClass = bandIsHorizontal
    ? 'h-[24%] w-full shrink-0 border-[#1a2c32]/75 ' +
      (side === 'bottom' ? 'border-b' : 'border-t')
    : 'w-[24%] h-full shrink-0 border-[#1a2c32]/75 ' +
      (side === 'left' ? 'border-l' : 'border-r');

  const renderSpecialIcon = () => {
    switch (tile.kind) {
      case 'station':
        return <TrainFront className="h-2.5 w-2.5 shrink-0 text-slate-700 sm:h-3.5 sm:w-3.5" />;
      case 'utility':
        return tile.id === 12 ? (
          <Lightbulb className="h-2.5 w-2.5 shrink-0 text-amber-500 sm:h-3.5 sm:w-3.5" />
        ) : (
          <Droplets className="h-2.5 w-2.5 shrink-0 text-sky-600 sm:h-3.5 sm:w-3.5" />
        );
      case 'chance':
        return <HelpCircle className="h-3 w-3 shrink-0 text-orange-500 sm:h-4 sm:w-4" />;
      case 'community_chest':
        return <Sparkles className="h-3 w-3 shrink-0 text-sky-600 sm:h-4 sm:w-4" />;
      case 'tax':
        return <Landmark className="h-2.5 w-2.5 shrink-0 text-rose-700 sm:h-3.5 sm:w-3.5" />;
      default:
        return null;
    }
  };

  const tileTintClass =
    tile.kind === 'chance'
      ? 'bg-amber-50/95'
      : tile.kind === 'community_chest'
      ? 'bg-sky-50/95'
      : tile.kind === 'tax'
      ? 'bg-rose-50/95'
      : isMortgaged
      ? 'bg-[#e6eaee]'
      : 'bg-[#f8fbf7]';

  // Crisp owner color indicator stripe along the outer edge of the tile
  const ownerEdgeStyle: React.CSSProperties | undefined = owner
    ? side === 'bottom'
      ? { boxShadow: `inset 0 -${showTerritoryWash ? 4 : 3}px 0 0 ${owner.color}` }
      : side === 'top'
      ? { boxShadow: `inset 0 ${showTerritoryWash ? 4 : 3}px 0 0 ${owner.color}` }
      : side === 'left'
      ? { boxShadow: `inset ${showTerritoryWash ? 4 : 3}px 0 0 0 ${owner.color}` }
      : { boxShadow: `inset -${showTerritoryWash ? 4 : 3}px 0 0 0 ${owner.color}` }
    : undefined;

  const backgroundLayers: string[] = [];
  if (isMortgaged) {
    backgroundLayers.push(
      'repeating-linear-gradient(-45deg, rgba(100,116,139,0.12) 0px, rgba(100,116,139,0.12) 3px, transparent 3px, transparent 7px)'
    );
  }
  if (showTerritoryWash && owner) {
    const washHex = isHighlightedOwner ? `${owner.color}42` : `${owner.color}28`;
    backgroundLayers.push(`linear-gradient(${washHex}, ${washHex})`);
  }

  const surfaceOverlayStyle: React.CSSProperties | undefined =
    backgroundLayers.length > 0
      ? { backgroundImage: backgroundLayers.join(', ') }
      : undefined;

  return (
    <button
      type="button"
      id={`board-tile-${tile.id}`}
      style={{ ...gridStyle, ...ownerEdgeStyle, ...surfaceOverlayStyle }}
      onClick={() => onSelect(tile.id)}
      aria-label={`${tile.name}${tile.price ? `, £${tile.price}` : ''}${
        owner ? `, owned by ${owner.name}` : ''
      }`}
      title={`${tile.name}${tile.price ? ` (£${tile.price})` : ''}${
        owner ? ` • Owned by ${owner.name}` : ''
      }${isMortgaged ? ' • Mortgaged' : ''}`}
      className={`group relative flex h-full w-full overflow-hidden border border-[#1a2c32]/75 text-[#122026] transition-all hover:z-30 hover:scale-[1.04] hover:bg-white hover:shadow-xl focus:outline-none ${containerFlexClass} ${tileTintClass} ${
        isActivePlayerTile ? 'z-10 ring-2 ring-emerald-500 ring-inset' : ''
      } ${isHighlightedOwner ? 'z-15 ring-2 ring-slate-900 ring-inset' : ''} ${
        isSelected ? 'z-20 ring-2 ring-amber-500 ring-inset' : ''
      } ${isDimmed ? 'opacity-30' : ''}`}
    >
      {/* Flex Color Band (Zero overlap!) */}
      {tile.kind === 'property' && groupMeta && (
        <div
          style={{ backgroundColor: groupMeta.hex }}
          className={`flex items-center justify-center ${bandSizeClass}`}
        >
          <BuildingMarkers houses={houses} horizontal={bandIsHorizontal} />
        </div>
      )}

      {/* Flex Body Area */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-between px-[2px] py-[2px] sm:px-0.5 sm:py-0.5">
        <span
          className={`w-full overflow-hidden text-center font-extrabold tracking-tight text-slate-900 uppercase [overflow-wrap:anywhere] ${
            isVerticalSide
              ? 'line-clamp-2 text-[4.8px] leading-[1.02] sm:text-[6.8px] sm:leading-[1.05]'
              : 'line-clamp-2 text-[5px] leading-[1.02] sm:text-[7.2px] sm:leading-[1.05]'
          }`}
        >
          {tile.shortName}
        </span>

        {renderSpecialIcon()}

        {tile.price && (
          <span
            className={`font-mono-num shrink-0 leading-none font-bold ${
              isMortgaged
                ? 'rounded-xs bg-rose-600 px-0.5 py-[1px] text-[4.5px] text-white sm:px-1 sm:text-[6.5px]'
                : 'text-[5px] text-slate-600 sm:text-[7.5px]'
            }`}
          >
            {isMortgaged ? 'MORT' : `£${tile.price}`}
          </span>
        )}
        {tile.taxAmount && (
          <span className="font-mono-num shrink-0 text-[5px] leading-none font-bold text-rose-700 sm:text-[7.5px]">
            £{tile.taxAmount}
          </span>
        )}
      </div>

      {/* Player tokens floating cleanly on tile */}
      {playersHere.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-slate-900/5">
          <PlayerTokensCluster players={playersHere} />
        </div>
      )}
    </button>
  );
};
