import React, { useState } from 'react';
import { ArrowRight, Crown, KeyRound, Lock, Phone, Sparkles, UserPlus } from 'lucide-react';
import { PLAYER_COLORS, PLAYER_TOKENS } from '../games/monopoly/boardData';
import type { PublicProfileSummary } from '../types/core';

interface AuthScreenProps {
  profilesSummary: PublicProfileSummary[];
  invitedRoomCode: string | null;
  onLogin: (input: { profileId?: string; name?: string; pin: string }) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  onRegister: (input: {
    name: string;
    pin: string;
    token: string;
    color: string;
    whatsappNumber?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onExploreDemo: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  profilesSummary,
  invitedRoomCode,
  onLogin,
  onRegister,
  onExploreDemo,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(
    profilesSummary.length > 0 ? 'login' : 'register'
  );
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    profilesSummary[0]?.id ?? ''
  );
  const [loginName, setLoginName] = useState('');
  const [pin, setPin] = useState('');
  const [regName, setRegName] = useState('');
  const [regToken, setRegToken] = useState<string>(PLAYER_TOKENS[0].emoji);
  const [regColor, setRegColor] = useState<string>(PLAYER_COLORS[0]);
  const [regWhatsapp, setRegWhatsapp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedProfile = profilesSummary.find((p) => p.id === selectedProfileId);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit family PIN.');
      return;
    }
    setSubmitting(true);
    const res = await onLogin({
      profileId: selectedProfile?.id,
      name: selectedProfile ? undefined : loginName,
      pin,
    });
    setSubmitting(false);
    if (!res.ok) setError(res.error ?? 'Incorrect PIN.');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regName.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Pick a 4-digit PIN so nobody else can play your turns.');
      return;
    }
    setSubmitting(true);
    const res = await onRegister({
      name: regName.trim(),
      pin,
      token: regToken,
      color: regColor,
      whatsappNumber: regWhatsapp.trim() || undefined,
    });
    setSubmitting(false);
    if (!res.ok) setError(res.error ?? 'Could not create profile.');
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,_rgba(30,41,59,0.85)_0%,_rgba(15,23,42,1)_75%)] px-4 py-8 text-slate-100">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-400/40 bg-gradient-to-br from-red-600 to-rose-700 shadow-[0_12px_32px_-8px_rgba(220,38,38,0.65)]">
            <Crown className="h-7 w-7 text-amber-200" />
          </div>
          <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-white">
            Family Tycoon
          </h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            Sign in to your private family profile — your turns stay locked to you
          </p>
        </div>

        {/* Invite Banner if arriving via ?room=CODE */}
        {invitedRoomCode && invitedRoomCode !== 'LNDN' && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100">
            <Sparkles className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
            <span>
              You&apos;re invited to room{' '}
              <strong className="font-mono-num tracking-widest text-amber-300">
                {invitedRoomCode}
              </strong>
              ! Sign in or create your profile to jump straight in.
            </span>
          </div>
        )}

        {/* Main Auth Card */}
        <div className="slate-panel overflow-hidden rounded-2xl border border-slate-700/80 shadow-2xl">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-900/60">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setPin('');
              }}
              className={`flex items-center justify-center gap-1.5 py-3 text-xs font-extrabold transition ${
                mode === 'login'
                  ? 'border-b-2 border-emerald-400 bg-slate-800/60 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Family Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setPin('');
              }}
              className={`flex items-center justify-center gap-1.5 py-3 text-xs font-extrabold transition ${
                mode === 'register'
                  ? 'border-b-2 border-emerald-400 bg-slate-800/60 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              New Profile
            </button>
          </div>

          <div className="p-5">
            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {profilesSummary.length > 0 ? (
                  <div>
                    <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      Who are you?
                    </label>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {profilesSummary.map((p) => {
                        const active = p.id === selectedProfileId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedProfileId(p.id);
                              setError(null);
                            }}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                              active
                                ? 'border-emerald-400 bg-emerald-500/15 text-white shadow-sm'
                                : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span
                              style={{ borderColor: p.color }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 bg-slate-950 text-base"
                            >
                              {p.token}
                            </span>
                            <span className="truncate text-xs font-extrabold">{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={loginName}
                      onChange={(e) => setLoginName(e.target.value)}
                      placeholder="e.g. Sarah"
                      required
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-semibold text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <Lock className="h-3 w-3" /> 4-Digit Personal PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    required
                    className="font-mono-num mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center text-xl font-extrabold tracking-[0.5em] text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  {submitting ? 'Unlocking...' : `Sign In${selectedProfile ? ` as ${selectedProfile.name}` : ''}`}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    Display Name
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Mayowa, Mum, Dad, Sarah"
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-semibold text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    Pick Your Board Token
                  </label>
                  <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                    {PLAYER_TOKENS.map((t) => (
                      <button
                        key={t.emoji}
                        type="button"
                        onClick={() => setRegToken(t.emoji)}
                        className={`flex flex-col items-center rounded-xl border py-2 text-lg transition ${
                          regToken === t.emoji
                            ? 'border-emerald-400 bg-emerald-500/20 shadow-sm'
                            : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                        }`}
                      >
                        <span>{t.emoji}</span>
                        <span className="mt-0.5 text-[9px] font-semibold text-slate-400">
                          {t.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    Player Colour
                  </label>
                  <div className="flex items-center gap-2">
                    {PLAYER_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setRegColor(hex)}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select color ${hex}`}
                        className={`h-6 w-6 rounded-full transition ${
                          regColor === hex ? 'scale-110 ring-2 ring-white' : 'opacity-55 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <Lock className="h-3 w-3" /> 4-Digit PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="1234"
                      required
                      className="font-mono-num mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-center text-base font-extrabold tracking-[0.35em] text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <Phone className="h-3 w-3" /> WhatsApp (Optional)
                    </label>
                    <input
                      type="tel"
                      value={regWhatsapp}
                      onChange={(e) => setRegWhatsapp(e.target.value)}
                      placeholder="07700 900123"
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs font-semibold text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  {submitting ? 'Creating Profile...' : 'Create My Family Profile'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Demo Sandbox Escape Hatch */}
        <div className="text-center">
          <button
            type="button"
            onClick={onExploreDemo}
            className="text-xs font-semibold text-slate-400 underline decoration-slate-600 underline-offset-4 transition hover:text-emerald-300"
          >
            Just want to explore? Open Demo Sandbox (LNDN)
          </button>
        </div>
      </div>
    </div>
  );
};
