import asyncio
import os
import socket
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import database as db
import yt_service as yt

app = FastAPI(title="Hexogram Music API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Length", "Content-Range", "Accept-Ranges", "X-Hexogram-Source"],
)

db.init_db()


# ---------- Models ----------

class TrackModel(BaseModel):
    video_id: str
    title: str
    artist: str
    album: str = ""
    duration: str = ""
    duration_seconds: int = 0
    thumbnail: str = ""


class CreatePlaylistModel(BaseModel):
    name: str
    description: str = ""
    cover_url: str = ""
    tracks: Optional[List[TrackModel]] = None


class UpdatePlaylistModel(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    cover_url: Optional[str] = None


class ReorderModel(BaseModel):
    ordered_ids: List[str]


class SavedFilterModel(BaseModel):
    name: str
    query: str = ""
    artist: str = ""
    mood: str = ""
    version: str = ""
    duration_filter: str = "any"


class DownloadRequestModel(BaseModel):
    track: TrackModel
    mode: str = "offline"  # 'offline' or 'export'


class PlaylistZipRequestModel(BaseModel):
    name: str
    tracks: List[TrackModel]


class RegisterModel(BaseModel):
    username: str
    password: str
    display_name: str = ""
    migrate_guest: bool = True


class LoginModel(BaseModel):
    username: str
    password: str


class PlayLogModel(BaseModel):
    track: TrackModel
    seconds_listened: int = 30
    fx_preset: str = "flat"
    viz_mode: str = "aurora"


def _get_guest_id(request: Request) -> str:
    raw = (request.headers.get("x-hexogram-guest") or "").strip()
    if raw and len(raw) <= 64 and all(c.isalnum() or c in "-_" for c in raw):
        return f"guest_{raw}" if not raw.startswith("guest_") else raw
    return "guest"


def _get_user_id(request: Request) -> str:
    auth = request.headers.get("authorization") or ""
    if auth.lower().startswith("bearer "):
        token = auth[7:].strip()
        user = db.verify_token(token)
        if user:
            return user["id"]
    return _get_guest_id(request)


# ---------- Auth / Accounts ----------

@app.post("/api/auth/register")
def auth_register(body: RegisterModel, request: Request):
    try:
        user = db.register_user(body.username, body.password, body.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if body.migrate_guest:
        try:
            db.migrate_guest_data_to_user(user["id"], guest_id=_get_guest_id(request))
        except Exception:
            pass
    token = db.create_token(user)
    return {"user": user, "token": token}


@app.post("/api/auth/login")
def auth_login(body: LoginModel):
    user = db.authenticate_user(body.username, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = db.create_token(user)
    return {"user": user, "token": token}


@app.get("/api/auth/me")
def auth_me(request: Request):
    auth = request.headers.get("authorization") or ""
    if auth.lower().startswith("bearer "):
        user = db.verify_token(auth[7:].strip())
        if user:
            return {"user": user, "db_mode": "postgres" if db.USE_POSTGRES else "sqlite"}
    return {"user": None, "db_mode": "postgres" if db.USE_POSTGRES else "sqlite"}


# ---------- Health ----------

@app.get("/api/health")
def health():
    return {"status": "ok", "app": "Hexogram Music", "has_ffmpeg": yt.HAS_FFMPEG}


@app.get("/api/network-info")
def network_info():
    lan_ip = "127.0.0.1"
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        lan_ip = s.getsockname()[0]
        s.close()
    except Exception:
        pass
    return {"lan_ip": lan_ip, "mobile_url": f"http://{lan_ip}:8000"}


# ---------- Search & Discovery ----------

@app.get("/api/search")
async def search(
    q: str = Query(default=""),
    artist: str = Query(default=""),
    mood: str = Query(default=""),
    version: str = Query(default=""),
    duration: str = Query(default="any"),
    type: str = Query(default="songs"),
    limit: int = Query(default=30, ge=1, le=50),
):
    tracks = await asyncio.to_thread(
        yt.search_tracks,
        query=q,
        artist=artist,
        mood=mood,
        version=version,
        duration_filter=duration,
        search_type=type,
        limit=limit,
    )
    return {"tracks": tracks}


@app.get("/api/moods")
async def get_moods():
    cats = await asyncio.to_thread(yt.get_mood_categories)
    return {"categories": cats}


@app.get("/api/moods/tracks")
async def get_mood_tracks(params: str = Query(...)):
    tracks = await asyncio.to_thread(yt.get_mood_tracks, params)
    return {"tracks": tracks}


@app.get("/api/charts")
async def get_charts(country: str = Query(default="ZZ")):
    return await asyncio.to_thread(yt.get_charts, country)


@app.get("/api/radio/{video_id}")
async def get_radio(video_id: str, limit: int = Query(default=20, ge=1, le=40)):
    tracks = await asyncio.to_thread(yt.get_radio_tracks, video_id, limit)
    return {"tracks": tracks}


@app.get("/api/import-playlist")
async def import_playlist(url: str = Query(...)):
    try:
        data = await asyncio.to_thread(yt.import_yt_playlist, url)
        return data
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not import playlist: {exc}")


# ---------- Audio Streaming & CORS-safe Thumbnail ----------

@app.get("/api/stream-info/{video_id}")
async def stream_info(video_id: str):
    offline = db.get_offline_track(video_id)
    if offline:
        return {
            "ready": True,
            "source": "offline",
            "size": offline["file_size"],
            "ext": offline["ext"],
        }
    try:
        info = await asyncio.to_thread(yt.resolve_stream, video_id)
        return {
            "ready": True,
            "source": "stream",
            "size": info["content_length"],
            "ext": info["ext"],
            "mime": info["mime"],
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to resolve stream: {exc}")


@app.get("/api/stream/{video_id}")
async def stream_audio(video_id: str, request: Request):
    # 1. Serve immediately from local offline library if downloaded
    offline = db.get_offline_track(video_id)
    if offline and os.path.exists(offline["file_path"]):
        mime_map = {
            "m4a": "audio/mp4",
            "mp4": "audio/mp4",
            "webm": "audio/webm",
            "opus": "audio/ogg",
            "ogg": "audio/ogg",
            "mp3": "audio/mpeg",
        }
        return FileResponse(
            offline["file_path"],
            media_type=mime_map.get(offline["ext"], "audio/mpeg"),
            headers={"X-Hexogram-Source": "offline"},
        )

    # 2. Otherwise proxy YT audio stream with full Range support
    try:
        info = await asyncio.to_thread(yt.resolve_stream, video_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not resolve audio: {exc}")

    req_headers = dict(info.get("headers") or {})
    range_header = request.headers.get("range")
    if range_header:
        req_headers["Range"] = range_header

    client = httpx.AsyncClient(timeout=httpx.Timeout(30.0, read=60.0), follow_redirects=True)
    upstream = await client.send(
        client.build_request("GET", info["url"], headers=req_headers),
        stream=True,
    )

    resp_headers = {
        "Accept-Ranges": "bytes",
        "X-Hexogram-Source": "stream",
        "Cache-Control": "no-store",
    }
    for h in ("content-length", "content-range", "content-type"):
        if h in upstream.headers:
            resp_headers[h.title()] = upstream.headers[h]

    media_type = upstream.headers.get("content-type", info["mime"])

    async def iter_chunks():
        try:
            async for chunk in upstream.aiter_bytes(chunk_size=65536):
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        iter_chunks(),
        status_code=upstream.status_code,
        media_type=media_type,
        headers=resp_headers,
    )


@app.get("/api/thumbnail")
async def proxy_thumbnail(url: str = Query(...)):
    if not url.startswith(("https://", "http://")):
        raise HTTPException(status_code=400, detail="Invalid thumbnail URL")
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            r = await client.get(url)
            return Response(
                content=r.content,
                media_type=r.headers.get("content-type", "image/jpeg"),
                headers={"Cache-Control": "public, max-age=86400"},
            )
    except Exception:
        raise HTTPException(status_code=404, detail="Thumbnail unavailable")


# ---------- Online Lyrics ----------

@app.get("/api/lyrics")
async def get_lyrics(
    video_id: str = Query(...),
    title: str = Query(default=""),
    artist: str = Query(default=""),
    duration: int = Query(default=0),
):
    return await yt.fetch_lyrics(video_id, title, artist, duration)


# ---------- Downloads (Offline Save & File Export) ----------

@app.post("/api/downloads")
def create_download(req: DownloadRequestModel):
    if req.mode not in ("offline", "export"):
        raise HTTPException(status_code=400, detail="mode must be 'offline' or 'export'")
    job = yt.start_download_job(req.track.model_dump(), mode=req.mode)
    return job


@app.post("/api/downloads/playlist-zip")
def create_playlist_zip_download(req: PlaylistZipRequestModel):
    if not req.tracks:
        raise HTTPException(status_code=400, detail="Playlist has no tracks")
    return yt.start_playlist_export_job(req.name, [t.model_dump() for t in req.tracks])


@app.get("/api/downloads")
def list_downloads():
    jobs = sorted(yt.download_jobs.values(), key=lambda x: x["created_at"], reverse=True)
    return {"jobs": jobs[:30]}


@app.get("/api/downloads/{job_id}")
def get_download_status(job_id: str):
    job = yt.download_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Download job not found")
    return job


@app.get("/api/downloads/{job_id}/file")
def download_exported_file(job_id: str):
    job = yt.download_jobs.get(job_id)
    if not job or job["status"] != "done" or not os.path.exists(job["file_path"]):
        raise HTTPException(status_code=404, detail="Exported file not ready")
    return FileResponse(
        job["file_path"],
        filename=job["filename"],
        media_type="application/octet-stream",
    )


@app.post("/api/export-fx-mp4")
async def export_fx_mp4(
    audio: UploadFile = File(...),
    title: str = Form(default="Track"),
    artist: str = Form(default="Artist"),
    thumbnail: str = Form(default=""),
):
    wav_bytes = await audio.read()
    if not wav_bytes:
        raise HTTPException(status_code=400, detail="Empty audio payload")
    try:
        mp4_bytes = await asyncio.to_thread(
            yt.encode_wav_to_mp4,
            wav_bytes,
            thumbnail,
            title,
            artist,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"MP4 FX encoding failed: {exc}")

    safe = yt._safe_filename(f"{artist} - {title} (FX)")
    return Response(
        content=mp4_bytes,
        media_type="video/mp4",
        headers={"Content-Disposition": f'attachment; filename="{safe}.mp4"'},
    )


# ---------- Offline Library ----------

@app.get("/api/offline")
def get_offline_library():
    return {"tracks": db.list_offline_tracks()}


@app.delete("/api/offline/{video_id}")
def remove_offline_track(video_id: str):
    ok = db.delete_offline_track(video_id)
    return {"deleted": ok}


# ---------- Playlists ----------

@app.get("/api/playlists")
def get_playlists(request: Request):
    return {"playlists": db.list_playlists(user_id=_get_user_id(request))}


@app.post("/api/playlists")
def create_playlist(body: CreatePlaylistModel, request: Request):
    tracks = [t.model_dump() for t in body.tracks] if body.tracks else None
    return db.create_playlist(
        body.name, body.description, body.cover_url, tracks, user_id=_get_user_id(request)
    )


@app.patch("/api/playlists/{playlist_id}")
def update_playlist(playlist_id: str, body: UpdatePlaylistModel, request: Request):
    pl = db.update_playlist(
        playlist_id, body.name, body.description, body.cover_url, user_id=_get_user_id(request)
    )
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return pl


@app.delete("/api/playlists/{playlist_id}")
def delete_playlist(playlist_id: str, request: Request):
    ok = db.delete_playlist(playlist_id, user_id=_get_user_id(request))
    return {"deleted": ok}


@app.post("/api/playlists/{playlist_id}/tracks")
def add_playlist_track(playlist_id: str, track: TrackModel, request: Request):
    pl = db.add_track_to_playlist(playlist_id, track.model_dump(), user_id=_get_user_id(request))
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return pl


@app.delete("/api/playlists/{playlist_id}/tracks/{track_id}")
def remove_playlist_track(playlist_id: str, track_id: str, request: Request):
    pl = db.remove_track_from_playlist(playlist_id, track_id, user_id=_get_user_id(request))
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return pl


@app.put("/api/playlists/{playlist_id}/reorder")
def reorder_playlist(playlist_id: str, body: ReorderModel, request: Request):
    pl = db.reorder_playlist_tracks(playlist_id, body.ordered_ids, user_id=_get_user_id(request))
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return pl


# ---------- Favorites ----------

@app.get("/api/favorites")
def get_favorites(request: Request):
    return {"tracks": db.list_favorites(user_id=_get_user_id(request))}


@app.post("/api/favorites")
def add_favorite(track: TrackModel, request: Request):
    return db.add_favorite(track.model_dump(), user_id=_get_user_id(request))


@app.delete("/api/favorites/{video_id}")
def remove_favorite(video_id: str, request: Request):
    return {"deleted": db.remove_favorite(video_id, user_id=_get_user_id(request))}


# ---------- History ----------

@app.get("/api/history")
def get_history(request: Request):
    return {"tracks": db.list_history(user_id=_get_user_id(request))}


@app.post("/api/history")
def add_history(track: TrackModel, request: Request):
    db.add_history(track.model_dump(), user_id=_get_user_id(request))
    return {"ok": True}


@app.delete("/api/history")
def clear_history(request: Request):
    db.clear_history(user_id=_get_user_id(request))
    return {"ok": True}


# ---------- Recaps & Listening Log ----------

@app.post("/api/recap/log")
def log_play(body: PlayLogModel, request: Request):
    return db.log_play_event(
        body.track.model_dump(),
        seconds_listened=body.seconds_listened,
        fx_preset=body.fx_preset,
        viz_mode=body.viz_mode,
        user_id=_get_user_id(request),
    )


@app.get("/api/recap")
def get_recap(
    request: Request,
    start_ts: Optional[float] = Query(default=None),
    end_ts: Optional[float] = Query(default=None),
):
    return db.build_recap(user_id=_get_user_id(request), start_ts=start_ts, end_ts=end_ts)


# ---------- Saved Search Filters ----------

@app.get("/api/saved-filters")
def get_saved_filters(request: Request):
    return {"filters": db.list_saved_filters(user_id=_get_user_id(request))}


@app.post("/api/saved-filters")
def add_saved_filter(body: SavedFilterModel, request: Request):
    return db.create_saved_filter(body.model_dump(), user_id=_get_user_id(request))


@app.delete("/api/saved-filters/{filter_id}")
def delete_saved_filter(filter_id: str, request: Request):
    return {"deleted": db.delete_saved_filter(filter_id, user_id=_get_user_id(request))}


# ---------- Serve Built Frontend (Production / Single-Port Mode) ----------

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        file_path = FRONTEND_DIST / full_path
        if full_path and file_path.exists() and file_path.is_file():
            return FileResponse(str(file_path))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
