import { describe, expect, it } from 'vitest';
import { getGameAdapter } from '../../engine/gameRegistry';
import type { PlayerSetup } from '../../types/core';
import { buildAiOpponents, chooseNextAiAction } from './aiEngine';
import { BOARD_TILE_MAP, LONDON_BOARD_TILES } from './boardData';
import { createDemoFamilyRoom } from './demoGame';
import {
  calculateRent,
  canPlayerBuyProperties,
  createInitialMonopolyState,
  DEFAULT_MONOPOLY_RULES,
  getOwnedTileIds,
  getPlayerNetWorth,
  reduceMonopolyState,
} from './monopolyEngine';
import { evaluateTradeFairness, findSmartTradeSuggestions } from './tradeIntelligence';
import type { MonopolyAction, MonopolyGameState, MonopolyHouseRules } from './types';

const TEST_PLAYERS: PlayerSetup[] = [
  { id: 'p1', name: 'Sarah', initials: 'SR', token: '👑', color: '#10b981' },
  { id: 'p2', name: 'Dad', initials: 'DA', token: '🎩', color: '#3b82f6' },
  { id: 'p3', name: 'Mom', initials: 'MO', token: '🚗', color: '#ec4899' },
];

function setupGame(rules: Partial<MonopolyHouseRules> = {}) {
  const fullRules: MonopolyHouseRules = { ...DEFAULT_MONOPOLY_RULES, ...rules };
  const { state } = createInitialMonopolyState(TEST_PLAYERS, fullRules);
  return { state, rules: fullRules };
}

describe('Pluggable GameRegistry & Board Data', () => {
  it('registers monopoly rulesAdapter and has 40 London tiles', () => {
    const adapter = getGameAdapter<MonopolyGameState, MonopolyAction, MonopolyHouseRules>('monopoly');
    expect(adapter.id).toBe('monopoly');
    expect(adapter.currencySymbol).toBe('£');
    expect(LONDON_BOARD_TILES).toHaveLength(40);
    expect(LONDON_BOARD_TILES[0].name).toBe('GO');
    expect(LONDON_BOARD_TILES[39].name).toBe('Mayfair');
  });

  it('seeds Sunday Family Game demo room cleanly on Day 4 Turn 38', () => {
    const demo = createDemoFamilyRoom();
    expect(demo.code).toBe('LNDN');
    expect(demo.state.turn.dayNumber).toBe(4);
    expect(demo.state.turn.turnNumber).toBe(38);
    expect(demo.state.players).toHaveLength(5);
    expect(demo.state.trades.filter((t) => t.status === 'pending')).toHaveLength(1);
    expect(demo.state.freeParkingPot).toBe(365);
  });
});

describe('Turn Phases: Roll, Buy, Pass & Async Auction', () => {
  it('moves player, enters POST_ROLL_ACTION on unowned property, buys it, and ends turn', () => {
    const { state: s0, rules } = setupGame();
    // Roll 1 + 2 = 3 -> Whitechapel Road (£60)
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] }, rules);
    expect(r1.error).toBeUndefined();
    expect(r1.state.players[0].position).toBe(3);
    expect(r1.state.turn.phase).toBe('POST_ROLL_ACTION');
    expect(r1.state.pendingDecision?.tileId).toBe(3);

    // Buy Whitechapel Road
    const r2 = reduceMonopolyState(r1.state, { type: 'BUY_PROPERTY', playerId: 'p1' }, rules);
    expect(r2.error).toBeUndefined();
    expect(r2.state.properties[3].ownerId).toBe('p1');
    expect(r2.state.players[0].cash).toBe(1440);
    expect(r2.state.turn.phase).toBe('TURN_COMPLETE');

    // End turn -> passes to Dad (p2)
    const r3 = reduceMonopolyState(r2.state, { type: 'END_TURN', playerId: 'p1' }, rules);
    expect(r3.error).toBeUndefined();
    expect(r3.state.turn.activePlayerId).toBe('p2');
    expect(r3.state.turn.phase).toBe('ROLL_REQUIRED');
    expect(r3.state.turn.turnNumber).toBe(2);
  });

  it('leaves passed property unowned when auctionsEnabled is OFF', () => {
    const { state: s0, rules } = setupGame({ auctionsEnabled: false });
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 3] }, rules);
    expect(r1.state.players[0].position).toBe(5); // King's Cross
    const r2 = reduceMonopolyState(r1.state, { type: 'PASS_PROPERTY', playerId: 'p1' }, rules);
    expect(r2.state.properties[5].ownerId).toBeNull();
    expect(r2.state.turn.phase).toBe('TURN_COMPLETE');
  });

  it('runs async sealed-bid auction when auctionsEnabled is ON and awards highest bidder', () => {
    const { state: s0, rules } = setupGame({ auctionsEnabled: true });
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 4] }, rules);
    expect(r1.state.players[0].position).toBe(6); // Angel Islington
    const r2 = reduceMonopolyState(r1.state, { type: 'PASS_PROPERTY', playerId: 'p1' }, rules);
    expect(r2.state.turn.phase).toBe('AUCTION_PENDING');

    const b1 = reduceMonopolyState(r2.state, { type: 'SUBMIT_AUCTION_BID', playerId: 'p1', amount: null }, rules);
    const b2 = reduceMonopolyState(b1.state, { type: 'SUBMIT_AUCTION_BID', playerId: 'p2', amount: 85 }, rules);
    const b3 = reduceMonopolyState(b2.state, { type: 'SUBMIT_AUCTION_BID', playerId: 'p3', amount: 110 }, rules);

    expect(b3.error).toBeUndefined();
    expect(b3.state.pendingAuction).toBeNull();
    expect(b3.state.properties[6].ownerId).toBe('p3');
    expect(b3.state.players[2].cash).toBe(1390);
    expect(b3.state.turn.phase).toBe('TURN_COMPLETE');
  });

  it('awards £200 passing GO and £400 on exact GO landing when Double GO rule is ON', () => {
    const { state: s0, rules } = setupGame({ doubleGoOnExactLanding: true });
    s0.players[0].position = 35;
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 3] }, rules);
    expect(r1.state.players[0].position).toBe(0);
    expect(r1.state.players[0].cash).toBe(1900);
  });
});

describe('Doubles, Jail & Free Parking Jackpot', () => {
  it('grants extra roll on doubles and sends player to Jail on 3rd consecutive double', () => {
    const { state: s0, rules } = setupGame();
    // Double 1: 2+2 -> tile 4 (Income Tax £200 -> Free Parking pot)
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 2] }, rules);
    expect(r1.state.freeParkingPot).toBe(200);
    expect(r1.state.turn.phase).toBe('ROLL_REQUIRED');
    expect(r1.state.extraRollEarned).toBe(true);

    // Double 2: 3+3 -> tile 10 (Just Visiting)
    const r2 = reduceMonopolyState(r1.state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [3, 3] }, rules);
    expect(r2.state.players[0].position).toBe(10);
    expect(r2.state.players[0].inJail).toBe(false);
    expect(r2.state.turn.phase).toBe('ROLL_REQUIRED');

    // Double 3: 1+1 -> straight to Jail!
    const r3 = reduceMonopolyState(r2.state, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 1] }, rules);
    expect(r3.state.players[0].inJail).toBe(true);
    expect(r3.state.players[0].position).toBe(10);
    expect(r3.state.turn.phase).toBe('TURN_COMPLETE');
  });

  it('allows paying £50 bail or rolling doubles to exit Jail', () => {
    const { state: s0, rules } = setupGame();
    s0.players[0].inJail = true;
    s0.players[0].position = 10;

    // Pay £50 bail
    const paid = reduceMonopolyState(s0, { type: 'PAY_JAIL_FINE', playerId: 'p1' }, rules);
    expect(paid.state.players[0].inJail).toBe(false);
    expect(paid.state.players[0].cash).toBe(1450);
    expect(paid.state.freeParkingPot).toBe(50);
    expect(paid.state.turn.phase).toBe('ROLL_REQUIRED');

    // Or roll doubles from Jail
    const rolled = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [3, 3] }, rules);
    expect(rolled.state.players[0].inJail).toBe(false);
    expect(rolled.state.players[0].position).toBe(16); // Bow Street
  });

  it('awards Free Parking pot on landing when house rule is ON', () => {
    const { state: s0, rules } = setupGame({ freeParkingJackpot: true });
    s0.freeParkingPot = 350;
    s0.players[0].position = 15;
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 3] }, rules);
    expect(r1.state.players[0].position).toBe(20);
    expect(r1.state.players[0].cash).toBe(1850);
    expect(r1.state.freeParkingPot).toBe(0);
  });
});

describe('Rent Tiers, Even Building & Mortgaging', () => {
  it('calculates street base, monopoly 2x, houses, hotel, stations, and utilities accurately', () => {
    const { state } = setupGame();
    // Single brown street: Old Kent Road base rent = £2
    state.properties[1].ownerId = 'p2';
    expect(calculateRent(state, 1, 7)).toBe(2);

    // Full brown monopoly -> 2x base = £4
    state.properties[3].ownerId = 'p2';
    expect(calculateRent(state, 1, 7)).toBe(4);

    // With 2 houses on Old Kent Road = £30; Hotel (5) = £250
    state.properties[1].houses = 2;
    expect(calculateRent(state, 1, 7)).toBe(30);
    state.properties[1].houses = 5;
    expect(calculateRent(state, 1, 7)).toBe(250);

    // Mortgaged = £0
    state.properties[1].isMortgaged = true;
    expect(calculateRent(state, 1, 7)).toBe(0);

    // 3 stations -> £100
    state.properties[5].ownerId = 'p2';
    state.properties[15].ownerId = 'p2';
    state.properties[25].ownerId = 'p2';
    expect(calculateRent(state, 5, 7)).toBe(100);

    // 1 utility -> 4x dice; 2 utilities -> 10x dice
    state.properties[12].ownerId = 'p2';
    expect(calculateRent(state, 12, 8)).toBe(32);
    state.properties[28].ownerId = 'p2';
    expect(calculateRent(state, 12, 8)).toBe(80);
  });

  it('enforces Even Building Rule and handles mortgage / unmortgage with 10% interest', () => {
    const { state: s0, rules } = setupGame({ evenBuildingRule: true });
    s0.properties[1].ownerId = 'p1';
    s0.properties[3].ownerId = 'p1';

    const b1 = reduceMonopolyState(s0, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 }, rules);
    expect(b1.error).toBeUndefined();
    expect(b1.state.properties[1].houses).toBe(1);

    // Trying to build 2nd house on tile 1 while tile 3 has 0 should fail
    const b2Fail = reduceMonopolyState(b1.state, { type: 'BUILD_HOUSE', playerId: 'p1', tileId: 1 }, rules);
    expect(b2Fail.error).toContain('Even building rule');

    // Selling house back lets us mortgage tile 1 (+£30) and unmortgage (-£33)
    const sold = reduceMonopolyState(b1.state, { type: 'SELL_HOUSE', playerId: 'p1', tileId: 1 }, rules);
    expect(sold.state.properties[1].houses).toBe(0);

    const mort = reduceMonopolyState(sold.state, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileId: 1 }, rules);
    expect(mort.state.properties[1].isMortgaged).toBe(true);
    const cashAfterMort = mort.state.players[0].cash;

    const unmort = reduceMonopolyState(mort.state, { type: 'UNMORTGAGE_PROPERTY', playerId: 'p1', tileId: 1 }, rules);
    expect(unmort.state.properties[1].isMortgaged).toBe(false);
    expect(unmort.state.players[0].cash).toBe(cashAfterMort - 33);
  });
});

describe('Debt Resolution, Bankruptcy & Async Trades', () => {
  it('blocks END_TURN in DEBT_RESOLUTION until player raises funds and pays, or declares bankruptcy', () => {
    const { state: s0, rules } = setupGame();
    // Dad owns Mayfair with Hotel (£2,000 rent)
    s0.properties[37].ownerId = 'p2';
    s0.properties[39].ownerId = 'p2';
    s0.properties[39].houses = 5;
    s0.players[0].position = 36;
    s0.players[0].cash = 100;
    s0.properties[5].ownerId = 'p1'; // King's Cross (mortgage £100)

    // Roll 1+2 = 3 -> Mayfair (£2000 rent)
    const r1 = reduceMonopolyState(s0, { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] }, rules);
    expect(r1.state.turn.phase).toBe('DEBT_RESOLUTION');
    expect(r1.state.pendingDebt?.amount).toBe(2000);

    // Cannot end turn while in debt
    const blockedEnd = reduceMonopolyState(r1.state, { type: 'END_TURN', playerId: 'p1' }, rules);
    expect(blockedEnd.error).toBeDefined();

    // Declare bankruptcy -> transfers King's Cross + £100 cash to Dad (p2)
    const bankrupt = reduceMonopolyState(r1.state, { type: 'DECLARE_BANKRUPTCY', playerId: 'p1' }, rules);
    expect(bankrupt.state.players[0].isBankrupt).toBe(true);
    expect(bankrupt.state.properties[5].ownerId).toBe('p2');
    expect(bankrupt.state.players[1].cash).toBe(1600);
    expect(bankrupt.state.turn.activePlayerId).toBe('p2');
  });

  it('supports out-of-turn async trade proposals, counter-offers, and atomic acceptance', () => {
    const { state: s0, rules } = setupGame();
    s0.properties[8].ownerId = 'p2'; // Dad owns Euston Rd
    s0.properties[5].ownerId = 'p3'; // Mom owns King's Cross
    // Active turn is p1 (Sarah), yet Dad & Mom trade asynchronously!
    const prop = reduceMonopolyState(
      s0,
      {
        type: 'PROPOSE_TRADE',
        fromPlayerId: 'p2',
        toPlayerId: 'p3',
        offerTileIds: [8],
        offerCash: 100,
        offerJailCards: 0,
        requestTileIds: [5],
        requestCash: 0,
        requestJailCards: 0,
        note: 'Swap?',
      },
      rules
    );
    expect(prop.error).toBeUndefined();
    const tradeId = prop.state.trades[0].id;

    // Mom accepts out-of-turn
    const accepted = reduceMonopolyState(
      prop.state,
      { type: 'ACCEPT_TRADE', playerId: 'p3', tradeId },
      rules
    );
    expect(accepted.error).toBeUndefined();
    expect(accepted.state.properties[8].ownerId).toBe('p3');
    expect(accepted.state.properties[5].ownerId).toBe('p2');
    expect(accepted.state.players[1].cash).toBe(1400);
    expect(accepted.state.players[2].cash).toBe(1600);
    expect(getPlayerNetWorth(accepted.state, 'p2')).toBe(1600);
  });

  it('deals 2 non-duplicate-group starter deeds per player when Express Start is enabled', () => {
    const { state, initialEvents } = createInitialMonopolyState(TEST_PLAYERS, {
      ...DEFAULT_MONOPOLY_RULES,
      expressStart: true,
    });

    for (const player of state.players) {
      const owned = getOwnedTileIds(state, player.id);
      expect(owned).toHaveLength(2);
      const groups = owned.map((id) => BOARD_TILE_MAP[id]?.group).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
    }

    expect(initialEvents.some((e) => e.message.includes('Express Start'))).toBe(true);
  });

  it('crowns the highest-net-worth player when Timed Tycoon turn limit is reached', () => {
    const { state: s0, rules } = setupGame({ maxTurns: 25 });
    s0.turn.turnNumber = 25;
    s0.turn.phase = 'TURN_COMPLETE';
    s0.players[0].cash = 1100;
    s0.players[1].cash = 2400; // Dad leads in net worth
    s0.players[2].cash = 1500;

    const ended = reduceMonopolyState(s0, { type: 'END_TURN', playerId: 'p1' }, rules);
    expect(ended.error).toBeUndefined();
    expect(ended.state.turn.phase).toBe('GAME_OVER');
    expect(ended.state.winnerId).toBe('p2');
    expect(ended.events.some((e) => e.message.includes('Timed Tycoon'))).toBe(true);
  });

  it('detects Win-Win mutual set swaps and scores set-completion fairness accurately', () => {
    const { state: s0 } = setupGame();
    // Sarah owns 2/3 Orange (16, 18) + Pink (11)
    // Dad owns 2/3 Pink (13, 14) + Orange (19)
    s0.properties[16].ownerId = 'p1';
    s0.properties[18].ownerId = 'p1';
    s0.properties[11].ownerId = 'p1';
    s0.properties[13].ownerId = 'p2';
    s0.properties[14].ownerId = 'p2';
    s0.properties[19].ownerId = 'p2';

    const suggestions = findSmartTradeSuggestions(s0, 'p1');
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0].kind).toBe('win_win');
    expect(suggestions[0].targetPlayerId).toBe('p2');
    expect(suggestions[0].offerTileIds).toEqual([11]);
    expect(suggestions[0].requestTileIds).toEqual([19]);

    const fairness = evaluateTradeFairness(s0, {
      fromPlayerId: 'p1',
      toPlayerId: 'p2',
      offerTileIds: suggestions[0].offerTileIds,
      offerCash: suggestions[0].offerCash,
      offerJailCards: 0,
      requestTileIds: suggestions[0].requestTileIds,
      requestCash: suggestions[0].requestCash,
      requestJailCards: 0,
    });
    expect(fairness.completesForFrom).toContain('orange');
    expect(fairness.completesForTo).toContain('pink');
    expect(fairness.verdict).toBe('balanced');
  });
});

describe('First Lap Before Buying House Rule', () => {
  it('blocks buying unowned streets on Lap 1 and unlocks buying as soon as player passes GO', () => {
    const { state: s0, rules } = setupGame({ requireFirstLapBeforeBuying: true });
    expect(canPlayerBuyProperties(s0.players[0], rules)).toBe(false);

    // Roll 1 + 2 = 3 (Whitechapel Road) on Lap 1 -> cannot buy yet!
    const r1 = reduceMonopolyState(
      s0,
      { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [1, 2] },
      rules
    );
    expect(r1.error).toBeUndefined();
    expect(r1.state.players[0].position).toBe(3);
    expect(r1.state.players[0].lapsCompleted).toBe(0);
    expect(r1.state.pendingDecision).toBeNull();
    expect(r1.state.turn.phase).toBe('TURN_COMPLETE');
    expect(r1.events.some((e) => e.message.includes('Lap 1'))).toBe(true);

    // Advance player near GO (tile 38) and roll 2 + 3 = 5 -> passes GO onto tile 3 (Whitechapel Road)
    r1.state.players[0].position = 38;
    r1.state.turn.phase = 'ROLL_REQUIRED';
    const r2 = reduceMonopolyState(
      r1.state,
      { type: 'ROLL_DICE', playerId: 'p1', forcedDice: [2, 3] },
      rules
    );
    expect(r2.error).toBeUndefined();
    expect(r2.state.players[0].lapsCompleted).toBe(1);
    expect(canPlayerBuyProperties(r2.state.players[0], rules)).toBe(true);
    expect(r2.state.turn.phase).toBe('POST_ROLL_ACTION');
    expect(r2.state.pendingDecision?.tileId).toBe(3);
    expect(r2.events.some((e) => e.message.includes('buying properties is now unlocked'))).toBe(true);
  });
});

describe('Solo vs AI Engine (Casual, Serious, Tycoon)', () => {
  it('generates distinct AI opponents without colliding with human token or colour', () => {
    const human: PlayerSetup = {
      id: 'u-1',
      name: 'Arthur',
      initials: 'AR',
      token: '🎩',
      color: '#3b82f6',
    };
    const rivals = buildAiOpponents(human, 3, 'tycoon');
    expect(rivals).toHaveLength(3);
    for (const ai of rivals) {
      expect(ai.isAi).toBe(true);
      expect(ai.aiDifficulty).toBe('tycoon');
      expect(ai.token).not.toBe(human.token);
      expect(ai.color.toLowerCase()).not.toBe(human.color.toLowerCase());
      expect(ai.name.toLowerCase()).not.toBe('arthur');
    }
  });

  it('plays a complete AI turn (roll -> buy -> build -> end turn) and respects Casual vs Tycoon trade standards', () => {
    const human: PlayerSetup = {
      id: 'u-human',
      name: 'Mayo',
      initials: 'MY',
      token: '👑',
      color: '#10b981',
    };
    const rivals = buildAiOpponents(human, 2, 'tycoon');
    const rules: MonopolyHouseRules = {
      ...DEFAULT_MONOPOLY_RULES,
      requireFirstLapBeforeBuying: false,
    };
    const { state: s0 } = createInitialMonopolyState([human, ...rivals], rules);

    // Move turn to AI 1 and give it a completed Orange set so it builds after rolling
    s0.turn.activePlayerId = rivals[0].id;
    s0.properties[16].ownerId = rivals[0].id;
    s0.properties[18].ownerId = rivals[0].id;
    s0.properties[19].ownerId = rivals[0].id;

    // Step 1: AI chooses ROLL_DICE
    const step1 = chooseNextAiAction(s0, rules, 'tycoon');
    expect(step1?.decision.action.type).toBe('ROLL_DICE');

    // Roll onto Whitechapel Road (tile 3, £60) -> Tycoon buys it!
    const afterRoll = reduceMonopolyState(
      s0,
      { type: 'ROLL_DICE', playerId: rivals[0].id, forcedDice: [1, 2] },
      rules
    );
    const step2 = chooseNextAiAction(afterRoll.state, rules, 'tycoon');
    expect(step2?.decision.action.type).toBe('BUY_PROPERTY');

    const afterBuy = reduceMonopolyState(afterRoll.state, step2!.decision.action, rules);
    // Tycoon should aggressively build on its Orange monopoly before ending turn!
    const step3 = chooseNextAiAction(afterBuy.state, rules, 'tycoon');
    expect(step3?.decision.action.type).toBe('BUILD_HOUSE');

    // Trade discipline check: slightly lopsided offer favouring human (gives £100 for £140 street)
    // Casual accepts generous/slightly light deals (~42% meter), Tycoon declines!
    afterBuy.state.properties[11].ownerId = rivals[0].id; // Pall Mall (£140)
    const proposed = reduceMonopolyState(
      afterBuy.state,
      {
        type: 'PROPOSE_TRADE',
        fromPlayerId: human.id,
        toPlayerId: rivals[0].id,
        offerTileIds: [],
        offerCash: 100,
        offerJailCards: 0,
        requestTileIds: [11],
        requestCash: 0,
        requestJailCards: 0,
      },
      rules
    );
    expect(proposed.error).toBeUndefined();

    const tycoonResp = chooseNextAiAction(proposed.state, rules, 'tycoon');
    expect(tycoonResp?.decision.action.type).toBe('DECLINE_TRADE');

    // Switch AI difficulty to casual -> same offer (~42% meter) is accepted!
    proposed.state.players[1].aiDifficulty = 'casual';
    const casualResp = chooseNextAiAction(proposed.state, rules, 'casual');
    expect(casualResp?.decision.action.type).toBe('ACCEPT_TRADE');
  });
});

