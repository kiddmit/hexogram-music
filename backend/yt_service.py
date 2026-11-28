import asyncio
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, urlparse

import httpx
import yt_dlp
from ytmusicapi import YTMusic

import database as db

ytmusic = YTMusic()

# Cache resolved audio stream URLs: video_id -> { url, ext, mime, content_length, expires_at }
_stream_cache: Dict[str, Dict[str, Any]] = {}
_stream_lock = threading.Lock()

# Download jobs: job_id -> { id, video_id, mode, title, artist, status, percent, downloaded_bytes, total_bytes, speed, eta, file_path, filename, error }
download_jobs: Dict[str, Dict[str, Any]] = {}

def _find_ffmpeg() -> Optional[str]:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None

FFMPEG_PATH = _find_ffmpeg()
HAS_FFMPEG = FFMPEG_PATH is not None

# Optional YouTube cookies from environment variable (for cloud hosting like Render)
_COOKIE_FILE_PATH: Optional[str] = None
_YT_COOKIES_ENV = os.environ.get("YT_COOKIES", "").strip()
if _YT_COOKIES_ENV:
    try:
        cookie_file = db.DATA_DIR / "yt_cookies.txt"
        cookie_file.write_text(_YT_COOKIES_ENV, encoding="utf-8")
        _COOKIE_FILE_PATH = str(cookie_file)
    except Exception:
        _COOKIE_FILE_PATH = None


def _base_ydl_opts() -> Dict[str, Any]:
    opts: Dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "socket_timeout": 15,
        "extractor_args": {
            "youtube": {
                "player_client": ["android_vr", "ios", "web"],
            }
        },
    }
    if _COOKIE_FILE_PATH and os.path.exists(_COOKIE_FILE_PATH):
        opts["cookiefile"] = _COOKIE_FILE_PATH
    return opts


def _upgrade_thumbnail(thumbnails: Optional[List[Dict[str, Any]]]) -> str:
    if not thumbnails:
        return ""
    url = thumbnails[-1].get("url", "")
    if "googleusercontent.com" in url:
        url = re.sub(r"=w\d+-h\d+[^&]*", "=w544-h544-l90-rj", url)
    return url


def _parse_duration_seconds(duration_str: Optional[str], fallback: Optional[int] = None) -> int:
    if fallback and isinstance(fallback, (int, float)):
        return int(fallback)
    if not duration_str:
        return 0
    parts = [p for p in str(duration_str).split(":") if p.isdigit()]
    if len(parts) == 2:
        return int(parts[0]) * 60 + int(parts[1])
    if len(parts) == 3:
        return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
    return 0


def _format_duration(seconds: int) -> str:
    if not seconds or seconds <= 0:
        return ""
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    if h:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def _normalize_track(item: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    video_id = item.get("videoId")
    if not video_id:
        return None
    artists = item.get("artists") or []
    if isinstance(artists, list) and artists:
        artist_str = ", ".join(a.get("name", "") for a in artists if a.get("name"))
    else:
        artist_str = item.get("author") or "Unknown Artist"

    album_obj = item.get("album")
    album_name = album_obj.get("name", "") if isinstance(album_obj, dict) else (album_obj or "")

    dur_sec = _parse_duration_seconds(item.get("duration") or item.get("length"), item.get("duration_seconds"))
    dur_str = item.get("duration") or item.get("length") or _format_duration(dur_sec)

    thumbs = item.get("thumbnails") or item.get("thumbnail") or []
    if isinstance(thumbs, dict):
        thumbs = thumbs.get("thumbnails", [])

    return {
        "video_id": video_id,
        "title": item.get("title") or "Untitled",
        "artist": artist_str or "Unknown Artist",
        "album": album_name,
        "duration": dur_str,
        "duration_seconds": dur_sec,
        "thumbnail": _upgrade_thumbnail(thumbs),
        "result_type": item.get("resultType", "song"),
    }


def search_tracks(
    query: str = "",
    artist: str = "",
    mood: str = "",
    version: str = "",
    duration_filter: str = "any",
    search_type: str = "songs",
    limit: int = 30,
) -> List[Dict[str, Any]]:
    parts = []
    if query.strip():
        parts.append(query.strip())
    if artist.strip():
        parts.append(artist.strip())
    if mood.strip():
        parts.append(mood.strip())
    if version.strip() and version.lower() != "original":
        parts.append(version.strip())

    combined = " ".join(parts).strip()
    if not combined:
        return []

    yt_filter = "songs" if search_type not in ("songs", "videos") else search_type
    raw_results = ytmusic.search(combined, filter=yt_filter, limit=min(limit + 15, 50))

    # If user searched for a remix/slowed/nightcore/instrumental and songs returned few, also search videos
    if len(raw_results) < 10 and yt_filter == "songs":
        try:
            raw_results += ytmusic.search(combined, filter="videos", limit=15)
        except Exception:
            pass

    seen = set()
    tracks: List[Dict[str, Any]] = []
    artist_lower = artist.strip().lower()
    version_lower = version.strip().lower()

    for item in raw_results:
        t = _normalize_track(item)
        if not t or t["video_id"] in seen:
            continue
        seen.add(t["video_id"])

        # Duration filter
        sec = t["duration_seconds"]
        if duration_filter == "short" and sec > 0 and sec >= 180:
            continue
        if duration_filter == "medium" and sec > 0 and (sec < 180 or sec > 360):
            continue
        if duration_filter == "long" and sec > 0 and sec <= 360:
            continue

        # Soft scoring so exact artist / version matches bubble to top
        score = 0
        if artist_lower and artist_lower in t["artist"].lower():
            score += 5
        if version_lower and version_lower != "original" and version_lower in t["title"].lower():
            score += 3
        if version_lower == "original":
            bad_words = ("remix", "live", "instrumental", "karaoke", "slowed", "nightcore", "cover")
            if not any(w in t["title"].lower() for w in bad_words):
                score += 3

        t["_score"] = score
        tracks.append(t)

    # Sort primarily preserving YT Music relevance, boosted by explicit filter matches
    tracks.sort(key=lambda x: x["_score"], reverse=True)
    for t in tracks:
        t.pop("_score", None)
    return tracks[:limit]


def get_mood_categories() -> Dict[str, List[Dict[str, str]]]:
    try:
        return ytmusic.get_mood_categories()
    except Exception:
        return {}


_charts_cache: Dict[str, Dict[str, Any]] = {}


def get_charts(country: str = "ZZ") -> Dict[str, Any]:
    """Fetch YouTube Music Charts (Top Songs, Top Videos, Trending) for a country code ('ZZ' = Global)."""
    now = time.time()
    cached = _charts_cache.get(country)
    if cached and cached.get("_expires", 0) > now:
        return {k: v for k, v in cached.items() if k != "_expires"}

    try:
        data = ytmusic.get_charts(country=country)

        def norm_list(items):
            out = []
            seen = set()
            for it in items or []:
                t = _normalize_track(it)
                if t and t["video_id"] not in seen:
                    seen.add(t["video_id"])
                    out.append(t)
            return out

        def load_chart_playlist(pl_id: str, limit: int = 25):
            if not pl_id:
                return []
            try:
                pl = ytmusic.get_playlist(pl_id, limit=limit)
                return norm_list(pl.get("tracks") or [])
            except Exception:
                return []

        songs: List[Dict[str, Any]] = []
        videos: List[Dict[str, Any]] = []
        trending: List[Dict[str, Any]] = []

        # Handle newer ytmusicapi format where 'videos' is a list of chart playlist objects
        vid_section = data.get("videos")
        if isinstance(vid_section, list):
            for entry in vid_section:
                title_l = (entry.get("title") or "").lower()
                pl_id = entry.get("playlistId")
                if not pl_id:
                    continue
                if "song" in title_l and not songs:
                    songs = load_chart_playlist(pl_id, 25)
                elif "video" in title_l and not videos:
                    videos = load_chart_playlist(pl_id, 25)
                elif ("trending" in title_l or "live" in title_l) and not trending:
                    trending = load_chart_playlist(pl_id, 25)
            # Fill any empty bucket from remaining playlists
            for entry in vid_section:
                pl_id = entry.get("playlistId")
                if not pl_id:
                    continue
                if not songs:
                    songs = load_chart_playlist(pl_id, 25)
                elif not videos:
                    videos = load_chart_playlist(pl_id, 25)
                elif not trending:
                    trending = load_chart_playlist(pl_id, 25)
        else:
            songs = norm_list((data.get("songs") or {}).get("items"))
            videos = norm_list((data.get("videos") or {}).get("items"))
            trending = norm_list((data.get("trending") or {}).get("items"))

        result = {
            "country": country,
            "songs": songs[:25],
            "videos": videos[:25] or songs[:25],
            "trending": trending[:25] or videos[:25] or songs[:25],
        }
        _charts_cache[country] = {**result, "_expires": now + 900}
        return result
    except Exception as exc:
        return {"country": country, "songs": [], "videos": [], "trending": [], "error": str(exc)}


def get_mood_tracks(params: str) -> List[Dict[str, Any]]:
    try:
        playlists = ytmusic.get_mood_playlists(params)
        tracks: List[Dict[str, Any]] = []
        seen = set()
        for pl in playlists[:3]:
            pl_id = pl.get("playlistId")
            if not pl_id:
                continue
            try:
                details = ytmusic.get_playlist(pl_id, limit=15)
                for item in details.get("tracks", []):
                    t = _normalize_track(item)
                    if t and t["video_id"] not in seen:
                        seen.add(t["video_id"])
                        tracks.append(t)
            except Exception:
                continue
        return tracks[:35]
    except Exception:
        return []


def get_radio_tracks(video_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    try:
        watch = ytmusic.get_watch_playlist(videoId=video_id, limit=limit)
        tracks = []
        seen = {video_id}
        for item in watch.get("tracks", []):
            t = _normalize_track(item)
            if t and t["video_id"] not in seen:
                seen.add(t["video_id"])
                tracks.append(t)
        return tracks
    except Exception:
        return []


def import_yt_playlist(url_or_id: str) -> Dict[str, Any]:
    raw = url_or_id.strip()
    pl_id = raw
    if "http://" in raw or "https://" in raw or "list=" in raw:
        parsed = urlparse(raw)
        qs = parse_qs(parsed.query)
        if "list" in qs and qs["list"]:
            pl_id = qs["list"][0]

    data = ytmusic.get_playlist(pl_id, limit=100)
    tracks = []
    seen = set()
    for item in data.get("tracks", []):
        t = _normalize_track(item)
        if t and t["video_id"] not in seen:
            seen.add(t["video_id"])
            tracks.append(t)

    return {
        "title": data.get("title") or "Imported Playlist",
        "description": data.get("description") or "",
        "cover_url": _upgrade_thumbnail(data.get("thumbnails")),
        "tracks": tracks,
    }


# ---------- Audio Stream Resolution ----------

def resolve_stream(video_id: str) -> Dict[str, Any]:
    now = time.time()
    with _stream_lock:
        cached = _stream_cache.get(video_id)
        if cached and cached["expires_at"] > now:
            return cached

    url = f"https://www.youtube.com/watch?v={video_id}"
    ydl_opts = {
        **_base_ydl_opts(),
        "format": "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best",
        "extract_flat": False,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        stream_url = info.get("url")
        ext = info.get("ext", "m4a")
        filesize = info.get("filesize") or info.get("filesize_approx") or 0
        http_headers = info.get("http_headers") or {}

    mime_map = {
        "m4a": "audio/mp4",
        "mp4": "audio/mp4",
        "webm": "audio/webm",
        "opus": "audio/ogg",
        "ogg": "audio/ogg",
        "mp3": "audio/mpeg",
    }
    entry = {
        "url": stream_url,
        "ext": ext,
        "mime": mime_map.get(ext, "audio/mpeg"),
        "content_length": int(filesize),
        "headers": http_headers,
        "expires_at": now + 1800,
    }
    with _stream_lock:
        _stream_cache[video_id] = entry
    return entry


# ---------- Online Synced Lyrics ----------

def _parse_lrc(lrc_text: str) -> List[Dict[str, Any]]:
    lines = []
    pattern = re.compile(r"\[(\d+):(\d+(?:\.\d+)?)\]")
    for raw_line in lrc_text.splitlines():
        matches = list(pattern.finditer(raw_line))
        if not matches:
            continue
        text = raw_line[matches[-1].end():].strip()
        # Strip optional enhanced-LRC inline word timestamps like <00:12.34>
        text = re.sub(r"<\d+:\d+(?:\.\d+)?>", "", text).strip()
        for m in matches:
            mins = int(m.group(1))
            secs = float(m.group(2))
            lines.append({"time": round(mins * 60 + secs, 2), "text": text})
    lines.sort(key=lambda x: x["time"])
    return lines


async def fetch_lyrics(video_id: str, title: str, artist: str, duration: int = 0) -> Dict[str, Any]:
    clean_title = re.sub(r"\s*[\(\[](?:official|audio|video|lyrics|hd|4k|visualizer|remastered|feat\.|ft\.)[^\)\]]*[\)\]]", "", title, flags=re.IGNORECASE).strip()
    primary_artist = artist.split(",")[0].strip() if artist else ""

    async with httpx.AsyncClient(timeout=10.0) as client:
        # 1. Exact lookup on LRCLIB
        try:
            params: Dict[str, Any] = {"track_name": clean_title, "artist_name": primary_artist}
            if duration > 0:
                params["duration"] = duration
            resp = await client.get("https://lrclib.net/api/get", params=params)
            if resp.status_code == 200:
                data = resp.json()
                if data.get("syncedLyrics"):
                    return {
                        "synced": True,
                        "lines": _parse_lrc(data["syncedLyrics"]),
                        "plain": data.get("plainLyrics") or "",
                        "source": "LRCLIB",
                    }
                if data.get("plainLyrics"):
                    return {
                        "synced": False,
                        "lines": [],
                        "plain": data["plainLyrics"],
                        "source": "LRCLIB",
                    }
        except Exception:
            pass

        # 2. Search fallback on LRCLIB
        try:
            q = f"{clean_title} {primary_artist}".strip()
            resp = await client.get("https://lrclib.net/api/search", params={"q": q})
            if resp.status_code == 200:
                items = resp.json()
                if isinstance(items, list) and items:
                    best = next((i for i in items if i.get("syncedLyrics")), items[0])
                    if best.get("syncedLyrics"):
                        return {
                            "synced": True,
                            "lines": _parse_lrc(best["syncedLyrics"]),
                            "plain": best.get("plainLyrics") or "",
                            "source": "LRCLIB",
                        }
                    if best.get("plainLyrics"):
                        return {
                            "synced": False,
                            "lines": [],
                            "plain": best["plainLyrics"],
                            "source": "LRCLIB",
                        }
        except Exception:
            pass

    # 3. Fallback to YT Music built-in lyrics
    try:
        watch = await asyncio.to_thread(ytmusic.get_watch_playlist, videoId=video_id, limit=1)
        lyrics_id = watch.get("lyrics")
        if lyrics_id:
            yt_lyr = await asyncio.to_thread(ytmusic.get_lyrics, lyrics_id)
            if yt_lyr and yt_lyr.get("lyrics"):
                return {
                    "synced": False,
                    "lines": [],
                    "plain": yt_lyr["lyrics"],
                    "source": yt_lyr.get("source") or "YouTube Music",
                }
    except Exception:
        pass

    return {"synced": False, "lines": [], "plain": "", "source": ""}


# ---------- Two-Mode Downloads (Offline App Save & File Export) ----------

def _safe_filename(name: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", name).strip()
    return (cleaned[:120] or "track").strip()


def start_download_job(track: Dict[str, Any], mode: str = "offline") -> Dict[str, Any]:
    """
    mode = 'offline' -> saves into backend/data/offline/{video_id}.{ext} and registers in SQLite
    mode = 'export'  -> saves into backend/data/exports/{job_id}/{Artist - Title}.{ext} for browser file download
    """
    job_id = str(uuid.uuid4())
    video_id = track["video_id"]
    job = {
        "id": job_id,
        "video_id": video_id,
        "mode": mode,
        "title": track.get("title", "Unknown"),
        "artist": track.get("artist", "Unknown Artist"),
        "status": "starting",
        "percent": 0.0,
        "downloaded_bytes": 0,
        "total_bytes": 0,
        "speed": 0,
        "eta": 0,
        "file_path": "",
        "filename": "",
        "error": "",
        "created_at": time.time(),
    }
    download_jobs[job_id] = job

    def _run():
        try:
            url = f"https://music.youtube.com/watch?v={video_id}"

            if mode == "offline":
                out_dir = db.OFFLINE_DIR
                out_tmpl = str(out_dir / f"{video_id}.%(ext)s")
            else:
                out_dir = db.EXPORTS_DIR / job_id
                out_dir.mkdir(parents=True, exist_ok=True)
                base_name = _safe_filename(f"{track.get('artist', 'Artist')} - {track.get('title', 'Track')}")
                out_tmpl = str(out_dir / f"{base_name}.%(ext)s")

            def progress_hook(d: Dict[str, Any]):
                st = d.get("status")
                if st == "downloading":
                    downloaded = d.get("downloaded_bytes") or 0
                    total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                    pct = (downloaded / total * 100.0) if total > 0 else 0.0
                    job["status"] = "downloading"
                    job["downloaded_bytes"] = int(downloaded)
                    job["total_bytes"] = int(total)
                    job["percent"] = round(min(pct, 99.0), 1)
                    job["speed"] = int(d.get("speed") or 0)
                    job["eta"] = int(d.get("eta") or 0)
                elif st == "finished":
                    job["status"] = "processing"
                    job["percent"] = 99.5

            if mode == "export":
                if HAS_FFMPEG:
                    fmt = "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"
                else:
                    fmt = "best[ext=mp4]/bestaudio[ext=m4a]/best"
            else:
                fmt = "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best"

            ydl_opts: Dict[str, Any] = {
                **_base_ydl_opts(),
                "format": fmt,
                "outtmpl": out_tmpl,
                "overwrites": True,
                "progress_hooks": [progress_hook],
            }

            if mode == "export" and HAS_FFMPEG:
                ydl_opts["merge_output_format"] = "mp4"
                ydl_opts["ffmpeg_location"] = FFMPEG_PATH

            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=True)
                final_path = ydl.prepare_filename(info)

            if mode == "export":
                mp4_candidate = str(Path(final_path).with_suffix(".mp4"))
                if os.path.exists(mp4_candidate):
                    final_path = mp4_candidate
                elif os.path.exists(final_path) and Path(final_path).suffix.lower() == ".m4a":
                    # .m4a is an MPEG-4 audio container; rename to .mp4 for compatibility
                    os.replace(final_path, mp4_candidate)
                    final_path = mp4_candidate

            # Fallback search if extension changed
            if not os.path.exists(final_path):
                candidates = list(Path(out_dir).glob(f"{video_id}.*")) if mode == "offline" else list(Path(out_dir).glob("*"))
                if candidates:
                    final_path = str(candidates[0])

            if not os.path.exists(final_path):
                raise RuntimeError("Downloaded file could not be located.")

            file_size = os.path.getsize(final_path)
            ext = Path(final_path).suffix.lstrip(".") or "m4a"

            if mode == "offline":
                db.upsert_offline_track(track, final_path, ext, file_size)

            job["file_path"] = final_path
            job["filename"] = Path(final_path).name
            job["total_bytes"] = file_size
            job["downloaded_bytes"] = file_size
            job["percent"] = 100.0
            job["status"] = "done"
        except Exception as exc:
            job["status"] = "error"
            job["error"] = str(exc)

    threading.Thread(target=_run, daemon=True).start()
    return job


def start_playlist_export_job(playlist_name: str, tracks: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Downloads every track in a playlist as .mp4 and bundles them into a single .zip file."""
    job_id = str(uuid.uuid4())
    total = max(1, len(tracks))
    safe_pl = _safe_filename(playlist_name or "Hexogram Playlist")
    job = {
        "id": job_id,
        "video_id": f"playlist-{job_id[:8]}",
        "mode": "export",
        "title": f"{playlist_name} (0/{total} tracks)",
        "artist": "Playlist ZIP (.mp4)",
        "status": "starting",
        "percent": 0.0,
        "downloaded_bytes": 0,
        "total_bytes": 0,
        "speed": 0,
        "eta": 0,
        "file_path": "",
        "filename": f"{safe_pl}.zip",
        "error": "",
        "created_at": time.time(),
    }
    download_jobs[job_id] = job

    def _run():
        try:
            work_dir = db.EXPORTS_DIR / job_id
            work_dir.mkdir(parents=True, exist_ok=True)
            fmt = (
                "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"
                if HAS_FFMPEG
                else "best[ext=mp4]/bestaudio[ext=m4a]/best"
            )
            exported_files: List[Path] = []

            for idx, track in enumerate(tracks):
                vid = track["video_id"]
                job["status"] = "downloading"
                job["title"] = f"{playlist_name} ({idx + 1}/{total}: {track.get('title', 'Track')})"
                base_name = _safe_filename(
                    f"{idx + 1:02d} - {track.get('artist', 'Artist')} - {track.get('title', 'Track')}"
                )
                out_tmpl = str(work_dir / f"{base_name}.%(ext)s")

                def make_hook(track_idx: int):
                    def hook(d: Dict[str, Any]):
                        if d.get("status") == "downloading":
                            dl = d.get("downloaded_bytes") or 0
                            tot = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                            frac = (dl / tot) if tot > 0 else 0.0
                            overall = ((track_idx + frac) / total) * 95.0
                            job["percent"] = round(min(overall, 95.0), 1)
                    return hook

                ydl_opts: Dict[str, Any] = {
                    **_base_ydl_opts(),
                    "format": fmt,
                    "outtmpl": out_tmpl,
                    "overwrites": True,
                    "progress_hooks": [make_hook(idx)],
                }
                if HAS_FFMPEG:
                    ydl_opts["merge_output_format"] = "mp4"
                    ydl_opts["ffmpeg_location"] = FFMPEG_PATH

                try:
                    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                        info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=True)
                        final_path = Path(ydl.prepare_filename(info))
                    mp4_path = final_path.with_suffix(".mp4")
                    if mp4_path.exists():
                        final_path = mp4_path
                    elif final_path.exists() and final_path.suffix.lower() == ".m4a":
                        os.replace(final_path, mp4_path)
                        final_path = mp4_path
                    if final_path.exists():
                        exported_files.append(final_path)
                except Exception:
                    continue

                job["percent"] = round(((idx + 1) / total) * 95.0, 1)

            if not exported_files:
                raise RuntimeError("Could not download any tracks from this playlist.")

            job["status"] = "processing"
            job["title"] = f"Zipping {len(exported_files)} tracks…"
            job["percent"] = 97.0

            zip_path = work_dir / f"{safe_pl}.zip"
            with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as zf:
                for fpath in exported_files:
                    zf.write(fpath, arcname=fpath.name)

            job["file_path"] = str(zip_path)
            job["filename"] = zip_path.name
            job["title"] = f"{playlist_name} ({len(exported_files)} MP4s)"
            job["total_bytes"] = zip_path.stat().st_size
            job["downloaded_bytes"] = job["total_bytes"]
            job["percent"] = 100.0
            job["status"] = "done"
        except Exception as exc:
            job["status"] = "error"
            job["error"] = str(exc)

    threading.Thread(target=_run, daemon=True).start()
    return job


def encode_wav_to_mp4(wav_bytes: bytes, thumbnail_url: str = "", title: str = "Track", artist: str = "") -> bytes:
    """
    Converts FX-rendered WAV bytes into an AAC MP4 file using bundled ffmpeg.
    If a thumbnail URL is provided, embeds the cover art as a clean static video frame.
    """
    if not FFMPEG_PATH:
        raise RuntimeError("ffmpeg is not available on this system")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        wav_path = tmp / "input.wav"
        out_path = tmp / "output.mp4"
        img_path = tmp / "cover.jpg"

        wav_path.write_bytes(wav_bytes)

        has_cover = False
        if thumbnail_url and thumbnail_url.startswith(("http://", "https://")):
            try:
                r = httpx.get(thumbnail_url, timeout=8.0, follow_redirects=True)
                if r.status_code == 200 and len(r.content) > 500:
                    img_path.write_bytes(r.content)
                    has_cover = True
            except Exception:
                has_cover = False

        if has_cover:
            cmd = [
                FFMPEG_PATH,
                "-y",
                "-loop", "1",
                "-i", str(img_path),
                "-i", str(wav_path),
                "-c:v", "libx264",
                "-tune", "stillimage",
                "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
                "-c:a", "aac",
                "-b:a", "192k",
                "-pix_fmt", "yuv420p",
                "-shortest",
                "-movflags", "+faststart",
                "-metadata", f"title={title}",
                "-metadata", f"artist={artist}",
                str(out_path),
            ]
        else:
            cmd = [
                FFMPEG_PATH,
                "-y",
                "-i", str(wav_path),
                "-c:a", "aac",
                "-b:a", "192k",
                "-movflags", "+faststart",
                "-metadata", f"title={title}",
                "-metadata", f"artist={artist}",
                str(out_path),
            ]

        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0 or not out_path.exists():
            # Fallback to audio-only MP4 if stillimage x264 fails for any image format
            fallback_cmd = [
                FFMPEG_PATH,
                "-y",
                "-i", str(wav_path),
                "-c:a", "aac",
                "-b:a", "192k",
                "-movflags", "+faststart",
                str(out_path),
            ]
            proc2 = subprocess.run(fallback_cmd, capture_output=True, text=True)
            if proc2.returncode != 0 or not out_path.exists():
                raise RuntimeError(f"ffmpeg failed: {proc2.stderr[-300:]}")

        return out_path.read_bytes()
