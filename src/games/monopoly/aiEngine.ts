import type { AiDifficulty, PlayerSetup } from '../../types/core';
import {
  BOARD_TILE_MAP,
  COLOR_GROUP_META,
  PLAYER_COLORS,
  PLAYER_TOKENS,
  STREET_COLOR_GROUPS,
} from './boardData.js';
import {
  canBuildHouseOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  getOwnedTileIds,
  getPlayerById,
  getUnmortgageCost,
  ownsFullColorGroup,
} from './monopolyEngine.js';
import { evaluateTradeFairness, findSmartTradeSuggestions } from './tradeIntelligence.js';
import type {
  ColorGroup,
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
  MonopolyPlayer,
} from './types';

export interface AiDifficultyInfo {
  id: AiDifficulty;
  label: string;
  emoji: string;
  tagline: string;
  description: string;
}

export const AI_DIFFICULTY_META: Record<AiDifficulty, AiDifficultyInfo> = {
  casual: {
    id: 'casual',
    label: 'Casual',
    emoji: '🌱',
    tagline: 'Relaxed & Friendly',
    description: 'Easygoing rivals who build slowly, pass on pricey streets, and accept generous trades.',
  },
  serious: {
    id: 'serious',
    label: 'Serious',
    emoji: '🎯',
    tagline: 'Sharp Negotiator',
    description: 'Smart family-night challenge. Hunts colour sets, builds evenly, and checks trade fairness.',
  },
  tycoon: {
    id: 'tycoon',
    label: 'Tycoon',
    emoji: '👑',
    tagline: 'Ruthless Mogul',
    description: 'Blocks your monopolies, develops Orange & Red fast to hotels, and drives a hard bargain.',
  },
};

const AI_ROSTER: Array<{
  name: string;
  initials: string;
  preferredToken: string;
  preferredColor: string;
}> = [
  { name: 'Arthur', initials: 'AR', preferredToken: '🎩', preferredColor: '#3b82f6' },
  { name: 'Clara', initials: 'CL', preferredToken: '🚗', preferredColor: '#ec4899' },
  { name: 'Bramble', initials: 'BR', preferredToken: '🐕', preferredColor: '#f59e0b' },
  { name: 'Victoria', initials: 'VC', preferredToken: '🚢', preferredColor: '#06b6d4' },
];

/** Traffic-weighted priority for London Monopoly colour groups (Orange & Red are statistically strongest). */
const GROUP_PRIORITY: Record<ColorGroup, number> = {
  orange: 10,
  red: 9,
  light_blue: 8,
  yellow: 7,
  pink: 6,
  dark_blue: 6,
  green: 5,
  station: 5,
  brown: 3,
  utility: 2,
};

export function buildAiOpponents(
  human: Pick<PlayerSetup, 'name' | 'token' | 'color'>,
  count: number,
  difficulty: AiDifficulty
): PlayerSetup[] {
  const safeCount = Math.max(1, Math.min(3, count));
  const usedTokens = new Set<string>([human.token]);
  const usedColors = new Set<string>([human.color.toLowerCase()]);
  const humanLower = human.name.trim().toLowerCase();

  const opponents: PlayerSetup[] = [];
  for (let i = 0; i < AI_ROSTER.length && opponents.length < safeCount; i += 1) {
    const preset = AI_ROSTER[i];
    const name =
      preset.name.toLowerCase() === humanLower ? `${preset.name} Bot` : preset.name;

    const token = !usedTokens.has(preset.preferredToken)
      ? preset.preferredToken
      : PLAYER_TOKENS.find((t) => !usedTokens.has(t.emoji))?.emoji ?? '🤖';
    usedTokens.add(token);

    const color = !usedColors.has(preset.preferredColor.toLowerCase())
      ? preset.preferredColor
      : PLAYER_COLORS.find((c) => !usedColors.has(c.toLowerCase())) ?? '#8b5cf6';
    usedColors.add(color.toLowerCase());

    opponents.push({
      id: `ai-${opponents.length + 1}`,
      name,
      initials: preset.initials,
      token,
      color,
      isAi: true,
      aiDifficulty: difficulty,
    });
  }

  return opponents;
}

export interface AiDecision {
  action: MonopolyAction;
  banter?: string;
}

function wouldCompleteGroup(
  state: MonopolyGameState,
  playerId: string,
  tileId: number
): boolean {
  const tile = BOARD_TILE_MAP[tileId];
  if (!tile?.group || tile.kind !== 'property') return false;
  const ids = COLOR_GROUP_META[tile.group].tileIds;
  return ids.every((id) => id === tileId || state.properties[id]?.ownerId === playerId);
}

function wouldBlockOpponentMonopoly(
  state: MonopolyGameState,
  aiPlayerId: string,
  tileId: number
): boolean {
  const tile = BOARD_TILE_MAP[tileId];
  if (!tile?.group || tile.kind !== 'property') return false;
  const ids = COLOR_GROUP_META[tile.group].tileIds;
  for (const other of state.players) {
    if (other.id === aiPlayerId || other.isBankrupt) continue;
    const otherCount = ids.filter((id) => state.properties[id]?.ownerId === other.id).length;
    if (otherCount === ids.length - 1) return true;
  }
  return false;
}

function countOwnedUnownedRatio(state: MonopolyGameState): {
  unownedCount: number;
  builtHousesByOpponents: number;
} {
  let unownedCount = 0;
  let builtHousesByOpponents = 0;
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId === null) unownedCount += 1;
    else builtHousesByOpponents += prop.houses;
  }
  return { unownedCount, builtHousesByOpponents };
}

function decideTradeResponse(
  state: MonopolyGameState,
  aiPlayer: MonopolyPlayer,
  difficulty: AiDifficulty
): AiDecision | null {
  const incoming = state.trades.find(
    (t) => t.status === 'pending' && t.toPlayerId === aiPlayer.id
  );
  if (!incoming) return null;

  const evalRes = evaluateTradeFairness(state, incoming);
  const proposer = getPlayerById(state, incoming.fromPlayerId);
  const proposerName = proposer?.name ?? 'friend';

  // Ensure AI actually has the requested cash (guards against stale offers)
  if (incoming.requestCash > aiPlayer.cash) {
    return {
      action: { type: 'DECLINE_TRADE', playerId: aiPlayer.id, tradeId: incoming.id },
      banter: `I'm a bit short on cash for that deal right now, ${proposerName}!`,
    };
  }

  // Never break up an already-owned complete colour set on Serious/Tycoon
  const breakingOwnMonopoly = incoming.requestTileIds.some((tid) => {
    const tile = BOARD_TILE_MAP[tid];
    return tile?.group && tile.kind === 'property' && ownsFullColorGroup(state, aiPlayer.id, tile.group);
  });

  if (breakingOwnMonopoly && difficulty !== 'casual') {
    return {
      action: { type: 'DECLINE_TRADE', playerId: aiPlayer.id, tradeId: incoming.id },
      banter: `Nice try ${proposerName}, I'm not breaking up my completed set!`,
    };
  }

  // meterPercent > 50 means deal favours toPlayer (the AI)
  const givesOpponentMonopoly = evalRes.completesForFrom.length > 0;
  const completesAiMonopoly = evalRes.completesForTo.length > 0;

  let accept = false;
  if (difficulty === 'casual') {
    accept = evalRes.meterPercent >= 40 || (completesAiMonopoly && evalRes.meterPercent >= 35);
  } else if (difficulty === 'serious') {
    if (givesOpponentMonopoly && !completesAiMonopoly) {
      accept = evalRes.meterPercent >= 60;
    } else {
      accept = evalRes.meterPercent >= 48 || (completesAiMonopoly && evalRes.meterPercent >= 42);
    }
  } else {
    // Tycoon
    if (givesOpponentMonopoly && !completesAiMonopoly) {
      accept = evalRes.meterPercent >= 70;
    } else if (completesAiMonopoly) {
      accept = evalRes.meterPercent >= 48;
    } else {
      accept = evalRes.meterPercent >= 54;
    }
  }

  if (accept) {
    const banter =
      difficulty === 'tycoon'
        ? `Deal! That works nicely for my London portfolio, ${proposerName}. 🤝`
        : difficulty === 'serious'
        ? `Fair trade, ${proposerName} — you've got a deal! 🤝`
        : `Sounds lovely, ${proposerName}! Deal accepted. 😊`;
    return {
      action: { type: 'ACCEPT_TRADE', playerId: aiPlayer.id, tradeId: incoming.id },
      banter,
    };
  }

  const declineBanter =
    difficulty === 'tycoon'
      ? `No chance, ${proposerName} — you'll have to sweeten the pot for that one! 👑`
      : difficulty === 'serious'
      ? `Tempting ${proposerName}, but the numbers don't quite stack up for me.`
      : `Hmm, I think I'll hang onto my deeds for now, ${proposerName}!`;

  return {
    action: { type: 'DECLINE_TRADE', playerId: aiPlayer.id, tradeId: incoming.id },
    banter: declineBanter,
  };
}

function decideAuctionBid(
  state: MonopolyGameState,
  aiPlayer: MonopolyPlayer,
  difficulty: AiDifficulty
): AiDecision | null {
  const auction = state.pendingAuction;
  if (!auction) return null;
  if (!auction.eligiblePlayerIds.includes(aiPlayer.id)) return null;
  if (auction.bids[aiPlayer.id]) return null;

  const tile = BOARD_TILE_MAP[auction.tileId];
  const basePrice = tile?.price ?? 100;
  const completes = wouldCompleteGroup(state, aiPlayer.id, auction.tileId);
  const blocks = wouldBlockOpponentMonopoly(state, aiPlayer.id, auction.tileId);

  const reserve = difficulty === 'tycoon' ? 90 : difficulty === 'serious' ? 150 : 240;
  const maxSpendable = Math.max(0, aiPlayer.cash - reserve);
  if (maxSpendable < 20) {
    return { action: { type: 'SUBMIT_AUCTION_BID', playerId: aiPlayer.id, amount: null } };
  }

  let multiplier =
    difficulty === 'tycoon' ? 1.05 : difficulty === 'serious' ? 0.85 : 0.65;
  if (completes) {
    multiplier += difficulty === 'tycoon' ? 0.45 : difficulty === 'serious' ? 0.25 : 0.15;
  } else if (blocks && difficulty !== 'casual') {
    multiplier += difficulty === 'tycoon' ? 0.3 : 0.15;
  }

  // Deterministic slight jitter per turn/player so ties are rare
  const jitter = ((state.turn.turnNumber * 17 + aiPlayer.position * 7) % 15) - 5;
  const rawBid = Math.round((basePrice * multiplier + jitter) / 10) * 10;
  const finalBid = Math.min(maxSpendable, Math.max(10, rawBid));

  if (finalBid < Math.round(basePrice * 0.35) && !completes) {
    return { action: { type: 'SUBMIT_AUCTION_BID', playerId: aiPlayer.id, amount: null } };
  }

  return {
    action: { type: 'SUBMIT_AUCTION_BID', playerId: aiPlayer.id, amount: finalBid },
  };
}

function decideDebtResolution(
  state: MonopolyGameState,
  rules: MonopolyHouseRules,
  aiPlayer: MonopolyPlayer
): AiDecision {
  if (state.pendingDebt && aiPlayer.cash >= state.pendingDebt.amount) {
    return { action: { type: 'PAY_DEBT', playerId: aiPlayer.id } };
  }

  // 1. Try mortgaging lowest-priority unmortgaged tiles first (protecting monopolies)
  const mortgageCandidates = getOwnedTileIds(state, aiPlayer.id)
    .filter((tid) => canMortgageTile(state, aiPlayer.id, tid).allowed)
    .sort((a, b) => {
      const tileA = BOARD_TILE_MAP[a];
      const tileB = BOARD_TILE_MAP[b];
      const monoA =
        tileA?.group && tileA.kind === 'property' && ownsFullColorGroup(state, aiPlayer.id, tileA.group)
          ? 1
          : 0;
      const monoB =
        tileB?.group && tileB.kind === 'property' && ownsFullColorGroup(state, aiPlayer.id, tileB.group)
          ? 1
          : 0;
      if (monoA !== monoB) return monoA - monoB;
      const prioA = tileA?.group ? GROUP_PRIORITY[tileA.group] : 0;
      const prioB = tileB?.group ? GROUP_PRIORITY[tileB.group] : 0;
      return prioA - prioB;
    });

  if (mortgageCandidates.length > 0) {
    return {
      action: { type: 'MORTGAGE_PROPERTY', playerId: aiPlayer.id, tileId: mortgageCandidates[0] },
    };
  }

  // 2. Sell houses from lowest-priority group
  const sellableHouseTiles = getOwnedTileIds(state, aiPlayer.id)
    .filter((tid) => canSellHouseOnTile(state, aiPlayer.id, tid, rules).allowed)
    .sort((a, b) => {
      const prioA = BOARD_TILE_MAP[a]?.group ? GROUP_PRIORITY[BOARD_TILE_MAP[a].group!] : 0;
      const prioB = BOARD_TILE_MAP[b]?.group ? GROUP_PRIORITY[BOARD_TILE_MAP[b].group!] : 0;
      return prioA - prioB;
    });

  if (sellableHouseTiles.length > 0) {
    return {
      action: { type: 'SELL_HOUSE', playerId: aiPlayer.id, tileId: sellableHouseTiles[0] },
    };
  }

  return {
    action: { type: 'DECLARE_BANKRUPTCY', playerId: aiPlayer.id },
    banter: `Oof, London finally caught up with me! Well played! 💸`,
  };
}

function decideBuyOrPass(
  state: MonopolyGameState,
  aiPlayer: MonopolyPlayer,
  difficulty: AiDifficulty
): AiDecision {
  const decision = state.pendingDecision!;
  const tile = BOARD_TILE_MAP[decision.tileId];
  const price = decision.price;
  const cashAfter = aiPlayer.cash - price;

  if (cashAfter < 0) {
    return { action: { type: 'PASS_PROPERTY', playerId: aiPlayer.id } };
  }

  const completes = wouldCompleteGroup(state, aiPlayer.id, decision.tileId);
  const blocks = wouldBlockOpponentMonopoly(state, aiPlayer.id, decision.tileId);
  const priority = tile?.group ? GROUP_PRIORITY[tile.group] : 4;

  if (difficulty === 'tycoon') {
    const shouldBuy =
      completes ||
      blocks ||
      cashAfter >= 60 ||
      (priority >= 7 && cashAfter >= 0);
    return {
      action: { type: shouldBuy ? 'BUY_PROPERTY' : 'PASS_PROPERTY', playerId: aiPlayer.id },
      banter:
        shouldBuy && completes
          ? `Full ${COLOR_GROUP_META[tile.group!].label} set locked in! Time to build. 👑`
          : shouldBuy && blocks
          ? `Snapped up ${tile?.shortName} before anyone else could finish that set!`
          : undefined,
    };
  }

  if (difficulty === 'serious') {
    const shouldBuy =
      completes ||
      (blocks && cashAfter >= 40) ||
      cashAfter >= 130 ||
      (priority >= 6 && cashAfter >= 80);
    return {
      action: { type: shouldBuy ? 'BUY_PROPERTY' : 'PASS_PROPERTY', playerId: aiPlayer.id },
      banter:
        shouldBuy && completes
          ? `Completed the ${COLOR_GROUP_META[tile.group!].label} set! 🎯`
          : undefined,
    };
  }

  // Casual: relaxed buyer — keeps a cosy cash cushion and sometimes skips pricey singles
  const skipPriceySingle = !completes && price >= 260 && (state.turn.turnNumber + decision.tileId) % 3 === 0;
  const shouldBuy = (completes && cashAfter >= 50) || (!skipPriceySingle && cashAfter >= 220);
  return {
    action: { type: shouldBuy ? 'BUY_PROPERTY' : 'PASS_PROPERTY', playerId: aiPlayer.id },
  };
}

function decideTurnCompleteMove(
  state: MonopolyGameState,
  rules: MonopolyHouseRules,
  aiPlayer: MonopolyPlayer,
  difficulty: AiDifficulty
): AiDecision {
  const cashReserve =
    difficulty === 'tycoon' ? 140 : difficulty === 'serious' ? 240 : 440;

  // 1. Unmortgage properties in owned monopolies (or any property if flush with cash)
  const mortgagedOwned = getOwnedTileIds(state, aiPlayer.id).filter(
    (tid) => state.properties[tid]?.isMortgaged
  );
  for (const tid of mortgagedOwned) {
    const tile = BOARD_TILE_MAP[tid];
    const cost = getUnmortgageCost(tid);
    const inMonopoly =
      tile?.group && tile.kind === 'property' && ownsFullColorGroup(state, aiPlayer.id, tile.group);
    const buffer = inMonopoly ? cashReserve * 0.75 : cashReserve + 150;
    if (aiPlayer.cash - cost >= buffer) {
      return { action: { type: 'UNMORTGAGE_PROPERTY', playerId: aiPlayer.id, tileId: tid } };
    }
  }

  // 2. Build houses/hotels on completed monopolies
  const buildable = STREET_COLOR_GROUPS.filter((grp) =>
    ownsFullColorGroup(state, aiPlayer.id, grp)
  )
    .flatMap((grp) =>
      COLOR_GROUP_META[grp].tileIds
        .map((tid) => ({
          tileId: tid,
          group: grp,
          houses: state.properties[tid]?.houses ?? 0,
          cost: BOARD_TILE_MAP[tid]?.houseCost ?? 100,
          allowed: canBuildHouseOnTile(state, aiPlayer.id, tid, rules).allowed,
        }))
        .filter((item) => item.allowed)
    )
    .sort((a, b) => {
      // Tycoon pushes high-traffic sets to 3 houses first (peak Monopoly ROI)
      const prioDiff = GROUP_PRIORITY[b.group] - GROUP_PRIORITY[a.group];
      if (prioDiff !== 0) return prioDiff;
      return a.houses - b.houses;
    });

  if (buildable.length > 0) {
    const best = buildable[0];
    const targetReserve =
      difficulty === 'tycoon' && best.houses < 3 ? 110 : cashReserve;
    const casualCap = difficulty === 'casual' ? 2 : 5;
    if (best.houses < casualCap && aiPlayer.cash - best.cost >= targetReserve) {
      return {
        action: { type: 'BUILD_HOUSE', playerId: aiPlayer.id, tileId: best.tileId },
      };
    }
  }

  // 3. Proactive smart trade proposal to a human player (Serious & Tycoon only, no spam!)
  if (difficulty !== 'casual') {
    const aiHasPendingOutgoing = state.trades.some(
      (t) => t.status === 'pending' && t.fromPlayerId === aiPlayer.id
    );
    const shouldCheckTrade = !aiHasPendingOutgoing && state.turn.turnNumber >= 4;
    if (shouldCheckTrade) {
      const suggestions = findSmartTradeSuggestions(state, aiPlayer.id).filter((s) => {
        const partner = getPlayerById(state, s.targetPlayerId);
        // Propose win-win or complete-set trades to human players (or other AIs on Tycoon)
        if (!partner || partner.isBankrupt) return false;
        if (difficulty === 'serious' && partner.isAi) return false;
        return s.kind === 'win_win' || (difficulty === 'tycoon' && s.kind === 'complete_set');
      });

      const picked = suggestions[0];
      if (picked && picked.offerCash <= Math.max(0, aiPlayer.cash - 150)) {
        // Avoid re-proposing the exact same rejected trade
        const alreadyRejected = state.trades.some(
          (t) =>
            t.fromPlayerId === aiPlayer.id &&
            t.toPlayerId === picked.targetPlayerId &&
            t.status === 'declined' &&
            t.requestTileIds.join(',') === picked.requestTileIds.join(',')
        );
        if (!alreadyRejected) {
          return {
            action: {
              type: 'PROPOSE_TRADE',
              fromPlayerId: aiPlayer.id,
              toPlayerId: picked.targetPlayerId,
              offerTileIds: picked.offerTileIds,
              offerCash: picked.offerCash,
              offerJailCards: 0,
              requestTileIds: picked.requestTileIds,
              requestCash: picked.requestCash,
              requestJailCards: 0,
              note: picked.note,
            },
            banter: `Just slid a trade offer across the table — take a look! 🤝`,
          };
        }
      }
    }
  }

  return { action: { type: 'END_TURN', playerId: aiPlayer.id } };
}

/**
 * Pure AI controller: inspects the current game state and returns the single next
 * MonopolyAction for any AI player that needs to act (trade response, sealed auction bid,
 * or active AI turn step). Returns null when it's a human player's move.
 */
export function chooseNextAiAction(
  state: MonopolyGameState,
  rules: MonopolyHouseRules,
  defaultDifficulty: AiDifficulty = 'serious'
): { aiPlayer: MonopolyPlayer; decision: AiDecision } | null {
  if (state.turn.phase === 'GAME_OVER') return null;

  // 1. Any AI with a pending incoming trade responds promptly!
  for (const p of state.players) {
    if (!p.isAi || p.isBankrupt) continue;
    const tradeDecision = decideTradeResponse(state, p, p.aiDifficulty ?? defaultDifficulty);
    if (tradeDecision) return { aiPlayer: p, decision: tradeDecision };
  }

  // 2. Any AI eligible in an active sealed auction submits its sealed bid
  if (state.turn.phase === 'AUCTION_PENDING' && state.pendingAuction) {
    for (const pid of state.pendingAuction.eligiblePlayerIds) {
      const p = getPlayerById(state, pid);
      if (!p || !p.isAi || p.isBankrupt) continue;
      const bidDecision = decideAuctionBid(state, p, p.aiDifficulty ?? defaultDifficulty);
      if (bidDecision) return { aiPlayer: p, decision: bidDecision };
    }
    return null;
  }

  // 3. Active player's turn
  const active = getPlayerById(state, state.turn.activePlayerId);
  if (!active || !active.isAi || active.isBankrupt) return null;
  const difficulty = active.aiDifficulty ?? defaultDifficulty;

  switch (state.turn.phase) {
    case 'ROLL_REQUIRED': {
      if (active.inJail) {
        const { unownedCount, builtHousesByOpponents } = countOwnedUnownedRatio(state);
        const lateGameDanger = unownedCount <= 6 && builtHousesByOpponents >= 6;

        if (difficulty === 'tycoon' && lateGameDanger) {
          // Smart Tycoon move: stay safe in Jail late-game to dodge opponent rent!
          return {
            aiPlayer: active,
            decision: { action: { type: 'ROLL_DICE', playerId: active.id } },
          };
        }
        if (active.getOutOfJailCards > 0 && difficulty !== 'casual') {
          return {
            aiPlayer: active,
            decision: { action: { type: 'USE_JAIL_CARD', playerId: active.id } },
          };
        }
        if (
          active.cash >= 220 &&
          (difficulty === 'tycoon' || (difficulty === 'serious' && unownedCount > 10))
        ) {
          return {
            aiPlayer: active,
            decision: { action: { type: 'PAY_JAIL_FINE', playerId: active.id } },
          };
        }
      }
      return {
        aiPlayer: active,
        decision: { action: { type: 'ROLL_DICE', playerId: active.id } },
      };
    }

    case 'POST_ROLL_ACTION': {
      if (!state.pendingDecision) {
        return {
          aiPlayer: active,
          decision: { action: { type: 'END_TURN', playerId: active.id } },
        };
      }
      return {
        aiPlayer: active,
        decision: decideBuyOrPass(state, active, difficulty),
      };
    }

    case 'DEBT_RESOLUTION': {
      return {
        aiPlayer: active,
        decision: decideDebtResolution(state, rules, active),
      };
    }

    case 'TURN_COMPLETE': {
      return {
        aiPlayer: active,
        decision: decideTurnCompleteMove(state, rules, active, difficulty),
      };
    }

    default:
      return null;
  }
}
