import React, { useState } from 'react';
import { X, LogIn, UserPlus, LogOut, Cloud, HardDrive, Loader2 } from 'lucide-react';
import { api, setAuthToken } from '../api';
import { HexogramLogo } from './HexogramLogo';

export function AccountModal({ open, onClose, user, dbMode, onAuthChange }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [migrateGuest, setMigrateGuest] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res =
        mode === 'register'
          ? await api.authRegister({
              username,
              password,
              display_name: displayName,
              migrate_guest: migrateGuest,
            })
          : await api.authLogin({ username, password });
      setAuthToken(res.token);
      onAuthChange(res.user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setAuthToken('');
    onAuthChange(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md liquid-glass-strong rounded-3xl p-6 space-y-5 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-white/55 hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <HexogramLogo size={36} />
          <div>
            <h3 className="text-base font-bold font-display text-white">
              {user ? 'Hexogram Account' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </h3>
            <p className="text-[11px] text-white/50 flex items-center gap-1">
              {dbMode === 'postgres' ? (
                <>
                  <Cloud className="w-3 h-3 text-emerald-300" /> Cloud Postgres Sync Active
                </>
              ) : (
                <>
                  <HardDrive className="w-3 h-3 text-sky-300" /> Local SQLite Storage
                </>
              )}
            </p>
          </div>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-white/8 border border-white/15 flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-bold text-white shrink-0"
                style={{ background: user.avatar_color || '#ec4899' }}
              >
                {(user.display_name || user.username)[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{user.display_name}</p>
                <p className="text-xs text-white/55 truncate">@{user.username}</p>
              </div>
            </div>
            <p className="text-xs text-white/55">
              Your playlists, favorites, saved search filters, and Recap listening history are linked to this account.
            </p>
            <button
              onClick={handleLogout}
              className="w-full py-2.5 rounded-2xl text-xs font-semibold text-rose-200 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" />
              Sign Out (Switch to Guest)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex gap-1.5 p-1 rounded-full bg-white/8 border border-white/12">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 py-1.5 rounded-full text-xs font-medium transition ${
                  mode === 'login' ? 'liquid-pill-active text-white' : 'text-white/65'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 py-1.5 rounded-full text-xs font-medium transition ${
                  mode === 'register' ? 'liquid-pill-active text-white' : 'text-white/65'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/30 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="space-y-2.5">
              <input
                type="text"
                required
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username (e.g. kiddmit)"
                className="w-full px-4 py-2.5 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
              />
              {mode === 'register' && (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Display Name (optional)"
                  className="w-full px-4 py-2.5 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
                />
              )}
              <input
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full px-4 py-2.5 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
              />
            </div>

            {mode === 'register' && (
              <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={migrateGuest}
                  onChange={(e) => setMigrateGuest(e.target.checked)}
                  className="accent-pink-400"
                />
                Import my current Guest playlists & history
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-2xl text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'login' ? (
                <LogIn className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {mode === 'login' ? 'Sign In' : 'Create Hexogram Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
