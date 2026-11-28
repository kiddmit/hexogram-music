import os
import sqlite3
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
OFFLINE_DIR = DATA_DIR / "offline"
EXPORTS_DIR = DATA_DIR / "exports"
DB_PATH = DATA_DIR / "hexogram.db"

DATA_DIR.mkdir(parents=True, exist_ok=True)
OFFLINE_DIR.mkdir(parents=True, exist_ok=True)
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)


@contextmanager
def get_db():
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS playlists (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT DEFAULT '',
                cover_url TEXT DEFAULT '',
                created_at REAL NOT NULL
            );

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
                added_at REAL NOT NULL,
                FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS favorites (
                video_id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT DEFAULT '',
                duration TEXT DEFAULT '',
                duration_seconds INTEGER DEFAULT 0,
                thumbnail TEXT DEFAULT '',
                added_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS history (
                id TEXT PRIMARY KEY,
                video_id TEXT NOT NULL,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT DEFAULT '',
                duration TEXT DEFAULT '',
                duration_seconds INTEGER DEFAULT 0,
                thumbnail TEXT DEFAULT '',
                played_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS saved_filters (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                query TEXT DEFAULT '',
                artist TEXT DEFAULT '',
                mood TEXT DEFAULT '',
                version TEXT DEFAULT '',
                duration_filter TEXT DEFAULT 'any',
                created_at REAL NOT NULL
            );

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
                downloaded_at REAL NOT NULL
            );
            """
        )


def _row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return dict(row)


# ---------- Playlists ----------

def list_playlists() -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM playlists ORDER BY created_at DESC"
        ).fetchall()
        result = []
        for r in rows:
            pl = _row_to_dict(r)
            tracks = conn.execute(
                "SELECT * FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC",
                (pl["id"],),
            ).fetchall()
            pl["tracks"] = [_row_to_dict(t) for t in tracks]
            pl["track_count"] = len(pl["tracks"])
            if not pl["cover_url"] and pl["tracks"]:
                pl["cover_url"] = pl["tracks"][0]["thumbnail"]
            result.append(pl)
        return result


def create_playlist(name: str, description: str = "", cover_url: str = "", tracks: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    pl_id = str(uuid.uuid4())
    now = time.time()
    with get_db() as conn:
        conn.execute(
            "INSERT INTO playlists (id, name, description, cover_url, created_at) VALUES (?, ?, ?, ?, ?)",
            (pl_id, name.strip(), description.strip(), cover_url, now),
        )
        if tracks:
            for idx, t in enumerate(tracks):
                conn.execute(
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
    return get_playlist(pl_id)


def get_playlist(playlist_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM playlists WHERE id = ?", (playlist_id,)).fetchone()
        if not row:
            return None
        pl = _row_to_dict(row)
        tracks = conn.execute(
            "SELECT * FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC",
            (playlist_id,),
        ).fetchall()
        pl["tracks"] = [_row_to_dict(t) for t in tracks]
        pl["track_count"] = len(pl["tracks"])
        if not pl["cover_url"] and pl["tracks"]:
            pl["cover_url"] = pl["tracks"][0]["thumbnail"]
        return pl


def update_playlist(playlist_id: str, name: Optional[str] = None, description: Optional[str] = None) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM playlists WHERE id = ?", (playlist_id,)).fetchone()
        if not existing:
            return None
        new_name = name.strip() if name is not None else existing["name"]
        new_desc = description.strip() if description is not None else existing["description"]
        conn.execute(
            "UPDATE playlists SET name = ?, description = ? WHERE id = ?",
            (new_name, new_desc, playlist_id),
        )
    return get_playlist(playlist_id)


def delete_playlist(playlist_id: str) -> bool:
    with get_db() as conn:
        cur = conn.execute("DELETE FROM playlists WHERE id = ?", (playlist_id,))
        return cur.rowcount > 0


def add_track_to_playlist(playlist_id: str, track: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        exists = conn.execute("SELECT 1 FROM playlists WHERE id = ?", (playlist_id,)).fetchone()
        if not exists:
            return None
        max_pos = conn.execute(
            "SELECT COALESCE(MAX(position), -1) FROM playlist_tracks WHERE playlist_id = ?",
            (playlist_id,),
        ).fetchone()[0]
        conn.execute(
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
    return get_playlist(playlist_id)


def remove_track_from_playlist(playlist_id: str, track_row_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        conn.execute(
            "DELETE FROM playlist_tracks WHERE playlist_id = ? AND (id = ? OR video_id = ?)",
            (playlist_id, track_row_id, track_row_id),
        )
        rows = conn.execute(
            "SELECT id FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC",
            (playlist_id,),
        ).fetchall()
        for idx, r in enumerate(rows):
            conn.execute("UPDATE playlist_tracks SET position = ? WHERE id = ?", (idx, r["id"]))
    return get_playlist(playlist_id)


def reorder_playlist_tracks(playlist_id: str, ordered_ids: List[str]) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        for idx, tid in enumerate(ordered_ids):
            conn.execute(
                "UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND id = ?",
                (idx, playlist_id, tid),
            )
    return get_playlist(playlist_id)


# ---------- Favorites ----------

def list_favorites() -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM favorites ORDER BY added_at DESC").fetchall()
        return [_row_to_dict(r) for r in rows]


def add_favorite(track: Dict[str, Any]) -> Dict[str, Any]:
    with get_db() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO favorites
            (video_id, title, artist, album, duration, duration_seconds, thumbnail, added_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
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


def remove_favorite(video_id: str) -> bool:
    with get_db() as conn:
        cur = conn.execute("DELETE FROM favorites WHERE video_id = ?", (video_id,))
        return cur.rowcount > 0


# ---------- History ----------

def list_history(limit: int = 50) -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM history ORDER BY played_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [_row_to_dict(r) for r in rows]


def add_history(track: Dict[str, Any]):
    with get_db() as conn:
        conn.execute("DELETE FROM history WHERE video_id = ?", (track["video_id"],))
        conn.execute(
            """
            INSERT INTO history
            (id, video_id, title, artist, album, duration, duration_seconds, thumbnail, played_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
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


def clear_history():
    with get_db() as conn:
        conn.execute("DELETE FROM history")


# ---------- Saved Filters ----------

def list_saved_filters() -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM saved_filters ORDER BY created_at DESC").fetchall()
        return [_row_to_dict(r) for r in rows]


def create_saved_filter(data: Dict[str, Any]) -> Dict[str, Any]:
    fid = str(uuid.uuid4())
    now = time.time()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO saved_filters (id, name, query, artist, mood, version, duration_filter, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fid,
                data.get("name", "Saved Filter").strip(),
                data.get("query", ""),
                data.get("artist", ""),
                data.get("mood", ""),
                data.get("version", ""),
                data.get("duration_filter", "any"),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM saved_filters WHERE id = ?", (fid,)).fetchone()
        return _row_to_dict(row)


def delete_saved_filter(filter_id: str) -> bool:
    with get_db() as conn:
        cur = conn.execute("DELETE FROM saved_filters WHERE id = ?", (filter_id,))
        return cur.rowcount > 0


# ---------- Offline Library ----------

def list_offline_tracks() -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM offline_tracks ORDER BY downloaded_at DESC").fetchall()
        valid = []
        for r in rows:
            item = _row_to_dict(r)
            if os.path.exists(item["file_path"]):
                valid.append(item)
            else:
                conn.execute("DELETE FROM offline_tracks WHERE video_id = ?", (item["video_id"],))
        return valid


def get_offline_track(video_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM offline_tracks WHERE video_id = ?", (video_id,)).fetchone()
        if not row:
            return None
        item = _row_to_dict(row)
        if os.path.exists(item["file_path"]):
            return item
        conn.execute("DELETE FROM offline_tracks WHERE video_id = ?", (video_id,))
        return None


def upsert_offline_track(track: Dict[str, Any], file_path: str, ext: str, file_size: int) -> Dict[str, Any]:
    now = time.time()
    with get_db() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO offline_tracks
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
        row = conn.execute("SELECT * FROM offline_tracks WHERE video_id = ?", (track["video_id"],)).fetchone()
        return _row_to_dict(row)


def delete_offline_track(video_id: str) -> bool:
    with get_db() as conn:
        row = conn.execute("SELECT file_path FROM offline_tracks WHERE video_id = ?", (video_id,)).fetchone()
        if row and row["file_path"] and os.path.exists(row["file_path"]):
            try:
                os.remove(row["file_path"])
            except OSError:
                pass
        cur = conn.execute("DELETE FROM offline_tracks WHERE video_id = ?", (video_id,))
        return cur.rowcount > 0
