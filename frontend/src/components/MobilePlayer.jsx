import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  ChevronDown,
  Search,
  ListMusic,
  Sparkles,
  Library,
  ListOrdered,
  Mic2,
  Sliders,
  HardDriveDownload,
  Download,
  Loader2,
  RotateCcw,
  Video,
} from 'lucide-react';
import { FX_PRESETS } from '../utils/audioFx';

function fmtTime(sec) {
  if (!sec || !isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const VIZ_MODES = [
  { id: 'aurora', label: 'Aurora' },
  { id: 'ring', label: 'Hex Ring' },
  { id: 'bars', label: 'Bars' },
  { id: 'particles', label: 'Stars' },
];

export function MobilePlayer({
  view,
  onSetView,
  track,
  isPlaying,
  currentTime,
  duration,
  loadState,
  shuffle,
  repeatMode,
  fx,
  onUpdateFx,
  onApplyFxPreset,
  onResetFx,
  fxExportProgress,
  vizMode,
  onSetVizMode,
  isFavorite,
  queueCount,
  showQueue,
  showVideo,
  onToggleQueue,
  onToggleLyrics,
  onToggleVideo,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onDownloadOffline,
  onExportFile,
  onExportFx,
}) {
  const [expanded, setExpanded] = useState(false);
  const [showFxPanel, setShowFxPanel] = useState(false);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <>
      {/* Full-Screen iOS Liquid Glass Now Playing Sheet */}
      {expanded && track && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-2xl flex flex-col overflow-y-auto px-5 pt-safe pb-safe">
          {/* Top Handle Bar */}
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setExpanded(false)}
              className="p-2 rounded-full liquid-pill text-white/80"
              aria-label="Collapse player"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-white/60">
              Now Playing
            </span>
            <button
              onClick={() => setShowFxPanel((v) => !v)}
              className={`p-2 rounded-full liquid-pill ${
                showFxPanel ? 'liquid-pill-active text-white' : 'text-white/80'
              }`}
              aria-label="Equalizer & FX"
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>

          {/* Loading Progress Pill */}
          {(loadState.loading || loadState.percent < 100) && (
            <div className="mx-auto mb-3 liquid-pill rounded-full px-3 py-1 flex items-center gap-2 text-[11px]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-300" />
              <span>{loadState.label || 'Loading'}</span>
              <span className="font-semibold tabular-nums">{Math.round(loadState.percent)}%</span>
            </div>
          )}

          {!showFxPanel ? (
            <>
              {/* Big Album Art */}
              <div className="my-auto flex flex-col items-center">
                <div className="w-64 h-64 sm:w-72 sm:h-72 rounded-[32px] overflow-hidden border border-white/25 shadow-[0_24px_80px_rgba(0,0,0,0.65)] mb-6">
                  {track.thumbnail ? (
                    <img
                      src={track.thumbnail}
                      alt={track.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-white/10 text-3xl">
                      ✦
                    </div>
                  )}
                </div>

                {/* Title, Artist & Favorite */}
                <div className="w-full max-w-sm flex items-center justify-between gap-3 mb-5">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold font-display text-white truncate">
                      {track.title}
                    </h2>
                    <p className="text-xs text-white/60 truncate">{track.artist}</p>
                  </div>
                  <button
                    onClick={() => onToggleFavorite(track)}
                    className={`p-2.5 rounded-full liquid-pill shrink-0 ${
                      isFavorite ? 'text-pink-400' : 'text-white/65'
                    }`}
                  >
                    <Heart className={`w-5 h-5 ${isFavorite ? 'fill-pink-400' : ''}`} />
                  </button>
                </div>

                {/* Seek Slider */}
                <div className="w-full max-w-sm space-y-1.5 mb-6">
                  <div className="relative h-5 flex items-center">
                    <div className="absolute inset-x-0 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${progressPct}%`,
                          background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                        }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => onSeek(parseFloat(e.target.value))}
                      className="relative z-10 w-full liquid-slider"
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-white/55 tabular-nums">
                    <span>{fmtTime(currentTime)}</span>
                    <span>{fmtTime(duration)}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="w-full max-w-sm flex items-center justify-between mb-6">
                  <button
                    onClick={onToggleShuffle}
                    className={`p-2.5 rounded-full ${shuffle ? 'text-pink-300' : 'text-white/55'}`}
                  >
                    <Shuffle className="w-5 h-5" />
                  </button>
                  <button onClick={onPrev} className="p-3 rounded-full text-white">
                    <SkipBack className="w-6 h-6 fill-current" />
                  </button>
                  <button
                    onClick={onTogglePlay}
                    className="w-16 h-16 rounded-full liquid-pill liquid-pill-active flex items-center justify-center text-white"
                  >
                    {loadState.loading ? (
                      <Loader2 className="w-7 h-7 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-7 h-7 fill-white" />
                    ) : (
                      <Play className="w-7 h-7 fill-white ml-1" />
                    )}
                  </button>
                  <button onClick={onNext} className="p-3 rounded-full text-white">
                    <SkipForward className="w-6 h-6 fill-current" />
                  </button>
                  <button
                    onClick={onCycleRepeat}
                    className={`p-2.5 rounded-full ${
                      repeatMode !== 'off' ? 'text-pink-300' : 'text-white/55'
                    }`}
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="w-5 h-5" />
                    ) : (
                      <Repeat className="w-5 h-5" />
                    )}
                  </button>
                </div>

                {/* Quick Utility Row */}
                <div className="w-full max-w-sm grid grid-cols-5 gap-1.5">
                  <button
                    onClick={() => {
                      setExpanded(false);
                      onToggleVideo();
                    }}
                    className={`py-2.5 rounded-2xl liquid-pill flex flex-col items-center gap-1 text-[10px] ${
                      showVideo ? 'liquid-pill-active text-white' : 'text-white/85'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    Video
                  </button>
                  <button
                    onClick={() => {
                      setExpanded(false);
                      onToggleLyrics();
                    }}
                    className="py-2.5 rounded-2xl liquid-pill flex flex-col items-center gap-1 text-[10px] text-white/85"
                  >
                    <Mic2 className="w-4 h-4" />
                    Lyrics
                  </button>
                  <button
                    onClick={() => setShowFxPanel(true)}
                    className="py-2.5 rounded-2xl liquid-pill flex flex-col items-center gap-1 text-[10px] text-white/85"
                  >
                    <Sliders className="w-4 h-4" />
                    EQ & FX
                  </button>
                  <button
                    onClick={() => onDownloadOffline(track)}
                    className="py-2.5 rounded-2xl liquid-pill flex flex-col items-center gap-1 text-[10px] text-white/85"
                  >
                    <HardDriveDownload className="w-4 h-4 text-emerald-300" />
                    Offline
                  </button>
                  <button
                    onClick={() => onExportFile(track)}
                    className="py-2.5 rounded-2xl liquid-pill flex flex-col items-center gap-1 text-[10px] text-white/85"
                  >
                    <Download className="w-4 h-4 text-sky-300" />
                    MP4
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Mobile FX & Equalizer Sheet */
            <div className="w-full max-w-md mx-auto space-y-4 pb-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-display text-white">Equalizer & Audio FX</h3>
                <button
                  onClick={onResetFx}
                  className="text-xs text-white/60 hover:text-white flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {FX_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onApplyFxPreset(p)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-medium ${
                      fx.preset === p.id
                        ? 'liquid-pill-active text-white'
                        : 'bg-white/10 text-white/75'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="liquid-glass rounded-3xl p-4 space-y-3">
                {[
                  { key: 'bass', label: 'Bass Boost', min: -12, max: 15, step: 1, fmt: (v) => `${v > 0 ? '+' : ''}${v} dB` },
                  { key: 'mid', label: 'Mid', min: -12, max: 12, step: 1, fmt: (v) => `${v > 0 ? '+' : ''}${v} dB` },
                  { key: 'treble', label: 'Treble', min: -12, max: 12, step: 1, fmt: (v) => `${v > 0 ? '+' : ''}${v} dB` },
                  { key: 'echo', label: 'Echo', min: 0, max: 0.75, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
                  { key: 'reverb', label: 'Reverb', min: 0, max: 0.85, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
                  { key: 'speed', label: 'Speed', min: 0.65, max: 1.5, step: 0.05, fmt: (v) => `${v.toFixed(2)}x` },
                ].map((ctrl) => (
                  <div key={ctrl.key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/70">{ctrl.label}</span>
                      <span className="font-semibold text-white tabular-nums">
                        {ctrl.fmt(fx[ctrl.key])}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={fx[ctrl.key]}
                      onChange={(e) => onUpdateFx({ [ctrl.key]: parseFloat(e.target.value) })}
                      className="w-full liquid-slider"
                    />
                  </div>
                ))}

                <button
                  onClick={() => onExportFx(track)}
                  disabled={fxExportProgress?.active}
                  className="w-full mt-2 py-2.5 rounded-2xl text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center justify-center gap-2"
                >
                  {fxExportProgress?.active ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {fxExportProgress.label} ({fxExportProgress.percent}%)
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Export Song with FX (.mp4)
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-white/60">Background Visualizer</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {VIZ_MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => onSetVizMode(m.id)}
                      className={`py-2 rounded-xl text-[11px] font-medium ${
                        vizMode === m.id
                          ? 'liquid-pill-active text-white'
                          : 'bg-white/10 text-white/75'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Compact Mini-Player + Bottom Tab Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 px-3 pb-safe pt-1 space-y-2 pointer-events-none">
        {track && (
          <div
            onClick={() => setExpanded(true)}
            className="pointer-events-auto liquid-glass-strong rounded-2xl px-3 py-2 flex items-center gap-3 relative overflow-hidden cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-white/10 shrink-0">
              {track.thumbnail && (
                <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{track.title}</p>
              <p className="text-[11px] text-white/55 truncate">
                {loadState.loading
                  ? `${loadState.label || 'Loading'} ${Math.round(loadState.percent)}%`
                  : track.artist}
              </p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay();
              }}
              className="p-2 rounded-full liquid-pill liquid-pill-active text-white shrink-0"
            >
              {loadState.loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-white" />
              ) : (
                <Play className="w-4 h-4 fill-white ml-0.5" />
              )}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onNext();
              }}
              className="p-2 rounded-full text-white/80 shrink-0"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            {/* Thin progress bar at bottom of mini-player */}
            <div className="absolute bottom-0 inset-x-0 h-0.5 bg-white/10">
              <div
                className="h-full"
                style={{
                  width: `${progressPct}%`,
                  background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                }}
              />
            </div>
          </div>
        )}

        {/* iOS Liquid Glass Bottom Tab Bar */}
        <nav className="pointer-events-auto liquid-glass-strong rounded-full px-2 py-1.5 grid grid-cols-5 gap-1">
          {[
            { id: 'search', label: 'Search', icon: Search },
            { id: 'playlists', label: 'Playlists', icon: ListMusic },
            { id: 'recap', label: 'Recap', icon: Sparkles },
            { id: 'offline', label: 'Library', icon: Library },
          ].map((tab) => {
            const Icon = tab.icon;
            const active =
              !showQueue &&
              (view === tab.id ||
                (tab.id === 'offline' && (view === 'favorites' || view === 'history')));
            return (
              <button
                key={tab.id}
                onClick={() => {
                  if (showQueue) onToggleQueue();
                  onSetView(tab.id);
                }}
                className={`py-1.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
                  active ? 'liquid-pill-active text-white' : 'text-white/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          <button
            onClick={onToggleQueue}
            className={`relative py-1.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
              showQueue ? 'liquid-pill-active text-white' : 'text-white/60'
            }`}
          >
            <ListOrdered className="w-4 h-4" />
            <span>Queue</span>
            {queueCount > 0 && (
              <span className="absolute top-0.5 right-3 px-1 min-w-[14px] h-3.5 rounded-full bg-pink-500 text-[9px] text-white flex items-center justify-center">
                {queueCount}
              </span>
            )}
          </button>
        </nav>
      </div>
    </>
  );
}
