import type { PlayerBase, TurnState } from '../../types/core';

export type TurnPhase =
  | 'ROLL_REQUIRED'
  | 'POST_ROLL_ACTION'
  | 'AUCTION_PENDING'
  | 'DEBT_RESOLUTION'
  | 'TURN_COMPLETE'
  | 'GAME_OVER';

export type ColorGroup =
  | 'brown'
  | 'light_blue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'dark_blue'
  | 'station'
  | 'utility';

export type TileKind =
  | 'property'
  | 'station'
  | 'utility'
  | 'chance'
  | 'community_chest'
  | 'tax'
  | 'go'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail';

export interface BoardTileData {
  id: number;
  name: string;
  shortName: string;
  kind: TileKind;
  group?: ColorGroup;
  price?: number;
  /** [base, 1H, 2H, 3H, 4H, Hotel] for street properties */
  rentTiers?: [number, number, number, number, number, number];
  houseCost?: number;
  mortgageValue?: number;
  taxAmount?: number;
}

export type CardDeckType = 'chance' | 'community_chest';

export type CardEffect =
  | { kind: 'collect'; amount: number }
  | { kind: 'pay'; amount: number }
  | { kind: 'move_to'; tileId: number; collectGo?: boolean }
  | { kind: 'move_relative'; offset: number }
  | { kind: 'move_nearest'; target: 'station' | 'utility'; multiplier?: number }
  | { kind: 'go_to_jail' }
  | { kind: 'get_out_of_jail' }
  | { kind: 'repairs'; perHouse: number; perHotel: number }
  | { kind: 'collect_each'; amount: number }
  | { kind: 'pay_each'; amount: number };

export interface MonopolyCard {
  id: string;
  deck: CardDeckType;
  title: string;
  text: string;
  effect: CardEffect;
}

export interface MonopolyPlayer extends PlayerBase {
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  getOutOfJailCards: number;
  consecutiveDoubles: number;
  /** Number of full laps completed around London (passing/landing on GO) */
  lapsCompleted?: number;
}

export interface PropertyState {
  ownerId: string | null;
  houses: number; // 0-4 houses, 5 = hotel
  isMortgaged: boolean;
}

export type TurnTimerOption = 0 | 12 | 24 | 48; // hours, 0 = None
export type MaxTurnsOption = 0 | 25 | 40; // 0 = Classic (Last Tycoon Standing)

export interface MonopolyHouseRules {
  freeParkingJackpot: boolean;
  doubleGoOnExactLanding: boolean;
  auctionsEnabled: boolean;
  turnTimerHours: TurnTimerOption;
  evenBuildingRule: boolean;
  /** Everyone must complete 1 full lap past GO before buying unowned properties */
  requireFirstLapBeforeBuying?: boolean;
  /** Deal 2 balanced starter deeds per player on Turn 1 for faster trading & action */
  expressStart?: boolean;
  /** Optional turn-limit victory (highest net worth wins when reached); 0 = Classic */
  maxTurns?: MaxTurnsOption;
}

export interface PendingDecision {
  kind: 'BUY_OR_PASS';
  tileId: number;
  price: number;
}

export interface PendingDebt {
  creditorId: string | 'bank';
  amount: number;
  reason: string;
  tileId?: number;
}

export interface AuctionBid {
  playerId: string;
  amount: number | null; // null = passed
  submittedAt: string;
}

export interface PendingAuction {
  tileId: number;
  startedByPlayerId: string;
  eligiblePlayerIds: string[];
  bids: Record<string, AuctionBid>;
  createdAt: string;
}

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  offerTileIds: number[];
  offerCash: number;
  offerJailCards: number;
  requestTileIds: number[];
  requestCash: number;
  requestJailCards: number;
  note?: string;
  status: 'pending' | 'accepted' | 'declined' | 'countered' | 'cancelled';
  createdAt: string;
  resolvedAt?: string;
}

export interface DiceRollResult {
  die1: number;
  die2: number;
  total: number;
  isDouble: boolean;
  rolledByPlayerId: string;
  rolledAt: string;
}

export interface LastDrawnCard {
  card: MonopolyCard;
  playerId: string;
  drawnAt: string;
}

export interface MonopolyGameState {
  players: MonopolyPlayer[];
  properties: Record<number, PropertyState>;
  turn: TurnState<TurnPhase>;
  lastDice: DiceRollResult | null;
  lastDrawnCard: LastDrawnCard | null;
  freeParkingPot: number;
  pendingDecision: PendingDecision | null;
  pendingDebt: PendingDebt | null;
  pendingAuction: PendingAuction | null;
  trades: TradeOffer[];
  chanceDeckOrder: string[];
  chestDeckOrder: string[];
  /** Tracks whether current player earned an extra roll for doubles */
  extraRollEarned: boolean;
  winnerId: string | null;
}

export type MonopolyAction =
  | { type: 'ROLL_DICE'; playerId: string; forcedDice?: [number, number] }
  | { type: 'PAY_JAIL_FINE'; playerId: string }
  | { type: 'USE_JAIL_CARD'; playerId: string }
  | { type: 'BUY_PROPERTY'; playerId: string }
  | { type: 'PASS_PROPERTY'; playerId: string }
  | { type: 'SUBMIT_AUCTION_BID'; playerId: string; amount: number | null }
  | { type: 'FINALIZE_AUCTION'; actorId: string }
  | { type: 'BUILD_HOUSE'; playerId: string; tileId: number }
  | { type: 'SELL_HOUSE'; playerId: string; tileId: number }
  | { type: 'MORTGAGE_PROPERTY'; playerId: string; tileId: number }
  | { type: 'UNMORTGAGE_PROPERTY'; playerId: string; tileId: number }
  | { type: 'PAY_DEBT'; playerId: string }
  | { type: 'DECLARE_BANKRUPTCY'; playerId: string }
  | {
      type: 'PROPOSE_TRADE';
      fromPlayerId: string;
      toPlayerId: string;
      offerTileIds: number[];
      offerCash: number;
      offerJailCards: number;
      requestTileIds: number[];
      requestCash: number;
      requestJailCards: number;
      note?: string;
      replacesTradeId?: string;
    }
  | { type: 'ACCEPT_TRADE'; playerId: string; tradeId: string }
  | { type: 'DECLINE_TRADE'; playerId: string; tradeId: string }
  | { type: 'CANCEL_TRADE'; playerId: string; tradeId: string }
  | { type: 'END_TURN'; playerId: string }
  | { type: 'DISMISS_CARD' };
