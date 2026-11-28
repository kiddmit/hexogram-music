import React, { useEffect, useState } from 'react';
import { Flame, Play, Loader2, Globe } from 'lucide-react';
import { api } from '../api';
import { TrackRow } from './TrackRow';

const COUNTRIES = [
  { code: 'ZZ', label: 'Global' },
  { code: 'JP', label: 'Japan' },
  { code: 'US', label: 'United States' },
  { code: 'KR', label: 'South Korea' },
  { code: 'GB', label: 'UK' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
];

export function ChartsView({
  currentTrack,
  isPlaying,
  favoriteIds,
  offlineIds,
  downloadsByVideo,
  playlists,
  isMobileUI,
  onPlayTrack,
  onPlayAll,
  onToggleFavorite,
  onPlayNext,
  onAddToQueue,
  onStartRadio,
  onAddToPlaylist,
  onDownloadOffline,
  onExportFile,
  onExportFx,
}) {
  const [country, setCountry] = useState('ZZ');
  const [tab, setTab] = useState('songs'); // 'songs' | 'videos' | 'trending'
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getCharts(country)
      .then((data) => {
        if (!cancelled) setCharts(data);
      })
      .catch(() => {
        if (!cancelled) setCharts({ songs: [], videos: [], trending: [] });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const list =
    tab === 'songs'
      ? charts?.songs || []
      : tab === 'videos'
      ? charts?.videos || []
      : charts?.trending || [];

  return (
    <div className="space-y-4">
      <div className="liquid-glass rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold font-display text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-pink-300" />
              YouTube Music Charts
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Top songs, music videos, and trending hits around the world.
            </p>
          </div>
          {list.length > 0 && (
            <button
              onClick={() => onPlayAll(list)}
              className="px-4 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              Play Chart
            </button>
          )}
        </div>

        {/* Country Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-white/45 flex items-center gap-1 mr-1">
            <Globe className="w-3.5 h-3.5" /> Region:
          </span>
          {COUNTRIES.map((c) => (
            <button
              key={c.code}
              onClick={() => setCountry(c.code)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                country === c.code
                  ? 'liquid-pill-active text-white'
                  : 'bg-white/8 hover:bg-white/15 text-white/75 border border-white/12'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Chart Category Tabs */}
        <div className="flex gap-1.5 p-1 rounded-full bg-white/8 border border-white/12 w-fit">
          {[
            { id: 'songs', label: 'Top Songs' },
            { id: 'videos', label: 'Top Videos' },
            { id: 'trending', label: 'Trending' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition ${
                tab === t.id ? 'liquid-pill-active text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="liquid-glass rounded-3xl p-12 flex flex-col items-center justify-center text-white/60 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-pink-300" />
          <p className="text-xs">Loading charts…</p>
        </div>
      ) : list.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-10 text-center text-xs text-white/55">
          No chart tracks available for this region right now. Try Global or Japan!
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((track, idx) => (
            <TrackRow
              key={track.video_id}
              track={track}
              index={idx}
              isCurrent={currentTrack?.video_id === track.video_id}
              isPlaying={isPlaying}
              isFavorite={favoriteIds.has(track.video_id)}
              isOffline={offlineIds.has(track.video_id)}
              activeDownload={downloadsByVideo[track.video_id]}
              playlists={playlists}
              isMobileUI={isMobileUI}
              onPlay={onPlayTrack}
              onToggleFavorite={onToggleFavorite}
              onPlayNext={onPlayNext}
              onAddToQueue={onAddToQueue}
              onStartRadio={onStartRadio}
              onAddToPlaylist={onAddToPlaylist}
              onDownloadOffline={onDownloadOffline}
              onExportFile={onExportFile}
              onExportFx={onExportFx}
            />
          ))}
        </div>
      )}
    </div>
  );
}
