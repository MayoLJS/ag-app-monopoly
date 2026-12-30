import React, { useState } from 'react';
import { Bell, BellOff, Check, LogOut, Phone, X } from 'lucide-react';
import { PLAYER_COLORS, PLAYER_TOKENS } from '../games/monopoly/boardData';
import type { UserProfile } from '../types/core';
import { isWebPushSupported } from '../utils/whatsapp';

interface ProfileModalProps {
  isOpen: boolean;
  profile: UserProfile;
  canEnablePush: boolean;
  onClose: () => void;
  onUpdate: (input: { token: string; color: string; whatsappNumber: string }) => Promise<void>;
  onEnablePush: () => Promise<void>;
  onDisablePush: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  profile,
  canEnablePush,
  onClose,
  onUpdate,
  onEnablePush,
  onDisablePush,
  onLogout,
}) => {
  const [token, setToken] = useState(profile.token);
  const [color, setColor] = useState(profile.color);
  const [whatsapp, setWhatsapp] = useState(profile.whatsappNumber ?? '');
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  if (!isOpen) return null;

  const pushSupported = isWebPushSupported() && canEnablePush;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onUpdate({ token, color, whatsappNumber: whatsapp });
    setSaving(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="My Family Profile"
        className="animate-card-reveal w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#141e30] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              style={{ borderColor: color }}
              className="flex h-10 w-10 items-center justify-center rounded-full border-2 bg-slate-950 text-lg"
            >
              {token}
            </span>
            <div>
              <h2 className="text-base font-extrabold text-white">{profile.name}</h2>
              <p className="text-xs text-slate-400">Your private family profile</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Free PWA Push Alerts Section */}
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-emerald-400" />
                <div>
                  <p className="text-xs font-extrabold text-white">Lock-Screen Turn Alerts</p>
                  <p className="text-[11px] text-slate-400">
                    Free automatic ping when it&apos;s your roll or a trade arrives
                  </p>
                </div>
              </div>
              {profile.hasPush ? (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={async () => {
                    setPushBusy(true);
                    await onDisablePush();
                    setPushBusy(false);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                >
                  <BellOff className="h-3.5 w-3.5" /> Mute
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pushBusy || !pushSupported}
                  onClick={async () => {
                    setPushBusy(true);
                    await onEnablePush();
                    setPushBusy(false);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
                >
                  <Bell className="h-3.5 w-3.5" /> {pushBusy ? '...' : 'Enable'}
                </button>
              )}
            </div>
            {!isWebPushSupported() && (
              <p className="mt-2 text-[10px] text-amber-300/90">
                On iPhone, tap <strong>Share → Add to Home Screen</strong> first, then open the app from your Home Screen to enable free lock-screen alerts.
              </p>
            )}
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Favourite Token
              </label>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {PLAYER_TOKENS.map((t) => (
                  <button
                    key={t.emoji}
                    type="button"
                    onClick={() => setToken(t.emoji)}
                    className={`rounded-xl border py-2 text-lg transition ${
                      token === t.emoji
                        ? 'border-emerald-400 bg-emerald-500/20'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                    }`}
                  >
                    {t.emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Player Colour
              </span>
              <div className="flex items-center gap-2">
                {PLAYER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full transition ${
                      color === hex ? 'scale-110 ring-2 ring-white' : 'opacity-55 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                <Phone className="h-3 w-3" /> WhatsApp Number (Optional)
              </label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="07700 900123 (for direct WhatsApp nudges)"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
