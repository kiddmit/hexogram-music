import React, { useEffect, useRef, useState } from 'react';
import { X, Loader2, Mic2 } from 'lucide-react';
import { api } from '../api';

export function LyricsOverlay({ open, onClose, track, currentTime, onSeek, zenMode = false, isMobileUI = false }) {
  const [lyrics, setLyrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const activeLineRef = useRef(null);

  useEffect(() => {
    if (!open || !track) return;
    let cancelled = false;
    setLoading(true);
    setLyrics(null);
    api
      .getLyrics(track)
      .then((data) => {
        if (!cancelled) setLyrics(data);
      })
      .catch(() => {
        if (!cancelled) setLyrics({ synced: false, lines: [], plain: '', source: '' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, track?.video_id]);

  let activeIdx = -1;
  if (lyrics?.synced && lyrics.lines?.length) {
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (currentTime >= lyrics.lines[i].time - 0.15) activeIdx = i;
      else break;
    }
  }

  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIdx]);

  if (!open) return null;

  return (
    <div
      style={
        !zenMode && isMobileUI
          ? { top: 'calc(env(safe-area-inset-top, 0px) + 4.75rem)' }
          : undefined
      }
      className={
        zenMode
          ? 'fixed inset-x-4 top-20 bottom-36 z-20 max-w-2xl mx-auto flex flex-col overflow-hidden pointer-events-auto'
          : isMobileUI
          ? 'fixed inset-x-3 bottom-36 z-30 liquid-glass-strong rounded-3xl flex flex-col overflow-hidden'
          : 'fixed top-4 right-4 bottom-28 w-[380px] max-w-[calc(100vw-2rem)] z-30 liquid-glass-strong rounded-3xl flex flex-col overflow-hidden'
      }
    >
      {!zenMode && (
        <div className="p-4 border-b border-white/12 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Mic2 className="w-4 h-4 text-pink-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {track ? track.title : 'Lyrics'}
              </p>
              {lyrics?.source && (
                <p className="text-[10px] text-white/45">
                  Source: {lyrics.source} {lyrics.synced ? '• Synced' : ''}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-8 space-y-4">
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center text-white/60 gap-2">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="text-xs">Searching online lyrics…</p>
          </div>
        ) : lyrics?.synced && lyrics.lines.length > 0 ? (
          lyrics.lines.map((line, idx) => {
            const isActive = idx === activeIdx;
            const isPast = idx < activeIdx;
            return (
              <button
                key={`${line.time}-${idx}`}
                ref={isActive ? activeLineRef : null}
                onClick={() => onSeek(line.time)}
                className={`block w-full text-left transition-all duration-300 cursor-pointer ${
                  zenMode ? 'text-center' : ''
                } ${
                  isActive
                    ? 'text-xl sm:text-2xl font-bold text-white scale-[1.02] drop-shadow-[0_0_16px_rgba(var(--accent-1-rgb),0.8)]'
                    : isPast
                    ? 'text-sm sm:text-base text-white/35 hover:text-white/70'
                    : 'text-sm sm:text-base text-white/55 hover:text-white/85'
                }`}
              >
                {line.text || '♪'}
              </button>
            );
          })
        ) : lyrics?.plain ? (
          <pre
            className={`whitespace-pre-wrap font-sans text-sm leading-relaxed text-white/80 ${
              zenMode ? 'text-center text-base' : ''
            }`}
          >
            {lyrics.plain}
          </pre>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center text-white/45">
            <Mic2 className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-xs">No lyrics found for this track.</p>
          </div>
        )}
      </div>
    </div>
  );
}
