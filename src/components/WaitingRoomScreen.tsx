import React from 'react';
import {
  Check,
  Copy,
  Crown,
  Dice5,
  LogOut,
  MessageCircle,
  Settings2,
  Share2,
  Users,
} from 'lucide-react';
import type { MonopolyRoom } from '../services/roomStorage';
import type { UserProfile } from '../types/core';
import { buildRoomUrl, buildWhatsAppLobbyInviteUrl } from '../utils/whatsapp';

interface WaitingRoomScreenProps {
  room: MonopolyRoom;
  currentUser: UserProfile;
  onJoin: () => Promise<void>;
  onLeave: () => Promise<void>;
  onStartGame: () => Promise<void>;
  onBackToLobby: () => void;
  onCopySuccess: (msg: string) => void;
}

export const WaitingRoomScreen: React.FC<WaitingRoomScreenProps> = ({
  room,
  currentUser,
  onJoin,
  onLeave,
  onStartGame,
  onBackToLobby,
  onCopySuccess,
}) => {
  const lobbyPlayers = room.lobbyPlayers ?? [];
  const isHost = room.hostId === currentUser.id;
  const hasJoined = lobbyPlayers.some((p) => p.id === currentUser.id);
  const hostPlayer = lobbyPlayers.find((p) => p.id === room.hostId) ?? lobbyPlayers[0];

  const shareUrl = buildRoomUrl(room.code);
  const whatsappInviteUrl = buildWhatsAppLobbyInviteUrl({
    hostName: hostPlayer?.name ?? currentUser.name,
    roomName: room.name,
    roomCode: room.code,
  });

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      onCopySuccess(`Copied join code ${room.code}!`);
    } catch {
      onCopySuccess(`Share join code ${room.code} with your family.`);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      onCopySuccess('Copied invite link! Paste it in your family chat.');
    } catch {
      onCopySuccess(`Share link: ${shareUrl}`);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top,_rgba(30,41,59,0.75)_0%,_rgba(15,23,42,1)_75%)] px-4 py-6 text-slate-100">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLobby}
            className="rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
          >
            ← All Rooms
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Waiting for Family
          </span>
        </div>

        {/* Giant Join Code & Share Card */}
        <div className="slate-panel rounded-2xl border border-slate-700/80 p-5 text-center shadow-2xl">
          <p className="text-[11px] font-bold tracking-[0.2em] text-slate-400 uppercase">
            {room.name}
          </p>
          <div className="mt-2 inline-flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-slate-950/90 px-6 py-3">
            <span className="font-mono-num text-4xl font-extrabold tracking-[0.28em] text-amber-300">
              {room.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="Copy join code"
              className="rounded-xl bg-slate-800 p-2 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              <Copy className="h-4.5 w-4.5" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Share this code or link so everyone joins with their own profile
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <a
              href={whatsappInviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2.5 text-xs font-extrabold text-slate-950 shadow-md transition hover:brightness-110"
            >
              <MessageCircle className="h-4 w-4" />
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-xs font-bold text-slate-100 transition hover:bg-slate-700"
            >
              <Share2 className="h-4 w-4 text-sky-400" />
              Copy Invite Link
            </button>
          </div>
        </div>

        {/* Joined Players Roster */}
        <div className="slate-panel rounded-2xl border border-slate-700/80 p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-extrabold tracking-wider text-slate-200 uppercase">
              <Users className="h-4 w-4 text-emerald-400" />
              Joined Players ({lobbyPlayers.length}/6)
            </h2>
            <span className="text-[11px] text-slate-400">Auto-updates live</span>
          </div>

          <div className="mt-3 space-y-2">
            {lobbyPlayers.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/75 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    style={{ borderColor: p.color }}
                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 bg-slate-950 text-base"
                  >
                    {p.token}
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-white">
                      {p.name}
                      {p.id === currentUser.id && (
                        <span className="ml-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-300 uppercase">
                          You
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">Ready to roll</p>
                  </div>
                </div>

                {p.id === room.hostId && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                    <Crown className="h-3 w-3" /> Host
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* House Rules Pill Summary */}
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-3 text-[10px] font-semibold text-slate-300">
            <Settings2 className="h-3.5 w-3.5 text-slate-400" />
            <span className="rounded-md bg-slate-800 px-2 py-0.5">
              Free Parking: {room.rules.freeParkingJackpot ? 'ON' : 'OFF'}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5">
              Double GO: {room.rules.doubleGoOnExactLanding ? '£400' : '£200'}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5">
              Auctions: {room.rules.auctionsEnabled ? 'ON' : 'OFF'}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5">
              Timer: {room.rules.turnTimerHours === 0 ? 'None' : `${room.rules.turnTimerHours}h`}
            </span>
          </div>
        </div>

        {/* Action Footer */}
        <div className="space-y-2">
          {!hasJoined ? (
            <button
              type="button"
              onClick={() => void onJoin()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 py-3.5 text-sm font-extrabold text-slate-950 shadow-xl transition hover:brightness-110"
            >
              <Check className="h-4.5 w-4.5" />
              Join Game as {currentUser.token} {currentUser.name}
            </button>
          ) : isHost ? (
            <button
              type="button"
              disabled={lobbyPlayers.length < 2}
              onClick={() => void onStartGame()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 py-3.5 text-sm font-extrabold text-slate-950 shadow-xl transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Dice5 className="h-5 w-5" />
              {lobbyPlayers.length < 2
                ? 'Waiting for at least 1 more player...'
                : `Start London Game (${lobbyPlayers.length} Players)`}
            </button>
          ) : (
            <div className="rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-3 text-center text-xs font-semibold text-slate-300">
              You&apos;re in! Waiting for <strong>{hostPlayer?.name ?? 'the host'}</strong> to start the game...
            </div>
          )}

          {hasJoined && (
            <button
              type="button"
              onClick={() => void onLeave()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-slate-400 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" /> Leave Waiting Room
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
