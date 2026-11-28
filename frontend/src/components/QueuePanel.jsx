import React, { useState } from 'react';
import {
  X,
  Shuffle,
  Trash2,
  FolderPlus,
  GripVertical,
  Play,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ListMusic,
} from 'lucide-react';

export function QueuePanel({
  open,
  onClose,
  queue,
  queueIndex,
  onJumpTo,
  onRemoveFromQueue,
  onReorderQueue,
  onShuffleUpcoming,
  onClearQueue,
  onSaveQueueAsPlaylist,
  downloadJobs,
  isMobileUI = false,
}) {
  const [tab, setTab] = useState('queue'); // 'queue' | 'downloads'
  const [dragIdx, setDragIdx] = useState(null);

  if (!open) return null;

  const activeCount = downloadJobs.filter(
    (j) => j.status !== 'done' && j.status !== 'error'
  ).length;

  return (
    <aside
      style={isMobileUI ? { top: 'calc(env(safe-area-inset-top, 0px) + 4.75rem)' } : undefined}
      className={
        isMobileUI
          ? 'fixed inset-x-3 bottom-36 z-30 liquid-glass-strong rounded-3xl flex flex-col overflow-hidden'
          : 'fixed top-4 right-4 bottom-28 w-[340px] max-w-[calc(100vw-2rem)] z-30 liquid-glass-strong rounded-3xl flex flex-col overflow-hidden'
      }
    >
      {/* Header */}
      <div className="p-4 border-b border-white/12 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-white/8 p-1 rounded-full border border-white/12">
          <button
            onClick={() => setTab('queue')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition ${
              tab === 'queue' ? 'liquid-pill-active text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            Queue ({queue.length})
          </button>
          <button
            onClick={() => setTab('downloads')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition flex items-center gap-1.5 ${
              tab === 'downloads'
                ? 'liquid-pill-active text-white'
                : 'text-white/65 hover:text-white'
            }`}
          >
            Downloads
            {activeCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-cyan-400/30 text-cyan-200 text-[10px] flex items-center justify-center">
                {activeCount}
              </span>
            )}
          </button>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {tab === 'queue' ? (
        <>
          {/* Queue Actions */}
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center gap-2">
            <button
              onClick={onShuffleUpcoming}
              disabled={queue.length < 2}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-40 text-[11px] font-medium text-white/85 flex items-center justify-center gap-1.5 transition"
              title="Shuffle upcoming tracks"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
            <button
              onClick={onSaveQueueAsPlaylist}
              disabled={queue.length === 0}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-40 text-[11px] font-medium text-white/85 flex items-center justify-center gap-1.5 transition"
              title="Save current queue as a new playlist"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Save
            </button>
            <button
              onClick={onClearQueue}
              disabled={queue.length === 0}
              className="py-1.5 px-2.5 rounded-xl bg-white/8 hover:bg-rose-500/20 disabled:opacity-40 text-[11px] font-medium text-white/75 hover:text-rose-200 flex items-center justify-center transition"
              title="Clear queue"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Queue Track List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {queue.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-white/45 px-6">
                <ListMusic className="w-8 h-8 mb-2 opacity-50" />
                <p className="text-xs font-medium">Your queue is empty</p>
                <p className="text-[11px] mt-1 opacity-75">
                  Play a song or click +Queue on any track to build your lineup.
                </p>
              </div>
            ) : (
              queue.map((track, idx) => {
                const isCurrent = idx === queueIndex;
                return (
                  <div
                    key={`${track.video_id}-${idx}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) {
                        onReorderQueue(dragIdx, idx);
                      }
                      setDragIdx(null);
                    }}
                    className={`group flex items-center gap-2.5 p-2 rounded-2xl border transition ${
                      isCurrent
                        ? 'bg-white/16 border-white/35'
                        : 'bg-white/5 border-white/8 hover:bg-white/10'
                    }`}
                  >
                    <GripVertical className="w-3.5 h-3.5 text-white/30 cursor-grab shrink-0" />
                    <button
                      onClick={() => onJumpTo(idx)}
                      className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-white/10"
                    >
                      {track.thumbnail && (
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          className="w-full h-full object-cover"
                        />
                      )}
                      {!isCurrent && (
                        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                          <Play className="w-3.5 h-3.5 text-white fill-white" />
                        </div>
                      )}
                    </button>
                    <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onJumpTo(idx)}>
                      <p className="text-xs font-medium text-white truncate">{track.title}</p>
                      <p className="text-[11px] text-white/50 truncate">{track.artist}</p>
                    </div>
                    <button
                      onClick={() => onRemoveFromQueue(idx)}
                      className="p-1 rounded-full text-white/35 hover:text-rose-300 hover:bg-rose-500/15 opacity-0 group-hover:opacity-100 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* Active & Recent Downloads Tab */
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {downloadJobs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-white/45 px-6">
              <Download className="w-8 h-8 mb-2 opacity-50" />
              <p className="text-xs font-medium">No downloads yet</p>
              <p className="text-[11px] mt-1 opacity-75">
                Save songs to the app for offline playback or export them to files.
              </p>
            </div>
          ) : (
            downloadJobs.map((job) => (
              <div
                key={job.id}
                className="p-3 rounded-2xl bg-white/7 border border-white/12 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{job.title}</p>
                    <p className="text-[11px] text-white/50 truncate">
                      {job.artist} • {job.mode === 'offline' ? 'Save to App' : 'Export File'}
                    </p>
                  </div>
                  {job.status === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  ) : job.status === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-cyan-300 animate-spin shrink-0" />
                  )}
                </div>

                {/* Progress Bar + Exact % */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${job.percent || 0}%`,
                        background:
                          job.status === 'error'
                            ? '#fb7185'
                            : 'linear-gradient(90deg, var(--accent-1), var(--accent-3))',
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-white/85 tabular-nums w-10 text-right">
                    {Math.round(job.percent || 0)}%
                  </span>
                </div>

                {job.error && <p className="text-[10px] text-rose-300">{job.error}</p>}
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}
