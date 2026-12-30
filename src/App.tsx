import { useMemo, useState } from 'react';
import {
  Bell,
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
  MessageCircle,
  Send,
  Settings2,
  Share2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BoardMapModal } from './components/BoardMapModal';
import { ChatStream } from './components/ChatStream';
import { DeedModal } from './components/DeedModal';
import { Leaderboard } from './components/Leaderboard';
import { LobbyScreen } from './components/LobbyScreen';
import { ManagePropertiesModal } from './components/ManagePropertiesModal';
import { ProfileModal } from './components/ProfileModal';
import { TradeModal } from './components/TradeModal';
import { WaitingRoomScreen } from './components/WaitingRoomScreen';
import { BOARD_TILE_MAP } from './games/monopoly/boardData';
import type { MonopolyAction, TradeOffer } from './games/monopoly/types';
import { useGameStore } from './store/gameStore';
import { formatCurrency } from './utils/formatters';
import {
  buildRoomUrl,
  buildWhatsAppTurnNudgeUrl,
  isWebPushSupported,
} from './utils/whatsapp';

export function App() {
  const {
    authReady,
    currentUser,
    profilesSummary,
    vapidPublicKey,
    invitedRoomCode,
    demoGuestMode,
    rooms,
    activeRoom,
    viewingPlayerId,
    setViewingPlayerId,
    syncStatus,
    toast,
    showToast,
    login,
    register,
    updateProfile,
    logout,
    enablePushAlerts,
    disablePushAlerts,
    openDemoSandbox,
    createLobbyRoom,
    joinActiveRoom,
    leaveActiveRoom,
    startActiveRoom,
    dispatchGameAction,
    sendChatMessage,
    nudgeActivePlayer,
    toggleReaction,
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
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [dismissedPushBanner, setDismissedPushBanner] = useState(false);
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

  const toastNode = toast ? (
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
  ) : null;

  // Loading splash while verifying saved session
  if (!authReady) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#0f172a] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-red-600 to-rose-700 shadow-lg">
            <Crown className="h-6 w-6 animate-pulse text-amber-200" />
          </div>
          <p className="text-xs font-semibold text-slate-400">Loading Family Tycoon...</p>
        </div>
      </div>
    );
  }

  // 1. Family Profile Sign-In / Setup Gate (unless exploring Demo Sandbox)
  if (!currentUser && !demoGuestMode) {
    return (
      <>
        <AuthScreen
          profilesSummary={profilesSummary}
          invitedRoomCode={invitedRoomCode}
          onLogin={login}
          onRegister={register}
          onExploreDemo={openDemoSandbox}
        />
        {toastNode}
      </>
    );
  }

  // 2. Room Lobby Screen (when signed in and no room is currently open)
  if (!activeRoom) {
    if (!currentUser) {
      return (
        <>
          <AuthScreen
            profilesSummary={profilesSummary}
            invitedRoomCode={invitedRoomCode}
            onLogin={login}
            onRegister={register}
            onExploreDemo={openDemoSandbox}
          />
          {toastNode}
        </>
      );
    }

    return (
      <>
        <LobbyScreen
          currentUser={currentUser}
          rooms={rooms}
          onOpenProfile={() => setShowProfileModal(true)}
          onOpenRoom={openRoom}
          onJoinCode={joinRoomByCode}
          onCreateLobbyRoom={createLobbyRoom}
          onResetDemo={resetDemoRoom}
          onImportJson={importRoomFromJson}
        />
        <ProfileModal
          key={currentUser.updatedAt}
          isOpen={showProfileModal}
          profile={currentUser}
          canEnablePush={Boolean(vapidPublicKey)}
          onClose={() => setShowProfileModal(false)}
          onUpdate={updateProfile}
          onEnablePush={enablePushAlerts}
          onDisablePush={disablePushAlerts}
          onLogout={logout}
        />
        {toastNode}
      </>
    );
  }

  // 3. Waiting Room Lobby (before host starts the game!)
  if (activeRoom.status === 'waiting' && currentUser) {
    return (
      <>
        <WaitingRoomScreen
          room={activeRoom}
          currentUser={currentUser}
          onJoin={joinActiveRoom}
          onLeave={leaveActiveRoom}
          onStartGame={startActiveRoom}
          onBackToLobby={leaveToLobby}
          onCopySuccess={(msg) => showToast(msg, 'success')}
        />
        {toastNode}
      </>
    );
  }

  // 4. Active Chat-First Monopoly Room
  const { state, rules } = activeRoom;
  const isDemo = Boolean(activeRoom.isDemo);
  const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
  const viewingPlayer = state.players.find((p) => p.id === viewingPlayerId);
  const isMyTurn = Boolean(
    viewingPlayer && viewingPlayerId === state.turn.activePlayerId && !viewingPlayer.isBankrupt
  );

  const whatsappNudgeUrl = activePlayer
    ? buildWhatsAppTurnNudgeUrl({
        targetName: activePlayer.name,
        roomName: activeRoom.name,
        roomCode: activeRoom.code,
        dayNumber: state.turn.dayNumber,
        turnNumber: state.turn.turnNumber,
        whatsappNumber: activeRoom.playerWhatsapp?.[activePlayer.id],
      })
    : null;

  const handleAction = (action: MonopolyAction) => {
    if (action.type === 'ROLL_DICE') {
      setIsRolling(true);
      window.setTimeout(() => setIsRolling(false), 520);
    }
    return dispatchGameAction(action);
  };

  const handleCopyInviteLink = async () => {
    const inviteUrl = buildRoomUrl(activeRoom.code);
    const shareText = `Join "${activeRoom.name}" on Family Tycoon! Room code: ${activeRoom.code} — ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(`Copied invite link for room ${activeRoom.code}!`, 'success');
    } catch {
      showToast(`Share room code ${activeRoom.code} with your family!`, 'info');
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

  // Contextual CTA for Sticky Turn Bar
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
          Auction Open ↑
        </span>
      );
    }

    if (!isMyTurn && activePlayer) {
      if (isDemo) {
        return (
          <button
            type="button"
            id="primary-switch-player-btn"
            onClick={() => {
              setViewingPlayerId(activePlayer.id);
              showToast(`Switched demo view to ${activePlayer.name}`, 'info');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/25"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Play as {activePlayer.name}</span>
          </button>
        );
      }

      return whatsappNudgeUrl ? (
        <a
          href={whatsappNudgeUrl}
          target="_blank"
          rel="noopener noreferrer"
          id="primary-whatsapp-nudge-btn"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-110"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>WhatsApp {activePlayer.name}</span>
        </a>
      ) : (
        <span className="inline-flex items-center rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200">
          Waiting on {activePlayer.name}
        </span>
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

  const showPushPromptBanner =
    !isDemo &&
    currentUser &&
    !currentUser.hasPush &&
    !dismissedPushBanner &&
    Boolean(vapidPublicKey) &&
    isWebPushSupported();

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
                {isDemo ? (
                  <span className="hidden rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 sm:inline-flex">
                    Demo
                  </span>
                ) : (
                  syncStatus === 'synced' && (
                    <span
                      title="Synced live across devices"
                      className="hidden items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 sm:inline-flex"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Live
                    </span>
                  )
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

          {/* Right: Turn Badge + Board Map + Locked Profile Pill (or Demo Switcher) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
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

            {/* Real Rooms: Locked Signed-In Profile Pill | Demo Room: Pass-and-Play Switcher */}
            {isDemo ? (
              <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 px-2 py-1.5">
                <select
                  id="player-switcher-select"
                  aria-label="Switch demo player view"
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
            ) : (
              currentUser && (
                <button
                  type="button"
                  id="header-profile-btn"
                  onClick={() => setShowProfileModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs font-bold text-white transition hover:border-emerald-400/60"
                >
                  <span>{currentUser.token}</span>
                  <span className="max-w-[74px] truncate">{currentUser.name}</span>
                  {currentUser.hasPush && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Push alerts active" />
                  )}
                </button>
              )
            )}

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

      {/* Optional Free Lock-Screen Turn Push Banner */}
      {showPushPromptBanner && (
        <div className="shrink-0 border-b border-emerald-500/25 bg-emerald-950/60 px-3 py-1.5">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200">
              <Bell className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              Get a free push alert when it&apos;s your turn to roll!
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void enablePushAlerts()}
                className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Enable Alerts
              </button>
              <button
                type="button"
                onClick={() => setDismissedPushBanner(true)}
                aria-label="Dismiss alert prompt"
                className="rounded p-1 text-emerald-300/70 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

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
                onClick={() => {
                  if (isDemo) setViewingPlayerId(p.id);
                  else setShowMobileStandings(true);
                }}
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

      {/* Main Content Area */}
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 overflow-hidden">
        {/* Desktop Left Family Standings Rail */}
        <div className="hidden w-[305px] shrink-0 border-r border-slate-800/80 p-3 lg:block">
          <Leaderboard
            state={state}
            viewingPlayerId={viewingPlayerId}
            onSelectPlayer={(pid) => {
              if (isDemo) setViewingPlayerId(pid);
            }}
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
            isDemo={isDemo}
            whatsappNudgeUrl={whatsappNudgeUrl}
            isRolling={isRolling}
            onAction={handleAction}
            onToggleReaction={toggleReaction}
            onSwitchToActive={(pid) => {
              if (!isDemo) return;
              setViewingPlayerId(pid);
              const target = state.players.find((p) => p.id === pid);
              if (target) showToast(`Switched demo view to ${target.name}`, 'info');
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
            onNudge={() => void nudgeActivePlayer()}
          />

          {/* Sticky Bottom Turn Bar + Group Chat Composer */}
          <footer className="pb-safe shrink-0 border-t border-slate-800/90 bg-[#131d31]/95 px-3 pt-2 backdrop-blur-md sm:px-5">
            <div className="mx-auto max-w-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">{renderStickyTurnCta()}</div>

                <div className="flex items-center gap-1.5">
                  {viewingPlayer && (
                    <>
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
                    </>
                  )}

                  <button
                    type="button"
                    id="dock-nudge-btn"
                    aria-label="Push Nudge Active Player"
                    title="Send Push & Chat Nudge"
                    onClick={() => void nudgeActivePlayer()}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
                  >
                    <BellRing className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Ping</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleSendChat} className="flex items-center gap-2">
                <input
                  type="text"
                  id="family-chat-input"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder={`Message family as ${
                    currentUser?.name ?? viewingPlayer?.name ?? 'Player'
                  }...`}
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

      {/* Modals */}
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
                  if (isDemo) setViewingPlayerId(pid);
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

      <DeedModal
        tileId={selectedTileId}
        state={state}
        rules={rules}
        viewingPlayerId={viewingPlayerId}
        onClose={() => setSelectedTileId(null)}
        onAction={handleAction}
      />

      <ManagePropertiesModal
        isOpen={showManageModal}
        state={state}
        rules={rules}
        viewingPlayerId={viewingPlayerId}
        onClose={() => setShowManageModal(false)}
        onAction={handleAction}
      />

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

      {currentUser && (
        <ProfileModal
          key={currentUser.updatedAt}
          isOpen={showProfileModal}
          profile={currentUser}
          canEnablePush={Boolean(vapidPublicKey)}
          onClose={() => setShowProfileModal(false)}
          onUpdate={updateProfile}
          onEnablePush={enablePushAlerts}
          onDisablePush={disablePushAlerts}
          onLogout={logout}
        />
      )}

      {toastNode}
    </div>
  );
}

export default App;
