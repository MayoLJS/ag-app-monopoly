import { BOARD_TILE_MAP, COLOR_GROUP_META, STREET_COLOR_GROUPS } from './boardData.js';
import { getOwnedTileIds, hasHousesInGroup } from './monopolyEngine.js';
import type { ColorGroup, MonopolyGameState } from './types';

export interface TradeDraftInput {
  fromPlayerId: string;
  toPlayerId: string;
  offerTileIds: number[];
  offerCash: number;
  offerJailCards: number;
  requestTileIds: number[];
  requestCash: number;
  requestJailCards: number;
}

export interface TradeFairnessEvaluation {
  /** Strategic value of what fromPlayer gives to toPlayer */
  fromGivesValue: number;
  /** Strategic value of what toPlayer gives to fromPlayer */
  toGivesValue: number;
  /** 0 = heavily favours fromPlayer, 50 = dead even, 100 = heavily favours toPlayer */
  meterPercent: number;
  verdict: 'balanced' | 'slight_edge' | 'lopsided';
  favorsPlayerId: string | null;
  completesForFrom: ColorGroup[];
  completesForTo: ColorGroup[];
  label: string;
}

export interface SmartTradeSuggestion {
  id: string;
  kind: 'win_win' | 'complete_set';
  targetPlayerId: string;
  headline: string;
  subtitle: string;
  offerTileIds: number[];
  offerCash: number;
  requestTileIds: number[];
  requestCash: number;
  note: string;
}

const JAIL_CARD_VALUE = 50;

function getTileBaseValue(state: MonopolyGameState, tileId: number): number {
  const tile = BOARD_TILE_MAP[tileId];
  if (!tile?.price) return 0;
  const prop = state.properties[tileId];
  return prop?.isMortgaged ? Math.round(tile.price * 0.6) : tile.price;
}

function findNewlyCompletedGroups(
  state: MonopolyGameState,
  recipientId: string,
  incomingTileIds: number[],
  outgoingTileIds: number[]
): ColorGroup[] {
  const ownedNow = new Set(getOwnedTileIds(state, recipientId));
  const afterTrade = new Set(ownedNow);
  outgoingTileIds.forEach((id) => afterTrade.delete(id));
  incomingTileIds.forEach((id) => afterTrade.add(id));

  const completed: ColorGroup[] = [];
  for (const grp of STREET_COLOR_GROUPS) {
    const ids = COLOR_GROUP_META[grp].tileIds;
    const hadAllBefore = ids.every((id) => ownedNow.has(id));
    const hasAllAfter = ids.every((id) => afterTrade.has(id));
    if (!hadAllBefore && hasAllAfter) {
      completed.push(grp);
    }
  }
  return completed;
}

function getGroupStrategicBonus(group: ColorGroup): number {
  const ids = COLOR_GROUP_META[group].tileIds;
  const totalFace = ids.reduce((sum, id) => sum + (BOARD_TILE_MAP[id]?.price ?? 0), 0);
  // Completing a full colour set unlocks houses/hotels — worth ~55% of group list value
  return Math.round(totalFace * 0.55);
}

/**
 * Evaluates a trade's fairness taking into account both raw £ face value
 * and strategic Monopoly-completion bonuses for each side.
 */
export function evaluateTradeFairness(
  state: MonopolyGameState,
  trade: TradeDraftInput
): TradeFairnessEvaluation {
  const playersById = Object.fromEntries(state.players.map((p) => [p.id, p]));
  const fromPlayer = playersById[trade.fromPlayerId];
  const toPlayer = playersById[trade.toPlayerId];

  const completesForTo = findNewlyCompletedGroups(
    state,
    trade.toPlayerId,
    trade.offerTileIds,
    trade.requestTileIds
  );
  const completesForFrom = findNewlyCompletedGroups(
    state,
    trade.fromPlayerId,
    trade.requestTileIds,
    trade.offerTileIds
  );

  const fromRaw =
    trade.offerTileIds.reduce((sum, id) => sum + getTileBaseValue(state, id), 0) +
    Math.max(0, trade.offerCash) +
    Math.max(0, trade.offerJailCards) * JAIL_CARD_VALUE;

  const toRaw =
    trade.requestTileIds.reduce((sum, id) => sum + getTileBaseValue(state, id), 0) +
    Math.max(0, trade.requestCash) +
    Math.max(0, trade.requestJailCards) * JAIL_CARD_VALUE;

  const fromBonus = completesForTo.reduce((sum, grp) => sum + getGroupStrategicBonus(grp), 0);
  const toBonus = completesForFrom.reduce((sum, grp) => sum + getGroupStrategicBonus(grp), 0);

  const fromGivesValue = fromRaw + fromBonus;
  const toGivesValue = toRaw + toBonus;

  const total = fromGivesValue + toGivesValue;
  if (total <= 0) {
    return {
      fromGivesValue: 0,
      toGivesValue: 0,
      meterPercent: 50,
      verdict: 'balanced',
      favorsPlayerId: null,
      completesForFrom,
      completesForTo,
      label: 'Select assets to compare',
    };
  }

  // meterPercent > 50 means fromGivesValue > toGivesValue (favours toPlayer)
  const meterPercent = Math.round((fromGivesValue / total) * 100);
  const diffPct = Math.abs(meterPercent - 50);

  let verdict: TradeFairnessEvaluation['verdict'] = 'balanced';
  let favorsPlayerId: string | null = null;
  let label = 'Fair Deal';

  if (diffPct <= 11) {
    verdict = 'balanced';
    favorsPlayerId = null;
    label = 'Fair Deal';
  } else if (diffPct <= 22) {
    verdict = 'slight_edge';
    favorsPlayerId = meterPercent > 50 ? trade.toPlayerId : trade.fromPlayerId;
    const favoredName =
      favorsPlayerId === trade.toPlayerId ? toPlayer?.name ?? 'Partner' : fromPlayer?.name ?? 'You';
    label = `Slight edge to ${favoredName}`;
  } else {
    verdict = 'lopsided';
    favorsPlayerId = meterPercent > 50 ? trade.toPlayerId : trade.fromPlayerId;
    const favoredName =
      favorsPlayerId === trade.toPlayerId ? toPlayer?.name ?? 'Partner' : fromPlayer?.name ?? 'You';
    label = `Favours ${favoredName}`;
  }

  return {
    fromGivesValue,
    toGivesValue,
    meterPercent,
    verdict,
    favorsPlayerId,
    completesForFrom,
    completesForTo,
    label,
  };
}

function isTradeableTile(state: MonopolyGameState, tileId: number): boolean {
  const tile = BOARD_TILE_MAP[tileId];
  if (!tile) return false;
  if (tile.kind === 'property' && tile.group && hasHousesInGroup(state, tile.group)) {
    return false;
  }
  return true;
}

/** Finds street groups where `playerId` owns all tiles except 1 currently held by another player. */
function findOneAwayNeeds(
  state: MonopolyGameState,
  playerId: string
): Array<{ group: ColorGroup; missingTileId: number; holderId: string }> {
  const needs: Array<{ group: ColorGroup; missingTileId: number; holderId: string }> = [];

  for (const grp of STREET_COLOR_GROUPS) {
    const ids = COLOR_GROUP_META[grp].tileIds;
    const ownedByMe = ids.filter((id) => state.properties[id]?.ownerId === playerId);
    if (ownedByMe.length !== ids.length - 1) continue;

    const missingTileId = ids.find((id) => state.properties[id]?.ownerId !== playerId);
    if (missingTileId === undefined) continue;

    const holderId = state.properties[missingTileId]?.ownerId;
    if (!holderId || holderId === playerId) continue;
    if (!isTradeableTile(state, missingTileId)) continue;

    needs.push({ group: grp, missingTileId, holderId });
  }

  return needs;
}

/**
 * Generates up to 3 high-signal smart trade suggestions for `fromPlayerId`:
 * 1) Win-Win Mutual Monopoly Swaps (both players finish a colour set!)
 * 2) Complete-Your-Set offers (acquire your missing street with a fair cash/spare-deed package)
 */
export function findSmartTradeSuggestions(
  state: MonopolyGameState,
  fromPlayerId: string
): SmartTradeSuggestion[] {
  const fromPlayer = state.players.find((p) => p.id === fromPlayerId);
  if (!fromPlayer || fromPlayer.isBankrupt) return [];

  const suggestions: SmartTradeSuggestion[] = [];
  const seenKeys = new Set<string>();
  const myNeeds = findOneAwayNeeds(state, fromPlayerId);
  const playersById = Object.fromEntries(state.players.map((p) => [p.id, p]));

  // 1. Mutual Win-Win Swaps (both players complete a colour set!)
  for (const myNeed of myNeeds) {
    const partner = playersById[myNeed.holderId];
    if (!partner || partner.isBankrupt) continue;

    const partnerNeeds = findOneAwayNeeds(state, partner.id).filter(
      (n) => n.holderId === fromPlayerId
    );

    for (const pNeed of partnerNeeds) {
      const key = `win-${partner.id}-${pNeed.missingTileId}-${myNeed.missingTileId}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const myTile = BOARD_TILE_MAP[pNeed.missingTileId];
      const theirTile = BOARD_TILE_MAP[myNeed.missingTileId];
      if (!myTile || !theirTile) continue;

      const myVal = getTileBaseValue(state, myTile.id) + getGroupStrategicBonus(pNeed.group);
      const theirVal = getTileBaseValue(state, theirTile.id) + getGroupStrategicBonus(myNeed.group);
      const diff = Math.round((theirVal - myVal) / 10) * 10;

      const offerCash = diff > 0 ? Math.min(diff, Math.floor(fromPlayer.cash / 10) * 10) : 0;
      const requestCash = diff < 0 ? Math.min(-diff, Math.floor(partner.cash / 10) * 10) : 0;

      suggestions.push({
        id: key,
        kind: 'win_win',
        targetPlayerId: partner.id,
        headline: `Win-Win Swap with ${partner.name}`,
        subtitle: `You complete ${COLOR_GROUP_META[myNeed.group].label} • ${partner.name} completes ${COLOR_GROUP_META[pNeed.group].label}`,
        offerTileIds: [myTile.id],
        offerCash,
        requestTileIds: [theirTile.id],
        requestCash,
        note: `Win-win swap! I get ${theirTile.shortName} for my ${COLOR_GROUP_META[myNeed.group].label} set and you finish ${COLOR_GROUP_META[pNeed.group].label}!`,
      });
    }
  }

  // 2. Complete-Your-Set offers (when no direct mutual swap covers this need)
  const mySpareTiles = getOwnedTileIds(state, fromPlayerId).filter((tid) => {
    if (!isTradeableTile(state, tid)) return false;
    const tile = BOARD_TILE_MAP[tid];
    if (!tile?.group) return false;
    // Don't offer pieces of sets we're already 1 away from completing or already own fully
    const grpIds = COLOR_GROUP_META[tile.group].tileIds;
    const ownedCount = grpIds.filter((id) => state.properties[id]?.ownerId === fromPlayerId).length;
    return ownedCount === 1;
  });

  for (const myNeed of myNeeds) {
    if (suggestions.length >= 3) break;
    const partner = playersById[myNeed.holderId];
    if (!partner || partner.isBankrupt) continue;

    const alreadyHasWinWin = suggestions.some(
      (s) => s.kind === 'win_win' && s.requestTileIds.includes(myNeed.missingTileId)
    );
    if (alreadyHasWinWin) continue;

    const targetTile = BOARD_TILE_MAP[myNeed.missingTileId];
    if (!targetTile) continue;

    const fairTargetPrice = Math.round(((targetTile.price ?? 150) * 1.45) / 10) * 10;
    const spare = mySpareTiles[0];

    let offerTileIds: number[] = [];
    let offerCash = 0;

    if (spare !== undefined && spare !== targetTile.id) {
      const spareVal = getTileBaseValue(state, spare);
      offerTileIds = [spare];
      offerCash = Math.max(0, Math.min(Math.round((fairTargetPrice - spareVal) / 10) * 10, fromPlayer.cash));
    } else {
      offerCash = Math.min(fairTargetPrice, Math.floor(fromPlayer.cash / 10) * 10);
    }

    if (offerTileIds.length === 0 && offerCash <= 0) continue;

    const key = `set-${partner.id}-${targetTile.id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    suggestions.push({
      id: key,
      kind: 'complete_set',
      targetPlayerId: partner.id,
      headline: `Complete ${COLOR_GROUP_META[myNeed.group].label} Set`,
      subtitle: `Request ${targetTile.shortName} from ${partner.name}`,
      offerTileIds,
      offerCash,
      requestTileIds: [targetTile.id],
      requestCash: 0,
      note: `Would love ${targetTile.shortName} to complete my ${COLOR_GROUP_META[myNeed.group].label} set — how's this offer?`,
    });
  }

  // 3. Early-game Group Pair-Up: when you hold 1 street in a group and an opponent holds another
  if (suggestions.length < 2) {
    for (const grp of STREET_COLOR_GROUPS) {
      if (suggestions.length >= 3) break;
      const ids = COLOR_GROUP_META[grp].tileIds;
      const myInGroup = ids.filter((id) => state.properties[id]?.ownerId === fromPlayerId);
      if (myInGroup.length === 0 || myInGroup.length >= ids.length) continue;

      const rivalTileId = ids.find((id) => {
        const owner = state.properties[id]?.ownerId;
        return owner && owner !== fromPlayerId && isTradeableTile(state, id);
      });
      if (rivalTileId === undefined) continue;

      const holderId = state.properties[rivalTileId]?.ownerId;
      if (!holderId) continue;
      const partner = playersById[holderId];
      if (!partner || partner.isBankrupt) continue;

      const key = `pair-${partner.id}-${rivalTileId}`;
      if (seenKeys.has(key) || suggestions.some((s) => s.requestTileIds.includes(rivalTileId))) {
        continue;
      }
      seenKeys.add(key);

      const rivalTile = BOARD_TILE_MAP[rivalTileId];
      if (!rivalTile) continue;

      const fairOffer = Math.round(((rivalTile.price ?? 140) * 1.2) / 10) * 10;
      const swapTile = mySpareTiles.find((tid) => BOARD_TILE_MAP[tid]?.group !== grp);
      let offerTileIds: number[] = [];
      let offerCash = 0;

      if (swapTile !== undefined) {
        offerTileIds = [swapTile];
        const diff = Math.round((fairOffer - getTileBaseValue(state, swapTile)) / 10) * 10;
        offerCash = Math.max(0, Math.min(diff, Math.floor(fromPlayer.cash / 10) * 10));
      } else {
        offerCash = Math.min(fairOffer, Math.floor(fromPlayer.cash / 10) * 10);
      }

      if (offerTileIds.length === 0 && offerCash <= 0) continue;

      suggestions.push({
        id: key,
        kind: 'complete_set',
        targetPlayerId: partner.id,
        headline: `Build ${COLOR_GROUP_META[grp].label} Set`,
        subtitle: `Pair ${rivalTile.shortName} (${partner.name}) with your ${BOARD_TILE_MAP[myInGroup[0]]?.shortName}`,
        offerTileIds,
        offerCash,
        requestTileIds: [rivalTileId],
        requestCash: 0,
        note: `Want to trade ${rivalTile.shortName} so I can build up ${COLOR_GROUP_META[grp].label}?`,
      });
    }
  }

  return suggestions.slice(0, 3);
}
