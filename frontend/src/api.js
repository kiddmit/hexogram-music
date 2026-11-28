const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) msg = data.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => request('/health'),
  networkInfo: () => request('/network-info'),

  search: ({ q = '', artist = '', mood = '', version = '', duration = 'any', type = 'songs', limit = 30 }) => {
    const params = new URLSearchParams({ q, artist, mood, version, duration, type, limit: String(limit) });
    return request(`/search?${params.toString()}`);
  },

  getMoods: () => request('/moods'),
  getMoodTracks: (params) => request(`/moods/tracks?params=${encodeURIComponent(params)}`),
  getRadio: (videoId) => request(`/radio/${encodeURIComponent(videoId)}`),
  importPlaylist: (url) => request(`/import-playlist?url=${encodeURIComponent(url)}`),

  streamInfo: (videoId) => request(`/stream-info/${encodeURIComponent(videoId)}`),
  streamUrl: (videoId) => `${API_BASE}/stream/${encodeURIComponent(videoId)}`,
  thumbnailUrl: (url) => (url ? `${API_BASE}/thumbnail?url=${encodeURIComponent(url)}` : ''),

  getLyrics: (track) => {
    const params = new URLSearchParams({
      video_id: track.video_id,
      title: track.title || '',
      artist: track.artist || '',
      duration: String(track.duration_seconds || 0),
    });
    return request(`/lyrics?${params.toString()}`);
  },

  // Downloads
  startDownload: (track, mode = 'offline') =>
    request('/downloads', { method: 'POST', body: JSON.stringify({ track, mode }) }),
  getDownloads: () => request('/downloads'),
  getDownloadStatus: (jobId) => request(`/downloads/${encodeURIComponent(jobId)}`),
  exportFileUrl: (jobId) => `${API_BASE}/downloads/${encodeURIComponent(jobId)}/file`,

  // Offline Library
  getOffline: () => request('/offline'),
  deleteOffline: (videoId) => request(`/offline/${encodeURIComponent(videoId)}`, { method: 'DELETE' }),

  // Playlists
  getPlaylists: () => request('/playlists'),
  createPlaylist: (payload) => request('/playlists', { method: 'POST', body: JSON.stringify(payload) }),
  updatePlaylist: (id, payload) => request(`/playlists/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deletePlaylist: (id) => request(`/playlists/${id}`, { method: 'DELETE' }),
  addTrackToPlaylist: (id, track) =>
    request(`/playlists/${id}/tracks`, { method: 'POST', body: JSON.stringify(track) }),
  removeTrackFromPlaylist: (id, trackId) =>
    request(`/playlists/${id}/tracks/${encodeURIComponent(trackId)}`, { method: 'DELETE' }),
  reorderPlaylist: (id, orderedIds) =>
    request(`/playlists/${id}/reorder`, { method: 'PUT', body: JSON.stringify({ ordered_ids: orderedIds }) }),

  // Favorites
  getFavorites: () => request('/favorites'),
  addFavorite: (track) => request('/favorites', { method: 'POST', body: JSON.stringify(track) }),
  removeFavorite: (videoId) => request(`/favorites/${encodeURIComponent(videoId)}`, { method: 'DELETE' }),

  // History
  getHistory: () => request('/history'),
  addHistory: (track) => request('/history', { method: 'POST', body: JSON.stringify(track) }),
  clearHistory: () => request('/history', { method: 'DELETE' }),

  // Saved Search Filters
  getSavedFilters: () => request('/saved-filters'),
  createSavedFilter: (payload) => request('/saved-filters', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSavedFilter: (id) => request(`/saved-filters/${id}`, { method: 'DELETE' }),
};
