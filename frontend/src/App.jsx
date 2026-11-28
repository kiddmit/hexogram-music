import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ListMusic,
  Heart,
  Clock,
  HardDriveDownload,
  Plus,
  Link2,
  Play,
  Trash2,
  X,
  Loader2,
  Sparkles,
  CheckCircle2,
  Smartphone,
  Monitor,
  User,
  Download,
  Flame,
  Camera,
  Video,
} from 'lucide-react';
import { api } from './api';
import { HexogramLogo } from './components/HexogramLogo';
import { VisualizerCanvas } from './components/VisualizerCanvas';
import { SearchView } from './components/SearchView';
import { ChartsView } from './components/ChartsView';
import { TrackRow } from './components/TrackRow';
import { QueuePanel } from './components/QueuePanel';
import { LyricsOverlay } from './components/LyricsOverlay';
import { PlayerDock } from './components/PlayerDock';
import { MobilePlayer } from './components/MobilePlayer';
import { RecapView } from './components/RecapView';
import { AccountModal } from './components/AccountModal';
import {
  DEFAULT_PALETTE,
  applyPaletteToCSS,
  extractPaletteFromImage,
} from './utils/colorExtract';
import {
  DEFAULT_FX,
  createReverbImpulse,
  exportTrackWithFx,
} from './utils/audioFx';
import {
  listDeviceOfflineTracks,
  saveTrackOfflineToDevice,
  getDeviceOfflineBlobUrl,
  deleteDeviceOfflineTrack,
} from './utils/offlineDb';

function formatBytes(bytes) {
  if (!bytes) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export default function App() {
  // Navigation & UI Mode (Desktop / Mobile switcher)
  const [view, setView] = useState('search'); // 'search' | 'playlists' | 'recap' | 'offline' | 'favorites' | 'history'
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [uiMode, setUiMode] = useState(() => {
    try {
      return localStorage.getItem('hexogram_ui_mode') || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  // Account State
  const [user, setUser] = useState(null);
  const [dbMode, setDbMode] = useState('sqlite');
  const [showAccountModal, setShowAccountModal] = useState(false);

  const isMobileUI = uiMode === 'mobile' || (uiMode === 'auto' && windowWidth < 768);

  const toggleUiMode = () => {
    const next = isMobileUI ? 'desktop' : 'mobile';
    setUiMode(next);
    try {
      localStorage.setItem('hexogram_ui_mode', next);
    } catch {}
  };

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Library Data (Stored Locally in SQLite)
  const [playlists, setPlaylists] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [history, setHistory] = useState([]);
  const [offlineTracks, setOfflineTracks] = useState([]);
  const [savedFilters, setSavedFilters] = useState([]);
  const [downloadJobs, setDownloadJobs] = useState([]);
  const [mobileUrl, setMobileUrl] = useState('');

  // Queue & Playback State
  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'
  const [fx, setFx] = useState(DEFAULT_FX);
  const [fxExportProgress, setFxExportProgress] = useState({
    active: false,
    percent: 0,
    label: '',
  });
  const [abLoop, setAbLoop] = useState({ a: null, b: null });
  const [sleepEndTs, setSleepEndTs] = useState(null);
  const [sleepRemaining, setSleepRemaining] = useState('');

  // Loading Progress Bar State
  const [loadState, setLoadState] = useState({
    loading: false,
    percent: 100,
    label: '',
    source: 'stream',
  });

  // UI Overlays & Visualizer
  const [vizMode, setVizMode] = useState('aurora');
  const [palette, setPalette] = useState(DEFAULT_PALETTE);
  const [zenMode, setZenMode] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [toast, setToast] = useState(null);
  const coverInputRef = useRef(null);
  const offlineBlobUrlRef = useRef(null);

  // Modals
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [plDragIdx, setPlDragIdx] = useState(null);

  // Audio & Web Audio Refs
  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const fxNodesRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytHostRef = useRef(null);
  const [useYtEmbed, setUseYtEmbed] = useState(false);
  const useYtEmbedRef = useRef(false);
  const handleNextRef = useRef(null);
  const searchInputRef = useRef(null);
  const exportedJobsRef = useRef(new Set());
  const loadTimerRef = useRef(null);
  const playSessionRef = useRef({ videoId: null, seconds: 0, logged: false, track: null });

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;

  const favoriteIds = useMemo(() => new Set(favorites.map((t) => t.video_id)), [favorites]);
  const offlineIds = useMemo(() => new Set(offlineTracks.map((t) => t.video_id)), [offlineTracks]);

  const downloadsByVideo = useMemo(() => {
    const map = {};
    for (const j of downloadJobs) {
      if (!map[j.video_id]) map[j.video_id] = j;
    }
    return map;
  }, [downloadJobs]);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Load local library on mount (with automatic browser localStorage restore for ephemeral cloud hosting)
  const refreshLibrary = useCallback(async () => {
    try {
      const [pls, favs, hist, deviceOff, filts, dls, net] = await Promise.all([
        api.getPlaylists().catch(() => ({ playlists: [] })),
        api.getFavorites().catch(() => ({ tracks: [] })),
        api.getHistory().catch(() => ({ tracks: [] })),
        listDeviceOfflineTracks(),
        api.getSavedFilters().catch(() => ({ filters: [] })),
        api.getDownloads().catch(() => ({ jobs: [] })),
        api.networkInfo().catch(() => ({})),
      ]);

      let loadedPlaylists = pls.playlists || [];
      let loadedFavorites = favs.tracks || [];
      let loadedFilters = filts.filters || [];

      // If running on a freshly restarted cloud container (empty DB), auto-restore from browser backup
      if (loadedPlaylists.length === 0 && loadedFavorites.length === 0) {
        try {
          const raw = localStorage.getItem('hexogram_backup_v1');
          if (raw) {
            const backup = JSON.parse(raw);
            if (Array.isArray(backup.playlists) && backup.playlists.length > 0) {
              const restored = [];
              for (const p of backup.playlists) {
                const c = await api.createPlaylist({
                  name: p.name,
                  description: p.description || '',
                  cover_url: p.cover_url || '',
                  tracks: p.tracks || [],
                });
                restored.push(c);
              }
              loadedPlaylists = restored;
            }
            if (Array.isArray(backup.favorites) && backup.favorites.length > 0) {
              for (const t of backup.favorites) await api.addFavorite(t);
              loadedFavorites = backup.favorites;
            }
            if (Array.isArray(backup.savedFilters) && backup.savedFilters.length > 0) {
              const restoredF = [];
              for (const f of backup.savedFilters) {
                restoredF.push(await api.createSavedFilter(f));
              }
              loadedFilters = restoredF;
            }
          }
        } catch {}
      }

      setPlaylists(loadedPlaylists);
      setFavorites(loadedFavorites);
      setHistory(hist.tracks || []);
      setOfflineTracks(deviceOff || []);
      setSavedFilters(loadedFilters);
      setDownloadJobs(dls.jobs || []);
      if (net?.mobile_url) setMobileUrl(net.mobile_url);
    } catch {}
  }, []);

  // Keep a lightweight backup in browser localStorage so playlists & favorites survive cloud restarts
  useEffect(() => {
    if (playlists.length === 0 && favorites.length === 0 && savedFilters.length === 0) return;
    try {
      localStorage.setItem(
        'hexogram_backup_v1',
        JSON.stringify({ playlists, favorites, savedFilters })
      );
    } catch {}
  }, [playlists, favorites, savedFilters]);

  // Load account + library on mount
  useEffect(() => {
    api
      .authMe()
      .then((res) => {
        setUser(res.user || null);
        if (res.db_mode) setDbMode(res.db_mode);
      })
      .catch(() => {})
      .finally(() => {
        refreshLibrary();
      });
    applyPaletteToCSS(DEFAULT_PALETTE);
  }, [refreshLibrary]);

  // Listening session tracker for Recaps (logs plays once listened >= 10s)
  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    if (playSessionRef.current.videoId !== currentTrack.video_id) {
      playSessionRef.current = {
        videoId: currentTrack.video_id,
        seconds: 0,
        logged: false,
        track: currentTrack,
      };
    }
    const id = setInterval(() => {
      const sess = playSessionRef.current;
      if (sess.videoId !== currentTrack.video_id) return;
      sess.seconds += 1;
      if (!sess.logged && sess.seconds >= 10) {
        sess.logged = true;
        api
          .logPlay({
            track: currentTrack,
            seconds_listened: Math.max(30, Math.round(duration || currentTrack.duration_seconds || 180)),
            fx_preset: fx.preset || 'flat',
            viz_mode: vizMode,
          })
          .catch(() => {});
      }
    }, 1000);
    return () => clearInterval(id);
  }, [currentTrack?.video_id, isPlaying, duration, fx.preset, vizMode]);

  // Poll active downloads for real-time % progress
  useEffect(() => {
    const hasActive = downloadJobs.some(
      (j) => j.status === 'starting' || j.status === 'downloading' || j.status === 'processing'
    );
    if (!hasActive) return;

    const id = setInterval(async () => {
      try {
        const res = await api.getDownloads();
        const jobs = res.jobs || [];
        setDownloadJobs(jobs);

        let offlineCompleted = false;
        for (const job of jobs) {
          if (job.status === 'done' && !exportedJobsRef.current.has(job.id)) {
            exportedJobsRef.current.add(job.id);
            if (job.mode === 'export') {
              // Trigger browser file download automatically
              const a = document.createElement('a');
              a.href = api.exportFileUrl(job.id);
              a.download = job.filename || `${job.title}.mp4`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              notify(`Exported MP4: ${job.title}`);
            } else {
              offlineCompleted = true;
              notify(`Saved offline: ${job.title}`);
            }
          }
        }
        if (offlineCompleted) {
          const off = await api.getOffline();
          setOfflineTracks(off.tracks || []);
        }
      } catch {}
    }, 450);

    return () => clearInterval(id);
  }, [downloadJobs, notify]);

  // Initialize Web Audio API Graph (3-Band EQ + Echo + Reverb + Compressor + Analyser)
  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.82;

    // 3-band EQ
    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 110;
    bass.gain.value = 0;

    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1000;
    mid.Q.value = 1.0;
    mid.gain.value = 0;

    const treble = ctx.createBiquadFilter();
    treble.type = 'highshelf';
    treble.frequency.value = 4500;
    treble.gain.value = 0;

    // Dry path
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1.0;

    // Echo path (Delay + Feedback + Wet)
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.38;
    const echoWet = ctx.createGain();
    echoWet.gain.value = 0.0;

    // Reverb path
    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, 2.6, 2.8);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.0;

    // Gentle limiter so Bass Boost never clips
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -3;
    compressor.ratio.value = 6;

    source.connect(bass);
    bass.connect(mid);
    mid.connect(treble);

    treble.connect(dryGain);
    dryGain.connect(compressor);

    treble.connect(delay);
    delay.connect(echoFeedback);
    echoFeedback.connect(delay);
    delay.connect(echoWet);
    echoWet.connect(compressor);

    treble.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(compressor);

    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    audioCtxRef.current = ctx;
    analyserRef.current = analyser;
    fxNodesRef.current = { bass, mid, treble, dryGain, echoWet, reverbWet };
  }, []);

  // Load official YouTube IFrame API once for seamless fallback when cloud stream is blocked
  const ensureYtPlayer = useCallback(() => {
    return new Promise((resolve) => {
      if (ytPlayerRef.current) {
        resolve(ytPlayerRef.current);
        return;
      }
      const init = () => {
        if (ytPlayerRef.current || !ytHostRef.current || !window.YT?.Player) {
          resolve(ytPlayerRef.current);
          return;
        }
        ytPlayerRef.current = new window.YT.Player(ytHostRef.current, {
          height: '1',
          width: '1',
          playerVars: {
            autoplay: 1,
            controls: 0,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: (ev) => resolve(ev.target),
            onStateChange: (ev) => {
              const st = ev.data;
              if (st === 1) {
                // PLAYING
                setIsPlaying(true);
                setLoadState({ loading: false, percent: 100, label: '', source: 'yt_embed' });
                const d = ev.target.getDuration?.();
                if (d && isFinite(d)) setDuration(d);
              } else if (st === 2) {
                // PAUSED
                setIsPlaying(false);
              } else if (st === 0) {
                // ENDED
                handleNextRef.current?.();
              }
            },
            onError: () => {
              setLoadState({ loading: false, percent: 100, label: '', source: 'yt_embed' });
              setIsPlaying(false);
              notify('Could not play this track');
            },
          },
        });
      };

      if (window.YT?.Player) {
        init();
        return;
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        init();
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
    });
  }, [notify]);

  // Poll YouTube IFrame time when in embed fallback mode
  useEffect(() => {
    useYtEmbedRef.current = useYtEmbed;
    if (!useYtEmbed) return;
    const id = setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function') return;
      const t = p.getCurrentTime();
      const d = p.getDuration?.();
      if (isFinite(t)) {
        setCurrentTime(t);
        if (abLoop.a !== null && abLoop.b !== null && t >= abLoop.b) {
          p.seekTo(abLoop.a, true);
        }
      }
      if (d && isFinite(d) && d > 0) setDuration(d);
    }, 350);
    return () => clearInterval(id);
  }, [useYtEmbed, abLoop]);

  // Apply Live Equalizer, Echo, Reverb & Speed FX
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = fx.speed;
      if ('preservesPitch' in audio) {
        audio.preservesPitch = fx.preservePitch;
      }
    }
    if (useYtEmbedRef.current && ytPlayerRef.current?.setPlaybackRate) {
      try {
        ytPlayerRef.current.setPlaybackRate(fx.speed);
      } catch {}
    }
    const nodes = fxNodesRef.current;
    if (nodes) {
      nodes.bass.gain.value = fx.bass;
      nodes.mid.gain.value = fx.mid;
      nodes.treble.gain.value = fx.treble;
      nodes.echoWet.gain.value = fx.echo;
      nodes.reverbWet.gain.value = fx.reverb;
      nodes.dryGain.gain.value = Math.max(0.45, 1 - fx.reverb * 0.35);
    }
  }, [fx]);

  // Extract album-art palette whenever current track changes
  useEffect(() => {
    if (!currentTrack?.thumbnail) {
      setPalette(DEFAULT_PALETTE);
      applyPaletteToCSS(DEFAULT_PALETTE);
      return;
    }
    let cancelled = false;
    extractPaletteFromImage(currentTrack.thumbnail).then((pal) => {
      if (!cancelled) {
        setPalette(pal);
        applyPaletteToCSS(pal);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.video_id]);

  // Load & Play currentTrack with visible % progress
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    let cancelled = false;
    clearInterval(loadTimerRef.current);
    setAbLoop({ a: null, b: null });
    setCurrentTime(0);
    setDuration(currentTrack.duration_seconds || 0);

    const isLocalOffline = offlineIds.has(currentTrack.video_id);

    const loadTrack = async () => {
      // Stop any previous YouTube embed playback first
      try {
        ytPlayerRef.current?.stopVideo?.();
      } catch {}

      let streamReady = false;
      let offlineBlobUrl = null;
      if (isLocalOffline) {
        offlineBlobUrl = await getDeviceOfflineBlobUrl(currentTrack.video_id);
      }

      if (offlineBlobUrl) {
        streamReady = true;
        setUseYtEmbed(false);
        setLoadState({
          loading: true,
          percent: 95,
          label: 'Instant Offline Play',
          source: 'offline',
        });
      } else {
        setLoadState({
          loading: true,
          percent: 12,
          label: 'Resolving YouTube Music stream',
          source: 'stream',
        });
        loadTimerRef.current = setInterval(() => {
          setLoadState((prev) =>
            prev.loading && prev.percent < 42
              ? { ...prev, percent: Math.min(42, prev.percent + 5) }
              : prev
          );
        }, 180);

        try {
          await api.streamInfo(currentTrack.video_id);
          streamReady = true;
        } catch {
          streamReady = false;
        }
        clearInterval(loadTimerRef.current);
        if (cancelled) return;
      }

      // If direct audio stream failed (e.g. cloud IP bot check on Render), seamlessly use official YouTube Player
      if (!streamReady) {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
        }
        setUseYtEmbed(true);
        setLoadState({
          loading: true,
          percent: 72,
          label: 'Switching to YouTube Player',
          source: 'yt_embed',
        });
        const player = await ensureYtPlayer();
        if (cancelled || !player) return;
        try {
          player.setVolume(muted ? 0 : Math.round(volume * 100));
          player.loadVideoById(currentTrack.video_id);
          player.playVideo();
          api.addHistory(currentTrack).then(() => {
            api.getHistory().then((h) => setHistory(h.tracks || [])).catch(() => {});
          }).catch(() => {});
        } catch {
          setLoadState({ loading: false, percent: 100, label: '', source: 'yt_embed' });
        }
        return;
      }

      setUseYtEmbed(false);
      if (!isLocalOffline) {
        setLoadState({
          loading: true,
          percent: 55,
          label: 'Buffering audio',
          source: 'stream',
        });
      }

      if (cancelled) return;
      ensureAudioGraph();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }

      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
        offlineBlobUrlRef.current = null;
      }
      if (offlineBlobUrl) {
        offlineBlobUrlRef.current = offlineBlobUrl;
        audio.src = offlineBlobUrl;
      } else {
        audio.src = api.streamUrl(currentTrack.video_id);
      }
      audio.volume = muted ? 0 : volume;
      audio.playbackRate = fx.speed;
      if ('preservesPitch' in audio) audio.preservesPitch = fx.preservePitch;
      if (fxNodesRef.current) {
        fxNodesRef.current.bass.gain.value = fx.bass;
        fxNodesRef.current.mid.gain.value = fx.mid;
        fxNodesRef.current.treble.gain.value = fx.treble;
        fxNodesRef.current.echoWet.gain.value = fx.echo;
        fxNodesRef.current.reverbWet.gain.value = fx.reverb;
        fxNodesRef.current.dryGain.gain.value = Math.max(0.45, 1 - fx.reverb * 0.35);
      }
      audio.load();

      try {
        await audio.play();
        if (!cancelled) {
          setIsPlaying(true);
          api.addHistory(currentTrack).then(() => {
            api.getHistory().then((h) => setHistory(h.tracks || [])).catch(() => {});
          }).catch(() => {});
        }
      } catch {
        if (!cancelled) setIsPlaying(false);
      }

      // Pre-fetch next track in queue for faster transitions
      const nextTrack = queue[queueIndex + 1];
      if (nextTrack && !offlineIds.has(nextTrack.video_id)) {
        api.streamInfo(nextTrack.video_id).catch(() => {});
      }
    };

    loadTrack();
    return () => {
      cancelled = true;
      clearInterval(loadTimerRef.current);
    };
  }, [currentTrack?.video_id]);

  // Sync volume & mute
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
    if (ytPlayerRef.current?.setVolume) {
      try {
        ytPlayerRef.current.setVolume(muted ? 0 : Math.round(volume * 100));
      } catch {}
    }
  }, [volume, muted]);

  // Sleep Timer Countdown
  useEffect(() => {
    if (!sleepEndTs) {
      setSleepRemaining('');
      return;
    }
    const id = setInterval(() => {
      const rem = sleepEndTs - Date.now();
      if (rem <= 0) {
        setSleepEndTs(null);
        setSleepRemaining('');
        if (audioRef.current) audioRef.current.pause();
        setIsPlaying(false);
        notify('Sleep timer paused playback');
      } else {
        const mins = Math.ceil(rem / 60000);
        setSleepRemaining(`${mins}m left`);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [sleepEndTs, notify]);

  // Media Session API (Global Keyboard/Headphone Media Keys)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album || 'Hexogram Music',
      artwork: currentTrack.thumbnail
        ? [{ src: currentTrack.thumbnail, sizes: '544x544', type: 'image/jpeg' }]
        : [],
    });
    navigator.mediaSession.setActionHandler('play', () => handleTogglePlay());
    navigator.mediaSession.setActionHandler('pause', () => handleTogglePlay());
    navigator.mediaSession.setActionHandler('previoustrack', () => handlePrev());
    navigator.mediaSession.setActionHandler('nexttrack', () => handleNext());
  }, [currentTrack, queueIndex, queue.length]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === '/') {
        e.preventDefault();
        setView('search');
        setZenMode(false);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'z' || e.key === 'Z') {
        setZenMode((v) => !v);
      } else if (e.key === 'ArrowRight' && audioRef.current) {
        audioRef.current.currentTime = Math.min(duration, audioRef.current.currentTime + 5);
      } else if (e.key === 'ArrowLeft' && audioRef.current) {
        audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Audio Element Event Handlers
  const updateBufferProgress = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const dur = audio.duration;
    if (dur && isFinite(dur) && audio.buffered.length > 0) {
      const end = audio.buffered.end(audio.buffered.length - 1);
      const pct = Math.min(100, Math.round((end / dur) * 100));
      setLoadState((prev) => ({
        ...prev,
        percent: Math.max(prev.percent, pct),
        loading: audio.readyState < 3 && pct < 100,
      }));
    }
  };

  const handleTogglePlay = () => {
    if (!currentTrack) return;
    if (useYtEmbedRef.current && ytPlayerRef.current) {
      if (isPlaying) {
        ytPlayerRef.current.pauseVideo?.();
        setIsPlaying(false);
      } else {
        ytPlayerRef.current.playVideo?.();
        setIsPlaying(true);
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (audio.paused) {
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handlePlayTrack = (track) => {
    if (currentTrack?.video_id === track.video_id) {
      handleTogglePlay();
      return;
    }
    const existingIdx = queue.findIndex((t) => t.video_id === track.video_id);
    if (existingIdx !== -1) {
      setQueueIndex(existingIdx);
    } else {
      const nextQueue = [...queue];
      const insertAt = queueIndex >= 0 ? queueIndex + 1 : 0;
      nextQueue.splice(insertAt, 0, track);
      setQueue(nextQueue);
      setQueueIndex(insertAt);
    }
  };

  const handlePlayList = (tracks, startIndex = 0) => {
    if (!tracks.length) return;
    setQueue([...tracks]);
    setQueueIndex(startIndex);
  };

  const handlePrev = () => {
    if (!queue.length) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const prevIdx = queueIndex > 0 ? queueIndex - 1 : repeatMode === 'all' ? queue.length - 1 : 0;
    setQueueIndex(prevIdx);
  };

  const handleNext = () => {
    if (!queue.length) return;
    if (shuffle && queue.length > 1) {
      let rand = Math.floor(Math.random() * queue.length);
      if (rand === queueIndex) rand = (rand + 1) % queue.length;
      setQueueIndex(rand);
      return;
    }
    if (queueIndex + 1 < queue.length) {
      setQueueIndex(queueIndex + 1);
    } else if (repeatMode === 'all') {
      setQueueIndex(0);
    } else {
      setIsPlaying(false);
    }
  };

  handleNextRef.current = handleNext;

  const handleSeek = (val) => {
    if (useYtEmbedRef.current && ytPlayerRef.current?.seekTo) {
      ytPlayerRef.current.seekTo(val, true);
      setCurrentTime(val);
      return;
    }
    if (audioRef.current) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  // Queue Operations
  const handlePlayNext = (track) => {
    const nextQueue = [...queue];
    const insertAt = queueIndex >= 0 ? queueIndex + 1 : 0;
    nextQueue.splice(insertAt, 0, track);
    setQueue(nextQueue);
    if (queueIndex === -1) setQueueIndex(0);
    notify(`Playing next: ${track.title}`);
  };

  const handleAddToQueue = (track) => {
    setQueue((prev) => [...prev, track]);
    if (queueIndex === -1) setQueueIndex(0);
    notify(`Added to queue: ${track.title}`);
  };

  const handleRemoveFromQueue = (idx) => {
    setQueue((prev) => prev.filter((_, i) => i !== idx));
    if (idx < queueIndex) setQueueIndex((i) => i - 1);
    else if (idx === queueIndex) {
      if (queue.length <= 1) {
        setQueueIndex(-1);
        setIsPlaying(false);
        if (audioRef.current) audioRef.current.pause();
      } else if (idx >= queue.length - 1) {
        setQueueIndex(queue.length - 2);
      }
    }
  };

  const handleReorderQueue = (fromIdx, toIdx) => {
    setQueue((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    if (fromIdx === queueIndex) setQueueIndex(toIdx);
    else if (fromIdx < queueIndex && toIdx >= queueIndex) setQueueIndex((i) => i - 1);
    else if (fromIdx > queueIndex && toIdx <= queueIndex) setQueueIndex((i) => i + 1);
  };

  const handleShuffleUpcoming = () => {
    if (queue.length < 2) return;
    setQueue((prev) => {
      const head = prev.slice(0, queueIndex + 1);
      const tail = prev.slice(queueIndex + 1);
      for (let i = tail.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tail[i], tail[j]] = [tail[j], tail[i]];
      }
      return [...head, ...tail];
    });
    notify('Shuffled upcoming queue');
  };

  const handleSaveQueueAsPlaylist = async () => {
    if (!queue.length) return;
    const name = `Queue Mix (${new Date().toLocaleDateString()})`;
    try {
      const created = await api.createPlaylist({ name, description: 'Saved from queue', tracks: queue });
      setPlaylists((prev) => [created, ...prev]);
      notify(`Saved playlist "${name}"`);
    } catch {}
  };

  // Radio ("More Like This")
  const handleStartRadio = async (track) => {
    notify(`Building radio from ${track.title}…`);
    try {
      const res = await api.getRadio(track.video_id);
      const radioTracks = [track, ...(res.tracks || [])];
      setQueue(radioTracks);
      setQueueIndex(0);
      setShowQueue(true);
      notify(`Started Radio (${radioTracks.length} tracks)`);
    } catch {
      notify('Could not load radio tracks');
    }
  };

  // Two-Mode Downloading (Device-Private IndexedDB Offline + MP4 File Export)
  const handleDownloadOffline = async (track) => {
    const jobId = `off-${Date.now()}-${track.video_id}`;
    setDownloadJobs((prev) => [
      {
        id: jobId,
        video_id: track.video_id,
        mode: 'offline',
        title: track.title,
        artist: track.artist,
        status: 'downloading',
        percent: 5,
        error: '',
      },
      ...prev,
    ]);
    notify(`Saving "${track.title}" to device for offline play…`);
    try {
      await saveTrackOfflineToDevice(track, (pct) => {
        setDownloadJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? { ...j, percent: pct, status: pct >= 100 ? 'done' : 'downloading' }
              : j
          )
        );
      });
      const updated = await listDeviceOfflineTracks();
      setOfflineTracks(updated);
      notify(`Saved offline on this device: ${track.title}`);
    } catch (err) {
      setDownloadJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? { ...j, status: 'error', error: err.message || 'Offline save failed' }
            : j
        )
      );
      notify('Offline save failed (cloud stream may be blocked by YouTube)');
    }
  };

  const handleExportFile = async (track) => {
    try {
      const job = await api.startDownload(track, 'export');
      setDownloadJobs((prev) => [job, ...prev]);
      notify(`Exporting "${track.title}" to MP4…`);
    } catch {
      notify('Failed to start file export');
    }
  };

  const handleExportWithFx = async (track) => {
    if (fxExportProgress.active) return;
    const jobId = `fx-${Date.now()}`;
    const initJob = {
      id: jobId,
      video_id: track.video_id,
      mode: 'export',
      title: `${track.title} (FX)`,
      artist: track.artist,
      status: 'downloading',
      percent: 5,
      error: '',
    };
    setDownloadJobs((prev) => [initJob, ...prev]);
    setFxExportProgress({ active: true, percent: 5, label: 'Preparing' });
    notify(`Rendering FX & exporting "${track.title}" (.mp4)…`);

    try {
      await exportTrackWithFx(track, fx, ({ percent, label }) => {
        setFxExportProgress({ active: percent < 100, percent, label });
        setDownloadJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? { ...j, percent, status: percent >= 100 ? 'done' : 'downloading' }
              : j
          )
        );
      });
      notify(`Exported with FX: ${track.title}.mp4`);
    } catch (err) {
      setDownloadJobs((prev) =>
        prev.map((j) =>
          j.id === jobId ? { ...j, status: 'error', error: err.message || 'FX export failed' } : j
        )
      );
      notify(err.message || 'FX export failed');
    } finally {
      setFxExportProgress({ active: false, percent: 0, label: '' });
    }
  };

  const handleDeleteOffline = async (track) => {
    await deleteDeviceOfflineTrack(track.video_id);
    setOfflineTracks((prev) => prev.filter((t) => t.video_id !== track.video_id));
    notify(`Removed offline file: ${track.title}`);
  };

  const handleSavePlaylistOffline = async (playlist) => {
    const toDownload = (playlist.tracks || []).filter((t) => !offlineIds.has(t.video_id));
    if (toDownload.length === 0) {
      notify('All tracks in this playlist are already saved offline!');
      return;
    }
    notify(`Saving ${toDownload.length} tracks offline to this device…`);
    for (const track of toDownload) {
      await handleDownloadOffline(track);
    }
  };

  const handleUploadPlaylistCover = async (playlist, file) => {
    if (!file || !playlist) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const size = 400;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        try {
          const updated = await api.updatePlaylist(playlist.id, { cover_url: dataUrl });
          setPlaylists((prev) => prev.map((p) => (p.id === playlist.id ? updated : p)));
          notify('Updated playlist cover!');
        } catch {
          notify('Could not update playlist cover');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleToggleVideo = () => {
    setShowVideo((prev) => {
      const next = !prev;
      if (next) {
        // Pause background audio so video player audio doesn't overlap
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
          setIsPlaying(false);
        }
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
      }
      return next;
    });
  };

  const handleExportPlaylistZip = async (playlist) => {
    if (!playlist.tracks?.length) return;
    try {
      const job = await api.startPlaylistZipDownload(playlist.name, playlist.tracks);
      setDownloadJobs((prev) => [job, ...prev]);
      setShowQueue(true);
      notify(`Exporting "${playlist.name}" (${playlist.tracks.length} tracks) as ZIP…`);
    } catch {
      notify('Failed to start playlist ZIP export');
    }
  };

  // Favorites, Playlists & Filters
  const handleToggleFavorite = async (track) => {
    if (favoriteIds.has(track.video_id)) {
      await api.removeFavorite(track.video_id);
      setFavorites((prev) => prev.filter((t) => t.video_id !== track.video_id));
    } else {
      await api.addFavorite(track);
      setFavorites((prev) => [track, ...prev]);
    }
  };

  const handleCreatePlaylist = async (e) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const created = await api.createPlaylist({ name: newPlName, description: newPlDesc });
    setPlaylists((prev) => [created, ...prev]);
    setNewPlName('');
    setNewPlDesc('');
    setShowCreatePlaylist(false);
    setSelectedPlaylistId(created.id);
    setView('playlists');
    notify(`Created playlist "${created.name}"`);
  };

  const handleImportPlaylist = async (e) => {
    e.preventDefault();
    if (!importUrl.trim()) return;
    setImporting(true);
    try {
      const data = await api.importPlaylist(importUrl);
      const created = await api.createPlaylist({
        name: data.title || 'Imported Playlist',
        description: data.description || 'Imported from YouTube Music',
        cover_url: data.cover_url || '',
        tracks: data.tracks || [],
      });
      setPlaylists((prev) => [created, ...prev]);
      setImportUrl('');
      setShowImportModal(false);
      setSelectedPlaylistId(created.id);
      setView('playlists');
      notify(`Imported "${created.name}" (${created.track_count} tracks)`);
    } catch (err) {
      notify(err.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleAddToPlaylist = async (playlistId, track) => {
    const updated = await api.addTrackToPlaylist(playlistId, track);
    setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
    notify(`Added to "${updated.name}"`);
  };

  const handleRemoveFromPlaylist = async (playlistId, track) => {
    const updated = await api.removeTrackFromPlaylist(playlistId, track.id || track.video_id);
    setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
  };

  const handleDeletePlaylist = async (playlistId) => {
    await api.deletePlaylist(playlistId);
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    if (selectedPlaylistId === playlistId) setSelectedPlaylistId(null);
    notify('Playlist deleted');
  };

  const handleReorderPlaylistTrack = async (playlist, fromIdx, toIdx) => {
    const nextTracks = [...playlist.tracks];
    const [moved] = nextTracks.splice(fromIdx, 1);
    nextTracks.splice(toIdx, 0, moved);
    setPlaylists((prev) =>
      prev.map((p) => (p.id === playlist.id ? { ...p, tracks: nextTracks } : p))
    );
    await api.reorderPlaylist(
      playlist.id,
      nextTracks.map((t) => t.id)
    );
  };

  const handleSaveFilter = async (payload) => {
    const created = await api.createSavedFilter(payload);
    setSavedFilters((prev) => [created, ...prev]);
    notify(`Saved filter "${created.name}"`);
  };

  const handleDeleteFilter = async (id) => {
    await api.deleteSavedFilter(id);
    setSavedFilters((prev) => prev.filter((f) => f.id !== id));
  };

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;
  const totalOfflineBytes = offlineTracks.reduce((acc, t) => acc + (t.file_size || 0), 0);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden select-none">
      {/* Hidden YouTube Official IFrame Fallback Host (used automatically when cloud direct stream is blocked) */}
      <div className="fixed -left-[9999px] -top-[9999px] w-1 h-1 opacity-0 pointer-events-none">
        <div ref={ytHostRef} />
      </div>

      {/* Hidden Audio Element (connected to Web Audio API) */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        onError={() => {
          if (currentTrack && !useYtEmbedRef.current) {
            setUseYtEmbed(true);
            ensureYtPlayer().then((player) => {
              if (!player) return;
              player.setVolume(muted ? 0 : Math.round(volume * 100));
              player.loadVideoById(currentTrack.video_id);
              player.playVideo();
            });
          } else {
            setLoadState({ loading: false, percent: 100, label: '', source: 'stream' });
          }
        }}
        onTimeUpdate={(e) => {
          const t = e.target.currentTime;
          setCurrentTime(t);
          if (abLoop.a !== null && abLoop.b !== null && t >= abLoop.b) {
            e.target.currentTime = abLoop.a;
          }
        }}
        onLoadedMetadata={(e) => {
          if (isFinite(e.target.duration)) setDuration(e.target.duration);
          updateBufferProgress();
        }}
        onProgress={updateBufferProgress}
        onCanPlay={() => {
          setLoadState((prev) => ({
            ...prev,
            loading: false,
            percent: Math.max(prev.percent, 90),
          }));
          updateBufferProgress();
        }}
        onCanPlayThrough={() => {
          setLoadState((prev) => ({ ...prev, loading: false, percent: 100 }));
        }}
        onWaiting={() => {
          setLoadState((prev) => ({ ...prev, loading: true, label: 'Buffering audio' }));
        }}
        onPlaying={() => {
          setIsPlaying(true);
          setLoadState((prev) => ({ ...prev, loading: false }));
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          if (repeatMode === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else {
            handleNext();
          }
        }}
      />

      {/* Fullscreen Reactive Audio Visualizer Background */}
      <VisualizerCanvas
        analyserRef={analyserRef}
        mode={vizMode}
        palette={palette}
        isPlaying={isPlaying}
      />

      {/* Subtle Vignette for Crisp Glass Legibility */}
      <div
        className="fixed inset-0 pointer-events-none z-[1]"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(5,6,12,0.12) 0%, rgba(5,6,12,0.58) 100%)',
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 liquid-glass-strong rounded-full px-4 py-2 text-xs font-medium text-white flex items-center gap-2 shadow-2xl">
          <Sparkles className="w-3.5 h-3.5 text-pink-300" />
          {toast}
        </div>
      )}

      {/* Zen Fullscreen Mode Header */}
      {zenMode && (
        <div className="fixed top-6 inset-x-0 z-20 flex flex-col items-center pointer-events-none px-4">
          <div className="liquid-pill rounded-full px-4 py-1.5 flex items-center gap-2.5">
            <HexogramLogo size={24} isPlaying={isPlaying} />
            <span className="text-xs font-semibold tracking-wide font-display text-white/95">
              Hexogram Music
            </span>
          </div>
          {currentTrack && !showLyrics && (
            <div className="mt-14 text-center max-w-lg">
              {currentTrack.thumbnail && (
                <img
                  src={currentTrack.thumbnail}
                  alt={currentTrack.title}
                  className="w-44 h-44 mx-auto rounded-[30px] object-cover border border-white/25 shadow-[0_24px_80px_rgba(0,0,0,0.65)] mb-5"
                />
              )}
              <h1 className="text-2xl sm:text-3xl font-bold font-display text-white drop-shadow-lg">
                {currentTrack.title}
              </h1>
              <p className="text-sm text-white/70 mt-1">{currentTrack.artist}</p>
            </div>
          )}
        </div>
      )}

      {/* Main Workspace (Hidden in Zen Mode) */}
      {!zenMode && (
        <div
          className={`relative z-10 h-full flex gap-3 sm:gap-4 px-3 sm:p-4 max-w-[1600px] mx-auto ${
            isMobileUI ? 'pt-safe pb-36 flex-col' : 'py-3 sm:py-4 pb-28'
          }`}
        >
          {/* Left Floating Liquid Glass Sidebar (Desktop UI Mode) */}
          {!isMobileUI && (
            <aside className="flex flex-col w-64 shrink-0 liquid-glass rounded-3xl p-4 overflow-hidden">
              {/* Brand Header */}
              <div className="flex items-center justify-between gap-2 px-1 pb-4 border-b border-white/12">
                <div className="flex items-center gap-3">
                  <HexogramLogo size={42} isPlaying={isPlaying} />
                  <div>
                    <h1 className="text-base font-bold tracking-tight font-display text-white leading-tight">
                      Hexogram
                    </h1>
                    <p className="text-[11px] text-white/50 tracking-wider uppercase">Music</p>
                  </div>
                </div>
                <button
                  onClick={toggleUiMode}
                  className="p-2 rounded-xl bg-white/8 hover:bg-white/16 text-white/70 hover:text-white transition"
                  title="Switch to Mobile UI"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              </div>

              {/* Account Pill */}
              <button
                onClick={() => setShowAccountModal(true)}
                className="mt-3 w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/12 transition text-left cursor-pointer"
              >
                <div
                  className="w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold text-white shrink-0"
                  style={{ background: user?.avatar_color || 'rgba(255,255,255,0.16)' }}
                >
                  {user ? (user.display_name || user.username)[0].toUpperCase() : <User className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">
                    {user ? user.display_name : 'Guest Mode'}
                  </p>
                  <p className="text-[10px] text-white/50 truncate">
                    {user ? `@${user.username}` : 'Sign in to sync'}
                  </p>
                </div>
              </button>

              {/* Primary Navigation */}
              <nav className="mt-3 space-y-1">
                {[
                  { id: 'search', label: 'Search & Discover', icon: Search },
                  { id: 'charts', label: 'Charts', icon: Flame },
                  { id: 'playlists', label: 'Playlists', icon: ListMusic, count: playlists.length },
                  { id: 'recap', label: 'Recap', icon: Sparkles },
                  {
                    id: 'offline',
                    label: 'Offline Library',
                    icon: HardDriveDownload,
                    count: offlineTracks.length,
                  },
                  { id: 'favorites', label: 'Favorites', icon: Heart, count: favorites.length },
                  { id: 'history', label: 'Recently Played', icon: Clock, count: history.length },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setView(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'liquid-pill-active text-white'
                          : 'text-white/70 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/12 text-white/80">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Quick Playlists List */}
              <div className="mt-4 pt-3 border-t border-white/12 flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
                    Your Playlists
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setShowImportModal(true)}
                      className="p-1 rounded-full text-white/55 hover:text-white hover:bg-white/12 transition"
                      title="Import YouTube Playlist URL"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setShowCreatePlaylist(true)}
                      className="p-1 rounded-full text-white/55 hover:text-white hover:bg-white/12 transition"
                      title="Create New Playlist"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                  {playlists.length === 0 ? (
                    <p className="text-[11px] text-white/40 px-2 py-2">
                      No playlists yet. Click + to create one or import from YT Music.
                    </p>
                  ) : (
                    playlists.map((pl) => (
                      <button
                        key={pl.id}
                        onClick={() => {
                          setSelectedPlaylistId(pl.id);
                          setView('playlists');
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs truncate transition cursor-pointer ${
                          view === 'playlists' && activePlaylist?.id === pl.id
                            ? 'bg-white/16 text-white font-medium'
                            : 'text-white/65 hover:text-white hover:bg-white/8'
                        }`}
                      >
                        {pl.name}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Local Storage & Mobile Access Footer */}
              <div className="mt-3 pt-3 border-t border-white/10 text-[10px] text-white/45 space-y-1.5 px-1">
                <div className="flex items-center justify-between">
                  <span>{dbMode === 'postgres' ? 'Cloud Sync' : 'Local Storage'}</span>
                  <span>{formatBytes(totalOfflineBytes)} offline</span>
                </div>
                {mobileUrl && !mobileUrl.includes('127.0.0.1') && (
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(mobileUrl).catch(() => {});
                      notify(`Copied mobile URL: ${mobileUrl}`);
                    }}
                    className="w-full text-left px-2 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-white/65 hover:text-white transition truncate"
                    title="Open this URL on your phone (same Wi-Fi)"
                  >
                    📱 Phone: {mobileUrl}
                  </button>
                )}
              </div>
            </aside>
          )}

          {/* Mobile Top Header (Mobile UI Mode) */}
          {isMobileUI && (
            <header className="shrink-0 flex items-center justify-between liquid-glass rounded-2xl px-3.5 py-2">
              <div className="flex items-center gap-2.5">
                <HexogramLogo size={30} isPlaying={isPlaying} />
                <span className="text-sm font-bold font-display text-white">Hexogram</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={toggleUiMode}
                  className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white/85 flex items-center gap-1.5"
                  title="Switch to Desktop UI"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Desktop
                </button>
                <button
                  onClick={() => setShowAccountModal(true)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white border border-white/20"
                  style={{ background: user?.avatar_color || 'rgba(255,255,255,0.14)' }}
                  title={user ? user.display_name : 'Sign In'}
                >
                  {user ? (user.display_name || user.username)[0].toUpperCase() : <User className="w-4 h-4" />}
                </button>
              </div>
            </header>
          )}

          {/* Main Content Area */}
          <main className="flex-1 min-w-0 min-h-0 overflow-y-auto pr-1 space-y-4">
            {/* Mobile Search / Charts Quick Toggle */}
            {isMobileUI && (view === 'search' || view === 'charts') && (
              <div className="flex gap-1.5 p-1 rounded-full liquid-glass">
                <button
                  onClick={() => setView('search')}
                  className={`flex-1 py-1.5 rounded-full text-xs font-medium transition ${
                    view === 'search' ? 'liquid-pill-active text-white' : 'text-white/65'
                  }`}
                >
                  Search
                </button>
                <button
                  onClick={() => setView('charts')}
                  className={`flex-1 py-1.5 rounded-full text-xs font-medium transition ${
                    view === 'charts' ? 'liquid-pill-active text-white' : 'text-white/65'
                  }`}
                >
                  🔥 Charts
                </button>
              </div>
            )}

            {/* Mobile Library Sub-Tabs (Offline / Favorites / History) */}
            {isMobileUI && (view === 'offline' || view === 'favorites' || view === 'history') && (
              <div className="flex gap-1.5 p-1 rounded-full liquid-glass">
                {[
                  { id: 'offline', label: `Offline (${offlineTracks.length})` },
                  { id: 'favorites', label: `Favorites (${favorites.length})` },
                  { id: 'history', label: 'History' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setView(t.id)}
                    className={`flex-1 py-1.5 rounded-full text-xs font-medium transition ${
                      view === t.id ? 'liquid-pill-active text-white' : 'text-white/65'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {/* VIEW: Search */}
            {view === 'search' && (
              <SearchView
                searchInputRef={searchInputRef}
                savedFilters={savedFilters}
                onSaveFilter={handleSaveFilter}
                onDeleteFilter={handleDeleteFilter}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                favoriteIds={favoriteIds}
                offlineIds={offlineIds}
                downloadsByVideo={downloadsByVideo}
                playlists={playlists}
                onPlayTrack={handlePlayTrack}
                onPlayAll={(tracks) => handlePlayList(tracks, 0)}
                onToggleFavorite={handleToggleFavorite}
                onPlayNext={handlePlayNext}
                onAddToQueue={handleAddToQueue}
                onStartRadio={handleStartRadio}
                onAddToPlaylist={handleAddToPlaylist}
                onDownloadOffline={handleDownloadOffline}
                onExportFile={handleExportFile}
                onExportFx={handleExportWithFx}
                isMobileUI={isMobileUI}
              />
            )}

            {/* VIEW: Charts */}
            {view === 'charts' && (
              <ChartsView
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                favoriteIds={favoriteIds}
                offlineIds={offlineIds}
                downloadsByVideo={downloadsByVideo}
                playlists={playlists}
                isMobileUI={isMobileUI}
                onPlayTrack={handlePlayTrack}
                onPlayAll={(tracks) => handlePlayList(tracks, 0)}
                onToggleFavorite={handleToggleFavorite}
                onPlayNext={handlePlayNext}
                onAddToQueue={handleAddToQueue}
                onStartRadio={handleStartRadio}
                onAddToPlaylist={handleAddToPlaylist}
                onDownloadOffline={handleDownloadOffline}
                onExportFile={handleExportFile}
                onExportFx={handleExportWithFx}
              />
            )}

            {/* VIEW: Recap */}
            {view === 'recap' && (
              <RecapView
                user={user}
                onPlayTrack={handlePlayTrack}
                onPlayList={(tracks, idx) => handlePlayList(tracks, idx)}
                onSavePlaylist={async (name, tracks) => {
                  if (!tracks.length) return;
                  const created = await api.createPlaylist({
                    name,
                    description: 'Generated from Hexogram Recap',
                    tracks,
                  });
                  setPlaylists((prev) => [created, ...prev]);
                  notify(`Saved playlist "${name}"`);
                }}
              />
            )}

            {/* VIEW: Playlists */}
            {view === 'playlists' && (
              <div className="space-y-4">
                <div className="liquid-glass rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold font-display text-white">Your Playlists</h2>
                    <p className="text-xs text-white/55">
                      Stored locally on your machine — no account required.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowImportModal(true)}
                      className="px-4 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Import YT Playlist
                    </button>
                    <button
                      onClick={() => setShowCreatePlaylist(true)}
                      className="px-4 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Playlist
                    </button>
                  </div>
                </div>

                {playlists.length === 0 ? (
                  <div className="liquid-glass rounded-3xl p-10 text-center text-white/55 space-y-2">
                    <ListMusic className="w-10 h-10 mx-auto opacity-45" />
                    <p className="text-sm font-medium text-white/80">No playlists created yet</p>
                    <p className="text-xs">Create a custom playlist or import any public YouTube Music playlist URL.</p>
                  </div>
                ) : (
                  <>
                    {/* Playlist Selector Chips */}
                    <div className="flex flex-wrap gap-2">
                      {playlists.map((pl) => (
                        <button
                          key={pl.id}
                          onClick={() => setSelectedPlaylistId(pl.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                            activePlaylist?.id === pl.id
                              ? 'liquid-pill-active text-white'
                              : 'liquid-pill text-white/75'
                          }`}
                        >
                          {pl.name} ({pl.track_count})
                        </button>
                      ))}
                    </div>

                    {activePlaylist && (
                      <div className="liquid-glass rounded-3xl p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-4 min-w-0">
                            <input
                              ref={coverInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadPlaylistCover(activePlaylist, file);
                                e.target.value = '';
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => coverInputRef.current?.click()}
                              className="group/cov relative w-16 h-16 rounded-2xl overflow-hidden bg-white/10 border border-white/20 shrink-0 cursor-pointer"
                              title="Click to upload custom playlist cover"
                            >
                              {activePlaylist.cover_url ? (
                                <img
                                  src={activePlaylist.cover_url}
                                  alt={activePlaylist.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white/40">
                                  <ListMusic className="w-6 h-6" />
                                </div>
                              )}
                              <div className="absolute inset-0 bg-black/55 opacity-0 group-hover/cov:opacity-100 flex items-center justify-center transition">
                                <Camera className="w-5 h-5 text-white" />
                              </div>
                            </button>
                            <div className="min-w-0">
                              <h3 className="text-lg font-bold font-display text-white truncate">
                                {activePlaylist.name}
                              </h3>
                              <p className="text-xs text-white/55">
                                {activePlaylist.description || `${activePlaylist.track_count} tracks`}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => handlePlayList(activePlaylist.tracks, 0)}
                              disabled={activePlaylist.tracks.length === 0}
                              className="px-4 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5 disabled:opacity-40"
                            >
                              <Play className="w-3.5 h-3.5 fill-white" />
                              Play Playlist
                            </button>
                            <button
                              onClick={() => handleSavePlaylistOffline(activePlaylist)}
                              disabled={activePlaylist.tracks.length === 0}
                              className="px-3.5 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5 disabled:opacity-40"
                              title="Save all tracks in this playlist to Offline Library"
                            >
                              <HardDriveDownload className="w-3.5 h-3.5 text-emerald-300" />
                              Save All Offline
                            </button>
                            <button
                              onClick={() => handleExportPlaylistZip(activePlaylist)}
                              disabled={activePlaylist.tracks.length === 0}
                              className="px-3.5 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5 disabled:opacity-40"
                              title="Export whole playlist as a ZIP of MP4 files"
                            >
                              <Download className="w-3.5 h-3.5 text-sky-300" />
                              Export ZIP
                            </button>
                            <button
                              onClick={() => handleDeletePlaylist(activePlaylist.id)}
                              className="p-2 rounded-full text-white/55 hover:text-rose-300 hover:bg-rose-500/15 transition"
                              title="Delete Playlist"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {activePlaylist.tracks.length === 0 ? (
                          <p className="text-xs text-white/45 py-6 text-center">
                            This playlist is empty. Search for songs and click the +Playlist icon to add them.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {activePlaylist.tracks.map((track, idx) => (
                              <TrackRow
                                key={track.id || `${track.video_id}-${idx}`}
                                track={track}
                                index={idx}
                                draggable
                                onDragStart={() => setPlDragIdx(idx)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => {
                                  if (plDragIdx !== null && plDragIdx !== idx) {
                                    handleReorderPlaylistTrack(activePlaylist, plDragIdx, idx);
                                  }
                                  setPlDragIdx(null);
                                }}
                                isCurrent={currentTrack?.video_id === track.video_id}
                                isPlaying={isPlaying}
                                isFavorite={favoriteIds.has(track.video_id)}
                                isOffline={offlineIds.has(track.video_id)}
                                activeDownload={downloadsByVideo[track.video_id]}
                                playlists={playlists}
                                onPlay={() => handlePlayList(activePlaylist.tracks, idx)}
                                onToggleFavorite={handleToggleFavorite}
                                onPlayNext={handlePlayNext}
                                onAddToQueue={handleAddToQueue}
                                onStartRadio={handleStartRadio}
                                onDownloadOffline={handleDownloadOffline}
                                onExportFile={handleExportFile}
                                onExportFx={handleExportWithFx}
                                isMobileUI={isMobileUI}
                                onRemove={(t) => handleRemoveFromPlaylist(activePlaylist.id, t)}
                                removeLabel="Remove from playlist"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* VIEW: Offline Library */}
            {view === 'offline' && (
              <div className="space-y-4">
                <div className="liquid-glass rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold font-display text-white flex items-center gap-2">
                      Offline Library
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                        {offlineTracks.length} saved • {formatBytes(totalOfflineBytes)}
                      </span>
                    </h2>
                    <p className="text-xs text-white/55 mt-0.5">
                      Songs saved to the app play instantaneously with zero loading and work offline.
                    </p>
                  </div>
                  {offlineTracks.length > 0 && (
                    <button
                      onClick={() => handlePlayList(offlineTracks, 0)}
                      className="px-4 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      Play Offline Mix
                    </button>
                  )}
                </div>

                {offlineTracks.length === 0 ? (
                  <div className="liquid-glass rounded-3xl p-10 text-center text-white/55 space-y-2">
                    <HardDriveDownload className="w-10 h-10 mx-auto opacity-45" />
                    <p className="text-sm font-medium text-white/80">No offline songs saved yet</p>
                    <p className="text-xs">
                      Click the Download icon on any song and choose &ldquo;Save to App (Offline)&rdquo;.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {offlineTracks.map((track, idx) => (
                      <TrackRow
                        key={track.video_id}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.video_id === track.video_id}
                        isPlaying={isPlaying}
                        isFavorite={favoriteIds.has(track.video_id)}
                        isOffline
                        activeDownload={downloadsByVideo[track.video_id]}
                        playlists={playlists}
                        onPlay={() => handlePlayList(offlineTracks, idx)}
                        onToggleFavorite={handleToggleFavorite}
                        onPlayNext={handlePlayNext}
                        onAddToQueue={handleAddToQueue}
                        onAddToPlaylist={handleAddToPlaylist}
                        onExportFile={handleExportFile}
                        onExportFx={handleExportWithFx}
                        isMobileUI={isMobileUI}
                        onRemove={handleDeleteOffline}
                        removeLabel="Delete offline copy"
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* VIEW: Favorites */}
            {view === 'favorites' && (
              <div className="space-y-4">
                <div className="liquid-glass rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold font-display text-white">Favorites</h2>
                    <p className="text-xs text-white/55">{favorites.length} liked tracks</p>
                  </div>
                  {favorites.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handlePlayList(favorites, 0)}
                        className="px-4 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        Play All
                      </button>
                      <button
                        onClick={() => handleSavePlaylistOffline({ name: 'Favorites', tracks: favorites })}
                        className="px-3.5 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5"
                        title="Download all liked songs to the app for offline playback"
                      >
                        <HardDriveDownload className="w-3.5 h-3.5 text-emerald-300" />
                        Save All Offline
                      </button>
                      <button
                        onClick={() => handleExportPlaylistZip({ name: 'Favorites', tracks: favorites })}
                        className="px-3.5 py-2 rounded-full text-xs font-medium text-white liquid-pill flex items-center gap-1.5"
                        title="Export all liked songs as a ZIP of MP4 files"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-300" />
                        Export ZIP
                      </button>
                    </div>
                  )}
                </div>
                {favorites.length === 0 ? (
                  <div className="liquid-glass rounded-3xl p-10 text-center text-white/55">
                    <Heart className="w-9 h-9 mx-auto mb-2 opacity-40" />
                    <p className="text-xs">Hit the heart icon on any track to save it here.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {favorites.map((track, idx) => (
                      <TrackRow
                        key={track.video_id}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.video_id === track.video_id}
                        isPlaying={isPlaying}
                        isFavorite
                        isOffline={offlineIds.has(track.video_id)}
                        activeDownload={downloadsByVideo[track.video_id]}
                        playlists={playlists}
                        onPlay={() => handlePlayList(favorites, idx)}
                        onToggleFavorite={handleToggleFavorite}
                        onPlayNext={handlePlayNext}
                        onAddToQueue={handleAddToQueue}
                        onStartRadio={handleStartRadio}
                        onAddToPlaylist={handleAddToPlaylist}
                        onDownloadOffline={handleDownloadOffline}
                        onExportFile={handleExportFile}
                        onExportFx={handleExportWithFx}
                        isMobileUI={isMobileUI}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* VIEW: Recently Played */}
            {view === 'history' && (
              <div className="space-y-4">
                <div className="liquid-glass rounded-3xl p-5 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold font-display text-white">Recently Played</h2>
                    <p className="text-xs text-white/55">Your local listening history</p>
                  </div>
                  {history.length > 0 && (
                    <button
                      onClick={async () => {
                        await api.clearHistory();
                        setHistory([]);
                      }}
                      className="px-3.5 py-1.5 rounded-full text-xs text-white/75 hover:text-rose-200 liquid-pill"
                    >
                      Clear History
                    </button>
                  )}
                </div>
                {history.length === 0 ? (
                  <div className="liquid-glass rounded-3xl p-10 text-center text-white/55">
                    <Clock className="w-9 h-9 mx-auto mb-2 opacity-40" />
                    <p className="text-xs">Songs you play will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {history.map((track, idx) => (
                      <TrackRow
                        key={`${track.video_id}-${idx}`}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.video_id === track.video_id}
                        isPlaying={isPlaying}
                        isFavorite={favoriteIds.has(track.video_id)}
                        isOffline={offlineIds.has(track.video_id)}
                        activeDownload={downloadsByVideo[track.video_id]}
                        playlists={playlists}
                        onPlay={handlePlayTrack}
                        onToggleFavorite={handleToggleFavorite}
                        onPlayNext={handlePlayNext}
                        onAddToQueue={handleAddToQueue}
                        onStartRadio={handleStartRadio}
                        onAddToPlaylist={handleAddToPlaylist}
                        onDownloadOffline={handleDownloadOffline}
                        onExportFile={handleExportFile}
                        onExportFx={handleExportWithFx}
                        isMobileUI={isMobileUI}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      )}

      {/* Queue & Active Downloads Drawer */}
      <QueuePanel
        open={showQueue && !zenMode}
        onClose={() => setShowQueue(false)}
        queue={queue}
        queueIndex={queueIndex}
        onJumpTo={(idx) => setQueueIndex(idx)}
        onRemoveFromQueue={handleRemoveFromQueue}
        onReorderQueue={handleReorderQueue}
        onShuffleUpcoming={handleShuffleUpcoming}
        onClearQueue={() => {
          setQueue([]);
          setQueueIndex(-1);
          setIsPlaying(false);
          if (audioRef.current) audioRef.current.pause();
        }}
        onSaveQueueAsPlaylist={handleSaveQueueAsPlaylist}
        downloadJobs={downloadJobs}
        isMobileUI={isMobileUI}
      />

      {/* Synced Floating Lyrics Overlay */}
      <LyricsOverlay
        open={showLyrics}
        onClose={() => setShowLyrics(false)}
        track={currentTrack}
        currentTime={currentTime}
        onSeek={handleSeek}
        zenMode={zenMode}
        isMobileUI={isMobileUI}
      />

      {/* Floating Music Video Player (Song / Video Toggle) */}
      {showVideo && currentTrack && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="w-full max-w-3xl liquid-glass-strong rounded-3xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/12 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Video className="w-4 h-4 text-pink-300 shrink-0" />
                <p className="text-xs font-semibold text-white truncate">
                  {currentTrack.title} — {currentTrack.artist}
                </p>
              </div>
              <button
                onClick={handleToggleVideo}
                className="px-3 py-1 rounded-full text-xs font-medium text-white liquid-pill"
              >
                Switch to Audio
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                key={currentTrack.video_id}
                src={`https://www.youtube.com/embed/${currentTrack.video_id}?autoplay=1&start=${Math.floor(currentTime)}&rel=0`}
                title={currentTrack.title}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

      {/* Account Modal */}
      <AccountModal
        open={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        user={user}
        dbMode={dbMode}
        onAuthChange={(nextUser) => {
          setUser(nextUser);
          refreshLibrary();
          notify(nextUser ? `Signed in as ${nextUser.display_name}` : 'Switched to Guest Mode');
        }}
      />

      {/* Player Dock (Desktop UI) OR iOS Mobile Player + Bottom Tab Bar (Mobile UI) */}
      {isMobileUI ? (
        <MobilePlayer
          view={view}
          onSetView={setView}
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          loadState={loadState}
          shuffle={shuffle}
          repeatMode={repeatMode}
          fx={fx}
          onUpdateFx={(patch) => setFx((prev) => ({ ...prev, ...patch, preset: 'custom' }))}
          onApplyFxPreset={(preset) => {
            setFx({ preset: preset.id, ...preset.values });
            notify(`EQ Preset: ${preset.label}`);
          }}
          onResetFx={() => {
            setFx(DEFAULT_FX);
            notify('Equalizer & FX reset');
          }}
          fxExportProgress={fxExportProgress}
          vizMode={vizMode}
          onSetVizMode={setVizMode}
          isFavorite={currentTrack ? favoriteIds.has(currentTrack.video_id) : false}
          queueCount={queue.length}
          showQueue={showQueue}
          showVideo={showVideo}
          onToggleQueue={() => {
            setShowQueue((v) => !v);
            if (!showQueue) setShowLyrics(false);
          }}
          onToggleLyrics={() => {
            setShowLyrics((v) => !v);
            if (!showLyrics) setShowQueue(false);
          }}
          onToggleVideo={handleToggleVideo}
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrev}
          onNext={handleNext}
          onSeek={handleSeek}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={() =>
            setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
          }
          onToggleFavorite={handleToggleFavorite}
          onDownloadOffline={handleDownloadOffline}
          onExportFile={handleExportFile}
          onExportFx={handleExportWithFx}
        />
      ) : (
        <PlayerDock
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        loadState={loadState}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeatMode={repeatMode}
        fx={fx}
        onUpdateFx={(patch) => setFx((prev) => ({ ...prev, ...patch, preset: 'custom' }))}
        onApplyFxPreset={(preset) => {
          setFx({ preset: preset.id, ...preset.values });
          notify(`EQ Preset: ${preset.label}`);
        }}
        onResetFx={() => {
          setFx(DEFAULT_FX);
          notify('Equalizer & FX reset');
        }}
        fxExportProgress={fxExportProgress}
        abLoop={abLoop}
        sleepTimerLabel={sleepRemaining}
        vizMode={vizMode}
        zenMode={zenMode}
        showQueue={showQueue}
        showLyrics={showLyrics}
        showVideo={showVideo}
        queueCount={queue.length}
        isFavorite={currentTrack ? favoriteIds.has(currentTrack.video_id) : false}
        isOffline={currentTrack ? offlineIds.has(currentTrack.video_id) : false}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
        }
        onSetLoopA={() => setAbLoop((p) => ({ ...p, a: currentTime }))}
        onSetLoopB={() =>
          setAbLoop((p) => ({
            a: p.a ?? 0,
            b: currentTime > (p.a ?? 0) ? currentTime : p.b,
          }))
        }
        onClearLoop={() => setAbLoop({ a: null, b: null })}
        onSetSleepTimer={(mins) => {
          if (mins === 0) {
            setSleepEndTs(null);
            notify('Sleep timer off');
          } else {
            setSleepEndTs(Date.now() + mins * 60000);
            notify(`Sleep timer set for ${mins} min`);
          }
        }}
        onSetVizMode={setVizMode}
        onToggleZen={() => setZenMode((v) => !v)}
        onToggleQueue={() => {
          setShowQueue((v) => !v);
          if (!showQueue) setShowLyrics(false);
        }}
        onToggleLyrics={() => {
          setShowLyrics((v) => !v);
          if (!showLyrics) setShowQueue(false);
        }}
        onToggleVideo={handleToggleVideo}
        onToggleFavorite={handleToggleFavorite}
        onDownloadOffline={handleDownloadOffline}
        onExportFile={handleExportFile}
        onExportFx={handleExportWithFx}
      />
      )}

      {/* Modal: Create Playlist */}
      {showCreatePlaylist && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePlaylist}
            className="w-full max-w-md liquid-glass-strong rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold font-display text-white">Create Playlist</h3>
              <button
                type="button"
                onClick={() => setShowCreatePlaylist(false)}
                className="p-1 rounded-full text-white/55 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                required
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="Playlist name (e.g. Late Night Anime)"
                className="w-full px-4 py-2.5 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
              />
              <input
                type="text"
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
                placeholder="Optional description"
                className="w-full px-4 py-2.5 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreatePlaylist(false)}
                className="px-4 py-2 rounded-full text-xs text-white/75 liquid-pill"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Import YouTube Playlist */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleImportPlaylist}
            className="w-full max-w-md liquid-glass-strong rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold font-display text-white">
                Import YouTube / YT Music Playlist
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 rounded-full text-white/55 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-white/55">
              Paste a public YouTube or YouTube Music playlist URL (or playlist ID) to save a local copy into Hexogram Music.
            </p>
            <input
              type="text"
              required
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://music.youtube.com/playlist?list=..."
              className="w-full px-4 py-2.5 rounded-2xl liquid-input text-sm text-white placeholder-white/40"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-full text-xs text-white/75 liquid-pill"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importing}
                className="px-5 py-2 rounded-full text-xs font-semibold text-white liquid-pill liquid-pill-active flex items-center gap-1.5"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {importing ? 'Importing…' : 'Import'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
