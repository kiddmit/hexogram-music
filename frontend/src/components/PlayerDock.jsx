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
  ListMusic,
  Mic2,
  Volume2,
  VolumeX,
  Sliders,
  Maximize2,
  Minimize2,
  Sparkles,
  Download,
  HardDriveDownload,
  Timer,
  CheckCircle2,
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

export function PlayerDock({
  track,
  isPlaying,
  currentTime,
  duration,
  loadState, // { loading, percent, label, source }
  volume,
  muted,
  shuffle,
  repeatMode, // 'off' | 'all' | 'one'
  fx,
  onUpdateFx,
  onApplyFxPreset,
  onResetFx,
  fxExportProgress, // { active, percent, label }
  abLoop, // { a, b }
  sleepTimerLabel,
  vizMode,
  zenMode,
  showQueue,
  showLyrics,
  showVideo,
  queueCount,
  isFavorite,
  isOffline,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onSetLoopA,
  onSetLoopB,
  onClearLoop,
  onSetSleepTimer,
  onSetVizMode,
  onToggleZen,
  onToggleQueue,
  onToggleLyrics,
  onToggleVideo,
  onToggleFavorite,
  onDownloadOffline,
  onExportFile,
  onExportFx,
}) {
  const [showFx, setShowFx] = useState(false);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const hasActiveFx =
    fx.speed !== 1 ||
    fx.bass !== 0 ||
    fx.mid !== 0 ||
    fx.treble !== 0 ||
    fx.echo > 0 ||
    fx.reverb > 0;

  return (
    <div className="fixed bottom-3 inset-x-3 sm:inset-x-5 z-40 pointer-events-none flex justify-center">
      <div className="pointer-events-auto w-full max-w-6xl liquid-glass-strong rounded-[28px] px-4 py-3 relative">
        {/* Visible Top-Edge Track Loading Progress Bar & % */}
        {track && (loadState.loading || loadState.percent < 100) && (
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 liquid-pill rounded-full px-3.5 py-1 flex items-center gap-2.5 text-[11px] font-medium text-white shadow-xl">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-300 shrink-0" />
            <span>{loadState.label || 'Loading audio'}</span>
            <div className="w-24 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${Math.max(4, loadState.percent)}%`,
                  background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                }}
              />
            </div>
            <span className="tabular-nums font-semibold text-white/95 w-8 text-right">
              {Math.round(loadState.percent)}%
            </span>
          </div>
        )}

        {/* Audio Equalizer & FX Studio Popover */}
        {showFx && (
          <div className="absolute bottom-[calc(100%+12px)] right-2 sm:right-4 w-[330px] max-w-[calc(100vw-2rem)] max-h-[72vh] overflow-y-auto liquid-glass-strong rounded-3xl p-4 space-y-4 z-50 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white font-display">
                Equalizer, Audio FX & Visualizer
              </span>
              <div className="flex items-center gap-2">
                {hasActiveFx && (
                  <button
                    onClick={onResetFx}
                    className="text-[11px] text-white/60 hover:text-white flex items-center gap-1"
                    title="Reset all EQ & FX"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
                <button
                  onClick={() => setShowFx(false)}
                  className="text-[11px] text-white/50 hover:text-white"
                >
                  Done
                </button>
              </div>
            </div>

            {/* FX Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] text-white/55">Quick Presets</p>
              <div className="grid grid-cols-3 gap-1.5">
                {FX_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onApplyFxPreset(p)}
                    className={`py-1.5 px-2 rounded-xl text-[10px] font-medium transition truncate ${
                      fx.preset === p.id
                        ? 'liquid-pill-active text-white'
                        : 'bg-white/8 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3-Band Equalizer */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <p className="text-[11px] font-medium text-white/65">Equalizer</p>
              {[
                { key: 'bass', label: 'Bass Boost', min: -12, max: 15, unit: 'dB' },
                { key: 'mid', label: 'Mid', min: -12, max: 12, unit: 'dB' },
                { key: 'treble', label: 'Treble', min: -12, max: 12, unit: 'dB' },
              ].map((band) => (
                <div key={band.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-white/60">{band.label}</span>
                    <span className="font-semibold text-white tabular-nums">
                      {fx[band.key] > 0 ? `+${fx[band.key]}` : fx[band.key]} {band.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={band.min}
                    max={band.max}
                    step={1}
                    value={fx[band.key]}
                    onChange={(e) => onUpdateFx({ [band.key]: parseFloat(e.target.value) })}
                    className="w-full liquid-slider"
                  />
                </div>
              ))}
            </div>

            {/* Echo, Reverb & Speed */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <p className="text-[11px] font-medium text-white/65">Space & Speed</p>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/60">Echo</span>
                  <span className="font-semibold text-white tabular-nums">
                    {Math.round(fx.echo * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.75}
                  step={0.05}
                  value={fx.echo}
                  onChange={(e) => onUpdateFx({ echo: parseFloat(e.target.value) })}
                  className="w-full liquid-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/60">Reverb</span>
                  <span className="font-semibold text-white tabular-nums">
                    {Math.round(fx.reverb * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  value={fx.reverb}
                  onChange={(e) => onUpdateFx({ reverb: parseFloat(e.target.value) })}
                  className="w-full liquid-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/60">Speed</span>
                  <span className="font-semibold text-white tabular-nums">
                    {fx.speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.5}
                  step={0.05}
                  value={fx.speed}
                  onChange={(e) => onUpdateFx({ speed: parseFloat(e.target.value) })}
                  className="w-full liquid-slider"
                />
              </div>

              <label className="flex items-center justify-between text-[11px] text-white/70 pt-0.5 cursor-pointer">
                <span>Pitch-Shift with Speed (Slowed/Nightcore)</span>
                <input
                  type="checkbox"
                  checked={!fx.preservePitch}
                  onChange={(e) => onUpdateFx({ preservePitch: !e.target.checked })}
                  className="accent-pink-400"
                />
              </label>

              {/* Export Current Track with FX Baked In */}
              {track && (
                <div className="pt-1.5">
                  <button
                    onClick={() => onExportFx(track)}
                    disabled={fxExportProgress?.active}
                    className="w-full py-2 px-3 rounded-xl text-[11px] font-semibold text-white liquid-pill liquid-pill-active flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {fxExportProgress?.active ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {fxExportProgress.label} ({fxExportProgress.percent}%)
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        Export Current Song with FX (.mp4)
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Visualizer Mode */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <p className="text-[11px] text-white/55 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Background Visualizer
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {VIZ_MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onSetVizMode(m.id)}
                    className={`py-1.5 px-2.5 rounded-xl text-[11px] font-medium transition ${
                      vizMode === m.id
                        ? 'liquid-pill-active text-white'
                        : 'bg-white/8 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* A-B Loop */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <p className="text-[11px] text-white/55">A-B Section Loop</p>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onSetLoopA}
                  className={`flex-1 py-1.5 rounded-xl text-[11px] font-medium ${
                    abLoop.a !== null ? 'liquid-pill-active text-white' : 'bg-white/8 text-white/80 hover:bg-white/15'
                  }`}
                >
                  A: {abLoop.a !== null ? fmtTime(abLoop.a) : 'Set'}
                </button>
                <button
                  onClick={onSetLoopB}
                  className={`flex-1 py-1.5 rounded-xl text-[11px] font-medium ${
                    abLoop.b !== null ? 'liquid-pill-active text-white' : 'bg-white/8 text-white/80 hover:bg-white/15'
                  }`}
                >
                  B: {abLoop.b !== null ? fmtTime(abLoop.b) : 'Set'}
                </button>
                {(abLoop.a !== null || abLoop.b !== null) && (
                  <button
                    onClick={onClearLoop}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] bg-white/10 hover:bg-rose-500/25 text-white/80"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Sleep Timer */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-white/55 flex items-center gap-1">
                  <Timer className="w-3.5 h-3.5" /> Sleep Timer
                </span>
                {sleepTimerLabel && <span className="text-pink-300 font-medium">{sleepTimerLabel}</span>}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { val: 0, label: 'Off' },
                  { val: 15, label: '15m' },
                  { val: 30, label: '30m' },
                  { val: 60, label: '60m' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    onClick={() => onSetSleepTimer(opt.val)}
                    className="py-1 rounded-lg bg-white/8 hover:bg-white/16 text-[11px] text-white/85"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col md:flex-row items-center gap-3 md:gap-4">
          {/* Left: Track Info */}
          <div className="flex items-center gap-3 w-full md:w-[290px] min-w-0 shrink-0">
            <div className="w-12 h-12 rounded-2xl overflow-hidden bg-white/10 border border-white/20 shrink-0 shadow-lg">
              {track?.thumbnail ? (
                <img
                  src={track.thumbnail}
                  alt={track.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white/35 text-sm">
                  ✦
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-white truncate">
                  {track ? track.title : 'Not Playing'}
                </p>
                {track && isOffline && (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-emerald-300 shrink-0"
                    title="Playing from Offline Library"
                  />
                )}
              </div>
              <p className="text-xs text-white/55 truncate">
                {track ? track.artist : 'Search YouTube Music to start listening'}
              </p>
            </div>
            {track && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => onToggleFavorite(track)}
                  className={`p-1.5 rounded-full transition ${
                    isFavorite ? 'text-pink-400' : 'text-white/45 hover:text-white'
                  }`}
                  title="Favorite"
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? 'fill-pink-400' : ''}`} />
                </button>
                <button
                  onClick={() => onDownloadOffline(track)}
                  className="p-1.5 rounded-full text-white/45 hover:text-emerald-300 transition"
                  title="Save to App (Offline)"
                >
                  <HardDriveDownload className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onExportFile(track)}
                  className="p-1.5 rounded-full text-white/45 hover:text-sky-300 transition hidden sm:inline-flex"
                  title="Export to MP4"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Center: Transport & Seek */}
          <div className="flex-1 w-full flex flex-col items-center gap-1.5 min-w-0">
            <div className="flex items-center gap-3">
              <button
                onClick={onToggleShuffle}
                className={`p-1.5 rounded-full transition ${
                  shuffle ? 'text-pink-300 bg-white/12' : 'text-white/50 hover:text-white'
                }`}
                title="Shuffle"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                onClick={onPrev}
                className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition"
                title="Previous"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
              <button
                onClick={onTogglePlay}
                disabled={!track}
                className="w-10 h-10 rounded-full liquid-pill liquid-pill-active flex items-center justify-center text-white disabled:opacity-40 cursor-pointer"
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              >
                {loadState.loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5 fill-white" />
                ) : (
                  <Play className="w-5 h-5 fill-white ml-0.5" />
                )}
              </button>
              <button
                onClick={onNext}
                className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition"
                title="Next"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
              <button
                onClick={onCycleRepeat}
                className={`p-1.5 rounded-full transition ${
                  repeatMode !== 'off' ? 'text-pink-300 bg-white/12' : 'text-white/50 hover:text-white'
                }`}
                title={`Repeat: ${repeatMode}`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Seek Bar + Buffered / Loading indicator */}
            <div className="w-full max-w-xl flex items-center gap-2.5">
              <span className="text-[11px] text-white/55 tabular-nums w-9 text-right">
                {fmtTime(currentTime)}
              </span>
              <div className="relative flex-1 h-4 flex items-center">
                {/* Background track + buffered progress */}
                <div className="absolute inset-x-0 h-1.5 rounded-full bg-white/14 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-white/25 transition-all duration-300"
                    style={{ width: `${Math.min(100, loadState.percent || 0)}%` }}
                  />
                </div>
                {/* Played fill */}
                <div
                  className="absolute left-0 h-1.5 rounded-full pointer-events-none"
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                  }}
                />
                {/* A-B Loop Highlight */}
                {duration > 0 && abLoop.a !== null && abLoop.b !== null && (
                  <div
                    className="absolute h-1.5 rounded-full bg-amber-300/65 pointer-events-none"
                    style={{
                      left: `${(abLoop.a / duration) * 100}%`,
                      width: `${Math.max(1, ((abLoop.b - abLoop.a) / duration) * 100)}%`,
                    }}
                  />
                )}
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => onSeek(parseFloat(e.target.value))}
                  disabled={!track || !duration}
                  className="relative z-10 w-full liquid-slider"
                />
              </div>
              <span className="text-[11px] text-white/55 tabular-nums w-9">
                {fmtTime(duration)}
              </span>
            </div>
          </div>

          {/* Right: Utilities */}
          <div className="flex items-center justify-end gap-1.5 w-full md:w-[290px] shrink-0">
            <button
              onClick={onToggleVideo}
              disabled={!track}
              className={`p-2 rounded-full transition disabled:opacity-40 ${
                showVideo ? 'liquid-pill-active text-white' : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Toggle Music Video"
            >
              <Video className="w-4 h-4" />
            </button>

            <button
              onClick={onToggleLyrics}
              className={`p-2 rounded-full transition ${
                showLyrics ? 'liquid-pill-active text-white' : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Synced Lyrics"
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              onClick={onToggleQueue}
              className={`relative p-2 rounded-full transition ${
                showQueue ? 'liquid-pill-active text-white' : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Queue & Downloads"
            >
              <ListMusic className="w-4 h-4" />
              {queueCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-4 rounded-full bg-white/25 backdrop-blur text-[10px] font-semibold flex items-center justify-center text-white">
                  {queueCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setShowFx((v) => !v)}
              className={`p-2 rounded-full transition ${
                showFx || hasActiveFx
                  ? 'liquid-pill-active text-white'
                  : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Equalizer, Echo, Reverb, Speed, Visualizer & Export FX"
            >
              <Sliders className="w-4 h-4" />
            </button>

            <button
              onClick={onToggleZen}
              className={`p-2 rounded-full transition ${
                zenMode ? 'liquid-pill-active text-white' : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Zen Visualizer Mode (Z)"
            >
              {zenMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Volume */}
            <div className="hidden lg:flex items-center gap-1.5 ml-1 w-24">
              <button
                onClick={onToggleMute}
                className="text-white/65 hover:text-white transition"
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="w-full liquid-slider"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
