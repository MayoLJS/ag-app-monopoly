import { useMemo, useState } from 'react';
import {
  BellRing,
  Building2,
  Check,
  Crown,
  Dice5,
  Download,
  Handshake,
  Home,
  Lock,
  Map,
  Send,
  Settings2,
  Share2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BoardMapModal } from './components/BoardMapModal';
import { ChatStream } from './components/ChatStream';
import { DeedModal } from './components/DeedModal';
import { Leaderboard } from './components/Leaderboard';
import { LobbyScreen } from './components/LobbyScreen';
import { ManagePropertiesModal } from './components/ManagePropertiesModal';
import { TradeModal } from './components/TradeModal';
import { BOARD_TILE_MAP } from './games/monopoly/boardData';
import type { MonopolyAction, TradeOffer } from './games/monopoly/types';
import { useGameStore } from './store/gameStore';
import { formatCurrency } from './utils/formatters';

export function App() {
  const {
    rooms,
    activeRoom,
    viewingPlayerId,
    setViewingPlayerId,
    syncStatus,
    toast,
    showToast,
    dispatchGameAction,
    sendChatMessage,
    toggleReaction,
    createRoom,
    joinRoomByCode,
    openRoom,
    leaveToLobby,
    resetDemoRoom,
    exportActiveRoom,
    importRoomFromJson,
  } = useGameStore();

  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [showBoardMap, setShowBoardMap] = useState(false);
  const [showMobileStandings, setShowMobileStandings] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [tradeTargetId, setTradeTargetId] = useState<string | null>(null);
  const [counterTrade, setCounterTrade] = useState<TradeOffer | null>(null);
  const [showRulesPopover, setShowRulesPopover] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [isRolling, setIsRolling] = useState(false);

  const pendingIncomingTradesCount = useMemo(() => {
    if (!activeRoom) return 0;
    return activeRoom.state.trades.filter(
      (t) => t.status === 'pending' && t.toPlayerId === viewingPlayerId
    ).length;
  }, [activeRoom, viewingPlayerId]);

  if (!activeRoom) {
    return (
      <>
        <LobbyScreen
          rooms={rooms}
          onOpenRoom={openRoom}
          onJoinCode={joinRoomByCode}
          onCreateRoom={createRoom}
          onResetDemo={resetDemoRoom}
          onImportJson={importRoomFromJson}
        />
        {toast && (
          <div className="fixed right-4 bottom-4 z-50 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl">
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const { state, rules } = activeRoom;
  const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
  const viewingPlayer = state.players.find((p) => p.id === viewingPlayerId) ?? state.players[0];
  const isMyTurn = viewingPlayerId === state.turn.activePlayerId && !viewingPlayer?.isBankrupt;

  const handleAction = (action: MonopolyAction) => {
    if (action.type === 'ROLL_DICE') {
      setIsRolling(true);
      window.setTimeout(() => setIsRolling(false), 520);
    }
    return dispatchGameAction(action);
  };

  const getRoomInviteUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', activeRoom.code);
    return url.toString();
  };

  const handleCopyInviteLink = async () => {
    const inviteUrl = getRoomInviteUrl();
    const shareText = `Join "${activeRoom.name}" on Family Tycoon! Room code: ${activeRoom.code} — ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(`Copied invite link for room ${activeRoom.code}!`, 'success');
    } catch {
      showToast(`Share room code ${activeRoom.code} with your family!`, 'info');
    }
  };

  const handleNudgeNextPlayer = async () => {
    if (!activePlayer) return;
    const inviteUrl = getRoomInviteUrl();
    const msg = `Hey ${activePlayer.name}! It's your turn in "${activeRoom.name}" (Room ${activeRoom.code}, Day ${state.turn.dayNumber} • Turn ${state.turn.turnNumber}). Roll here: ${inviteUrl} 🎲`;
    sendChatMessage(`🔔 Nudge for ${activePlayer.name}: Your turn is ready!`, true);
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Nudge sent in chat & copied link for ${activePlayer.name}!`, 'success');
    } catch {
      showToast(`Nudge posted in family chat for ${activePlayer.name}!`, 'info');
    }
  };

  const handleExportRoom = async () => {
    const json = exportActiveRoom();
    if (!json) return;
    try {
      await navigator.clipboard.writeText(json);
      showToast('Room backup JSON copied to clipboard!', 'success');
    } catch {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `family-tycoon-${activeRoom.code.toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded room backup JSON.', 'success');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    sendChatMessage(chatDraft);
    setChatDraft('');
  };

  // Compact contextual CTA for the sticky Turn Action Bar above the chat composer
  const renderStickyTurnCta = () => {
    if (state.turn.phase === 'GAME_OVER') {
      return (
        <button
          type="button"
          onClick={leaveToLobby}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
        >
          <Crown className="h-3.5 w-3.5" /> Lobby
        </button>
      );
    }

    if (state.turn.phase === 'AUCTION_PENDING') {
      return (
        <span className="inline-flex items-center rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-extrabold text-amber-300">
          Auction Open Above ↑
        </span>
      );
    }

    if (!isMyTurn && activePlayer) {
      return (
        <button
          type="button"
          id="primary-switch-player-btn"
          onClick={() => {
            setViewingPlayerId(activePlayer.id);
            showToast(`Switched control to ${activePlayer.name}`, 'info');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/25"
        >
          <UserCheck className="h-3.5 w-3.5" />
          <span>Play as {activePlayer.name}</span>
        </button>
      );
    }

    switch (state.turn.phase) {
      case 'ROLL_REQUIRED':
        return (
          <button
            type="button"
            id="primary-roll-dice-btn"
            onClick={() => handleAction({ type: 'ROLL_DICE', playerId: viewingPlayerId })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-[0_6px_20px_-6px_rgba(16,185,129,0.65)] transition hover:brightness-110 active:scale-[0.98]"
          >
            <Dice5 className="h-4 w-4" />
            {viewingPlayer?.inJail
              ? 'ROLL DOUBLES'
              : state.extraRollEarned
              ? 'ROLL AGAIN'
              : 'ROLL DICE'}
          </button>
        );
      case 'POST_ROLL_ACTION': {
        const tile = state.pendingDecision ? BOARD_TILE_MAP[state.pendingDecision.tileId] : null;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              id="primary-buy-property-btn"
              disabled={
                !state.pendingDecision ||
                (viewingPlayer?.cash ?? 0) < state.pendingDecision.price
              }
              onClick={() => handleAction({ type: 'BUY_PROPERTY', playerId: viewingPlayerId })}
              className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            >
              Buy {tile?.shortName} ({formatCurrency(state.pendingDecision?.price ?? 0)})
            </button>
            <button
              type="button"
              id="primary-pass-property-btn"
              onClick={() => handleAction({ type: 'PASS_PROPERTY', playerId: viewingPlayerId })}
              className="rounded-xl border border-slate-600 bg-slate-800 px-2.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              {rules.auctionsEnabled ? 'Auction' : 'Pass'}
            </button>
          </div>
        );
      }
      case 'DEBT_RESOLUTION':
        return (
          <button
            type="button"
            id="primary-pay-debt-btn"
            disabled={
              !state.pendingDebt || (viewingPlayer?.cash ?? 0) < state.pendingDebt.amount
            }
            onClick={() => handleAction({ type: 'PAY_DEBT', playerId: viewingPlayerId })}
            className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-rose-400 disabled:opacity-45"
          >
            Pay {formatCurrency(state.pendingDebt?.amount ?? 0)}
          </button>
        );
      case 'TURN_COMPLETE':
        return (
          <button
            type="button"
            id="primary-end-turn-btn"
            onClick={() => handleAction({ type: 'END_TURN', playerId: viewingPlayerId })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-[0_6px_20px_-6px_rgba(16,185,129,0.55)] transition hover:brightness-110 active:scale-[0.98]"
          >
            <Check className="h-4 w-4" />
            END TURN
          </button>
        );
    }
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#0f172a] text-slate-100">
      {/* Top Header Bar */}
      <header className="relative z-30 shrink-0 border-b border-slate-800/90 bg-[#131d31]/95 px-3 py-2 backdrop-blur-md sm:px-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          {/* Left: Brand + Room */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={leaveToLobby}
              title="Room Lobby"
              aria-label="Open Room Lobby"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-400/35 bg-gradient-to-br from-red-600 to-rose-700 shadow-md transition hover:brightness-110"
            >
              <Crown className="h-4.5 w-4.5 text-amber-200" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-display truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                  {activeRoom.name}
                </h1>
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  title="Copy shareable invite link"
                  className="font-mono-num inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-amber-300 transition hover:bg-slate-700"
                >
                  {activeRoom.code}
                  <Share2 className="h-2.5 w-2.5 text-slate-400" />
                </button>
                {syncStatus === 'synced' && (
                  <span
                    title="Synced live across devices"
                    className="hidden items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 sm:inline-flex"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Live
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-400">
                <span className="font-mono-num text-slate-300">
                  Day {state.turn.dayNumber} • Turn {state.turn.turnNumber}
                </span>
                {rules.freeParkingJackpot && (
                  <span className="ml-2 hidden text-emerald-300 sm:inline">
                    • Pot <strong className="font-mono-num">{formatCurrency(state.freeParkingPot)}</strong>
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Right: Turn Badge + Board Map CTA + Player Switcher + Utility */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Turn Status Pill */}
            <div className="hidden md:block">
              {isMyTurn ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  YOUR TURN ({activePlayer?.name})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  Waiting on {activePlayer?.name}
                </span>
              )}
            </div>

            {/* One-Tap Board Map Button */}
            <button
              type="button"
              id="header-board-map-btn"
              onClick={() => setShowBoardMap(true)}
              aria-label="Open London Board Map"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Map className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Board Map</span>
              <span className="sm:hidden">Map</span>
            </button>

            {/* Pass-and-Play / Switch User Selector */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 px-2 py-1.5">
              <select
                id="player-switcher-select"
                aria-label="Switch active family member view"
                value={viewingPlayerId}
                onChange={(e) => setViewingPlayerId(e.target.value)}
                className="bg-transparent text-xs font-bold text-white focus:outline-none"
              >
                {state.players.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                    {p.token} {p.name}
                    {p.id === state.turn.activePlayerId ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Desktop Utility Icons */}
            <div className="relative hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => setShowRulesPopover((v) => !v)}
                title="House Rules"
                aria-label="View House Rules"
                className="rounded-lg border border-slate-700/80 bg-slate-800/70 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <Settings2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleExportRoom}
                title="Copy/Export Room JSON"
                aria-label="Export Room JSON"
                className="rounded-lg border border-slate-700/80 bg-slate-800/70 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <Download className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={leaveToLobby}
                title="Room Lobby"
                aria-label="Room Lobby"
                className="rounded-lg border border-slate-700/80 bg-slate-800/70 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <Home className="h-4 w-4" />
              </button>

              {showRulesPopover && (
                <div className="absolute top-11 right-0 z-50 w-64 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-xs shadow-2xl">
                  <p className="font-bold text-white">Active House Rules</p>
                  <ul className="mt-2 space-y-1.5 text-slate-300">
                    <li className="flex justify-between">
                      <span>Free Parking Jackpot</span>
                      <strong className={rules.freeParkingJackpot ? 'text-emerald-400' : 'text-slate-500'}>
                        {rules.freeParkingJackpot ? 'ON' : 'OFF'}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span>Double GO (£400)</span>
                      <strong className={rules.doubleGoOnExactLanding ? 'text-emerald-400' : 'text-slate-500'}>
                        {rules.doubleGoOnExactLanding ? 'ON' : 'OFF'}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span>Async Auctions</span>
                      <strong className={rules.auctionsEnabled ? 'text-emerald-400' : 'text-slate-500'}>
                        {rules.auctionsEnabled ? 'ON' : 'OFF'}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span>Even Building</span>
                      <strong className={rules.evenBuildingRule ? 'text-emerald-400' : 'text-slate-500'}>
                        {rules.evenBuildingRule ? 'ON' : 'OFF'}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span>Turn Timer</span>
                      <strong className="text-amber-300">
                        {rules.turnTimerHours === 0 ? 'None' : `${rules.turnTimerHours}h`}
                      </strong>
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRulesPopover(false);
                      leaveToLobby();
                    }}
                    className="mt-3 w-full rounded-lg bg-slate-800 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Open Room Lobby
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile-Only Compact Horizontal Family & Position Radar Strip */}
      <div className="shrink-0 border-b border-slate-800/80 bg-[#10192b] px-2.5 py-2 lg:hidden">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setShowMobileStandings(true)}
            aria-label="Open Family Standings"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-[11px] font-bold text-slate-200"
          >
            <Users className="h-3.5 w-3.5 text-amber-400" />
            Standings
          </button>

          {rules.freeParkingJackpot && (
            <button
              type="button"
              onClick={() => setSelectedTileId(20)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-300"
            >
              <span>🅿️</span>
              <span className="font-mono-num">{formatCurrency(state.freeParkingPot)}</span>
            </button>
          )}

          {state.players.map((p) => {
            const isAct = p.id === state.turn.activePlayerId && !p.isBankrupt;
            const tile = BOARD_TILE_MAP[p.position];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setViewingPlayerId(p.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-left transition ${
                  p.isBankrupt
                    ? 'border-slate-800 bg-slate-900/50 opacity-45'
                    : isAct
                    ? 'border-emerald-400/75 bg-emerald-500/15 shadow-[0_0_12px_-3px_rgba(16,185,129,0.5)]'
                    : p.id === viewingPlayerId
                    ? 'border-sky-400/60 bg-slate-800/90'
                    : 'border-slate-800 bg-slate-900/70'
                }`}
              >
                <span className="text-sm leading-none">{p.token}</span>
                <div className="leading-tight">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-extrabold text-white">{p.name}</span>
                    <span className="font-mono-num text-[10px] font-bold text-emerald-300">
                      {formatCurrency(p.cash)}
                    </span>
                  </div>
                  <span className="block max-w-[92px] truncate text-[9px] text-slate-400">
                    {p.inJail ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-orange-300">
                        <Lock className="h-2.5 w-2.5" /> In Jail
                      </span>
                    ) : (
                      tile?.shortName
                    )}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area: Chat-First Shell (Slim Family Rail on Desktop + Center Group Chat Stage) */}
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 overflow-hidden">
        {/* Desktop Left Family Standings Rail */}
        <div className="hidden w-[305px] shrink-0 border-r border-slate-800/80 p-3 lg:block">
          <Leaderboard
            state={state}
            viewingPlayerId={viewingPlayerId}
            onSelectPlayer={(pid) => setViewingPlayerId(pid)}
            onQuickTradeWith={(pid) => {
              setCounterTrade(null);
              setTradeTargetId(pid);
              setShowTradeModal(true);
            }}
          />
        </div>

        {/* Center-Stage Interactive Family Group Chat */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ChatStream
            state={state}
            rules={rules}
            activityLog={activeRoom.activityLog}
            chatMessages={activeRoom.chatMessages}
            viewingPlayerId={viewingPlayerId}
            isRolling={isRolling}
            onAction={handleAction}
            onToggleReaction={toggleReaction}
            onSwitchToActive={(pid) => {
              setViewingPlayerId(pid);
              const target = state.players.find((p) => p.id === pid);
              if (target) showToast(`Switched control to ${target.name}`, 'info');
            }}
            onInspectTile={(tid) => setSelectedTileId(tid)}
            onOpenManage={() => setShowManageModal(true)}
            onOpenTrade={() => {
              setCounterTrade(null);
              setTradeTargetId(null);
              setShowTradeModal(true);
            }}
            onCounterTrade={(trade) => {
              setCounterTrade(trade);
              setTradeTargetId(null);
              setShowTradeModal(true);
            }}
            onNudge={handleNudgeNextPlayer}
          />

          {/* Sticky Bottom Turn Bar + Group Chat Composer */}
          <footer className="pb-safe shrink-0 border-t border-slate-800/90 bg-[#131d31]/95 px-3 pt-2 backdrop-blur-md sm:px-5">
            <div className="mx-auto max-w-xl space-y-2">
              {/* Row 1: Contextual Turn CTA + Quick Game Tools */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">{renderStickyTurnCta()}</div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    id="dock-trade-btn"
                    aria-label={`Trade Offer${
                      pendingIncomingTradesCount > 0 ? ` (${pendingIncomingTradesCount} unread)` : ''
                    }`}
                    title="Family Trades"
                    onClick={() => {
                      setCounterTrade(null);
                      setTradeTargetId(null);
                      setShowTradeModal(true);
                    }}
                    className="relative inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/85 px-2.5 py-2 text-xs font-bold text-slate-100 transition hover:border-teal-400/60"
                  >
                    <Handshake className="h-3.5 w-3.5 text-teal-400" />
                    <span className="hidden sm:inline">Trade</span>
                    {pendingIncomingTradesCount > 0 && (
                      <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-slate-950">
                        {pendingIncomingTradesCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    id="dock-houses-btn"
                    aria-label="My Deeds and Houses"
                    title="My Deeds & Houses"
                    onClick={() => setShowManageModal(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/85 px-2.5 py-2 text-xs font-bold text-slate-100 transition hover:border-emerald-400/60"
                  >
                    <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Deeds</span>
                  </button>

                  <button
                    type="button"
                    id="dock-nudge-btn"
                    aria-label="Nudge Next Player"
                    title="Nudge Next Player"
                    onClick={handleNudgeNextPlayer}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
                  >
                    <BellRing className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Nudge</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Family Group Chat Input */}
              <form onSubmit={handleSendChat} className="flex items-center gap-2">
                <input
                  type="text"
                  id="family-chat-input"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder={`Message family as ${viewingPlayer?.name ?? 'Player'}...`}
                  className="min-w-0 flex-1 rounded-full border border-slate-700/90 bg-slate-950/90 px-4 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim()}
                  aria-label="Send message"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-md transition hover:bg-emerald-400 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </footer>
        </main>
      </div>

      {/* One-Tap Full London Board Map Drawer */}
      <BoardMapModal
        isOpen={showBoardMap}
        roomName={activeRoom.name}
        state={state}
        rules={rules}
        viewingPlayerId={viewingPlayerId}
        selectedTileId={selectedTileId}
        isRolling={isRolling}
        onClose={() => setShowBoardMap(false)}
        onSelectTile={(tid) => setSelectedTileId(tid)}
        onAction={handleAction}
        onOpenManage={() => setShowManageModal(true)}
      />

      {/* Mobile Standings Drawer */}
      {showMobileStandings && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/80 p-3 backdrop-blur-xs lg:hidden"
          onClick={() => setShowMobileStandings(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Family Standings"
            className="animate-card-reveal flex h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#121c2e] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <span className="text-sm font-extrabold text-white">Family Standings</span>
              <button
                type="button"
                onClick={() => setShowMobileStandings(false)}
                aria-label="Close standings"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 p-2">
              <Leaderboard
                state={state}
                viewingPlayerId={viewingPlayerId}
                onSelectPlayer={(pid) => {
                  setViewingPlayerId(pid);
                  setShowMobileStandings(false);
                }}
                onQuickTradeWith={(pid) => {
                  setShowMobileStandings(false);
                  setCounterTrade(null);
                  setTradeTargetId(pid);
                  setShowTradeModal(true);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Title Deed / Property Inspector Modal */}
      <DeedModal
        tileId={selectedTileId}
        state={state}
        rules={rules}
        viewingPlayerId={viewingPlayerId}
        onClose={() => setSelectedTileId(null)}
        onAction={handleAction}
      />

      {/* Manage Deeds & Houses Modal */}
      <ManagePropertiesModal
        isOpen={showManageModal}
        state={state}
        rules={rules}
        viewingPlayerId={viewingPlayerId}
        onClose={() => setShowManageModal(false)}
        onAction={handleAction}
      />

      {/* Async Trade Modal */}
      {showTradeModal && (
        <TradeModal
          key={`${viewingPlayerId}-${tradeTargetId ?? counterTrade?.id ?? 'inbox'}`}
          isOpen={showTradeModal}
          state={state}
          viewingPlayerId={viewingPlayerId}
          initialTargetPlayerId={tradeTargetId}
          initialCounterTrade={counterTrade}
          onClose={() => {
            setShowTradeModal(false);
            setTradeTargetId(null);
            setCounterTrade(null);
          }}
          onAction={handleAction}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`animate-card-reveal fixed top-16 right-4 z-50 max-w-xs rounded-xl border px-4 py-2.5 text-xs font-bold shadow-2xl ${
            toast.tone === 'error'
              ? 'border-rose-500/60 bg-rose-950/95 text-rose-100'
              : toast.tone === 'success'
              ? 'border-emerald-500/60 bg-emerald-950/95 text-emerald-100'
              : toast.tone === 'warning'
              ? 'border-amber-500/60 bg-amber-950/95 text-amber-100'
              : 'border-slate-600 bg-slate-900/95 text-slate-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default App;
