import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
OFFLINE_DIR = DATA_DIR / "offline"
EXPORTS_DIR = DATA_DIR / "exports"
DB_PATH = DATA_DIR / "hexogram.db"

DATA_DIR.mkdir(parents=True, exist_ok=True)
OFFLINE_DIR.mkdir(parents=True, exist_ok=True)
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)


def _load_dotenv_file():
    """Load .env or .env.local from project root without overriding existing process env vars."""
    project_root = BASE_DIR.parent
    for fname in (".env", ".env.local"):
        fpath = project_root / fname
        if not fpath.exists():
            continue
        try:
            for line in fpath.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
        except Exception:
            pass


_load_dotenv_file()

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USE_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))
AUTH_SECRET = os.environ.get("HEXOGRAM_SECRET", "hexogram-local-star-secret-change-in-prod")


def _q(sql: str) -> str:
    """Convert SQLite '?' placeholders to PostgreSQL '%s' when using Postgres."""
    return sql.replace("?", "%s") if USE_POSTGRES else sql


class _DBCursor:
    def __init__(self, conn, is_pg: bool):
        self.conn = conn
        self.is_pg = is_pg

    def execute(self, sql: str, params: Tuple = ()):
        q = _q(sql)
        if self.is_pg:
            cur = self.conn.cursor()
            cur.execute(q, params)
            return cur
        return self.conn.execute(q, params)

    def fetchall(self, sql: str, params: Tuple = ()) -> List[Dict[str, Any]]:
        cur = self.execute(sql, params)
        rows = cur.fetchall()
        if self.is_pg:
            cols = [d[0] for d in cur.description] if cur.description else []
            return [dict(zip(cols, r)) for r in rows]
        return [dict(r) for r in rows]

    def fetchone(self, sql: str, params: Tuple = ()) -> Optional[Dict[str, Any]]:
        cur = self.execute(sql, params)
        row = cur.fetchone()
        if not row:
            return None
        if self.is_pg:
            cols = [d[0] for d in cur.description] if cur.description else []
            return dict(zip(cols, row))
        return dict(row)


@contextmanager
def get_db():
    if USE_POSTGRES:
        import psycopg
        conn = psycopg.connect(DATABASE_URL)
        try:
            yield _DBCursor(conn, True)
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield _DBCursor(conn, False)
            conn.commit()
        finally:
            conn.close()


def _ensure_column(db: _DBCursor, table: str, column: str, col_def: str):
    if USE_POSTGRES:
        db.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {col_def}")
    else:
        cols = [r["name"] for r in db.fetchall(f"PRAGMA table_info({table})")]
        if column not in cols:
            db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}")


def init_db():
    statements = [
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            avatar_color TEXT DEFAULT '#ec4899',
            created_at DOUBLE PRECISION NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS playlists (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT 'guest',
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            cover_url TEXT DEFAULT '',
            created_at DOUBLE PRECISION NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS playlist_tracks (
            id TEXT PRIMARY KEY,
            playlist_id TEXT NOT NULL,
            video_id TEXT NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT DEFAULT '',
            duration TEXT DEFAULT '',
            duration_seconds INTEGER DEFAULT 0,
            thumbnail TEXT DEFAULT '',
            position INTEGER NOT NULL,
            added_at DOUBLE PRECISION NOT NULL,
            FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS favorites (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT 'guest',
            video_id TEXT NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT DEFAULT '',
            duration TEXT DEFAULT '',
            duration_seconds INTEGER DEFAULT 0,
            thumbnail TEXT DEFAULT '',
            added_at DOUBLE PRECISION NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS history (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT 'guest',
            video_id TEXT NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT DEFAULT '',
            duration TEXT DEFAULT '',
            duration_seconds INTEGER DEFAULT 0,
            thumbnail TEXT DEFAULT '',
            played_at DOUBLE PRECISION NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS listening_log (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT 'guest',
            video_id TEXT NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT DEFAULT '',
            thumbnail TEXT DEFAULT '',
            seconds_listened INTEGER DEFAULT 0,
            fx_preset TEXT DEFAULT 'flat',
            viz_mode TEXT DEFAULT 'aurora',
            played_at DOUBLE PRECISION NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS saved_filters (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT 'guest',
            name TEXT NOT NULL,
            query TEXT DEFAULT '',
            artist TEXT DEFAULT '',
            mood TEXT DEFAULT '',
            version TEXT DEFAULT '',
            duration_filter TEXT DEFAULT 'any',
            created_at DOUBLE PRECISION NOT NULL
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS offline_tracks (
            video_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT DEFAULT '',
            duration TEXT DEFAULT '',
            duration_seconds INTEGER DEFAULT 0,
            thumbnail TEXT DEFAULT '',
            file_path TEXT NOT NULL,
            ext TEXT NOT NULL,
            file_size INTEGER DEFAULT 0,
            downloaded_at DOUBLE PRECISION NOT NULL
        )
        """,
    ]

    with get_db() as db:
        for stmt in statements:
            db.execute(stmt)

        # Safe schema migration for existing SQLite databases created before accounts
        _ensure_column(db, "playlists", "user_id", "TEXT NOT NULL DEFAULT 'guest'")
        _ensure_column(db, "history", "user_id", "TEXT NOT NULL DEFAULT 'guest'")
        _ensure_column(db, "saved_filters", "user_id", "TEXT NOT NULL DEFAULT 'guest'")
        _ensure_column(db, "favorites", "user_id", "TEXT NOT NULL DEFAULT 'guest'")
        _ensure_column(db, "favorites", "id", "TEXT DEFAULT ''")


# ---------- Password Hashing & Token Auth ----------

def _hash_password(password: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000)
    return f"{salt}${dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        salt, hex_hash = stored.split("$", 1)
        check = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000).hex()
        return hmac.compare_digest(check, hex_hash)
    except Exception:
        return False


def create_token(user: Dict[str, Any]) -> str:
    payload = {
        "uid": user["id"],
        "username": user["username"],
        "exp": int(time.time()) + 60 * 60 * 24 * 60,  # 60 days
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), raw.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def verify_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    try:
        raw, sig = token.split(".", 1)
        expected = hmac.new(AUTH_SECRET.encode("utf-8"), raw.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        padded = raw + "=" * (-len(raw) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("exp", 0) < time.time():
            return None
        return get_user_by_id(payload["uid"])
    except Exception:
        return None


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as db:
        row = db.fetchone(
            "SELECT id, username, display_name, avatar_color, created_at FROM users WHERE id = ?",
            (user_id,),
        )
        return row


def register_user(username: str, password: str, display_name: str = "") -> Dict[str, Any]:
    clean_user = username.strip().lower()
    if len(clean_user) < 3 or len(clean_user) > 32:
        raise ValueError("Username must be 3–32 characters.")
    if len(password) < 4:
        raise ValueError("Password must be at least 4 characters.")

    disp = display_name.strip() or username.strip()
    colors = ["#ec4899", "#8b5cf6", "#06b6d4", "#f59e0b", "#10b981", "#f43f5e"]
    avatar_color = colors[sum(ord(c) for c in clean_user) % len(colors)]

    with get_db() as db:
        existing = db.fetchone("SELECT id FROM users WHERE username = ?", (clean_user,))
        if existing:
            raise ValueError("Username is already taken.")
        uid = str(uuid.uuid4())
        now = time.time()
        db.execute(
            "INSERT INTO users (id, username, display_name, password_hash, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (uid, clean_user, disp, _hash_password(password), avatar_color, now),
        )
    return get_user_by_id(uid)


def authenticate_user(username: str, password: str) -> Optional[Dict[str, Any]]:
    clean_user = username.strip().lower()
    with get_db() as db:
        row = db.fetchone("SELECT * FROM users WHERE username = ?", (clean_user,))
        if not row or not _verify_password(password, row["password_hash"]):
            return None
        return {
            "id": row["id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "avatar_color": row["avatar_color"],
            "created_at": row["created_at"],
        }


def migrate_guest_data_to_user(user_id: str, guest_id: str = "guest"):
    """Copies only this browser's guest playlists/favorites/logs into a newly created user."""
    with get_db() as db:
        db.execute("UPDATE playlists SET user_id = ? WHERE user_id = ?", (user_id, guest_id))
        db.execute("UPDATE favorites SET user_id = ? WHERE user_id = ?", (user_id, guest_id))
        db.execute("UPDATE history SET user_id = ? WHERE user_id = ?", (user_id, guest_id))
        db.execute("UPDATE listening_log SET user_id = ? WHERE user_id = ?", (user_id, guest_id))
        db.execute("UPDATE saved_filters SET user_id = ? WHERE user_id = ?", (user_id, guest_id))


# ---------- Playlists ----------

def list_playlists(user_id: str = "guest") -> List[Dict[str, Any]]:
    with get_db() as db:
        rows = db.fetchall(
            "SELECT * FROM playlists WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,),
        )
        result = []
        for pl in rows:
            tracks = db.fetchall(
                "SELECT * FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC",
                (pl["id"],),
            )
            pl["tracks"] = tracks
            pl["track_count"] = len(tracks)
            if not pl["cover_url"] and tracks:
                pl["cover_url"] = tracks[0]["thumbnail"]
            result.append(pl)
        return result


def create_playlist(
    name: str,
    description: str = "",
    cover_url: str = "",
    tracks: Optional[List[Dict[str, Any]]] = None,
    user_id: str = "guest",
) -> Dict[str, Any]:
    pl_id = str(uuid.uuid4())
    now = time.time()
    with get_db() as db:
        db.execute(
            "INSERT INTO playlists (id, user_id, name, description, cover_url, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (pl_id, user_id, name.strip(), description.strip(), cover_url, now),
        )
        if tracks:
            for idx, t in enumerate(tracks):
                db.execute(
                    """
                    INSERT INTO playlist_tracks
                    (id, playlist_id, video_id, title, artist, album, duration, duration_seconds, thumbnail, position, added_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        pl_id,
                        t["video_id"],
                        t.get("title", "Unknown"),
                        t.get("artist", "Unknown Artist"),
                        t.get("album", ""),
                        t.get("duration", ""),
                        int(t.get("duration_seconds") or 0),
                        t.get("thumbnail", ""),
                        idx,
                        now,
                    ),
                )
    return get_playlist(pl_id, user_id=user_id)


def get_playlist(playlist_id: str, user_id: str = "guest") -> Optional[Dict[str, Any]]:
    with get_db() as db:
        pl = db.fetchone(
            "SELECT * FROM playlists WHERE id = ? AND user_id = ?",
            (playlist_id, user_id),
        )
        if not pl:
            return None
        tracks = db.fetchall(
            "SELECT * FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC",
            (playlist_id,),
        )
        pl["tracks"] = tracks
        pl["track_count"] = len(tracks)
        if not pl["cover_url"] and tracks:
            pl["cover_url"] = tracks[0]["thumbnail"]
        return pl


def update_playlist(
    playlist_id: str,
    name: Optional[str] = None,
    description: Optional[str] = None,
    cover_url: Optional[str] = None,
    user_id: str = "guest",
) -> Optional[Dict[str, Any]]:
    with get_db() as db:
        existing = db.fetchone("SELECT * FROM playlists WHERE id = ? AND user_id = ?", (playlist_id, user_id))
        if not existing:
            return None
        new_name = name.strip() if name is not None else existing["name"]
        new_desc = description.strip() if description is not None else existing["description"]
        new_cover = cover_url if cover_url is not None else existing["cover_url"]
        db.execute(
            "UPDATE playlists SET name = ?, description = ?, cover_url = ? WHERE id = ? AND user_id = ?",
            (new_name, new_desc, new_cover, playlist_id, user_id),
        )
    return get_playlist(playlist_id, user_id=user_id)


def delete_playlist(playlist_id: str, user_id: str = "guest") -> bool:
    with get_db() as db:
        cur = db.execute("DELETE FROM playlists WHERE id = ? AND user_id = ?", (playlist_id, user_id))
        return cur.rowcount > 0


def add_track_to_playlist(playlist_id: str, track: Dict[str, Any], user_id: str = "guest") -> Optional[Dict[str, Any]]:
    with get_db() as db:
        exists = db.fetchone("SELECT id FROM playlists WHERE id = ? AND user_id = ?", (playlist_id, user_id))
        if not exists:
            return None
        row = db.fetchone(
            "SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_tracks WHERE playlist_id = ?",
            (playlist_id,),
        )
        max_pos = row["max_pos"] if row else -1
        db.execute(
            """
            INSERT INTO playlist_tracks
            (id, playlist_id, video_id, title, artist, album, duration, duration_seconds, thumbnail, position, added_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                playlist_id,
                track["video_id"],
                track.get("title", "Unknown"),
                track.get("artist", "Unknown Artist"),
                track.get("album", ""),
                track.get("duration", ""),
                int(track.get("duration_seconds") or 0),
                track.get("thumbnail", ""),
                max_pos + 1,
                time.time(),
            ),
        )
    return get_playlist(playlist_id, user_id=user_id)


def remove_track_from_playlist(playlist_id: str, track_row_id: str, user_id: str = "guest") -> Optional[Dict[str, Any]]:
    with get_db() as db:
        exists = db.fetchone("SELECT id FROM playlists WHERE id = ? AND user_id = ?", (playlist_id, user_id))
        if not exists:
            return None
        db.execute(
            "DELETE FROM playlist_tracks WHERE playlist_id = ? AND (id = ? OR video_id = ?)",
            (playlist_id, track_row_id, track_row_id),
        )
        rows = db.fetchall(
            "SELECT id FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC",
            (playlist_id,),
        )
        for idx, r in enumerate(rows):
            db.execute("UPDATE playlist_tracks SET position = ? WHERE id = ?", (idx, r["id"]))
    return get_playlist(playlist_id, user_id=user_id)


def reorder_playlist_tracks(playlist_id: str, ordered_ids: List[str], user_id: str = "guest") -> Optional[Dict[str, Any]]:
    with get_db() as db:
        exists = db.fetchone("SELECT id FROM playlists WHERE id = ? AND user_id = ?", (playlist_id, user_id))
        if not exists:
            return None
        for idx, tid in enumerate(ordered_ids):
            db.execute(
                "UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND id = ?",
                (idx, playlist_id, tid),
            )
    return get_playlist(playlist_id, user_id=user_id)


# ---------- Favorites ----------

def list_favorites(user_id: str = "guest") -> List[Dict[str, Any]]:
    with get_db() as db:
        return db.fetchall(
            "SELECT * FROM favorites WHERE user_id = ? ORDER BY added_at DESC",
            (user_id,),
        )


def add_favorite(track: Dict[str, Any], user_id: str = "guest") -> Dict[str, Any]:
    with get_db() as db:
        db.execute("DELETE FROM favorites WHERE user_id = ? AND video_id = ?", (user_id, track["video_id"]))
        db.execute(
            """
            INSERT INTO favorites
            (id, user_id, video_id, title, artist, album, duration, duration_seconds, thumbnail, added_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                user_id,
                track["video_id"],
                track.get("title", "Unknown"),
                track.get("artist", "Unknown Artist"),
                track.get("album", ""),
                track.get("duration", ""),
                int(track.get("duration_seconds") or 0),
                track.get("thumbnail", ""),
                time.time(),
            ),
        )
    return track


def remove_favorite(video_id: str, user_id: str = "guest") -> bool:
    with get_db() as db:
        cur = db.execute("DELETE FROM favorites WHERE user_id = ? AND video_id = ?", (user_id, video_id))
        return cur.rowcount > 0


# ---------- History ----------

def list_history(user_id: str = "guest", limit: int = 50) -> List[Dict[str, Any]]:
    with get_db() as db:
        return db.fetchall(
            "SELECT * FROM history WHERE user_id = ? ORDER BY played_at DESC LIMIT ?",
            (user_id, limit),
        )


def add_history(track: Dict[str, Any], user_id: str = "guest"):
    with get_db() as db:
        db.execute("DELETE FROM history WHERE user_id = ? AND video_id = ?", (user_id, track["video_id"]))
        db.execute(
            """
            INSERT INTO history
            (id, user_id, video_id, title, artist, album, duration, duration_seconds, thumbnail, played_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                user_id,
                track["video_id"],
                track.get("title", "Unknown"),
                track.get("artist", "Unknown Artist"),
                track.get("album", ""),
                track.get("duration", ""),
                int(track.get("duration_seconds") or 0),
                track.get("thumbnail", ""),
                time.time(),
            ),
        )


def clear_history(user_id: str = "guest"):
    with get_db() as db:
        db.execute("DELETE FROM history WHERE user_id = ?", (user_id,))


# ---------- Listening Log & Recaps ----------

def log_play_event(
    track: Dict[str, Any],
    seconds_listened: int = 30,
    fx_preset: str = "flat",
    viz_mode: str = "aurora",
    user_id: str = "guest",
    played_at: Optional[float] = None,
) -> Dict[str, Any]:
    ev_id = str(uuid.uuid4())
    ts = played_at if played_at is not None else time.time()
    sec = max(1, int(seconds_listened or 30))
    with get_db() as db:
        db.execute(
            """
            INSERT INTO listening_log
            (id, user_id, video_id, title, artist, album, thumbnail, seconds_listened, fx_preset, viz_mode, played_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ev_id,
                user_id,
                track["video_id"],
                track.get("title", "Unknown"),
                track.get("artist", "Unknown Artist"),
                track.get("album", ""),
                track.get("thumbnail", ""),
                sec,
                fx_preset or "flat",
                viz_mode or "aurora",
                ts,
            ),
        )
    return {"id": ev_id, "played_at": ts}


def list_listening_log(user_id: str = "guest", start_ts: Optional[float] = None, end_ts: Optional[float] = None) -> List[Dict[str, Any]]:
    with get_db() as db:
        if start_ts is not None and end_ts is not None:
            return db.fetchall(
                "SELECT * FROM listening_log WHERE user_id = ? AND played_at >= ? AND played_at <= ? ORDER BY played_at DESC",
                (user_id, start_ts, end_ts),
            )
        if start_ts is not None:
            return db.fetchall(
                "SELECT * FROM listening_log WHERE user_id = ? AND played_at >= ? ORDER BY played_at DESC",
                (user_id, start_ts),
            )
        return db.fetchall(
            "SELECT * FROM listening_log WHERE user_id = ? ORDER BY played_at DESC",
            (user_id,),
        )


def build_recap(user_id: str = "guest", start_ts: Optional[float] = None, end_ts: Optional[float] = None) -> Dict[str, Any]:
    events = list_listening_log(user_id=user_id, start_ts=start_ts, end_ts=end_ts)
    if not events:
        return {
            "total_plays": 0,
            "total_seconds": 0,
            "total_minutes": 0,
            "unique_songs": 0,
            "unique_artists": 0,
            "longest_streak_days": 0,
            "peak_hour": None,
            "personality": "New Explorer",
            "top_songs": [],
            "top_artists": [],
            "top_fx_presets": [],
            "top_visualizers": [],
            "hourly_distribution": [0] * 24,
            "weekday_distribution": [0] * 7,
        }

    total_seconds = 0
    songs_map: Dict[str, Dict[str, Any]] = {}
    artists_map: Dict[str, Dict[str, Any]] = {}
    fx_map: Dict[str, int] = {}
    viz_map: Dict[str, int] = {}
    hourly = [0] * 24
    weekdays = [0] * 7
    active_dates = set()

    for ev in events:
        sec = int(ev.get("seconds_listened") or 0)
        total_seconds += sec
        vid = ev["video_id"]

        if vid not in songs_map:
            songs_map[vid] = {
                "video_id": vid,
                "title": ev["title"],
                "artist": ev["artist"],
                "album": ev.get("album", ""),
                "thumbnail": ev.get("thumbnail", ""),
                "plays": 0,
                "seconds": 0,
            }
        songs_map[vid]["plays"] += 1
        songs_map[vid]["seconds"] += sec

        primary_artist = (ev.get("artist") or "Unknown Artist").split(",")[0].strip()
        if primary_artist not in artists_map:
            artists_map[primary_artist] = {
                "artist": primary_artist,
                "thumbnail": ev.get("thumbnail", ""),
                "plays": 0,
                "seconds": 0,
            }
        artists_map[primary_artist]["plays"] += 1
        artists_map[primary_artist]["seconds"] += sec

        fx = ev.get("fx_preset") or "flat"
        fx_map[fx] = fx_map.get(fx, 0) + 1
        viz = ev.get("viz_mode") or "aurora"
        viz_map[viz] = viz_map.get(viz, 0) + 1

        dt = datetime.fromtimestamp(ev["played_at"])
        hourly[dt.hour] += 1
        weekdays[dt.weekday()] += 1
        active_dates.add(dt.date())

    # Longest daily streak
    sorted_days = sorted(active_dates)
    longest_streak = 1
    cur_streak = 1
    for i in range(1, len(sorted_days)):
        if (sorted_days[i] - sorted_days[i - 1]).days == 1:
            cur_streak += 1
            longest_streak = max(longest_streak, cur_streak)
        else:
            cur_streak = 1

    peak_hour = max(range(24), key=lambda h: hourly[h])
    if peak_hour >= 22 or peak_hour < 4:
        personality = "Midnight Star"
    elif 4 <= peak_hour < 11:
        personality = "Morning Spark"
    elif 11 <= peak_hour < 17:
        personality = "Daylight Groover"
    else:
        personality = "Sunset Dreamer"

    top_songs = sorted(songs_map.values(), key=lambda x: (x["plays"], x["seconds"]), reverse=True)[:10]
    top_artists = sorted(artists_map.values(), key=lambda x: (x["plays"], x["seconds"]), reverse=True)[:8]
    top_fx = sorted([{"preset": k, "count": v} for k, v in fx_map.items()], key=lambda x: x["count"], reverse=True)
    top_viz = sorted([{"mode": k, "count": v} for k, v in viz_map.items()], key=lambda x: x["count"], reverse=True)

    return {
        "total_plays": len(events),
        "total_seconds": total_seconds,
        "total_minutes": round(total_seconds / 60, 1),
        "unique_songs": len(songs_map),
        "unique_artists": len(artists_map),
        "longest_streak_days": longest_streak,
        "peak_hour": peak_hour,
        "personality": personality,
        "top_songs": top_songs,
        "top_artists": top_artists,
        "top_fx_presets": top_fx,
        "top_visualizers": top_viz,
        "hourly_distribution": hourly,
        "weekday_distribution": weekdays,
    }


# ---------- Saved Filters ----------

def list_saved_filters(user_id: str = "guest") -> List[Dict[str, Any]]:
    with get_db() as db:
        return db.fetchall(
            "SELECT * FROM saved_filters WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,),
        )


def create_saved_filter(data: Dict[str, Any], user_id: str = "guest") -> Dict[str, Any]:
    fid = str(uuid.uuid4())
    now = time.time()
    with get_db() as db:
        db.execute(
            """
            INSERT INTO saved_filters (id, user_id, name, query, artist, mood, version, duration_filter, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fid,
                user_id,
                data.get("name", "Saved Filter").strip(),
                data.get("query", ""),
                data.get("artist", ""),
                data.get("mood", ""),
                data.get("version", ""),
                data.get("duration_filter", "any"),
                now,
            ),
        )
        return db.fetchone("SELECT * FROM saved_filters WHERE id = ?", (fid,))


def delete_saved_filter(filter_id: str, user_id: str = "guest") -> bool:
    with get_db() as db:
        cur = db.execute("DELETE FROM saved_filters WHERE id = ? AND user_id = ?", (filter_id, user_id))
        return cur.rowcount > 0


# ---------- Offline Library (Local Device/Server Cache) ----------

def list_offline_tracks() -> List[Dict[str, Any]]:
    with get_db() as db:
        rows = db.fetchall("SELECT * FROM offline_tracks ORDER BY downloaded_at DESC")
        valid = []
        for item in rows:
            if os.path.exists(item["file_path"]):
                valid.append(item)
            else:
                db.execute("DELETE FROM offline_tracks WHERE video_id = ?", (item["video_id"],))
        return valid


def get_offline_track(video_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as db:
        item = db.fetchone("SELECT * FROM offline_tracks WHERE video_id = ?", (video_id,))
        if not item:
            return None
        if os.path.exists(item["file_path"]):
            return item
        db.execute("DELETE FROM offline_tracks WHERE video_id = ?", (video_id,))
        return None


def upsert_offline_track(track: Dict[str, Any], file_path: str, ext: str, file_size: int) -> Dict[str, Any]:
    now = time.time()
    with get_db() as db:
        db.execute("DELETE FROM offline_tracks WHERE video_id = ?", (track["video_id"],))
        db.execute(
            """
            INSERT INTO offline_tracks
            (video_id, title, artist, album, duration, duration_seconds, thumbnail, file_path, ext, file_size, downloaded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                track["video_id"],
                track.get("title", "Unknown"),
                track.get("artist", "Unknown Artist"),
                track.get("album", ""),
                track.get("duration", ""),
                int(track.get("duration_seconds") or 0),
                track.get("thumbnail", ""),
                file_path,
                ext,
                file_size,
                now,
            ),
        )
        return db.fetchone("SELECT * FROM offline_tracks WHERE video_id = ?", (track["video_id"],))


def delete_offline_track(video_id: str) -> bool:
    with get_db() as db:
        row = db.fetchone("SELECT file_path FROM offline_tracks WHERE video_id = ?", (video_id,))
        if row and row["file_path"] and os.path.exists(row["file_path"]):
            try:
                os.remove(row["file_path"])
            except OSError:
                pass
        cur = db.execute("DELETE FROM offline_tracks WHERE video_id = ?", (video_id,))
        return cur.rowcount > 0
