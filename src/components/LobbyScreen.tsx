import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  Crown,
  KeyRound,
  Layers,
  RotateCcw,
  Settings2,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { listAvailableGames } from '../engine/gameRegistry';
import { DEFAULT_MONOPOLY_RULES } from '../games/monopoly/monopolyEngine';
import type { MonopolyHouseRules, TurnTimerOption } from '../games/monopoly/types';
import type { MonopolyRoom } from '../services/roomStorage';
import type { UserProfile } from '../types/core';
import { formatRelativeTime } from '../utils/formatters';

interface LobbyScreenProps {
  currentUser: UserProfile;
  rooms: MonopolyRoom[];
  onOpenProfile: () => void;
  onOpenRoom: (roomId: string) => void;
  onJoinCode: (code: string) => Promise<boolean> | boolean;
  onCreateLobbyRoom: (name: string, rules: MonopolyHouseRules) => Promise<unknown>;
  onResetDemo: () => void;
  onImportJson: (json: string) => boolean;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  currentUser,
  rooms,
  onOpenProfile,
  onOpenRoom,
  onJoinCode,
  onCreateLobbyRoom,
  onResetDemo,
  onImportJson,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('Sunday Family Game');
  const [rules, setRules] = useState<MonopolyHouseRules>(DEFAULT_MONOPOLY_RULES);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');

  const games = listAvailableGames();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    await onCreateLobbyRoom(roomName, rules);
    setCreating(false);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoining(true);
    await onJoinCode(joinCode);
    setJoining(false);
  };

  const familyRooms = rooms.filter((r) => !r.isDemo);
  const demoRoom = rooms.find((r) => r.isDemo);

  return (
    <div className="min-h-dvh bg-[#0f172a] px-4 py-5 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Hero Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-red-400/40 bg-gradient-to-br from-red-600 to-rose-700 shadow-lg">
              <Crown className="h-5.5 w-5.5 text-amber-200" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
                Family Tycoon
              </h1>
              <p className="text-xs text-slate-400">
                Private family Monopoly • Every player locked to their own profile
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-white transition hover:border-emerald-400/60"
            >
              <span
                style={{ borderColor: currentUser.color }}
                className="flex h-6 w-6 items-center justify-center rounded-full border-2 bg-slate-950 text-xs"
              >
                {currentUser.token}
              </span>
              <span>{currentUser.name}</span>
              {currentUser.hasPush ? (
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                  Alerts ON
                </span>
              ) : (
                <Bell className="h-3.5 w-3.5 text-amber-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" /> Import JSON
            </button>
          </div>
        </header>

        {showImport && (
          <div className="slate-panel rounded-2xl border border-slate-700 p-4">
            <p className="text-xs font-bold text-slate-200">
              Paste a Family Tycoon room backup JSON:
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

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left 6 cols: Join by Code + Family Games List */}
          <div className="space-y-5 lg:col-span-6">
            {/* Join by 4-char code */}
            <section className="slate-panel rounded-2xl border border-slate-700/70 p-5">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-extrabold text-white">Join with 4-Letter Code</h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Got a code from WhatsApp? Enter it below to join as {currentUser.token}{' '}
                {currentUser.name}.
              </p>
              <form onSubmit={handleJoinSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="K7MP"
                  className="font-mono-num w-32 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-center text-base font-extrabold tracking-[0.25em] text-white uppercase placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joining}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {joining ? 'Joining...' : 'Join Room'} <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </section>

            {/* Family Rooms */}
            <section className="slate-panel rounded-2xl border border-slate-700/70 p-5">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
                  <Users className="h-4 w-4 text-emerald-400" />
                  Family Games ({familyRooms.length})
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                  <Layers className="h-3 w-3 text-emerald-400" />
                  {games[0]?.displayName}
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {familyRooms.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700/80 bg-slate-900/40 px-4 py-6 text-center text-xs text-slate-400">
                    No active family games yet — start a new room on the right and share the 4-letter code on WhatsApp!
                  </div>
                ) : (
                  familyRooms.map((room) => {
                    const isWaiting = room.status === 'waiting';
                    const players = isWaiting ? room.lobbyPlayers ?? [] : room.state.players;
                    const activePlayer = room.state.players.find(
                      (p) => p.id === room.state.turn.activePlayerId
                    );
                    const isMyTurn = !isWaiting && activePlayer?.id === currentUser.id;

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => onOpenRoom(room.id)}
                        className={`group w-full rounded-xl border p-3.5 text-left transition ${
                          isMyTurn
                            ? 'border-emerald-400/75 bg-emerald-950/35 hover:bg-emerald-950/50'
                            : 'border-slate-700/70 bg-slate-900/75 hover:border-emerald-500/60 hover:bg-slate-800/90'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-white group-hover:text-emerald-300">
                            {room.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isWaiting && (
                              <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-extrabold text-sky-300 uppercase">
                                Waiting
                              </span>
                            )}
                            {isMyTurn && (
                              <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300 uppercase">
                                Your Turn!
                              </span>
                            )}
                            <span className="font-mono-num rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold tracking-widest text-amber-300">
                              {room.code}
                            </span>
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          {isWaiting ? (
                            <span>{players.length}/6 players joined</span>
                          ) : (
                            <span>
                              Day {room.state.turn.dayNumber} • Turn {room.state.turn.turnNumber}
                              {room.rules.maxTurns && room.rules.maxTurns > 0
                                ? `/${room.rules.maxTurns}`
                                : ''}
                            </span>
                          )}
                          {room.rules.expressStart && (
                            <span className="rounded bg-amber-400/15 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                              ⚡ Express
                            </span>
                          )}
                          <span>•</span>
                          <span>Updated {formatRelativeTime(room.updatedAt)}</span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="flex -space-x-1">
                            {players.map((p) => (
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
                            {isWaiting ? 'Open Lobby' : `Turn: ${activePlayer?.name}`}{' '}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Demo Sandbox Room */}
              {demoRoom && (
                <div className="mt-4 border-t border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Demo Sandbox (Pass &amp; Play)
                    </span>
                    <button
                      type="button"
                      onClick={onResetDemo}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenRoom(demoRoom.id)}
                    className="mt-2 flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-2.5 text-left transition hover:border-slate-600"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-200">{demoRoom.name}</p>
                      <p className="text-[10px] text-slate-500">
                        Day {demoRoom.state.turn.dayNumber} • Turn {demoRoom.state.turn.turnNumber} • Open test board
                      </p>
                    </div>
                    <span className="font-mono-num rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                      {demoRoom.code}
                    </span>
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Right 6 cols: Start a New Family Room (Waiting Room Flow!) */}
          <form
            onSubmit={handleCreate}
            className="slate-panel space-y-5 rounded-2xl border border-slate-700/70 p-5 lg:col-span-6"
          >
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-base font-extrabold text-white">Start a New Family Game</h2>
              <p className="text-xs text-slate-400">
                You&apos;ll get a 4-letter join code &amp; WhatsApp invite link so everyone joins with their own profile
              </p>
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

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  style={{ borderColor: currentUser.color }}
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 bg-slate-950 text-sm"
                >
                  {currentUser.token}
                </span>
                <div>
                  <p className="text-xs font-extrabold text-white">
                    Hosting as {currentUser.name}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Up to 5 more family members can join via code
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                Host
              </span>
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
                    desc: 'Taxes & fines go into the centre pot',
                  },
                  {
                    key: 'doubleGoOnExactLanding' as const,
                    title: 'Double Salary on GO',
                    desc: 'Collect £400 landing directly on GO',
                  },
                  {
                    key: 'auctionsEnabled' as const,
                    title: 'Async Sealed Auctions',
                    desc: 'Passed streets open a blind bid',
                  },
                  {
                    key: 'evenBuildingRule' as const,
                    title: 'Even Building Rule',
                    desc: 'Build houses evenly across sets',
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
                  Turn Timer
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
              disabled={creating}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50"
            >
              {creating ? 'Opening Room...' : 'Create Room & Get Join Code'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
