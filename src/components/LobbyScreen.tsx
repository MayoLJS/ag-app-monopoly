import React, { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Crown,
  KeyRound,
  Layers,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { listAvailableGames } from '../engine/gameRegistry';
import { PLAYER_COLORS, PLAYER_TOKENS } from '../games/monopoly/boardData';
import { DEFAULT_MONOPOLY_RULES } from '../games/monopoly/monopolyEngine';
import type { MonopolyHouseRules, TurnTimerOption } from '../games/monopoly/types';
import type { MonopolyRoom } from '../services/roomStorage';
import type { PlayerSetup } from '../types/core';
import { formatRelativeTime } from '../utils/formatters';

interface LobbyScreenProps {
  rooms: MonopolyRoom[];
  onOpenRoom: (roomId: string) => void;
  onJoinCode: (code: string) => Promise<boolean> | boolean;
  onCreateRoom: (name: string, players: PlayerSetup[], rules: MonopolyHouseRules) => void;
  onResetDemo: () => void;
  onImportJson: (json: string) => boolean;
}

const DEFAULT_DRAFT_PLAYERS: { name: string; token: string; color: string }[] = [
  { name: 'Sarah', token: '👑', color: PLAYER_COLORS[0] },
  { name: 'Dad', token: '🎩', color: PLAYER_COLORS[1] },
  { name: 'Mom', token: '🚗', color: PLAYER_COLORS[3] },
  { name: 'Marcus', token: '🐕', color: PLAYER_COLORS[2] },
];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  rooms,
  onOpenRoom,
  onJoinCode,
  onCreateRoom,
  onResetDemo,
  onImportJson,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('Weekend London Match');
  const [players, setPlayers] = useState(DEFAULT_DRAFT_PLAYERS);
  const [rules, setRules] = useState<MonopolyHouseRules>(DEFAULT_MONOPOLY_RULES);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');

  const games = listAvailableGames();

  const handleAddPlayer = () => {
    if (players.length >= 6) return;
    const idx = players.length;
    setPlayers([
      ...players,
      {
        name: `Player ${idx + 1}`,
        token: PLAYER_TOKENS[idx % PLAYER_TOKENS.length].emoji,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      },
    ]);
  };

  const handleRemovePlayer = (index: number) => {
    if (players.length <= 2) return;
    setPlayers(players.filter((_, i) => i !== index));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const setups: PlayerSetup[] = players.map((p, idx) => {
      const cleanName = p.name.trim() || `Player ${idx + 1}`;
      const words = cleanName.split(/\s+/);
      const initials =
        words.length > 1
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : cleanName.slice(0, 2).toUpperCase();
      return {
        id: `p-${idx + 1}-${Date.now().toString(36)}`,
        name: cleanName,
        initials,
        token: p.token,
        color: p.color,
      };
    });
    onCreateRoom(roomName, setups, rules);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    onJoinCode(joinCode);
  };

  return (
    <div className="min-h-screen bg-[#0f172a] px-4 py-5 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Hero Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-red-400/40 bg-gradient-to-br from-red-600 to-rose-700 shadow-lg">
              <Crown className="h-6 w-6 text-amber-200" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Family Tycoon
              </h1>
              <p className="text-xs text-slate-400 sm:text-sm">
                Asynchronous multi-day London Monopoly built for private family groups
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-semibold text-slate-300">
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              Engine: {games[0]?.displayName} (Pluggable Adapter)
            </span>
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" /> Import Room JSON
            </button>
          </div>
        </header>

        {showImport && (
          <div className="slate-panel rounded-2xl border border-slate-700 p-4">
            <p className="text-xs font-bold text-slate-200">
              Paste a shared Family Tycoon room JSON export to resume on this device:
            </p>
            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"id":"room-...","code":"LNDN",...}'
              className="font-mono-num mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onImportJson(importText)) {
                    setImportText('');
                    setShowImport(false);
                  }
                }}
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Load Room
              </button>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 5 cols: Join by Code + Active Rooms */}
          <div className="space-y-6 lg:col-span-5">
            {/* Join by 4-char room code */}
            <section className="slate-panel rounded-2xl border border-slate-700/70 p-5">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-bold text-white">Join with 4-Character Code</h2>
              </div>
              <form onSubmit={handleJoinSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="LNDN"
                  className="font-mono-num w-32 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-center text-base font-extrabold tracking-[0.25em] text-white uppercase placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                >
                  Enter Room <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </section>

            {/* Existing Rooms */}
            <section className="slate-panel rounded-2xl border border-slate-700/70 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Your Family Rooms</h2>
                <button
                  type="button"
                  onClick={onResetDemo}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Demo
                </button>
              </div>

              <div className="mt-3 space-y-3">
                {rooms.map((room) => {
                  const activePlayer = room.state.players.find(
                    (p) => p.id === room.state.turn.activePlayerId
                  );
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => onOpenRoom(room.id)}
                      className="group w-full rounded-xl border border-slate-700/70 bg-slate-900/75 p-3.5 text-left transition hover:border-emerald-500/70 hover:bg-slate-800/90"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-white group-hover:text-emerald-300">
                          {room.name}
                        </span>
                        <span className="font-mono-num rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold tracking-widest text-amber-300">
                          {room.code}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>
                          Day {room.state.turn.dayNumber} • Turn {room.state.turn.turnNumber}
                          {room.rules.maxTurns && room.rules.maxTurns > 0
                            ? `/${room.rules.maxTurns}`
                            : ''}
                        </span>
                        {room.rules.expressStart && (
                          <span className="rounded bg-amber-400/15 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                            ⚡ Express
                          </span>
                        )}
                        <span>•</span>
                        <span>{room.state.players.length} players</span>
                        <span>•</span>
                        <span>Updated {formatRelativeTime(room.updatedAt)}</span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex -space-x-1">
                          {room.state.players.map((p) => (
                            <span
                              key={p.id}
                              style={{ borderColor: p.color }}
                              className="flex h-6 w-6 items-center justify-center rounded-full border bg-slate-950 text-xs"
                              title={p.name}
                            >
                              {p.token}
                            </span>
                          ))}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                          Turn: {activePlayer?.name} <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 7 cols: Create New Room + House Rules */}
          <form
            onSubmit={handleCreate}
            className="slate-panel space-y-5 rounded-2xl border border-slate-700/70 p-5 lg:col-span-7"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-white">Create a New Family Room</h2>
                <p className="text-xs text-slate-400">
                  UK London Board (£) • Configure players, tokens, and multi-day house rules
                </p>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Room Name
              </label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Players configuration */}
            <div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  <Users className="h-3.5 w-3.5" /> Family Players ({players.length}/6)
                </label>
                {players.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddPlayer}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Player
                  </button>
                )}
              </div>

              <div className="mt-2 space-y-2">
                {players.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2"
                  >
                    <select
                      value={p.token}
                      onChange={(e) => {
                        const next = [...players];
                        next[idx] = { ...next[idx], token: e.target.value };
                        setPlayers(next);
                      }}
                      aria-label={`Token for player ${idx + 1}`}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-base focus:border-emerald-500 focus:outline-none"
                    >
                      {PLAYER_TOKENS.map((t) => (
                        <option key={t.emoji} value={t.emoji}>
                          {t.emoji} {t.label}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) => {
                        const next = [...players];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setPlayers(next);
                      }}
                      placeholder={`Player ${idx + 1}`}
                      className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                    />

                    <div className="flex items-center gap-1">
                      {PLAYER_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            const next = [...players];
                            next[idx] = { ...next[idx], color: hex };
                            setPlayers(next);
                          }}
                          style={{ backgroundColor: hex }}
                          aria-label={`Select color ${hex}`}
                          className={`h-5 w-5 rounded-full transition ${
                            p.color === hex ? 'scale-110 ring-2 ring-white' : 'opacity-50 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>

                    {players.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(idx)}
                        aria-label={`Remove player ${idx + 1}`}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* House Rules Config */}
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-bold tracking-wider text-slate-200 uppercase">
                    House Rules
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setRules({
                        ...DEFAULT_MONOPOLY_RULES,
                        turnTimerHours: rules.turnTimerHours,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      !rules.expressStart && !(rules.maxTurns && rules.maxTurns > 0)
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    Classic
                  </button>
                  <button
                    type="button"
                    id="preset-express-match-btn"
                    onClick={() =>
                      setRules({
                        ...rules,
                        expressStart: true,
                        maxTurns: 25,
                        auctionsEnabled: true,
                        freeParkingJackpot: true,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      rules.expressStart && (rules.maxTurns ?? 0) > 0
                        ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/60'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    ⚡ Express Match
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  {
                    key: 'expressStart' as const,
                    title: '⚡ Express Start (2 Starter Deeds)',
                    desc: 'Deal 2 random London streets to each player so trading starts on Turn 1',
                  },
                  {
                    key: 'freeParkingJackpot' as const,
                    title: 'Free Parking Jackpot',
                    desc: 'Taxes & bank fines accumulate in the centre pot',
                  },
                  {
                    key: 'doubleGoOnExactLanding' as const,
                    title: 'Double Salary on GO',
                    desc: 'Collect £400 for landing directly on GO',
                  },
                  {
                    key: 'auctionsEnabled' as const,
                    title: 'Async Sealed Auctions',
                    desc: 'Passed properties open a quick blind-bid auction',
                  },
                  {
                    key: 'evenBuildingRule' as const,
                    title: 'Even Building Rule',
                    desc: 'Build & sell houses evenly across colour sets',
                  },
                ].map((rule) => (
                  <label
                    key={rule.key}
                    className="flex cursor-pointer items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 transition hover:border-slate-700"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-100">{rule.title}</p>
                      <p className="text-[11px] text-slate-400">{rule.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(rules[rule.key])}
                      onChange={(e) =>
                        setRules({ ...rules, [rule.key]: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-emerald-500"
                    />
                  </label>
                ))}
              </div>

              {/* Victory / Turn Limit */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Crown className="h-3.5 w-3.5 text-emerald-400" />
                  Victory Condition (Turn Limit)
                </span>
                <div className="flex items-center gap-1.5">
                  {([0, 25, 40] as const).map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      onClick={() => setRules({ ...rules, maxTurns: limit })}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        (rules.maxTurns ?? 0) === limit
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {limit === 0 ? 'Classic' : `${limit} Turns`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  Turn Timer / Auto-Nudge Window
                </span>
                <div className="flex items-center gap-1.5">
                  {([0, 12, 24, 48] as TurnTimerOption[]).map((hrs) => (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => setRules({ ...rules, turnTimerHours: hrs })}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        rules.turnTimerHours === hrs
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {hrs === 0 ? 'None' : `${hrs}h`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:from-emerald-400 hover:to-teal-400"
            >
              Launch Family Game Room
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
