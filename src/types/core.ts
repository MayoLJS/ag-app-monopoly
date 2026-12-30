export type GameId = 'monopoly' | (string & {});

export type AiDifficulty = 'casual' | 'serious' | 'tycoon';

export interface PlayerSetup {
  id: string;
  name: string;
  initials: string;
  token: string;
  color: string;
  isAi?: boolean;
  aiDifficulty?: AiDifficulty;
}

export interface PlayerBase extends PlayerSetup {
  isBankrupt: boolean;
  lastActiveAt: string;
}

export type ActivityEventType =
  | 'roll'
  | 'purchase'
  | 'rent'
  | 'tax'
  | 'build'
  | 'mortgage'
  | 'card'
  | 'jail'
  | 'trade'
  | 'auction'
  | 'bankruptcy'
  | 'turn'
  | 'nudge'
  | 'system';

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type: ActivityEventType;
  actorId?: string;
  message: string;
  amount?: number;
  tileId?: number;
  /** Optional game-specific rich card payload for chat-first rendering */
  meta?: Record<string, unknown>;
  /** Emoji reactions keyed by emoji -> array of playerIds */
  reactions?: Record<string, string[]>;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: string;
  isNudge?: boolean;
  reactions?: Record<string, string[]>;
}

export interface TurnState<TPhase extends string = string> {
  turnNumber: number;
  dayNumber: number;
  activePlayerId: string;
  phase: TPhase;
  turnStartedAt: string;
  turnDeadlineAt: string | null;
}

export interface PublicProfileSummary {
  id: string;
  name: string;
  initials: string;
  token: string;
  color: string;
  hasPush?: boolean;
}

export interface UserProfile extends PublicProfileSummary {
  whatsappNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export type RoomStatus = 'waiting' | 'active' | 'finished';

export interface GameRoom<TState = unknown, TRules = unknown> {
  id: string;
  code: string;
  name: string;
  gameId: GameId;
  status?: RoomStatus;
  hostId?: string;
  isDemo?: boolean;
  isSoloAi?: boolean;
  aiDifficulty?: AiDifficulty;
  lobbyPlayers?: PlayerSetup[];
  /** Optional sanitized international WhatsApp digits keyed by playerId for direct wa.me nudges */
  playerWhatsapp?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  /** Monotonic server revision number for conflict-safe multi-device sync */
  version?: number;
  rules: TRules;
  state: TState;
  activityLog: ActivityEvent[];
  chatMessages: ChatMessage[];
}

export interface EngineTransitionResult<TState> {
  state: TState;
  events: ActivityEvent[];
  error?: string;
}

/**
 * Pluggable board-game adapter interface so the room, player, turn,
 * chat, and activity-log infrastructure can host future board games
 * alongside Monopoly.
 */
export interface GameRulesAdapter<TState, TAction, TRules> {
  id: GameId;
  displayName: string;
  subtitle: string;
  currencySymbol: string;
  defaultRules: TRules;
  createInitialState(
    players: PlayerSetup[],
    rules: TRules
  ): { state: TState; initialEvents: ActivityEvent[] };
  reduce(
    state: TState,
    action: TAction,
    rules: TRules
  ): EngineTransitionResult<TState>;
  getPlayerNetWorth(state: TState, playerId: string): number;
  getActivePlayerId(state: TState): string;
  isGameOver(state: TState): boolean;
  getWinnerId(state: TState): string | null;
}
