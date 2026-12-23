import type { LyricsResult, MusicTrack, CatalogSearchResult } from '../services/musicApi';

export interface UserPlaylist {
  id: string;
  name: string;
  tracks: MusicTrack[];
  createdAt: number;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface UserPreferences {
  theme: 'light' | 'dark';
  volume: number;
  isMuted: boolean;
  rpm: 33 | 45;
  crackleEnabled: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
}

const KEYS = {
  savedTracks: 'waxline_saved_tracks_v1',
  playlists: 'waxline_playlists_v1',
  lastTrack: 'waxline_last_track_v1',
  prefs: 'waxline_prefs_v1',
  recentSearches: 'waxline_recent_searches_v1',
  searchCache: 'waxline_search_cache_v9',
  lyricsCache: 'waxline_lyrics_cache_v2',
} as const;

const RECENT_SEARCH_MAX = 6;

const SEARCH_TTL_MS = 60 * 60 * 1000; // 1 hour
const SEARCH_MAX_ENTRIES = 8;
const LYRICS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LYRICS_MAX_ENTRIES = 40;

const DEFAULT_PREFS: UserPreferences = {
  theme: 'light',
  volume: 0.78,
  isMuted: false,
  rpm: 33,
  crackleEnabled: false,
  shuffle: false,
  repeatMode: 'all',
};

function safeGet<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

function isPersistableTrack(track: MusicTrack): boolean {
  return Boolean(track && track.id && track.source !== 'local');
}

export function loadSavedTracks(): MusicTrack[] {
  const data = safeGet<MusicTrack[]>(KEYS.savedTracks);
  if (!Array.isArray(data)) return [];
  return data.filter(isPersistableTrack);
}

export function persistSavedTracks(tracks: MusicTrack[]): void {
  safeSet(KEYS.savedTracks, tracks.filter(isPersistableTrack));
}

export function loadPlaylists(): UserPlaylist[] {
  const data = safeGet<UserPlaylist[]>(KEYS.playlists);
  if (!Array.isArray(data)) return [];
  return data
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    .map((p) => ({
      ...p,
      tracks: Array.isArray(p.tracks) ? p.tracks.filter(isPersistableTrack) : [],
    }));
}

export function persistPlaylists(playlists: UserPlaylist[]): void {
  safeSet(
    KEYS.playlists,
    playlists.map((p) => ({
      ...p,
      tracks: p.tracks.filter(isPersistableTrack),
    }))
  );
}

export function loadLastTrack(): MusicTrack | null {
  const data = safeGet<MusicTrack>(KEYS.lastTrack);
  return data && isPersistableTrack(data) && data.isFullTrack ? data : null;
}

export function persistLastTrack(track: MusicTrack | null): void {
  if (!track || !isPersistableTrack(track)) return;
  safeSet(KEYS.lastTrack, track);
}

export function loadPrefs(): UserPreferences {
  const data = safeGet<Partial<UserPreferences>>(KEYS.prefs);
  if (!data) return DEFAULT_PREFS;
  return {
    theme: data.theme === 'dark' ? 'dark' : 'light',
    volume:
      typeof data.volume === 'number' && data.volume >= 0 && data.volume <= 1
        ? data.volume
        : DEFAULT_PREFS.volume,
    isMuted: Boolean(data.isMuted),
    rpm: data.rpm === 45 ? 45 : 33,
    crackleEnabled: Boolean(data.crackleEnabled),
    shuffle: Boolean(data.shuffle),
    repeatMode:
      data.repeatMode === 'off' || data.repeatMode === 'one' || data.repeatMode === 'all'
        ? data.repeatMode
        : DEFAULT_PREFS.repeatMode,
  };
}

export function persistPrefs(prefs: UserPreferences): void {
  safeSet(KEYS.prefs, prefs);
}

export function loadRecentSearches(): string[] {
  const data = safeGet<string[]>(KEYS.recentSearches);
  if (!Array.isArray(data)) return [];
  return data.filter((s) => typeof s === 'string' && s.trim().length > 0).slice(0, RECENT_SEARCH_MAX);
}

export function persistRecentSearches(queries: string[]): void {
  safeSet(KEYS.recentSearches, queries.slice(0, RECENT_SEARCH_MAX));
}

export interface WaxlineBackupPayload {
  version: 1;
  exportedAt: string;
  savedTracks: MusicTrack[];
  playlists: UserPlaylist[];
}

export function buildBackupJson(
  savedTracks: MusicTrack[],
  playlists: UserPlaylist[]
): string {
  const payload: WaxlineBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    savedTracks: savedTracks.filter(isPersistableTrack),
    playlists: playlists.map((p) => ({
      ...p,
      tracks: p.tracks.filter(isPersistableTrack),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): WaxlineBackupPayload {
  const parsed = JSON.parse(rawText) as Partial<WaxlineBackupPayload>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  const savedTracks = Array.isArray(parsed.savedTracks)
    ? parsed.savedTracks.filter(isPersistableTrack)
    : [];
  const playlists = Array.isArray(parsed.playlists)
    ? parsed.playlists
        .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
        .map((p) => ({
          ...p,
          tracks: Array.isArray(p.tracks) ? p.tracks.filter(isPersistableTrack) : [],
        }))
    : [];
  if (savedTracks.length === 0 && playlists.length === 0) {
    throw new Error('No saved tracks or playlists found in this backup file.');
  }
  return {
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    savedTracks,
    playlists,
  };
}

interface CacheEntry<T> {
  ts: number;
  data: T;
}

export function readSearchCache(key: string): CatalogSearchResult | null {
  const map = safeGet<Record<string, CacheEntry<CatalogSearchResult>>>(KEYS.searchCache);
  const entry = map?.[key];
  if (!entry || Date.now() - entry.ts > SEARCH_TTL_MS) return null;
  return entry.data;
}

export function writeSearchCache(key: string, data: CatalogSearchResult): void {
  if (!data.tracks || data.tracks.length === 0) return;
  const map = safeGet<Record<string, CacheEntry<CatalogSearchResult>>>(KEYS.searchCache) || {};
  map[key] = { ts: Date.now(), data };
  const keys = Object.keys(map);
  if (keys.length > SEARCH_MAX_ENTRIES) {
    keys
      .sort((a, b) => map[a].ts - map[b].ts)
      .slice(0, keys.length - SEARCH_MAX_ENTRIES)
      .forEach((k) => delete map[k]);
  }
  safeSet(KEYS.searchCache, map);
}

export function readLyricsCache(trackId: string): LyricsResult | null {
  const map = safeGet<Record<string, CacheEntry<LyricsResult>>>(KEYS.lyricsCache);
  const entry = map?.[trackId];
  if (!entry || Date.now() - entry.ts > LYRICS_TTL_MS) return null;
  return entry.data;
}

export function writeLyricsCache(trackId: string, data: LyricsResult): void {
  if (!data || data.mode === 'none') return;
  const map = safeGet<Record<string, CacheEntry<LyricsResult>>>(KEYS.lyricsCache) || {};
  map[trackId] = { ts: Date.now(), data };
  const keys = Object.keys(map);
  if (keys.length > LYRICS_MAX_ENTRIES) {
    keys
      .sort((a, b) => map[a].ts - map[b].ts)
      .slice(0, keys.length - LYRICS_MAX_ENTRIES)
      .forEach((k) => delete map[k]);
  }
  safeSet(KEYS.lyricsCache, map);
}
