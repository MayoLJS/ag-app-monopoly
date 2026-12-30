import type {
  ActivityEvent,
  ActivityEventType,
  EngineTransitionResult,
  GameRulesAdapter,
  PlayerSetup,
} from '../../types/core';
import {
  ALL_CARDS_BY_ID,
  BOARD_TILE_MAP,
  CHANCE_CARDS,
  COLOR_GROUP_META,
  COMMUNITY_CHEST_CARDS,
  LONDON_BOARD_TILES,
} from './boardData.js';
import type {
  ColorGroup,
  MonopolyAction,
  MonopolyCard,
  MonopolyGameState,
  MonopolyHouseRules,
  MonopolyPlayer,
  PropertyState,
  TradeOffer,
} from './types';

export const DEFAULT_MONOPOLY_RULES: MonopolyHouseRules = {
  freeParkingJackpot: true,
  doubleGoOnExactLanding: false,
  auctionsEnabled: false,
  turnTimerHours: 24,
  evenBuildingRule: true,
  requireFirstLapBeforeBuying: false,
  expressStart: false,
  maxTurns: 0,
};

/** Default house rules pre-selected when starting a new Family or Solo AI room */
export const FAMILY_DEFAULT_RULES: MonopolyHouseRules = {
  ...DEFAULT_MONOPOLY_RULES,
  requireFirstLapBeforeBuying: true,
};

const STARTING_CASH = 1500;
const GO_SALARY = 200;
const JAIL_FINE = 50;
const JAIL_TILE_ID = 10;

let idCounter = 1;
function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function makeEvent(
  type: ActivityEventType,
  message: string,
  extra?: {
    actorId?: string;
    amount?: number;
    tileId?: number;
    meta?: Record<string, unknown>;
  }
): ActivityEvent {
  return {
    id: makeId('evt'),
    timestamp: new Date().toISOString(),
    type,
    message,
    ...extra,
  };
}

function shuffleIds(ids: string[]): string[] {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function computeDeadline(hours: number, fromIso: string): string | null {
  if (!hours || hours <= 0) return null;
  const dt = new Date(fromIso);
  dt.setHours(dt.getHours() + hours);
  return dt.toISOString();
}

export function getPlayerById(
  state: MonopolyGameState,
  playerId: string
): MonopolyPlayer | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function getOwnedTileIds(state: MonopolyGameState, playerId: string): number[] {
  return Object.entries(state.properties)
    .filter(([, prop]) => prop.ownerId === playerId)
    .map(([id]) => Number(id))
    .sort((a, b) => a - b);
}

export function ownsFullColorGroup(
  state: MonopolyGameState,
  playerId: string,
  group: ColorGroup
): boolean {
  const meta = COLOR_GROUP_META[group];
  if (!meta) return false;
  return meta.tileIds.every((id) => state.properties[id]?.ownerId === playerId);
}

export function hasHousesInGroup(state: MonopolyGameState, group: ColorGroup): boolean {
  const meta = COLOR_GROUP_META[group];
  if (!meta) return false;
  return meta.tileIds.some((id) => (state.properties[id]?.houses ?? 0) > 0);
}

export function hasMortgagedInGroup(state: MonopolyGameState, group: ColorGroup): boolean {
  const meta = COLOR_GROUP_META[group];
  if (!meta) return false;
  return meta.tileIds.some((id) => state.properties[id]?.isMortgaged);
}

export function canBuildHouseOnTile(
  state: MonopolyGameState,
  playerId: string,
  tileId: number,
  rules: MonopolyHouseRules
): { allowed: boolean; reason?: string } {
  const tile = BOARD_TILE_MAP[tileId];
  const prop = state.properties[tileId];
  const player = getPlayerById(state, playerId);

  if (!tile || tile.kind !== 'property' || !tile.group || !tile.houseCost) {
    return { allowed: false, reason: 'Only street properties can be developed.' };
  }
  if (!player || player.isBankrupt) {
    return { allowed: false, reason: 'Player is not active.' };
  }
  if (!prop || prop.ownerId !== playerId) {
    return { allowed: false, reason: 'You do not own this property.' };
  }
  if (prop.isMortgaged) {
    return { allowed: false, reason: 'Unmortgage this property before building.' };
  }
  if (!ownsFullColorGroup(state, playerId, tile.group)) {
    return { allowed: false, reason: 'Collect the full colour set to build.' };
  }
  if (hasMortgagedInGroup(state, tile.group)) {
    return { allowed: false, reason: 'All properties in this colour set must be unmortgaged.' };
  }
  if (prop.houses >= 5) {
    return { allowed: false, reason: 'Maximum development (Hotel) reached.' };
  }
  if (rules.evenBuildingRule) {
    const groupHouses = COLOR_GROUP_META[tile.group].tileIds.map(
      (id) => state.properties[id]?.houses ?? 0
    );
    const minHouses = Math.min(...groupHouses);
    if (prop.houses > minHouses) {
      return { allowed: false, reason: 'Even building rule: build on lower-level streets first.' };
    }
  }
  if (player.cash < tile.houseCost) {
    return { allowed: false, reason: `Need £${tile.houseCost} to build.` };
  }
  return { allowed: true };
}

export function canSellHouseOnTile(
  state: MonopolyGameState,
  playerId: string,
  tileId: number,
  rules: MonopolyHouseRules
): { allowed: boolean; reason?: string } {
  const tile = BOARD_TILE_MAP[tileId];
  const prop = state.properties[tileId];
  if (!tile || tile.kind !== 'property' || !tile.group) {
    return { allowed: false, reason: 'Not a street property.' };
  }
  if (!prop || prop.ownerId !== playerId) {
    return { allowed: false, reason: 'You do not own this property.' };
  }
  if (prop.houses <= 0) {
    return { allowed: false, reason: 'No buildings to sell.' };
  }
  if (rules.evenBuildingRule) {
    const groupHouses = COLOR_GROUP_META[tile.group].tileIds.map(
      (id) => state.properties[id]?.houses ?? 0
    );
    const maxHouses = Math.max(...groupHouses);
    if (prop.houses < maxHouses) {
      return { allowed: false, reason: 'Even building rule: sell from highest-level streets first.' };
    }
  }
  return { allowed: true };
}

export function canMortgageTile(
  state: MonopolyGameState,
  playerId: string,
  tileId: number
): { allowed: boolean; reason?: string } {
  const tile = BOARD_TILE_MAP[tileId];
  const prop = state.properties[tileId];
  if (!tile || !tile.mortgageValue || !prop || prop.ownerId !== playerId) {
    return { allowed: false, reason: 'Cannot mortgage this tile.' };
  }
  if (prop.isMortgaged) {
    return { allowed: false, reason: 'Already mortgaged.' };
  }
  if (tile.group && tile.kind === 'property' && hasHousesInGroup(state, tile.group)) {
    return { allowed: false, reason: 'Sell all houses in this colour group before mortgaging.' };
  }
  return { allowed: true };
}

export function getUnmortgageCost(tileId: number): number {
  const tile = BOARD_TILE_MAP[tileId];
  if (!tile?.mortgageValue) return 0;
  return Math.ceil(tile.mortgageValue * 1.1);
}

export function calculateRent(
  state: MonopolyGameState,
  tileId: number,
  diceTotal: number,
  overrideMultiplier?: number
): number {
  const tile = BOARD_TILE_MAP[tileId];
  const prop = state.properties[tileId];
  if (!tile || !prop || !prop.ownerId || prop.isMortgaged) return 0;

  if (tile.kind === 'property' && tile.rentTiers && tile.group) {
    if (prop.houses > 0) {
      return tile.rentTiers[Math.min(prop.houses, 5)];
    }
    const base = tile.rentTiers[0];
    return ownsFullColorGroup(state, prop.ownerId, tile.group) ? base * 2 : base;
  }

  if (tile.kind === 'station') {
    const ownedStations = COLOR_GROUP_META.station.tileIds.filter(
      (id) => state.properties[id]?.ownerId === prop.ownerId && !state.properties[id]?.isMortgaged
    ).length;
    const baseRent = ownedStations > 0 ? 25 * Math.pow(2, ownedStations - 1) : 25;
    return baseRent * (overrideMultiplier ?? 1);
  }

  if (tile.kind === 'utility') {
    const ownedUtilities = COLOR_GROUP_META.utility.tileIds.filter(
      (id) => state.properties[id]?.ownerId === prop.ownerId && !state.properties[id]?.isMortgaged
    ).length;
    const mult = overrideMultiplier ?? (ownedUtilities >= 2 ? 10 : 4);
    return diceTotal * mult;
  }

  return 0;
}

export function getPlayerNetWorth(state: MonopolyGameState, playerId: string): number {
  const player = getPlayerById(state, playerId);
  if (!player) return 0;
  let total = player.cash;
  for (const [idStr, prop] of Object.entries(state.properties)) {
    if (prop.ownerId !== playerId) continue;
    const tile = BOARD_TILE_MAP[Number(idStr)];
    if (!tile) continue;
    if (prop.isMortgaged) {
      total += tile.mortgageValue ?? 0;
    } else {
      total += tile.price ?? 0;
    }
    if (prop.houses > 0 && tile.houseCost) {
      total += prop.houses * tile.houseCost;
    }
  }
  return total;
}

function cloneState(state: MonopolyGameState): MonopolyGameState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    properties: Object.fromEntries(
      Object.entries(state.properties).map(([k, v]) => [Number(k), { ...v }])
    ),
    turn: { ...state.turn },
    lastDice: state.lastDice ? { ...state.lastDice } : null,
    lastDrawnCard: state.lastDrawnCard ? { ...state.lastDrawnCard } : null,
    pendingDecision: state.pendingDecision ? { ...state.pendingDecision } : null,
    pendingDebt: state.pendingDebt ? { ...state.pendingDebt } : null,
    pendingAuction: state.pendingAuction
      ? {
          ...state.pendingAuction,
          eligiblePlayerIds: [...state.pendingAuction.eligiblePlayerIds],
          bids: Object.fromEntries(
            Object.entries(state.pendingAuction.bids).map(([k, v]) => [k, { ...v }])
          ),
        }
      : null,
    trades: state.trades.map((t) => ({
      ...t,
      offerTileIds: [...t.offerTileIds],
      requestTileIds: [...t.requestTileIds],
    })),
    chanceDeckOrder: [...state.chanceDeckOrder],
    chestDeckOrder: [...state.chestDeckOrder],
  };
}

function getNextActivePlayerId(state: MonopolyGameState, currentPlayerId: string): string {
  const idx = state.players.findIndex((p) => p.id === currentPlayerId);
  const count = state.players.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const candidate = state.players[(idx + offset) % count];
    if (!candidate.isBankrupt) return candidate.id;
  }
  return currentPlayerId;
}

function finishMovePhase(state: MonopolyGameState, player: MonopolyPlayer): void {
  if (state.pendingDebt) {
    state.turn.phase = 'DEBT_RESOLUTION';
    return;
  }
  if (state.pendingDecision) {
    state.turn.phase = 'POST_ROLL_ACTION';
    return;
  }
  if (state.pendingAuction) {
    state.turn.phase = 'AUCTION_PENDING';
    return;
  }
  if (state.extraRollEarned && !player.inJail) {
    state.turn.phase = 'ROLL_REQUIRED';
  } else {
    state.turn.phase = 'TURN_COMPLETE';
  }
}

function chargePlayer(
  state: MonopolyGameState,
  player: MonopolyPlayer,
  amount: number,
  creditorId: string | 'bank',
  reason: string,
  rules: MonopolyHouseRules,
  events: ActivityEvent[],
  tileId?: number,
  addsToFreeParking = false
): void {
  if (amount <= 0) return;

  if (player.cash >= amount) {
    player.cash -= amount;
    if (creditorId === 'bank') {
      if (addsToFreeParking && rules.freeParkingJackpot) {
        state.freeParkingPot += amount;
      }
      events.push(
        makeEvent('tax', `${player.name} paid £${amount} (${reason}).`, {
          actorId: player.id,
          amount,
          tileId,
          meta: {
            kind: 'tax',
            reason,
            toFreeParking: addsToFreeParking && rules.freeParkingJackpot,
            freeParkingPot: state.freeParkingPot,
            remainingCash: player.cash,
          },
        })
      );
    } else {
      const creditor = getPlayerById(state, creditorId);
      if (creditor && !creditor.isBankrupt) {
        creditor.cash += amount;
      }
      events.push(
        makeEvent(
          'rent',
          `${player.name} paid £${amount} rent to ${creditor?.name ?? 'owner'} (${reason}).`,
          {
            actorId: player.id,
            amount,
            tileId,
            meta: {
              kind: 'rent',
              creditorId,
              creditorName: creditor?.name ?? 'Owner',
              creditorToken: creditor?.token ?? '🏠',
              creditorColor: creditor?.color ?? '#10b981',
              reason,
              remainingCash: player.cash,
            },
          }
        )
      );
    }
  } else {
    state.pendingDebt = {
      creditorId,
      amount,
      reason,
      tileId,
    };
    state.turn.phase = 'DEBT_RESOLUTION';
    const targetName =
      creditorId === 'bank'
        ? 'the Bank'
        : getPlayerById(state, creditorId)?.name ?? 'another player';
    events.push(
      makeEvent(
        'rent',
        `${player.name} owes £${amount} to ${targetName} (${reason}) and must raise funds.`,
        {
          actorId: player.id,
          amount,
          tileId,
          meta: { kind: 'debt', creditorId, creditorName: targetName, reason },
        }
      )
    );
  }
}

function sendPlayerToJail(
  state: MonopolyGameState,
  player: MonopolyPlayer,
  reason: string,
  events: ActivityEvent[]
): void {
  player.position = JAIL_TILE_ID;
  player.inJail = true;
  player.jailTurns = 0;
  player.consecutiveDoubles = 0;
  state.extraRollEarned = false;
  state.turn.phase = 'TURN_COMPLETE';
  events.push(
    makeEvent('jail', `${player.name} went to Jail! (${reason})`, {
      actorId: player.id,
      tileId: JAIL_TILE_ID,
    })
  );
}

export function canPlayerBuyProperties(
  player: MonopolyPlayer,
  rules: MonopolyHouseRules
): boolean {
  if (!rules.requireFirstLapBeforeBuying) return true;
  return (player.lapsCompleted ?? 0) >= 1;
}

function recordLapPassed(
  player: MonopolyPlayer,
  rules: MonopolyHouseRules,
  events: ActivityEvent[]
): void {
  const prevLaps = player.lapsCompleted ?? 0;
  player.lapsCompleted = prevLaps + 1;
  if (rules.requireFirstLapBeforeBuying && prevLaps === 0) {
    events.push(
      makeEvent(
        'system',
        `🏁 ${player.name} completed Lap 1 around London — buying properties is now unlocked!`,
        {
          actorId: player.id,
          tileId: 0,
          meta: { kind: 'first_lap_unlocked' },
        }
      )
    );
  }
}

function drawAndApplyCard(
  state: MonopolyGameState,
  player: MonopolyPlayer,
  deck: 'chance' | 'community_chest',
  diceTotal: number,
  rules: MonopolyHouseRules,
  events: ActivityEvent[]
): void {
  const order = deck === 'chance' ? state.chanceDeckOrder : state.chestDeckOrder;
  const cardId = order.shift();
  if (!cardId) return;
  order.push(cardId);

  const card: MonopolyCard | undefined = ALL_CARDS_BY_ID[cardId];
  if (!card) return;

  state.lastDrawnCard = {
    card,
    playerId: player.id,
    drawnAt: new Date().toISOString(),
  };

  const deckLabel = deck === 'chance' ? 'Chance' : 'Community Chest';
  const cardMeta = {
    kind: 'card',
    deck,
    cardTitle: card.title,
    cardText: card.text,
  };

  switch (card.effect.kind) {
    case 'collect': {
      player.cash += card.effect.amount;
      events.push(
        makeEvent(
          'card',
          `${player.name} drew ${deckLabel}: "${card.title}" — received £${card.effect.amount}!`,
          { actorId: player.id, amount: card.effect.amount, meta: { ...cardMeta, delta: card.effect.amount } }
        )
      );
      finishMovePhase(state, player);
      break;
    }
    case 'pay': {
      events.push(
        makeEvent(
          'card',
          `${player.name} drew ${deckLabel}: "${card.title}" (£${card.effect.amount}).`,
          { actorId: player.id, amount: card.effect.amount, meta: { ...cardMeta, delta: -card.effect.amount } }
        )
      );
      chargePlayer(
        state,
        player,
        card.effect.amount,
        'bank',
        card.title,
        rules,
        events,
        player.position,
        true
      );
      finishMovePhase(state, player);
      break;
    }
    case 'go_to_jail': {
      sendPlayerToJail(state, player, `${deckLabel} card`, events);
      break;
    }
    case 'get_out_of_jail': {
      player.getOutOfJailCards += 1;
      events.push(
        makeEvent(
          'card',
          `${player.name} drew ${deckLabel}: kept a Get Out of Jail Free card!`,
          { actorId: player.id, meta: cardMeta }
        )
      );
      finishMovePhase(state, player);
      break;
    }
    case 'collect_each': {
      const others = state.players.filter((p) => p.id !== player.id && !p.isBankrupt);
      let collected = 0;
      for (const other of others) {
        const transfer = Math.min(other.cash, card.effect.amount);
        other.cash -= transfer;
        collected += transfer;
      }
      player.cash += collected;
      events.push(
        makeEvent(
          'card',
          `${player.name} drew ${deckLabel}: "${card.title}" — collected £${collected} from the family!`,
          { actorId: player.id, amount: collected, meta: { ...cardMeta, delta: collected } }
        )
      );
      finishMovePhase(state, player);
      break;
    }
    case 'pay_each': {
      const others = state.players.filter((p) => p.id !== player.id && !p.isBankrupt);
      const totalDue = others.length * card.effect.amount;
      if (player.cash >= totalDue) {
        player.cash -= totalDue;
        for (const other of others) {
          other.cash += card.effect.amount;
        }
        events.push(
          makeEvent(
            'card',
            `${player.name} drew ${deckLabel}: "${card.title}" — paid £${card.effect.amount} to each player.`,
            { actorId: player.id, amount: totalDue, meta: { ...cardMeta, delta: -totalDue } }
          )
        );
      } else {
        chargePlayer(state, player, totalDue, 'bank', card.title, rules, events);
      }
      finishMovePhase(state, player);
      break;
    }
    case 'repairs': {
      let houses = 0;
      let hotels = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === player.id) {
          if (prop.houses === 5) hotels += 1;
          else houses += prop.houses;
        }
      }
      const totalCost = houses * card.effect.perHouse + hotels * card.effect.perHotel;
      if (totalCost === 0) {
        events.push(
          makeEvent(
            'card',
            `${player.name} drew ${deckLabel}: "${card.title}" — no buildings, £0 due!`,
            { actorId: player.id, meta: { ...cardMeta, delta: 0 } }
          )
        );
      } else {
        events.push(
          makeEvent(
            'card',
            `${player.name} drew ${deckLabel}: "${card.title}" (${houses}H / ${hotels} Hotel).`,
            { actorId: player.id, amount: totalCost, meta: { ...cardMeta, delta: -totalCost } }
          )
        );
        chargePlayer(
          state,
          player,
          totalCost,
          'bank',
          `${card.title} (${houses}H / ${hotels} Hotel)`,
          rules,
          events,
          player.position,
          true
        );
      }
      finishMovePhase(state, player);
      break;
    }
    case 'move_to': {
      const passedGo =
        card.effect.collectGo &&
        (card.effect.tileId === 0 || card.effect.tileId < player.position);
      player.position = card.effect.tileId;
      if (passedGo) {
        const bonus =
          card.effect.tileId === 0 && rules.doubleGoOnExactLanding ? GO_SALARY * 2 : GO_SALARY;
        player.cash += bonus;
        events.push(
          makeEvent(
            'card',
            `${player.name} drew ${deckLabel}: "${card.title}" and collected £${bonus} at GO!`,
            {
              actorId: player.id,
              amount: bonus,
              tileId: card.effect.tileId,
              meta: { ...cardMeta, delta: bonus },
            }
          )
        );
        recordLapPassed(player, rules, events);
      } else {
        events.push(
          makeEvent('card', `${player.name} drew ${deckLabel}: "${card.title}".`, {
            actorId: player.id,
            tileId: card.effect.tileId,
            meta: cardMeta,
          })
        );
      }
      resolveLanding(state, player, diceTotal, rules, events);
      break;
    }
    case 'move_relative': {
      player.position = (player.position + card.effect.offset + 40) % 40;
      const landed = BOARD_TILE_MAP[player.position];
      events.push(
        makeEvent(
          'card',
          `${player.name} drew ${deckLabel}: moved to ${landed?.name ?? 'new space'}.`,
          { actorId: player.id, tileId: player.position, meta: cardMeta }
        )
      );
      resolveLanding(state, player, diceTotal, rules, events);
      break;
    }
    case 'move_nearest': {
      const targets =
        card.effect.target === 'station' ? [5, 15, 25, 35] : [12, 28];
      let nextTile = targets.find((t) => t > player.position);
      let passedGo = false;
      if (nextTile === undefined) {
        nextTile = targets[0];
        passedGo = true;
      }
      player.position = nextTile;
      if (passedGo) {
        player.cash += GO_SALARY;
      }
      const landed = BOARD_TILE_MAP[nextTile];
      events.push(
        makeEvent(
          'card',
          `${player.name} drew ${deckLabel}: advanced to ${landed.name}${
            passedGo ? ' (+£200 passing GO)' : ''
          }.`,
          {
            actorId: player.id,
            tileId: nextTile,
            meta: passedGo ? { ...cardMeta, delta: GO_SALARY } : cardMeta,
          }
        )
      );
      if (passedGo) {
        recordLapPassed(player, rules, events);
      }
      resolveLanding(state, player, diceTotal, rules, events, card.effect.multiplier);
      break;
    }
  }
}

function resolveLanding(
  state: MonopolyGameState,
  player: MonopolyPlayer,
  diceTotal: number,
  rules: MonopolyHouseRules,
  events: ActivityEvent[],
  rentOverrideMultiplier?: number
): void {
  const tile = BOARD_TILE_MAP[player.position];
  if (!tile) {
    finishMovePhase(state, player);
    return;
  }

  switch (tile.kind) {
    case 'go': {
      finishMovePhase(state, player);
      break;
    }
    case 'jail': {
      finishMovePhase(state, player);
      break;
    }
    case 'free_parking': {
      if (rules.freeParkingJackpot && state.freeParkingPot > 0) {
        const jackpot = state.freeParkingPot;
        player.cash += jackpot;
        state.freeParkingPot = 0;
        events.push(
          makeEvent(
            'card',
            `${player.name} landed on Free Parking and scooped the £${jackpot} jackpot!`,
            { actorId: player.id, amount: jackpot, tileId: tile.id }
          )
        );
      }
      finishMovePhase(state, player);
      break;
    }
    case 'go_to_jail': {
      sendPlayerToJail(state, player, 'Landed on Go To Jail', events);
      break;
    }
    case 'tax': {
      const tax = tile.taxAmount ?? 100;
      chargePlayer(state, player, tax, 'bank', tile.name, rules, events, tile.id, true);
      finishMovePhase(state, player);
      break;
    }
    case 'chance': {
      drawAndApplyCard(state, player, 'chance', diceTotal, rules, events);
      break;
    }
    case 'community_chest': {
      drawAndApplyCard(state, player, 'community_chest', diceTotal, rules, events);
      break;
    }
    case 'property':
    case 'station':
    case 'utility': {
      const prop = state.properties[tile.id];
      if (!prop || prop.ownerId === null) {
        if (!canPlayerBuyProperties(player, rules)) {
          events.push(
            makeEvent(
              'system',
              `🏁 ${player.name} passed through ${tile.name} (Lap 1) — go round GO once to unlock buying!`,
              {
                actorId: player.id,
                tileId: tile.id,
                meta: { kind: 'first_lap_lock', tileId: tile.id },
              }
            )
          );
          finishMovePhase(state, player);
        } else {
          state.pendingDecision = {
            kind: 'BUY_OR_PASS',
            tileId: tile.id,
            price: tile.price ?? 0,
          };
          state.turn.phase = 'POST_ROLL_ACTION';
        }
      } else if (prop.ownerId === player.id) {
        finishMovePhase(state, player);
      } else if (prop.isMortgaged) {
        events.push(
          makeEvent(
            'rent',
            `${player.name} landed on ${tile.name} (mortgaged — £0 rent).`,
            { actorId: player.id, tileId: tile.id }
          )
        );
        finishMovePhase(state, player);
      } else {
        const rent = calculateRent(state, tile.id, diceTotal, rentOverrideMultiplier);
        chargePlayer(state, player, rent, prop.ownerId, tile.name, rules, events, tile.id);
        finishMovePhase(state, player);
      }
      break;
    }
  }
}

function resolveAuction(
  state: MonopolyGameState,
  events: ActivityEvent[]
): void {
  const auction = state.pendingAuction;
  if (!auction) return;
  const tile = BOARD_TILE_MAP[auction.tileId];
  const activePlayer = getPlayerById(state, state.turn.activePlayerId);

  let winnerId: string | null = null;
  let winningAmount = 0;

  for (const pid of auction.eligiblePlayerIds) {
    const bid = auction.bids[pid];
    if (!bid || bid.amount === null) continue;
    const bidder = getPlayerById(state, pid);
    if (!bidder || bidder.isBankrupt || bidder.cash < bid.amount) continue;
    if (bid.amount > winningAmount) {
      winningAmount = bid.amount;
      winnerId = pid;
    }
  }

  if (winnerId && winningAmount > 0 && tile) {
    const winner = getPlayerById(state, winnerId)!;
    winner.cash -= winningAmount;
    state.properties[tile.id] = {
      ownerId: winner.id,
      houses: 0,
      isMortgaged: false,
    };
    events.push(
      makeEvent(
        'auction',
        `${winner.name} won the auction for ${tile.name} with a bid of £${winningAmount}!`,
        { actorId: winner.id, amount: winningAmount, tileId: tile.id }
      )
    );
  } else if (tile) {
    events.push(
      makeEvent('auction', `No bids placed for ${tile.name} — property remains unowned.`, {
        tileId: tile.id,
      })
    );
  }

  state.pendingAuction = null;
  if (activePlayer) {
    finishMovePhase(state, activePlayer);
  } else {
    state.turn.phase = 'TURN_COMPLETE';
  }
}

export function createInitialMonopolyState(
  players: PlayerSetup[],
  rules: MonopolyHouseRules
): { state: MonopolyGameState; initialEvents: ActivityEvent[] } {
  const now = new Date().toISOString();
  const monoPlayers: MonopolyPlayer[] = players.map((p) => ({
    ...p,
    cash: STARTING_CASH,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailCards: 0,
    consecutiveDoubles: 0,
    lapsCompleted: 0,
    isBankrupt: false,
    lastActiveAt: now,
  }));

  const properties: Record<number, PropertyState> = {};
  for (const tile of LONDON_BOARD_TILES) {
    if (tile.kind === 'property' || tile.kind === 'station' || tile.kind === 'utility') {
      properties[tile.id] = { ownerId: null, houses: 0, isMortgaged: false };
    }
  }

  // Express Start: deal 2 random London streets/stations per player without giving an instant full set
  const expressSummaryParts: string[] = [];
  if (rules.expressStart) {
    const candidateTiles = LONDON_BOARD_TILES.filter(
      (t) => t.kind === 'property' || t.kind === 'station'
    );
    const shuffledTileIds = shuffleIds(candidateTiles.map((t) => String(t.id))).map(Number);

    for (const player of monoPlayers) {
      const dealtIds: number[] = [];
      const usedGroups = new Set<string>();

      for (let i = 0; i < shuffledTileIds.length && dealtIds.length < 2; i += 1) {
        const tid = shuffledTileIds[i];
        const tile = BOARD_TILE_MAP[tid];
        if (!tile || properties[tid]?.ownerId) continue;
        if (tile.group && usedGroups.has(tile.group)) continue;

        properties[tid] = { ownerId: player.id, houses: 0, isMortgaged: false };
        dealtIds.push(tid);
        if (tile.group) usedGroups.add(tile.group);
      }

      if (dealtIds.length > 0) {
        const names = dealtIds.map((id) => BOARD_TILE_MAP[id]?.shortName ?? '').join(' & ');
        expressSummaryParts.push(`${player.token} ${player.name}: ${names}`);
      }
    }
  }

  const firstPlayer = monoPlayers[0];
  const state: MonopolyGameState = {
    players: monoPlayers,
    properties,
    turn: {
      turnNumber: 1,
      dayNumber: 1,
      activePlayerId: firstPlayer?.id ?? '',
      phase: 'ROLL_REQUIRED',
      turnStartedAt: now,
      turnDeadlineAt: computeDeadline(rules.turnTimerHours, now),
    },
    lastDice: null,
    lastDrawnCard: null,
    freeParkingPot: 0,
    pendingDecision: null,
    pendingDebt: null,
    pendingAuction: null,
    trades: [],
    chanceDeckOrder: shuffleIds(CHANCE_CARDS.map((c) => c.id)),
    chestDeckOrder: shuffleIds(COMMUNITY_CHEST_CARDS.map((c) => c.id)),
    extraRollEarned: false,
    winnerId: null,
  };

  const turnCapNote =
    rules.maxTurns && rules.maxTurns > 0 ? ` (${rules.maxTurns}-turn Timed Tycoon)` : '';
  const firstLapNote = rules.requireFirstLapBeforeBuying
    ? ' 🏁 First Lap rule active: everyone goes round GO once before buying!'
    : '';
  const initialEvents: ActivityEvent[] = [
    makeEvent(
      'system',
      `New London game started${turnCapNote} with ${monoPlayers.map((p) => p.name).join(', ')}. ${
        firstPlayer?.name ?? 'Player 1'
      } rolls first!${firstLapNote}`
    ),
  ];

  if (expressSummaryParts.length > 0) {
    initialEvents.unshift(
      makeEvent(
        'system',
        `⚡ Express Start dealt 2 London deeds each — ${expressSummaryParts.join(' • ')}`
      )
    );
  }

  return { state, initialEvents };
}

export function reduceMonopolyState(
  currentState: MonopolyGameState,
  action: MonopolyAction,
  rules: MonopolyHouseRules
): EngineTransitionResult<MonopolyGameState> {
  if (currentState.turn.phase === 'GAME_OVER' && action.type !== 'DISMISS_CARD') {
    return { state: currentState, events: [], error: 'This game has already finished.' };
  }

  const state = cloneState(currentState);
  const events: ActivityEvent[] = [];
  const now = new Date().toISOString();

  switch (action.type) {
    case 'DISMISS_CARD': {
      state.lastDrawnCard = null;
      return { state, events };
    }

    case 'PAY_JAIL_FINE': {
      if (state.turn.activePlayerId !== action.playerId || state.turn.phase !== 'ROLL_REQUIRED') {
        return { state: currentState, events: [], error: 'Cannot pay jail fine right now.' };
      }
      const player = getPlayerById(state, action.playerId);
      if (!player || !player.inJail) {
        return { state: currentState, events: [], error: 'Player is not in Jail.' };
      }
      if (player.cash < JAIL_FINE) {
        return { state: currentState, events: [], error: `Need £${JAIL_FINE} to pay bail.` };
      }
      player.cash -= JAIL_FINE;
      if (rules.freeParkingJackpot) {
        state.freeParkingPot += JAIL_FINE;
      }
      player.inJail = false;
      player.jailTurns = 0;
      player.lastActiveAt = now;
      events.push(
        makeEvent('jail', `${player.name} paid £${JAIL_FINE} bail and left Jail. Ready to roll!`, {
          actorId: player.id,
          amount: JAIL_FINE,
          tileId: JAIL_TILE_ID,
        })
      );
      return { state, events };
    }

    case 'USE_JAIL_CARD': {
      if (state.turn.activePlayerId !== action.playerId || state.turn.phase !== 'ROLL_REQUIRED') {
        return { state: currentState, events: [], error: 'Cannot use Jail card right now.' };
      }
      const player = getPlayerById(state, action.playerId);
      if (!player || !player.inJail || player.getOutOfJailCards < 1) {
        return { state: currentState, events: [], error: 'No Get Out of Jail Free card available.' };
      }
      player.getOutOfJailCards -= 1;
      player.inJail = false;
      player.jailTurns = 0;
      player.lastActiveAt = now;
      events.push(
        makeEvent('jail', `${player.name} played a Get Out of Jail Free card! Ready to roll.`, {
          actorId: player.id,
          tileId: JAIL_TILE_ID,
        })
      );
      return { state, events };
    }

    case 'ROLL_DICE': {
      if (state.turn.activePlayerId !== action.playerId || state.turn.phase !== 'ROLL_REQUIRED') {
        return { state: currentState, events: [], error: 'It is not time to roll the dice.' };
      }
      const player = getPlayerById(state, action.playerId);
      if (!player || player.isBankrupt) {
        return { state: currentState, events: [], error: 'Active player is unavailable.' };
      }

      const die1 = action.forcedDice ? action.forcedDice[0] : Math.floor(Math.random() * 6) + 1;
      const die2 = action.forcedDice ? action.forcedDice[1] : Math.floor(Math.random() * 6) + 1;
      const total = die1 + die2;
      const isDouble = die1 === die2;

      player.lastActiveAt = now;
      state.lastDrawnCard = null;
      state.extraRollEarned = false;
      state.lastDice = {
        die1,
        die2,
        total,
        isDouble,
        rolledByPlayerId: player.id,
        rolledAt: now,
      };

      // Handle rolling from Jail
      if (player.inJail) {
        if (isDouble) {
          player.inJail = false;
          player.jailTurns = 0;
          const nextPos = (player.position + total) % 40;
          player.position = nextPos;
          const tile = BOARD_TILE_MAP[nextPos];
          events.push(
            makeEvent(
              'jail',
              `${player.name} rolled doubles (${die1} & ${die2}) to break out of Jail and landed on ${tile.name}!`,
              { actorId: player.id, tileId: nextPos }
            )
          );
          resolveLanding(state, player, total, rules, events);
          return { state, events };
        }

        player.jailTurns += 1;
        if (player.jailTurns >= 3) {
          if (player.cash >= JAIL_FINE) {
            player.cash -= JAIL_FINE;
            if (rules.freeParkingJackpot) state.freeParkingPot += JAIL_FINE;
            player.inJail = false;
            player.jailTurns = 0;
            const nextPos = (player.position + total) % 40;
            player.position = nextPos;
            const tile = BOARD_TILE_MAP[nextPos];
            events.push(
              makeEvent(
                'jail',
                `${player.name} rolled ${die1} & ${die2} (3rd Jail turn), paid £${JAIL_FINE} bail, and moved to ${tile.name}.`,
                { actorId: player.id, amount: JAIL_FINE, tileId: nextPos }
              )
            );
            resolveLanding(state, player, total, rules, events);
            return { state, events };
          } else {
            events.push(
              makeEvent(
                'jail',
                `${player.name} rolled ${die1} & ${die2} on their 3rd Jail turn and owes £${JAIL_FINE} bail.`,
                { actorId: player.id, amount: JAIL_FINE, tileId: JAIL_TILE_ID }
              )
            );
            chargePlayer(state, player, JAIL_FINE, 'bank', 'Mandatory Jail Bail', rules, events, JAIL_TILE_ID, true);
            return { state, events };
          }
        }

        events.push(
          makeEvent(
            'jail',
            `${player.name} rolled ${die1} & ${die2} — no doubles, stays in Jail (attempt ${player.jailTurns}/3).`,
            { actorId: player.id, tileId: JAIL_TILE_ID }
          )
        );
        state.turn.phase = 'TURN_COMPLETE';
        return { state, events };
      }

      // Normal roll
      if (isDouble) {
        player.consecutiveDoubles += 1;
        if (player.consecutiveDoubles >= 3) {
          events.push(
            makeEvent('roll', `${player.name} rolled ${die1} & ${die2} — 3rd consecutive doubles!`, {
              actorId: player.id,
            })
          );
          sendPlayerToJail(state, player, 'Rolled three doubles in a row', events);
          return { state, events };
        }
        state.extraRollEarned = true;
      } else {
        player.consecutiveDoubles = 0;
      }

      const oldPos = player.position;
      const rawNext = oldPos + total;
      const passedGo = rawNext >= 40;
      const nextPos = rawNext % 40;
      player.position = nextPos;

      const landedTile = BOARD_TILE_MAP[nextPos];

      if (passedGo) {
        const landedExactGo = nextPos === 0;
        const goAmount =
          landedExactGo && rules.doubleGoOnExactLanding ? GO_SALARY * 2 : GO_SALARY;
        player.cash += goAmount;
        events.push(
          makeEvent(
            'roll',
            `${player.name} rolled ${die1} & ${die2}${isDouble ? ' (Doubles!)' : ''}, ${
              landedExactGo ? 'landed directly on GO' : `passed GO to ${landedTile.name}`
            } and collected £${goAmount}!`,
            {
              actorId: player.id,
              amount: goAmount,
              tileId: nextPos,
              meta: {
                kind: 'roll',
                die1,
                die2,
                total,
                isDouble,
                fromTileId: oldPos,
                toTileId: nextPos,
                passedGo: true,
                goAmount,
              },
            }
          )
        );
        recordLapPassed(player, rules, events);
      } else {
        events.push(
          makeEvent(
            'roll',
            `${player.name} rolled ${die1} & ${die2}${isDouble ? ' (Doubles!)' : ''} and landed on ${landedTile.name}.`,
            {
              actorId: player.id,
              tileId: nextPos,
              meta: {
                kind: 'roll',
                die1,
                die2,
                total,
                isDouble,
                fromTileId: oldPos,
                toTileId: nextPos,
                passedGo: false,
              },
            }
          )
        );
      }

      resolveLanding(state, player, total, rules, events);
      return { state, events };
    }

    case 'BUY_PROPERTY': {
      if (
        state.turn.activePlayerId !== action.playerId ||
        state.turn.phase !== 'POST_ROLL_ACTION' ||
        !state.pendingDecision
      ) {
        return { state: currentState, events: [], error: 'No property purchase is pending.' };
      }
      const player = getPlayerById(state, action.playerId);
      const tile = BOARD_TILE_MAP[state.pendingDecision.tileId];
      if (!player || !tile) {
        return { state: currentState, events: [], error: 'Invalid property purchase.' };
      }
      const price = state.pendingDecision.price;
      if (player.cash < price) {
        return { state: currentState, events: [], error: `You need £${price} to buy ${tile.name}.` };
      }

      player.cash -= price;
      player.lastActiveAt = now;
      state.properties[tile.id] = { ownerId: player.id, houses: 0, isMortgaged: false };
      state.pendingDecision = null;

      events.push(
        makeEvent('purchase', `${player.name} bought ${tile.name} for £${price}.`, {
          actorId: player.id,
          amount: price,
          tileId: tile.id,
          meta: {
            kind: 'purchase',
            price,
            remainingCash: player.cash,
            completedSet: tile.group ? ownsFullColorGroup(state, player.id, tile.group) : false,
          },
        })
      );
      finishMovePhase(state, player);
      return { state, events };
    }

    case 'PASS_PROPERTY': {
      if (
        state.turn.activePlayerId !== action.playerId ||
        state.turn.phase !== 'POST_ROLL_ACTION' ||
        !state.pendingDecision
      ) {
        return { state: currentState, events: [], error: 'No property decision pending.' };
      }
      const player = getPlayerById(state, action.playerId);
      const tile = BOARD_TILE_MAP[state.pendingDecision.tileId];
      if (!player || !tile) {
        return { state: currentState, events: [], error: 'Invalid tile.' };
      }

      player.lastActiveAt = now;
      state.pendingDecision = null;

      if (rules.auctionsEnabled) {
        const eligiblePlayerIds = state.players
          .filter((p) => !p.isBankrupt)
          .map((p) => p.id);
        state.pendingAuction = {
          tileId: tile.id,
          startedByPlayerId: player.id,
          eligiblePlayerIds,
          bids: {},
          createdAt: now,
        };
        state.turn.phase = 'AUCTION_PENDING';
        events.push(
          makeEvent(
            'auction',
            `${player.name} passed on ${tile.name} — async blind auction opened for all family members!`,
            { actorId: player.id, tileId: tile.id }
          )
        );
      } else {
        events.push(
          makeEvent('purchase', `${player.name} passed on ${tile.name} (remains unowned).`, {
            actorId: player.id,
            tileId: tile.id,
          })
        );
        finishMovePhase(state, player);
      }
      return { state, events };
    }

    case 'SUBMIT_AUCTION_BID': {
      if (state.turn.phase !== 'AUCTION_PENDING' || !state.pendingAuction) {
        return { state: currentState, events: [], error: 'No active auction.' };
      }
      const player = getPlayerById(state, action.playerId);
      if (!player || player.isBankrupt) {
        return { state: currentState, events: [], error: 'Player cannot bid.' };
      }
      if (!state.pendingAuction.eligiblePlayerIds.includes(action.playerId)) {
        return { state: currentState, events: [], error: 'Not eligible for this auction.' };
      }
      if (action.amount !== null) {
        if (action.amount < 10 || action.amount > player.cash) {
          return {
            state: currentState,
            events: [],
            error: `Bid must be between £10 and your cash (£${player.cash}).`,
          };
        }
      }

      player.lastActiveAt = now;
      state.pendingAuction.bids[action.playerId] = {
        playerId: action.playerId,
        amount: action.amount,
        submittedAt: now,
      };

      const tile = BOARD_TILE_MAP[state.pendingAuction.tileId];
      events.push(
        makeEvent(
          'auction',
          action.amount === null
            ? `${player.name} passed on the ${tile.name} auction.`
            : `${player.name} submitted a sealed bid for ${tile.name}.`,
          { actorId: player.id, tileId: tile.id }
        )
      );

      const allSubmitted = state.pendingAuction.eligiblePlayerIds.every(
        (id) => state.pendingAuction?.bids[id] !== undefined
      );
      if (allSubmitted) {
        resolveAuction(state, events);
      }
      return { state, events };
    }

    case 'FINALIZE_AUCTION': {
      if (state.turn.phase !== 'AUCTION_PENDING' || !state.pendingAuction) {
        return { state: currentState, events: [], error: 'No active auction to close.' };
      }
      resolveAuction(state, events);
      return { state, events };
    }

    case 'BUILD_HOUSE': {
      const check = canBuildHouseOnTile(state, action.playerId, action.tileId, rules);
      if (!check.allowed) {
        return { state: currentState, events: [], error: check.reason };
      }
      const player = getPlayerById(state, action.playerId)!;
      const tile = BOARD_TILE_MAP[action.tileId];
      const prop = state.properties[action.tileId];
      player.cash -= tile.houseCost!;
      player.lastActiveAt = now;
      prop.houses += 1;

      const label = prop.houses === 5 ? 'a Hotel' : `house #${prop.houses}`;
      events.push(
        makeEvent(
          'build',
          `${player.name} built ${label} on ${tile.name} (£${tile.houseCost}).`,
          {
            actorId: player.id,
            amount: tile.houseCost,
            tileId: tile.id,
            meta: { kind: 'build', houses: prop.houses, cost: tile.houseCost },
          }
        )
      );
      return { state, events };
    }

    case 'SELL_HOUSE': {
      const check = canSellHouseOnTile(state, action.playerId, action.tileId, rules);
      if (!check.allowed) {
        return { state: currentState, events: [], error: check.reason };
      }
      const player = getPlayerById(state, action.playerId)!;
      const tile = BOARD_TILE_MAP[action.tileId];
      const prop = state.properties[action.tileId];
      const refund = Math.floor((tile.houseCost ?? 0) / 2);
      const wasHotel = prop.houses === 5;
      prop.houses -= 1;
      player.cash += refund;
      player.lastActiveAt = now;

      events.push(
        makeEvent(
          'build',
          `${player.name} sold ${wasHotel ? 'a Hotel' : 'a house'} on ${tile.name} for £${refund}.`,
          { actorId: player.id, amount: refund, tileId: tile.id }
        )
      );
      return { state, events };
    }

    case 'MORTGAGE_PROPERTY': {
      const check = canMortgageTile(state, action.playerId, action.tileId);
      if (!check.allowed) {
        return { state: currentState, events: [], error: check.reason };
      }
      const player = getPlayerById(state, action.playerId)!;
      const tile = BOARD_TILE_MAP[action.tileId];
      const prop = state.properties[action.tileId];
      prop.isMortgaged = true;
      player.cash += tile.mortgageValue!;
      player.lastActiveAt = now;

      events.push(
        makeEvent(
          'mortgage',
          `${player.name} mortgaged ${tile.name} for £${tile.mortgageValue}.`,
          { actorId: player.id, amount: tile.mortgageValue, tileId: tile.id }
        )
      );
      return { state, events };
    }

    case 'UNMORTGAGE_PROPERTY': {
      const player = getPlayerById(state, action.playerId);
      const tile = BOARD_TILE_MAP[action.tileId];
      const prop = state.properties[action.tileId];
      if (!player || !tile || !prop || prop.ownerId !== action.playerId || !prop.isMortgaged) {
        return { state: currentState, events: [], error: 'Property is not mortgaged.' };
      }
      const cost = getUnmortgageCost(action.tileId);
      if (player.cash < cost) {
        return { state: currentState, events: [], error: `Need £${cost} to lift mortgage.` };
      }
      player.cash -= cost;
      player.lastActiveAt = now;
      prop.isMortgaged = false;

      events.push(
        makeEvent(
          'mortgage',
          `${player.name} unmortgaged ${tile.name} for £${cost}.`,
          { actorId: player.id, amount: cost, tileId: tile.id }
        )
      );
      return { state, events };
    }

    case 'PAY_DEBT': {
      if (
        state.turn.activePlayerId !== action.playerId ||
        state.turn.phase !== 'DEBT_RESOLUTION' ||
        !state.pendingDebt
      ) {
        return { state: currentState, events: [], error: 'No debt awaiting payment.' };
      }
      const player = getPlayerById(state, action.playerId);
      if (!player) return { state: currentState, events: [], error: 'Invalid player.' };
      const debt = state.pendingDebt;
      if (player.cash < debt.amount) {
        return {
          state: currentState,
          events: [],
          error: `Still short £${debt.amount - player.cash}. Sell houses, mortgage deeds, or trade first.`,
        };
      }

      player.cash -= debt.amount;
      player.lastActiveAt = now;
      if (debt.creditorId === 'bank') {
        if (rules.freeParkingJackpot) state.freeParkingPot += debt.amount;
        if (player.inJail && debt.reason.includes('Bail')) {
          player.inJail = false;
          player.jailTurns = 0;
        }
        events.push(
          makeEvent('tax', `${player.name} settled £${debt.amount} debt to the Bank (${debt.reason}).`, {
            actorId: player.id,
            amount: debt.amount,
            tileId: debt.tileId,
          })
        );
      } else {
        const creditor = getPlayerById(state, debt.creditorId);
        if (creditor && !creditor.isBankrupt) {
          creditor.cash += debt.amount;
        }
        events.push(
          makeEvent(
            'rent',
            `${player.name} settled £${debt.amount} rent owed to ${creditor?.name ?? 'owner'}.`,
            { actorId: player.id, amount: debt.amount, tileId: debt.tileId }
          )
        );
      }

      state.pendingDebt = null;
      finishMovePhase(state, player);
      return { state, events };
    }

    case 'DECLARE_BANKRUPTCY': {
      if (state.turn.activePlayerId !== action.playerId) {
        return { state: currentState, events: [], error: 'Only the active player can declare bankruptcy.' };
      }
      const player = getPlayerById(state, action.playerId);
      if (!player || player.isBankrupt) {
        return { state: currentState, events: [], error: 'Player already bankrupt.' };
      }

      const creditorId = state.pendingDebt?.creditorId ?? 'bank';
      const creditor = creditorId !== 'bank' ? getPlayerById(state, creditorId) : undefined;

      // Liquidate houses at half price first
      let liquidated = player.cash;
      for (const [idStr, prop] of Object.entries(state.properties)) {
        if (prop.ownerId !== player.id) continue;
        const tile = BOARD_TILE_MAP[Number(idStr)];
        if (prop.houses > 0 && tile?.houseCost) {
          liquidated += Math.floor((prop.houses * tile.houseCost) / 2);
          prop.houses = 0;
        }
        if (creditor && !creditor.isBankrupt) {
          prop.ownerId = creditor.id;
        } else {
          prop.ownerId = null;
          prop.isMortgaged = false;
        }
      }

      if (creditor && !creditor.isBankrupt) {
        creditor.cash += liquidated;
        creditor.getOutOfJailCards += player.getOutOfJailCards;
      }

      player.cash = 0;
      player.getOutOfJailCards = 0;
      player.isBankrupt = true;
      state.pendingDebt = null;
      state.pendingDecision = null;
      state.extraRollEarned = false;

      // Cancel open trades involving bankrupt player
      for (const trade of state.trades) {
        if (
          trade.status === 'pending' &&
          (trade.fromPlayerId === player.id || trade.toPlayerId === player.id)
        ) {
          trade.status = 'cancelled';
          trade.resolvedAt = now;
        }
      }

      events.push(
        makeEvent(
          'bankruptcy',
          `${player.name} declared bankruptcy! ${
            creditor ? `Assets transferred to ${creditor.name}.` : 'Properties returned to the Bank.'
          }`,
          { actorId: player.id }
        )
      );

      const remaining = state.players.filter((p) => !p.isBankrupt);
      if (remaining.length <= 1) {
        const winner = remaining[0];
        state.winnerId = winner?.id ?? null;
        state.turn.phase = 'GAME_OVER';
        events.push(
          makeEvent(
            'system',
            `🏆 ${winner?.name ?? 'Last player standing'} is the Family Tycoon Champion!`
          )
        );
      } else {
        const nextId = getNextActivePlayerId(state, player.id);
        state.turn = {
          turnNumber: state.turn.turnNumber + 1,
          dayNumber: state.turn.dayNumber,
          activePlayerId: nextId,
          phase: 'ROLL_REQUIRED',
          turnStartedAt: now,
          turnDeadlineAt: computeDeadline(rules.turnTimerHours, now),
        };
      }
      return { state, events };
    }

    case 'PROPOSE_TRADE': {
      const fromPlayer = getPlayerById(state, action.fromPlayerId);
      const toPlayer = getPlayerById(state, action.toPlayerId);
      if (!fromPlayer || !toPlayer || fromPlayer.isBankrupt || toPlayer.isBankrupt) {
        return { state: currentState, events: [], error: 'Both players must be active.' };
      }
      if (fromPlayer.id === toPlayer.id) {
        return { state: currentState, events: [], error: 'Cannot trade with yourself.' };
      }
      if (
        action.offerCash < 0 ||
        action.requestCash < 0 ||
        action.offerCash > fromPlayer.cash ||
        action.requestCash > toPlayer.cash
      ) {
        return { state: currentState, events: [], error: 'Invalid cash amount for trade.' };
      }
      if (
        action.offerJailCards > fromPlayer.getOutOfJailCards ||
        action.requestJailCards > toPlayer.getOutOfJailCards
      ) {
        return { state: currentState, events: [], error: 'Not enough Get Out of Jail Free cards.' };
      }

      const nothingOffered =
        action.offerTileIds.length === 0 && action.offerCash === 0 && action.offerJailCards === 0;
      const nothingRequested =
        action.requestTileIds.length === 0 &&
        action.requestCash === 0 &&
        action.requestJailCards === 0;
      if (nothingOffered && nothingRequested) {
        return { state: currentState, events: [], error: 'Add at least one item or cash amount.' };
      }

      // Validate ownership & no houses on traded color groups
      for (const tid of action.offerTileIds) {
        const prop = state.properties[tid];
        const tile = BOARD_TILE_MAP[tid];
        if (!prop || prop.ownerId !== fromPlayer.id) {
          return { state: currentState, events: [], error: `You do not own ${tile?.name}.` };
        }
        if (tile?.group && tile.kind === 'property' && hasHousesInGroup(state, tile.group)) {
          return {
            state: currentState,
            events: [],
            error: `Sell houses on ${COLOR_GROUP_META[tile.group].label} before trading ${tile.name}.`,
          };
        }
      }
      for (const tid of action.requestTileIds) {
        const prop = state.properties[tid];
        const tile = BOARD_TILE_MAP[tid];
        if (!prop || prop.ownerId !== toPlayer.id) {
          return {
            state: currentState,
            events: [],
            error: `${toPlayer.name} does not own ${tile?.name}.`,
          };
        }
        if (tile?.group && tile.kind === 'property' && hasHousesInGroup(state, tile.group)) {
          return {
            state: currentState,
            events: [],
            error: `Houses must be sold on ${COLOR_GROUP_META[tile.group].label} before trading.`,
          };
        }
      }

      if (action.replacesTradeId) {
        const prev = state.trades.find((t) => t.id === action.replacesTradeId);
        if (prev && prev.status === 'pending') {
          prev.status = 'countered';
          prev.resolvedAt = now;
        }
      }

      const offer: TradeOffer = {
        id: makeId('trd'),
        fromPlayerId: fromPlayer.id,
        toPlayerId: toPlayer.id,
        offerTileIds: [...action.offerTileIds],
        offerCash: Math.floor(action.offerCash),
        offerJailCards: action.offerJailCards,
        requestTileIds: [...action.requestTileIds],
        requestCash: Math.floor(action.requestCash),
        requestJailCards: action.requestJailCards,
        note: action.note?.trim() || undefined,
        status: 'pending',
        createdAt: now,
      };
      state.trades.unshift(offer);
      fromPlayer.lastActiveAt = now;

      const offerSummary = [
        ...offer.offerTileIds.map((id) => BOARD_TILE_MAP[id]?.name),
        offer.offerCash > 0 ? `£${offer.offerCash}` : null,
        offer.offerJailCards > 0 ? `${offer.offerJailCards} Jail Card` : null,
      ]
        .filter(Boolean)
        .join(' + ');

      const reqSummary = [
        ...offer.requestTileIds.map((id) => BOARD_TILE_MAP[id]?.name),
        offer.requestCash > 0 ? `£${offer.requestCash}` : null,
        offer.requestJailCards > 0 ? `${offer.requestJailCards} Jail Card` : null,
      ]
        .filter(Boolean)
        .join(' + ');

      events.push(
        makeEvent(
          'trade',
          `${action.replacesTradeId ? 'Counter-offer' : 'Trade proposed'}: ${fromPlayer.name} offers ${
            offerSummary || '£0'
          } to ${toPlayer.name} for ${reqSummary || '£0'}.`,
          { actorId: fromPlayer.id, meta: { kind: 'trade_offer', tradeId: offer.id } }
        )
      );
      return { state, events };
    }

    case 'ACCEPT_TRADE': {
      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade || trade.status !== 'pending') {
        return { state: currentState, events: [], error: 'Trade offer is no longer open.' };
      }
      if (trade.toPlayerId !== action.playerId) {
        return { state: currentState, events: [], error: 'Only the recipient can accept this trade.' };
      }
      const fromPlayer = getPlayerById(state, trade.fromPlayerId);
      const toPlayer = getPlayerById(state, trade.toPlayerId);
      if (!fromPlayer || !toPlayer || fromPlayer.isBankrupt || toPlayer.isBankrupt) {
        return { state: currentState, events: [], error: 'Trade participants must be active.' };
      }

      if (fromPlayer.cash < trade.offerCash || toPlayer.cash < trade.requestCash) {
        return { state: currentState, events: [], error: 'Insufficient cash to complete trade.' };
      }
      if (
        fromPlayer.getOutOfJailCards < trade.offerJailCards ||
        toPlayer.getOutOfJailCards < trade.requestJailCards
      ) {
        return { state: currentState, events: [], error: 'Jail card no longer available.' };
      }
      for (const tid of trade.offerTileIds) {
        if (state.properties[tid]?.ownerId !== fromPlayer.id) {
          return { state: currentState, events: [], error: 'Offered property changed hands.' };
        }
      }
      for (const tid of trade.requestTileIds) {
        if (state.properties[tid]?.ownerId !== toPlayer.id) {
          return { state: currentState, events: [], error: 'Requested property changed hands.' };
        }
      }

      // Execute atomic swap
      fromPlayer.cash = fromPlayer.cash - trade.offerCash + trade.requestCash;
      toPlayer.cash = toPlayer.cash - trade.requestCash + trade.offerCash;
      fromPlayer.getOutOfJailCards =
        fromPlayer.getOutOfJailCards - trade.offerJailCards + trade.requestJailCards;
      toPlayer.getOutOfJailCards =
        toPlayer.getOutOfJailCards - trade.requestJailCards + trade.offerJailCards;

      for (const tid of trade.offerTileIds) {
        state.properties[tid].ownerId = toPlayer.id;
      }
      for (const tid of trade.requestTileIds) {
        state.properties[tid].ownerId = fromPlayer.id;
      }

      trade.status = 'accepted';
      trade.resolvedAt = now;
      toPlayer.lastActiveAt = now;

      events.push(
        makeEvent(
          'trade',
          `🤝 Trade completed between ${fromPlayer.name} and ${toPlayer.name}!`,
          { actorId: toPlayer.id }
        )
      );
      return { state, events };
    }

    case 'DECLINE_TRADE': {
      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade || trade.status !== 'pending' || trade.toPlayerId !== action.playerId) {
        return { state: currentState, events: [], error: 'Cannot decline this trade.' };
      }
      const fromPlayer = getPlayerById(state, trade.fromPlayerId);
      const toPlayer = getPlayerById(state, trade.toPlayerId);
      trade.status = 'declined';
      trade.resolvedAt = now;
      if (toPlayer) toPlayer.lastActiveAt = now;
      events.push(
        makeEvent(
          'trade',
          `${toPlayer?.name ?? 'Player'} declined ${fromPlayer?.name ?? 'a'}'s trade offer.`,
          { actorId: action.playerId }
        )
      );
      return { state, events };
    }

    case 'CANCEL_TRADE': {
      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade || trade.status !== 'pending' || trade.fromPlayerId !== action.playerId) {
        return { state: currentState, events: [], error: 'Cannot cancel this trade.' };
      }
      const fromPlayer = getPlayerById(state, trade.fromPlayerId);
      trade.status = 'cancelled';
      trade.resolvedAt = now;
      events.push(
        makeEvent('trade', `${fromPlayer?.name ?? 'Player'} withdrew their trade offer.`, {
          actorId: action.playerId,
        })
      );
      return { state, events };
    }

    case 'END_TURN': {
      if (state.turn.activePlayerId !== action.playerId || state.turn.phase !== 'TURN_COMPLETE') {
        return { state: currentState, events: [], error: 'Finish your required turn actions before ending turn.' };
      }
      const current = getPlayerById(state, action.playerId);
      if (current) {
        current.consecutiveDoubles = 0;
        current.lastActiveAt = now;
      }

      // Timed Tycoon victory: crown highest net worth once the final turn completes
      if (rules.maxTurns && rules.maxTurns > 0 && state.turn.turnNumber >= rules.maxTurns) {
        const ranked = state.players
          .filter((p) => !p.isBankrupt)
          .map((p) => ({ player: p, netWorth: getPlayerNetWorth(state, p.id) }))
          .sort((a, b) => b.netWorth - a.netWorth);
        const champ = ranked[0];
        state.extraRollEarned = false;
        state.lastDrawnCard = null;
        state.winnerId = champ?.player.id ?? null;
        state.turn.phase = 'GAME_OVER';
        events.push(
          makeEvent(
            'system',
            `🏆 Turn ${rules.maxTurns} reached! ${champ?.player.token ?? ''} ${
              champ?.player.name ?? 'Top Tycoon'
            } wins Timed Tycoon with £${champ?.netWorth ?? 0} net worth!`
          )
        );
        return { state, events };
      }

      const nextPlayerId = getNextActivePlayerId(state, action.playerId);
      const nextPlayer = getPlayerById(state, nextPlayerId);

      // Advance turn counter; gently bump dayNumber every ~10 turns if playing fast, or by wall-clock days
      const nextTurnNumber = state.turn.turnNumber + 1;
      state.extraRollEarned = false;
      state.lastDrawnCard = null;
      state.turn = {
        turnNumber: nextTurnNumber,
        dayNumber: state.turn.dayNumber,
        activePlayerId: nextPlayerId,
        phase: 'ROLL_REQUIRED',
        turnStartedAt: now,
        turnDeadlineAt: computeDeadline(rules.turnTimerHours, now),
      };

      events.push(
        makeEvent(
          'turn',
          `${current?.name ?? 'Player'} ended their turn. Over to ${nextPlayer?.name ?? 'next player'}!`,
          { actorId: action.playerId }
        )
      );
      return { state, events };
    }
  }
}

export const monopolyRulesAdapter: GameRulesAdapter<
  MonopolyGameState,
  MonopolyAction,
  MonopolyHouseRules
> = {
  id: 'monopoly',
  displayName: 'London Monopoly',
  subtitle: 'Classic UK £ board built for relaxed multi-day family play',
  currencySymbol: '£',
  defaultRules: DEFAULT_MONOPOLY_RULES,
  createInitialState: createInitialMonopolyState,
  reduce: reduceMonopolyState,
  getPlayerNetWorth,
  getActivePlayerId: (state) => state.turn.activePlayerId,
  isGameOver: (state) => state.turn.phase === 'GAME_OVER',
  getWinnerId: (state) => state.winnerId,
};
