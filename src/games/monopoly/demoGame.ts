import type { MonopolyRoom } from '../../services/roomStorage';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS, LONDON_BOARD_TILES } from './boardData';
import type { PropertyState } from './types';

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

/**
 * Rich, pre-seeded "Sunday Family Game" room on Day 4, Turn 38 so the
 * board, deeds, houses, leaderboard, pending trade offer, and activity
 * catch-up feed feel alive immediately on first load.
 */
export function createDemoFamilyRoom(): MonopolyRoom {
  const properties: Record<number, PropertyState> = {};
  for (const tile of LONDON_BOARD_TILES) {
    if (tile.kind === 'property' || tile.kind === 'station' || tile.kind === 'utility') {
      properties[tile.id] = { ownerId: null, houses: 0, isMortgaged: false };
    }
  }

  // Sarah (p-sarah) — Owns Red monopoly (partially built) + King's Cross + Water Works
  properties[21] = { ownerId: 'p-sarah', houses: 1, isMortgaged: false }; // Strand
  properties[23] = { ownerId: 'p-sarah', houses: 1, isMortgaged: false }; // Fleet Street
  properties[24] = { ownerId: 'p-sarah', houses: 2, isMortgaged: false }; // Trafalgar Square
  properties[5] = { ownerId: 'p-sarah', houses: 0, isMortgaged: false }; // King's Cross
  properties[28] = { ownerId: 'p-sarah', houses: 0, isMortgaged: false }; // Water Works

  // Dad (p-dad) — Owns Orange monopoly (built with 2 houses!) + Park Lane
  properties[16] = { ownerId: 'p-dad', houses: 2, isMortgaged: false }; // Bow Street
  properties[18] = { ownerId: 'p-dad', houses: 2, isMortgaged: false }; // Marlborough Street
  properties[19] = { ownerId: 'p-dad', houses: 1, isMortgaged: false }; // Vine Street
  properties[37] = { ownerId: 'p-dad', houses: 0, isMortgaged: false }; // Park Lane

  // Mom (p-mom) — Owns Pink pair + Marylebone + Fenchurch St + Old Kent Rd (mortgaged)
  properties[11] = { ownerId: 'p-mom', houses: 0, isMortgaged: false }; // Pall Mall
  properties[13] = { ownerId: 'p-mom', houses: 0, isMortgaged: false }; // Whitehall
  properties[15] = { ownerId: 'p-mom', houses: 0, isMortgaged: false }; // Marylebone
  properties[25] = { ownerId: 'p-mom', houses: 0, isMortgaged: false }; // Fenchurch St
  properties[1] = { ownerId: 'p-mom', houses: 0, isMortgaged: true }; // Old Kent Road (mortgaged)

  // Marcus (p-marcus) — Owns Light Blue set + Regent Street + Mayfair
  properties[6] = { ownerId: 'p-marcus', houses: 1, isMortgaged: false }; // Angel Islington
  properties[8] = { ownerId: 'p-marcus', houses: 0, isMortgaged: false }; // Euston Road (offered in trade!)
  properties[9] = { ownerId: 'p-marcus', houses: 0, isMortgaged: false }; // Pentonville Road
  properties[31] = { ownerId: 'p-marcus', houses: 0, isMortgaged: false }; // Regent Street
  properties[39] = { ownerId: 'p-marcus', houses: 0, isMortgaged: false }; // Mayfair

  // Uncle (p-uncle) — Owns Yellow pair + Liverpool St + Electric Company + Whitechapel
  properties[26] = { ownerId: 'p-uncle', houses: 0, isMortgaged: false }; // Leicester Square
  properties[29] = { ownerId: 'p-uncle', houses: 0, isMortgaged: false }; // Piccadilly
  properties[35] = { ownerId: 'p-uncle', houses: 0, isMortgaged: false }; // Liverpool St
  properties[12] = { ownerId: 'p-uncle', houses: 0, isMortgaged: false }; // Electric Company
  properties[3] = { ownerId: 'p-uncle', houses: 0, isMortgaged: false }; // Whitechapel

  // Clear house on Angel Islington so Light Blue is immediately tradeable in the demo pending trade!
  properties[6] = { ownerId: 'p-marcus', houses: 0, isMortgaged: false };

  return {
    id: 'room-demo-sunday',
    code: 'LNDN',
    name: 'Sunday Family Game',
    gameId: 'monopoly',
    status: 'active',
    isDemo: true,
    createdAt: hoursAgo(86),
    updatedAt: hoursAgo(1.2),
    rules: {
      freeParkingJackpot: true,
      doubleGoOnExactLanding: false,
      auctionsEnabled: false,
      turnTimerHours: 24,
      evenBuildingRule: true,
    },
    state: {
      players: [
        {
          id: 'p-sarah',
          name: 'Sarah',
          initials: 'SR',
          token: '👑',
          color: '#10b981',
          cash: 740,
          position: 24, // Trafalgar Square
          inJail: false,
          jailTurns: 0,
          getOutOfJailCards: 1,
          consecutiveDoubles: 0,
          isBankrupt: false,
          lastActiveAt: hoursAgo(0.4),
        },
        {
          id: 'p-dad',
          name: 'Dad',
          initials: 'DA',
          token: '🎩',
          color: '#3b82f6',
          cash: 580,
          position: 16, // Bow Street
          inJail: false,
          jailTurns: 0,
          getOutOfJailCards: 0,
          consecutiveDoubles: 0,
          isBankrupt: false,
          lastActiveAt: hoursAgo(2.5),
        },
        {
          id: 'p-mom',
          name: 'Mom',
          initials: 'MO',
          token: '🚗',
          color: '#ec4899',
          cash: 625,
          position: 10, // In Jail!
          inJail: true,
          jailTurns: 1,
          getOutOfJailCards: 0,
          consecutiveDoubles: 0,
          isBankrupt: false,
          lastActiveAt: hoursAgo(5.2),
        },
        {
          id: 'p-marcus',
          name: 'Marcus',
          initials: 'MC',
          token: '🐕',
          color: '#f59e0b',
          cash: 895,
          position: 39, // Mayfair
          inJail: false,
          jailTurns: 0,
          getOutOfJailCards: 0,
          consecutiveDoubles: 0,
          isBankrupt: false,
          lastActiveAt: hoursAgo(3.1),
        },
        {
          id: 'p-uncle',
          name: 'Uncle Joe',
          initials: 'UJ',
          token: '🚢',
          color: '#06b6d4',
          cash: 1120,
          position: 7, // Chance
          inJail: false,
          jailTurns: 0,
          getOutOfJailCards: 0,
          consecutiveDoubles: 0,
          isBankrupt: false,
          lastActiveAt: hoursAgo(1.2),
        },
      ],
      properties,
      turn: {
        turnNumber: 38,
        dayNumber: 4,
        activePlayerId: 'p-sarah',
        phase: 'ROLL_REQUIRED',
        turnStartedAt: hoursAgo(4.2),
        turnDeadlineAt: hoursFromNow(19.8),
      },
      lastDice: {
        die1: 6,
        die2: 4,
        total: 10,
        isDouble: false,
        rolledByPlayerId: 'p-uncle',
        rolledAt: hoursAgo(1.2),
      },
      lastDrawnCard: null,
      freeParkingPot: 365,
      pendingDecision: null,
      pendingDebt: null,
      pendingAuction: null,
      trades: [
        {
          id: 'trd-demo-1',
          fromPlayerId: 'p-marcus',
          toPlayerId: 'p-sarah',
          offerTileIds: [8], // Euston Road
          offerCash: 120,
          offerJailCards: 0,
          requestTileIds: [5], // King's Cross Station
          requestCash: 0,
          requestJailCards: 0,
          note: "Give me King's Cross and I'll throw in Euston Road + £120 cash!",
          status: 'pending',
          createdAt: hoursAgo(2.1),
        },
      ],
      chanceDeckOrder: CHANCE_CARDS.map((c) => c.id),
      chestDeckOrder: COMMUNITY_CHEST_CARDS.map((c) => c.id),
      extraRollEarned: false,
      winnerId: null,
    },
    activityLog: [
      {
        id: 'evt-d2',
        timestamp: hoursAgo(1.15),
        type: 'turn',
        actorId: 'p-uncle',
        message: 'Uncle Joe ended their turn. Over to Sarah!',
      },
      {
        id: 'evt-d1',
        timestamp: hoursAgo(1.2),
        type: 'card',
        actorId: 'p-uncle',
        message: 'Uncle Joe drew Chance: "Building Loan Matures" — received £150!',
        amount: 150,
        tileId: 7,
        meta: {
          kind: 'card',
          deck: 'chance',
          cardTitle: 'Building Loan Matures',
          cardText: 'Your building loan matures. Receive £150!',
          delta: 150,
        },
        reactions: { '🔥': ['p-dad'], '👀': ['p-sarah'] },
      },
      {
        id: 'evt-d0',
        timestamp: hoursAgo(1.22),
        type: 'roll',
        actorId: 'p-uncle',
        message: 'Uncle Joe rolled 6 & 4 and landed on Chance.',
        tileId: 7,
        meta: {
          kind: 'roll',
          die1: 6,
          die2: 4,
          total: 10,
          isDouble: false,
          fromTileId: 37,
          toTileId: 7,
          passedGo: true,
          goAmount: 200,
        },
      },
      {
        id: 'evt-d3',
        timestamp: hoursAgo(2.1),
        type: 'trade',
        actorId: 'p-marcus',
        message: "Trade proposed: Marcus offers Euston Road + £120 to Sarah for King's Cross Station.",
        meta: { kind: 'trade_offer', tradeId: 'trd-demo-1' },
      },
      {
        id: 'evt-d4',
        timestamp: hoursAgo(3.1),
        type: 'purchase',
        actorId: 'p-marcus',
        message: 'Marcus bought Mayfair for £400.',
        amount: 400,
        tileId: 39,
        meta: { kind: 'purchase', price: 400, remainingCash: 895, completedSet: false },
        reactions: { '😱': ['p-mom', 'p-sarah'] },
      },
      {
        id: 'evt-d5',
        timestamp: hoursAgo(5.2),
        type: 'jail',
        actorId: 'p-mom',
        message: 'Mom landed on Go To Jail and went straight to Jail!',
        tileId: 10,
        reactions: { '😂': ['p-dad', 'p-marcus'] },
      },
      {
        id: 'evt-d6',
        timestamp: hoursAgo(9.4),
        type: 'build',
        actorId: 'p-dad',
        message: 'Dad built house #2 on Bow Street (£100).',
        amount: 100,
        tileId: 16,
        meta: { kind: 'build', houses: 2, cost: 100 },
      },
      {
        id: 'evt-d7',
        timestamp: hoursAgo(14.5),
        type: 'build',
        actorId: 'p-sarah',
        message: 'Sarah built house #2 on Trafalgar Square (£150).',
        amount: 150,
        tileId: 24,
        meta: { kind: 'build', houses: 2, cost: 150 },
      },
      {
        id: 'evt-d8',
        timestamp: hoursAgo(22),
        type: 'tax',
        actorId: 'p-uncle',
        message: 'Uncle Joe paid £200 (Income Tax) — added to Free Parking Jackpot!',
        amount: 200,
        tileId: 4,
        meta: {
          kind: 'tax',
          reason: 'Income Tax',
          toFreeParking: true,
          freeParkingPot: 365,
        },
      },
      {
        id: 'evt-d9',
        timestamp: hoursAgo(27),
        type: 'purchase',
        actorId: 'p-sarah',
        message: 'Sarah bought Trafalgar Square for £240 to complete the Red set!',
        amount: 240,
        tileId: 24,
        meta: { kind: 'purchase', price: 240, completedSet: true },
        reactions: { '👏': ['p-mom'] },
      },
    ],
    chatMessages: [
      {
        id: 'chat-1',
        senderId: 'p-dad',
        senderName: 'Dad',
        senderColor: '#3b82f6',
        text: 'Watch out around Bow Street everyone, freshly renovated! 🏠🏠',
        timestamp: hoursAgo(9.1),
        reactions: { '😱': ['p-sarah'] },
      },
      {
        id: 'chat-2',
        senderId: 'p-mom',
        senderName: 'Mom',
        senderColor: '#ec4899',
        text: 'Honestly how do I land on Go To Jail every single family game 😂',
        timestamp: hoursAgo(5.0),
        reactions: { '😂': ['p-dad', 'p-uncle'] },
      },
      {
        id: 'chat-3',
        senderId: 'p-marcus',
        senderName: 'Marcus',
        senderColor: '#f59e0b',
        text: 'Sarah check my trade offer above — good deal for both of us!',
        timestamp: hoursAgo(2.0),
      },
      {
        id: 'chat-4',
        senderId: 'p-uncle',
        senderName: 'Uncle Joe',
        senderColor: '#06b6d4',
        text: '£365 sitting on Free Parking right now 👀 your roll Sarah!',
        timestamp: hoursAgo(1.1),
      },
    ],
  };
}
