import React, { useState } from 'react';
import {
  Play,
  Pause,
  Heart,
  ListPlus,
  ListEnd,
  Radio,
  Download,
  HardDriveDownload,
  FolderPlus,
  Trash2,
  CheckCircle2,
  Loader2,
  GripVertical,
  MoreHorizontal,
} from 'lucide-react';

export function TrackRow({
  track,
  index,
  isCurrent,
  isPlaying,
  isFavorite,
  isOffline,
  activeDownload,
  playlists = [],
  onPlay,
  onToggleFavorite,
  onPlayNext,
  onAddToQueue,
  onStartRadio,
  onAddToPlaylist,
  onDownloadOffline,
  onExportFile,
  onExportFx,
  onRemove,
  removeLabel = 'Remove',
  isMobileUI = false,
  draggable = false,
  onDragStart,
  onDragOver,
  onDrop,
}) {
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const isDownloading = activeDownload && activeDownload.status !== 'done' && activeDownload.status !== 'error';

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-2xl liquid-card ${
        isCurrent
          ? 'border-white/40 bg-white/15 shadow-[0_0_24px_rgba(var(--accent-1-rgb),0.25)]'
          : ''
      }`}
    >
      {draggable && (
        <div className="cursor-grab text-white/30 hover:text-white/70 shrink-0">
          <GripVertical className="w-4 h-4" />
        </div>
      )}

      {typeof index === 'number' && (
        <span className="w-5 text-center text-xs text-white/40 tabular-nums shrink-0 hidden sm:inline">
          {index + 1}
        </span>
      )}

      {/* Cover Art & Play trigger */}
      <button
        onClick={() => onPlay(track)}
        className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-white/10 border border-white/15 group/art"
        title={isCurrent && isPlaying ? 'Pause' : 'Play'}
      >
        {track.thumbnail ? (
          <img
            src={track.thumbnail}
            alt={track.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover/art:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-fuchsia-500/30 to-indigo-500/30 text-white/60 text-xs">
            ♪
          </div>
        )}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-5 h-5 text-white fill-white" />
          ) : (
            <Play className="w-5 h-5 text-white fill-white ml-0.5" />
          )}
        </div>
      </button>

      {/* Title & Artist */}
      <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onPlay(track)}>
        <div className="flex items-center gap-2 min-w-0">
          <p
            className={`text-sm font-medium truncate ${
              isCurrent ? 'text-white' : 'text-white/90'
            }`}
          >
            {track.title}
          </p>
          {isOffline && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 shrink-0"
              title="Saved in Offline Library — plays instantly"
            >
              <CheckCircle2 className="w-2.5 h-2.5" />
              Offline
            </span>
          )}
        </div>
        <p className="text-xs text-white/55 truncate mt-0.5">
          {track.artist}
          {track.album ? ` • ${track.album}` : ''}
        </p>

        {/* Inline Live Download Progress Bar */}
        {isDownloading && (
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${Math.max(4, activeDownload.percent || 0)}%`,
                  background: 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                }}
              />
            </div>
            <span className="text-[10px] font-medium text-white/80 tabular-nums shrink-0">
              {activeDownload.mode === 'offline' ? 'Saving' : 'Exporting'}{' '}
              {Math.round(activeDownload.percent || 0)}%
            </span>
          </div>
        )}
      </div>

      {/* Duration */}
      {track.duration && (
        <span className="text-xs text-white/45 tabular-nums hidden md:inline shrink-0 mr-1">
          {track.duration}
        </span>
      )}

      {/* Action Buttons */}
      {isMobileUI ? (
        <div className="flex items-center gap-1 shrink-0 relative">
          {onToggleFavorite && (
            <button
              onClick={() => onToggleFavorite(track)}
              className={`p-1.5 rounded-full ${isFavorite ? 'text-pink-400' : 'text-white/55'}`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-pink-400' : ''}`} />
            </button>
          )}
          <button
            onClick={() => setShowMobileMenu((v) => !v)}
            className="p-1.5 rounded-full text-white/65 hover:text-white hover:bg-white/10"
            aria-label="Track options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {showMobileMenu && (
            <div className="absolute right-0 top-9 z-40 w-56 rounded-2xl liquid-glass-strong p-2 shadow-2xl space-y-1">
              {onPlayNext && (
                <button
                  onClick={() => {
                    onPlayNext(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15"
                >
                  <ListPlus className="w-4 h-4" /> Play Next
                </button>
              )}
              {onAddToQueue && (
                <button
                  onClick={() => {
                    onAddToQueue(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15"
                >
                  <ListEnd className="w-4 h-4" /> Add to Queue
                </button>
              )}
              {onStartRadio && (
                <button
                  onClick={() => {
                    onStartRadio(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15"
                >
                  <Radio className="w-4 h-4" /> More Like This
                </button>
              )}
              {onDownloadOffline && (
                <button
                  onClick={() => {
                    onDownloadOffline(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15"
                >
                  <HardDriveDownload className="w-4 h-4 text-emerald-300" /> Save to App (Offline)
                </button>
              )}
              {onExportFile && (
                <button
                  onClick={() => {
                    onExportFile(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15"
                >
                  <Download className="w-4 h-4 text-sky-300" /> Export Original (.mp4)
                </button>
              )}
              {onExportFx && (
                <button
                  onClick={() => {
                    onExportFx(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15"
                >
                  <Download className="w-4 h-4 text-fuchsia-300" /> Export with FX (.mp4)
                </button>
              )}
              {onAddToPlaylist && playlists.length > 0 && (
                <div className="pt-1 border-t border-white/10">
                  <p className="px-2.5 py-1 text-[10px] text-white/45 uppercase">Add to Playlist</p>
                  {playlists.slice(0, 4).map((pl) => (
                    <button
                      key={pl.id}
                      onClick={() => {
                        onAddToPlaylist(pl.id, track);
                        setShowMobileMenu(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-white/85 hover:bg-white/15 truncate"
                    >
                      + {pl.name}
                    </button>
                  ))}
                </div>
              )}
              {onRemove && (
                <button
                  onClick={() => {
                    onRemove(track);
                    setShowMobileMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-4 h-4" /> {removeLabel}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1 shrink-0">
        {onToggleFavorite && (
          <button
            onClick={() => onToggleFavorite(track)}
            className={`p-1.5 rounded-full transition ${
              isFavorite
                ? 'text-pink-400 bg-pink-500/15'
                : 'text-white/50 hover:text-white hover:bg-white/10'
            }`}
            title={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-pink-400' : ''}`} />
          </button>
        )}

        {onPlayNext && (
          <button
            onClick={() => onPlayNext(track)}
            className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition hidden sm:inline-flex"
            title="Play Next"
          >
            <ListPlus className="w-4 h-4" />
          </button>
        )}

        {onAddToQueue && (
          <button
            onClick={() => onAddToQueue(track)}
            className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition"
            title="Add to Queue"
          >
            <ListEnd className="w-4 h-4" />
          </button>
        )}

        {onStartRadio && (
          <button
            onClick={() => onStartRadio(track)}
            className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition hidden md:inline-flex"
            title="More Like This (Radio)"
          >
            <Radio className="w-4 h-4" />
          </button>
        )}

        {/* Add to Playlist Popover */}
        {onAddToPlaylist && (
          <div className="relative">
            <button
              onClick={() => {
                setShowPlaylistMenu((v) => !v);
                setShowDownloadMenu(false);
              }}
              className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition"
              title="Add to Playlist"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
            {showPlaylistMenu && (
              <div
                className="absolute right-0 top-9 z-40 w-52 rounded-2xl liquid-glass-strong p-2 shadow-2xl"
                onMouseLeave={() => setShowPlaylistMenu(false)}
              >
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">
                  Add to Playlist
                </p>
                {playlists.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-white/45">
                    Create a playlist first
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-0.5 mt-1">
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        onClick={() => {
                          onAddToPlaylist(pl.id, track);
                          setShowPlaylistMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-white/90 hover:bg-white/15 truncate transition"
                      >
                        {pl.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Two-Mode Download Popover */}
        {(onDownloadOffline || onExportFile) && (
          <div className="relative">
            <button
              onClick={() => {
                setShowDownloadMenu((v) => !v);
                setShowPlaylistMenu(false);
              }}
              className={`p-1.5 rounded-full transition ${
                isDownloading
                  ? 'text-cyan-300 bg-cyan-400/15'
                  : 'text-white/50 hover:text-white hover:bg-white/10'
              }`}
              title="Download options (Offline App / Export File)"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
            {showDownloadMenu && (
              <div
                className="absolute right-0 top-9 z-40 w-56 rounded-2xl liquid-glass-strong p-2 shadow-2xl space-y-1"
                onMouseLeave={() => setShowDownloadMenu(false)}
              >
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">
                  Download Song
                </p>
                {onDownloadOffline && (
                  <button
                    onClick={() => {
                      onDownloadOffline(track);
                      setShowDownloadMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15 transition text-left"
                  >
                    <HardDriveDownload className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div>
                      <div className="font-medium">
                        {isOffline ? 'Re-save to App' : 'Save to App (Offline)'}
                      </div>
                      <div className="text-[10px] text-white/50">
                        Instant play without internet
                      </div>
                    </div>
                  </button>
                )}
                {onExportFile && (
                  <button
                    onClick={() => {
                      onExportFile(track);
                      setShowDownloadMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15 transition text-left"
                  >
                    <Download className="w-4 h-4 text-sky-300 shrink-0" />
                    <div>
                      <div className="font-medium">Export Original (.mp4)</div>
                      <div className="text-[10px] text-white/50">
                        Download original .mp4 file
                      </div>
                    </div>
                  </button>
                )}
                {onExportFx && (
                  <button
                    onClick={() => {
                      onExportFx(track);
                      setShowDownloadMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs text-white/90 hover:bg-white/15 transition text-left"
                  >
                    <Download className="w-4 h-4 text-fuchsia-300 shrink-0" />
                    <div>
                      <div className="font-medium">Export with FX (.mp4)</div>
                      <div className="text-[10px] text-white/50">
                        Bake speed, EQ, echo & reverb
                      </div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {onRemove && (
          <button
            onClick={() => onRemove(track)}
            className="p-1.5 rounded-full text-white/40 hover:text-rose-400 hover:bg-rose-500/15 transition"
            title={removeLabel}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        </div>
      )}
    </div>
  );
}
