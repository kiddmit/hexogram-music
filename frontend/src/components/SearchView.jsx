import React, { useEffect, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Sparkles,
  Bookmark,
  X,
  Loader2,
  Play,
  ListEnd,
} from 'lucide-react';
import { api } from '../api';
import { TrackRow } from './TrackRow';

const MOOD_PRESETS = [
  'Chill',
  'Hype',
  'Focus',
  'Sad',
  'Anime',
  'Lo-Fi',
  'Workout',
  'Synthwave',
  'Phonk',
  'Acoustic',
  'Late Night',
  'Romantic',
];

const VERSIONS = [
  { value: '', label: 'Any Version' },
  { value: 'original', label: 'Original' },
  { value: 'instrumental', label: 'Instrumental' },
  { value: 'acoustic', label: 'Acoustic' },
  { value: 'remix', label: 'Remix' },
  { value: 'live', label: 'Live' },
  { value: 'slowed', label: 'Slowed' },
  { value: 'nightcore', label: 'Nightcore' },
];

const DURATIONS = [
  { value: 'any', label: 'Any Length' },
  { value: 'short', label: 'Short (<3m)' },
  { value: 'medium', label: 'Medium (3–6m)' },
  { value: 'long', label: 'Long (>6m)' },
];

export function SearchView({
  searchInputRef,
  savedFilters,
  onSaveFilter,
  onDeleteFilter,
  currentTrack,
  isPlaying,
  favoriteIds,
  offlineIds,
  downloadsByVideo,
  playlists,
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
  isMobileUI = false,
}) {
  const [query, setQuery] = useState('');
  const [artist, setArtist] = useState('');
  const [mood, setMood] = useState('');
  const [version, setVersion] = useState('');
  const [duration, setDuration] = useState('any');
  const [searchType, setSearchType] = useState('songs');
  const [showAdvanced, setShowAdvanced] = useState(!isMobileUI);

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeMoodTitle, setActiveMoodTitle] = useState('');
  const [ytMoods, setYtMoods] = useState([]);

  useEffect(() => {
    api
      .getMoods()
      .then((data) => {
        const flat = [];
        const cats = data.categories || {};
        for (const group of Object.values(cats)) {
          for (const item of group) {
            if (item.title && item.params) flat.push(item);
          }
        }
        setYtMoods(flat.slice(0, 14));
      })
      .catch(() => {});
  }, []);

  const runSearch = async (overrides = {}) => {
    const params = {
      q: overrides.q ?? query,
      artist: overrides.artist ?? artist,
      mood: overrides.mood ?? mood,
      version: overrides.version ?? version,
      duration: overrides.duration ?? duration,
      type: overrides.type ?? searchType,
    };

    if (!params.q.trim() && !params.artist.trim() && !params.mood.trim() && !params.version.trim()) {
      return;
    }

    setLoading(true);
    setError('');
    setActiveMoodTitle('');
    try {
      const data = await api.search(params);
      setResults(data.tracks || []);
    } catch (err) {
      setError(err.message || 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch();
  };

  const handleBrowseMood = async (m) => {
    setLoading(true);
    setError('');
    setActiveMoodTitle(m.title);
    try {
      const data = await api.getMoodTracks(m.params);
      setResults(data.tracks || []);
    } catch (err) {
      setError(err.message || 'Could not load mood tracks');
    } finally {
      setLoading(false);
    }
  };

  const handleApplySavedFilter = (f) => {
    setQuery(f.query || '');
    setArtist(f.artist || '');
    setMood(f.mood || '');
    setVersion(f.version || '');
    setDuration(f.duration_filter || 'any');
    runSearch({
      q: f.query || '',
      artist: f.artist || '',
      mood: f.mood || '',
      version: f.version || '',
      duration: f.duration_filter || 'any',
    });
  };

  const handleSaveCurrentFilter = () => {
    const parts = [query, artist, mood, version].filter(Boolean);
    if (parts.length === 0) return;
    const defaultName = parts.join(' • ').slice(0, 36);
    onSaveFilter({
      name: defaultName,
      query,
      artist,
      mood,
      version,
      duration_filter: duration,
    });
  };

  const clearAll = () => {
    setQuery('');
    setArtist('');
    setMood('');
    setVersion('');
    setDuration('any');
    setResults([]);
    setActiveMoodTitle('');
  };

  return (
    <div className="space-y-5">
      {/* Main Search & Advanced Filter Glass Panel */}
      <form onSubmit={handleSubmit} className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-white/45 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search YouTube Music by song name, lyrics, or vibe… (press /)"
              className="w-full pl-11 pr-10 py-3 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
            />
            {(query || artist || mood || version) && (
              <button
                type="button"
                onClick={clearAll}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-white/45 hover:text-white hover:bg-white/10"
                title="Clear filters"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`px-3.5 py-3 rounded-2xl text-xs font-medium flex items-center gap-2 liquid-pill ${
                showAdvanced ? 'liquid-pill-active text-white' : 'text-white/80'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-3 rounded-2xl text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Search
            </button>
          </div>
        </div>

        {/* Advanced Filters */}
        {showAdvanced && (
          <div className="space-y-3 pt-1 border-t border-white/10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-white/50 mb-1 ml-1">
                  Artist
                </label>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="e.g. YOASOBI, Daft Punk"
                  className="w-full px-3.5 py-2 rounded-xl liquid-input text-xs text-white placeholder-white/35"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-white/50 mb-1 ml-1">
                  Theme / Mood
                </label>
                <input
                  type="text"
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  placeholder="e.g. Anime OP, Chill, Dark"
                  className="w-full px-3.5 py-2 rounded-xl liquid-input text-xs text-white placeholder-white/35"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-white/50 mb-1 ml-1">
                  Version
                </label>
                <select
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl liquid-input text-xs text-white bg-transparent"
                >
                  {VERSIONS.map((v) => (
                    <option key={v.value} value={v.value} className="bg-[#0e101c] text-white">
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-white/50 mb-1 ml-1">
                    Duration
                  </label>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl liquid-input text-xs text-white bg-transparent"
                  >
                    {DURATIONS.map((d) => (
                      <option key={d.value} value={d.value} className="bg-[#0e101c] text-white">
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-white/50 mb-1 ml-1">
                    Source
                  </label>
                  <select
                    value={searchType}
                    onChange={(e) => setSearchType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl liquid-input text-xs text-white bg-transparent"
                  >
                    <option value="songs" className="bg-[#0e101c] text-white">Songs</option>
                    <option value="videos" className="bg-[#0e101c] text-white">Videos</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Quick Mood Chips & Save Filter */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-white/45 mr-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Themes:
              </span>
              {MOOD_PRESETS.map((preset) => {
                const active = mood.toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      const nextMood = active ? '' : preset;
                      setMood(nextMood);
                      if (nextMood) runSearch({ mood: nextMood });
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'liquid-pill-active text-white'
                        : 'bg-white/8 hover:bg-white/15 text-white/75 border border-white/12'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}

              {(query || artist || mood || version) && (
                <button
                  type="button"
                  onClick={handleSaveCurrentFilter}
                  className="ml-auto px-3 py-1 rounded-full text-[11px] font-medium bg-white/10 hover:bg-white/20 text-white/90 border border-white/20 flex items-center gap-1.5 transition"
                >
                  <Bookmark className="w-3 h-3" />
                  Save Filter
                </button>
              )}
            </div>
          </div>
        )}

        {/* Saved Filters Row */}
        {savedFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
            <span className="text-[11px] text-white/45 mr-1">Saved:</span>
            {savedFilters.map((f) => (
              <div
                key={f.id}
                className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] text-white/85"
              >
                <button
                  type="button"
                  onClick={() => handleApplySavedFilter(f)}
                  className="hover:text-white transition"
                >
                  {f.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFilter(f.id)}
                  className="p-0.5 rounded-full text-white/45 hover:text-rose-300"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Error */}
      {error && (
        <div className="liquid-glass rounded-2xl p-3.5 text-xs text-rose-300 border-rose-400/30">
          {error}
        </div>
      )}

      {/* Results Header */}
      {results.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-white/90 font-display">
              {activeMoodTitle ? `${activeMoodTitle} Mix` : `Search Results (${results.length})`}
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPlayAll(results)}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Play All
              </button>
              <button
                onClick={() => results.forEach((t) => onAddToQueue(t))}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium text-white/85 liquid-pill flex items-center gap-1.5"
              >
                <ListEnd className="w-3.5 h-3.5" />
                Queue All
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {results.map((track, idx) => (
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
                onPlay={onPlayTrack}
                onToggleFavorite={onToggleFavorite}
                onPlayNext={onPlayNext}
                onAddToQueue={onAddToQueue}
                onStartRadio={onStartRadio}
                onAddToPlaylist={onAddToPlaylist}
                onDownloadOffline={onDownloadOffline}
                onExportFile={onExportFile}
                onExportFx={onExportFx}
                isMobileUI={isMobileUI}
              />
            ))}
          </div>
        </div>
      )}

      {/* Empty State: Browse YT Music Moods */}
      {!loading && results.length === 0 && (
        <div className="liquid-glass rounded-3xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white/90 font-display">
              Explore YouTube Music Moods & Genres
            </h3>
            <p className="text-xs text-white/50 mt-0.5">
              Pick a vibe to instantly pull tracks, or use the advanced filters above.
            </p>
          </div>
          {ytMoods.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {ytMoods.map((m) => (
                <button
                  key={m.params}
                  onClick={() => handleBrowseMood(m)}
                  className="px-4 py-3 rounded-2xl liquid-card text-left text-xs font-medium text-white/90 hover:text-white transition cursor-pointer"
                >
                  {m.title}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MOOD_PRESETS.slice(0, 8).map((preset) => (
                <button
                  key={preset}
                  onClick={() => {
                    setMood(preset);
                    runSearch({ mood: preset });
                  }}
                  className="px-4 py-3 rounded-2xl liquid-card text-left text-xs font-medium text-white/90 hover:text-white transition cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
