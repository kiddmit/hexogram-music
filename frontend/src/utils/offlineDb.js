import { api } from '../api';

const DB_NAME = 'hexogram_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'video_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listDeviceOfflineTracks() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result || [])
          .map(({ blob, ...meta }) => meta)
          .sort((a, b) => (b.downloaded_at || 0) - (a.downloaded_at || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getDeviceOfflineBlobUrl(videoId) {
  try {
    const db = await openDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(videoId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!record?.blob) return null;
    return URL.createObjectURL(record.blob);
  } catch {
    return null;
  }
}

export async function deleteDeviceOfflineTrack(videoId) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(videoId);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function saveTrackOfflineToDevice(track, onProgress) {
  onProgress?.(8);
  await api.streamInfo(track.video_id);
  onProgress?.(22);

  const resp = await fetch(api.streamUrl(track.video_id));
  if (!resp.ok) throw new Error('Could not fetch audio for offline save');

  const contentType = resp.headers.get('content-type') || 'audio/mp4';
  const total = parseInt(resp.headers.get('content-length') || '0', 10);
  const reader = resp.body?.getReader();
  const chunks = [];
  let loaded = 0;

  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      if (total > 0) {
        onProgress?.(Math.min(95, 22 + Math.round((loaded / total) * 73)));
      }
    }
  } else {
    chunks.push(new Uint8Array(await resp.arrayBuffer()));
  }

  const blob = new Blob(chunks, { type: contentType });
  const record = {
    video_id: track.video_id,
    title: track.title || 'Unknown',
    artist: track.artist || 'Unknown Artist',
    album: track.album || '',
    duration: track.duration || '',
    duration_seconds: track.duration_seconds || 0,
    thumbnail: track.thumbnail || '',
    file_size: blob.size,
    downloaded_at: Date.now() / 1000,
    blob,
  };

  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  onProgress?.(100);
  const { blob: _b, ...meta } = record;
  return meta;
}
