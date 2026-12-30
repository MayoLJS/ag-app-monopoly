import type { GameId, GameRulesAdapter } from '../types/core';
import { monopolyRulesAdapter } from '../games/monopoly/monopolyEngine';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const adapters: Record<string, GameRulesAdapter<any, any, any>> = {
  [monopolyRulesAdapter.id]: monopolyRulesAdapter,
};

export function registerGameAdapter<TState, TAction, TRules>(
  adapter: GameRulesAdapter<TState, TAction, TRules>
): void {
  adapters[adapter.id] = adapter;
}

export function getGameAdapter<TState, TAction, TRules>(
  gameId: GameId
): GameRulesAdapter<TState, TAction, TRules> {
  const adapter = adapters[gameId];
  if (!adapter) {
    throw new Error(`No rulesAdapter registered for gameId "${gameId}"`);
  }
  return adapter as GameRulesAdapter<TState, TAction, TRules>;
}

export function listAvailableGames() {
  return Object.values(adapters).map((a) => ({
    id: a.id,
    displayName: a.displayName,
    subtitle: a.subtitle,
  }));
}
