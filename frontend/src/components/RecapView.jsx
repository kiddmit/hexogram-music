import React, { useState } from 'react';
import {
  Sparkles,
  Play,
  FolderPlus,
  Download,
  Flame,
  Clock,
  Music2,
  Users,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  Calendar,
} from 'lucide-react';
import { api } from '../api';
import { HexogramLogo } from './HexogramLogo';

const PERIODS = [
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

function formatHour(h) {
  if (h === null || h === undefined) return '—';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr} ${suffix}`;
}

function downloadRecapPng(recap, periodLabel, userName) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');

  // Deep starry Liquid Glass background
  const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, '#090716');
  bg.addColorStop(0.5, '#190b2e');
  bg.addColorStop(1, '#081726');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // Glowing orbs
  const orbs = [
    { x: 220, y: 240, r: 380, c: 'rgba(236,72,153,0.34)' },
    { x: 880, y: 420, r: 360, c: 'rgba(139,92,246,0.3)' },
    { x: 540, y: 1120, r: 420, c: 'rgba(6,182,212,0.26)' },
  ];
  for (const o of orbs) {
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r);
    g.addColorStop(0, o.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1080, 1350);
  }

  // Draw 6-pointed Hexogram star emblem top-right
  ctx.save();
  ctx.translate(930, 135);
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const r = i % 2 === 0 ? 58 : 18;
    const a = (i * Math.PI) / 6 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#fbcfe8';
  ctx.fill();
  ctx.restore();

  // Header text
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 28px Inter, sans-serif';
  ctx.fillText('HEXOGRAM MUSIC RECAP', 80, 115);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px Inter, sans-serif';
  ctx.fillText(periodLabel, 80, 185);

  ctx.fillStyle = '#f472b6';
  ctx.font = '600 30px Inter, sans-serif';
  ctx.fillText(`${userName ? `${userName} • ` : ''}${recap.personality}`, 80, 238);

  // Glass stat box
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(72, 285, 936, 200, 36);
  ctx.fill();
  ctx.stroke();

  const stats = [
    { label: 'MINUTES', value: String(Math.round(recap.total_minutes)) },
    { label: 'PLAYS', value: String(recap.total_plays) },
    { label: 'ARTISTS', value: String(recap.unique_artists) },
    { label: 'STREAK', value: `${recap.longest_streak_days}d` },
  ];
  stats.forEach((s, i) => {
    const x = 115 + i * 225;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px Inter, sans-serif';
    ctx.fillText(s.value, x, 390);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillText(s.label, x, 435);
  });

  // Top Songs
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '700 26px Inter, sans-serif';
  ctx.fillText('TOP TRACKS', 80, 560);

  (recap.top_songs || []).slice(0, 5).forEach((s, i) => {
    const y = 620 + i * 74;
    ctx.fillStyle = '#f472b6';
    ctx.font = '800 30px Inter, sans-serif';
    ctx.fillText(`${i + 1}`, 80, y);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px Inter, sans-serif';
    const title = s.title.length > 34 ? s.title.slice(0, 34) + '…' : s.title;
    ctx.fillText(title, 130, y);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 22px Inter, sans-serif';
    ctx.fillText(`${s.artist} • ${s.plays} plays`, 130, y + 30);
  });

  // Top Artists
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '700 26px Inter, sans-serif';
  ctx.fillText('TOP ARTISTS', 80, 1030);

  (recap.top_artists || []).slice(0, 4).forEach((a, i) => {
    const y = 1085 + i * 52;
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px Inter, sans-serif';
    ctx.fillText(`${i + 1}. ${a.artist}`, 80, y);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 24px Inter, sans-serif';
    ctx.fillText(`${a.plays} plays`, 840, y);
  });

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '600 22px Inter, sans-serif';
  ctx.fillText('Made with Hexogram Music ✦', 80, 1305);

  const link = document.createElement('a');
  link.download = `hexogram-recap-${periodLabel.toLowerCase().replace(/\s+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function RecapView({
  user,
  onPlayTrack,
  onPlayList,
  onSavePlaylist,
}) {
  const [period, setPeriod] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [recap, setRecap] = useState(null);
  const [loading, setLoading] = useState(false);
  const [periodLabel, setPeriodLabel] = useState('Last 30 Days');

  // Story Slideshow State
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyIdx, setStoryIdx] = useState(0);

  const handleGenerate = async () => {
    setLoading(true);
    const now = Math.floor(Date.now() / 1000);
    let startTs = null;
    let endTs = now;
    let label = PERIODS.find((p) => p.id === period)?.label || 'Recap';

    if (period === '7d') startTs = now - 7 * 86400;
    else if (period === '30d') startTs = now - 30 * 86400;
    else if (period === 'month') {
      const d = new Date();
      startTs = Math.floor(new Date(d.getFullYear(), d.getMonth(), 1).getTime() / 1000);
    } else if (period === 'year') {
      const d = new Date();
      startTs = Math.floor(new Date(d.getFullYear(), 0, 1).getTime() / 1000);
    } else if (period === 'all') {
      startTs = null;
      endTs = null;
    } else if (period === 'custom') {
      if (customStart) startTs = Math.floor(new Date(customStart).getTime() / 1000);
      if (customEnd) endTs = Math.floor(new Date(customEnd).getTime() / 1000) + 86399;
      label = `${customStart || 'Start'} → ${customEnd || 'Today'}`;
    }

    setPeriodLabel(label);
    try {
      const data = await api.getRecap({ startTs, endTs });
      setRecap(data);
    } catch {
      setRecap(null);
    } finally {
      setLoading(false);
    }
  };

  const openStory = () => {
    if (!recap || recap.total_plays === 0) return;
    setStoryIdx(0);
    setStoryOpen(true);
    if (recap.top_songs?.[0]) {
      onPlayTrack(recap.top_songs[0]);
    }
  };

  const storySlides = recap
    ? [
        {
          kicker: periodLabel,
          title: `You're a ${recap.personality}`,
          subtitle: `You listened for ${Math.round(recap.total_minutes)} minutes across ${recap.total_plays} plays, peaking around ${formatHour(recap.peak_hour)}.`,
        },
        {
          kicker: 'Your #1 Track',
          title: recap.top_songs?.[0]?.title || '—',
          subtitle: recap.top_songs?.[0]
            ? `${recap.top_songs[0].artist} • Played ${recap.top_songs[0].plays} times`
            : '',
          thumb: recap.top_songs?.[0]?.thumbnail,
        },
        {
          kicker: 'Your #1 Artist',
          title: recap.top_artists?.[0]?.artist || '—',
          subtitle: recap.top_artists?.[0]
            ? `${recap.top_artists[0].plays} plays • ${Math.round(recap.top_artists[0].seconds / 60)} minutes together`
            : '',
          thumb: recap.top_artists?.[0]?.thumbnail,
        },
        {
          kicker: 'Your Sound & Vibe',
          title: `Top FX: ${(recap.top_fx_presets?.[0]?.preset || 'flat').toUpperCase()}`,
          subtitle: `Longest streak: ${recap.longest_streak_days} day(s) • Favorite Visualizer: ${(recap.top_visualizers?.[0]?.mode || 'aurora').toUpperCase()}`,
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Recap Builder Header */}
      <div className="liquid-glass rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold font-display text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-pink-300" />
              Hexogram Recap
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Choose any time window and generate a detailed breakdown of your listening habits, top tracks, artists, and FX vibe.
            </p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="px-5 py-2.5 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Create Recap
          </button>
        </div>

        {/* Period Selector */}
        <div className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                period === p.id
                  ? 'liquid-pill-active text-white'
                  : 'bg-white/8 hover:bg-white/15 text-white/75 border border-white/12'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] text-white/50 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Start Date
              </label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl liquid-input text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/50 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> End Date
              </label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl liquid-input text-xs text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Generated Recap Output */}
      {recap && recap.total_plays === 0 && (
        <div className="liquid-glass rounded-3xl p-10 text-center space-y-2">
          <HexogramLogo size={48} className="mx-auto opacity-80" />
          <p className="text-sm font-semibold text-white">No listening activity in this period yet</p>
          <p className="text-xs text-white/55 max-w-md mx-auto">
            Play some tracks in Hexogram Music (at least ~10 seconds per song) and come back to generate your personalized recap!
          </p>
        </div>
      )}

      {recap && recap.total_plays > 0 && (
        <div className="space-y-4">
          {/* Hero Personality & Actions */}
          <div className="liquid-glass-strong rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-pink-300">
                {periodLabel} • Listening Persona
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold font-display text-white">
                {recap.personality}
              </h3>
              <p className="text-xs text-white/65">
                Peak listening around <strong>{formatHour(recap.peak_hour)}</strong> • Favorite FX:{' '}
                <strong className="uppercase">{recap.top_fx_presets?.[0]?.preset || 'flat'}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={openStory}
                className="px-4 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Story Mode
              </button>
              <button
                onClick={() =>
                  onSavePlaylist(`Recap: ${periodLabel}`, recap.top_songs || [])
                }
                className="px-4 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Save Playlist
              </button>
              <button
                onClick={() =>
                  downloadRecapPng(recap, periodLabel, user?.display_name || user?.username || '')
                }
                className="px-4 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Save PNG Card
              </button>
            </div>
          </div>

          {/* 4 Stat Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { icon: Clock, label: 'Minutes Listened', value: Math.round(recap.total_minutes) },
              { icon: Music2, label: 'Total Plays', value: recap.total_plays },
              { icon: Users, label: 'Unique Artists', value: recap.unique_artists },
              { icon: Flame, label: 'Longest Streak', value: `${recap.longest_streak_days}d` },
            ].map((st) => {
              const Icon = st.icon;
              return (
                <div key={st.label} className="liquid-glass rounded-3xl p-4">
                  <Icon className="w-4 h-4 text-pink-300 mb-2" />
                  <p className="text-2xl font-extrabold font-display text-white tabular-nums">
                    {st.value}
                  </p>
                  <p className="text-[11px] text-white/55 mt-0.5">{st.label}</p>
                </div>
              );
            })}
          </div>

          {/* Top Songs & Top Artists */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top Songs */}
            <div className="liquid-glass rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold font-display text-white">Top Songs</h4>
                <button
                  onClick={() => onPlayList(recap.top_songs || [], 0)}
                  className="text-[11px] text-pink-300 hover:text-white transition"
                >
                  Play Top Mix →
                </button>
              </div>
              <div className="space-y-2">
                {(recap.top_songs || []).slice(0, 6).map((s, idx) => {
                  const maxPlays = recap.top_songs[0]?.plays || 1;
                  const pct = Math.max(12, Math.round((s.plays / maxPlays) * 100));
                  return (
                    <button
                      key={s.video_id}
                      onClick={() => onPlayTrack(s)}
                      className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-white/10 transition text-left"
                    >
                      <span className="text-xs font-bold text-pink-300 w-5 text-center">
                        {idx + 1}
                      </span>
                      {s.thumbnail && (
                        <img
                          src={s.thumbnail}
                          alt={s.title}
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">{s.title}</p>
                        <p className="text-[11px] text-white/50 truncate">{s.artist}</p>
                        <div className="mt-1 h-1 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                            }}
                          />
                        </div>
                      </div>
                      <span className="text-[11px] text-white/65 tabular-nums shrink-0">
                        {s.plays}×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Top Artists + Hourly Activity */}
            <div className="space-y-4">
              <div className="liquid-glass rounded-3xl p-5 space-y-3">
                <h4 className="text-sm font-bold font-display text-white">Top Artists</h4>
                <div className="space-y-2">
                  {(recap.top_artists || []).slice(0, 5).map((a, idx) => {
                    const maxPlays = recap.top_artists[0]?.plays || 1;
                    const pct = Math.max(15, Math.round((a.plays / maxPlays) * 100));
                    return (
                      <div key={a.artist} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-white truncate">
                            {idx + 1}. {a.artist}
                          </span>
                          <span className="text-[11px] text-white/55 tabular-nums">
                            {a.plays} plays • {Math.max(1, Math.round(a.seconds / 60))}m
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, var(--accent-2), var(--accent-1))',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 24-Hour Listening Rhythm */}
              <div className="liquid-glass rounded-3xl p-5 space-y-3">
                <h4 className="text-sm font-bold font-display text-white">Listening Rhythm (24h)</h4>
                <div className="h-24 flex items-end gap-1">
                  {(recap.hourly_distribution || []).map((val, h) => {
                    const max = Math.max(1, ...(recap.hourly_distribution || [1]));
                    const heightPct = Math.max(8, Math.round((val / max) * 100));
                    return (
                      <div
                        key={h}
                        className="flex-1 rounded-t-full transition-all"
                        style={{
                          height: `${heightPct}%`,
                          background:
                            val > 0
                              ? 'linear-gradient(180deg, var(--accent-1), var(--accent-2))'
                              : 'rgba(255,255,255,0.08)',
                        }}
                        title={`${formatHour(h)}: ${val} plays`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-[10px] text-white/45">
                  <span>12 AM</span>
                  <span>6 AM</span>
                  <span>12 PM</span>
                  <span>6 PM</span>
                  <span>11 PM</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Animated Story Slideshow */}
      {storyOpen && storySlides.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="relative w-full max-w-md liquid-glass-strong rounded-[36px] p-6 sm:p-8 text-center space-y-6">
            {/* Progress Bars */}
            <div className="flex gap-1.5">
              {storySlides.map((_, i) => (
                <div key={i} className="flex-1 h-1 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: i <= storyIdx ? '100%' : '0%',
                      background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                    }}
                  />
                </div>
              ))}
            </div>

            <button
              onClick={() => setStoryOpen(false)}
              className="absolute top-5 right-5 p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="py-6 space-y-4">
              <HexogramLogo size={42} isPlaying className="mx-auto" />
              <p className="text-xs font-semibold uppercase tracking-widest text-pink-300">
                {storySlides[storyIdx].kicker}
              </p>
              {storySlides[storyIdx].thumb && (
                <img
                  src={storySlides[storyIdx].thumb}
                  alt=""
                  className="w-36 h-36 mx-auto rounded-3xl object-cover border border-white/25 shadow-2xl"
                />
              )}
              <h3 className="text-2xl sm:text-3xl font-extrabold font-display text-white">
                {storySlides[storyIdx].title}
              </h3>
              <p className="text-sm text-white/70">{storySlides[storyIdx].subtitle}</p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setStoryIdx((i) => Math.max(0, i - 1))}
                disabled={storyIdx === 0}
                className="p-2.5 rounded-full liquid-pill disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-white/50">
                {storyIdx + 1} / {storySlides.length}
              </span>
              {storyIdx < storySlides.length - 1 ? (
                <button
                  onClick={() => setStoryIdx((i) => i + 1)}
                  className="p-2.5 rounded-full liquid-pill liquid-pill-active"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => setStoryOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold liquid-pill liquid-pill-active"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
