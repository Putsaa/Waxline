import {
  readLyricsCache,
  readSearchCache,
  writeLyricsCache,
  writeSearchCache,
} from '../utils/userStorage';

export type TrackSource = 'saavn' | 'audius' | 'itunes' | 'local';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  artworkUrl: string;
  thumbnailUrl: string;
  audioUrl: string;
  fullDurationSec: number;
  isFullTrack: boolean;
  source: TrackSource;
  lrcText?: string;
}

export interface MusicAlbum {
  id: string;
  name: string;
  artist: string;
  year: string;
  songCount: number;
  artworkUrl: string;
}

export interface CatalogSearchResult {
  tracks: MusicTrack[];
  albums: MusicAlbum[];
  matchedArtistName: string | null;
}

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsResult {
  mode: 'synced' | 'plain' | 'none';
  lines: LyricLine[];
  plainText: string;
  suggestedOffsetSec: number;
}

interface SaavnRawImage {
  quality?: string;
  link?: string;
  url?: string;
}

interface SaavnRawDownload {
  quality?: string;
  link?: string;
  url?: string;
}

interface SaavnRawArtistRef {
  id?: string;
  name?: string;
  role?: string;
}

interface SaavnRawTrack {
  id?: string;
  name?: string;
  year?: string;
  duration?: string | number;
  primaryArtists?: string | SaavnRawArtistRef[];
  primaryArtistsId?: string;
  artists?: {
    primary?: SaavnRawArtistRef[];
    featured?: SaavnRawArtistRef[];
    all?: SaavnRawArtistRef[];
  };
  language?: string;
  album?: { id?: string; name?: string } | null;
  image?: SaavnRawImage[];
  downloadUrl?: SaavnRawDownload[];
}

interface SaavnRawAlbum {
  id?: string;
  name?: string;
  year?: string;
  songCount?: string | number;
  primaryArtists?: string | SaavnRawArtistRef[];
  image?: SaavnRawImage[];
  songs?: SaavnRawTrack[];
}

interface SaavnRawArtistResult {
  id?: string;
  name?: string;
  role?: string;
}

interface AudiusRawTrack {
  id?: string;
  title?: string;
  genre?: string;
  duration?: number;
  release_date?: string;
  is_streamable?: boolean;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  } | null;
  user?: {
    name?: string;
    handle?: string;
  } | null;
}

interface ITunesRawTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

interface LrcLibRaw {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

interface SaavnHostConfig {
  base: string;
  zeroIndexedPages: boolean;
}

const SAAVN_HOSTS: SaavnHostConfig[] = [
  { base: 'https://jiosaavn-api-vercel.vercel.app/api', zeroIndexedPages: true },
  { base: 'https://jiosaavn-api-privatecvc2.vercel.app', zeroIndexedPages: false },
];
let activeSaavnHostIdx = 0;
const searchCache = new Map<string, CatalogSearchResult>();
const AUDIUS_APP_NAME = 'Waxline';
let cachedAudiusHost: string | null = null;

function decodeEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractArtistsString(raw: string | SaavnRawArtistRef[] | undefined): string {
  if (!raw) return 'Unknown Artist';
  if (typeof raw === 'string') return decodeEntities(raw);
  const names = raw
    .map((a) => (a?.name ? decodeEntities(a.name) : ''))
    .filter(Boolean);
  return names.length > 0 ? names.join(', ') : 'Unknown Artist';
}

function pickBestArtwork(images?: SaavnRawImage[]): { artworkUrl: string; thumbnailUrl: string } {
  const imgUrl = (i?: SaavnRawImage) => i?.url || i?.link || '';
  const artworkUrl =
    imgUrl(images?.find((i) => i.quality === '500x500')) ||
    imgUrl(images?.[images.length - 1]) ||
    '/assets/midnight-kissa.jpg';

  const thumbnailUrl =
    imgUrl(images?.find((i) => i.quality === '150x150')) || artworkUrl;

  return { artworkUrl, thumbnailUrl };
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildDedupeKey(track: MusicTrack): string {
  const cleanTitle = track.title
    .replace(/\s*\((?:explicit|clean|remaster(?:ed)?|single version|album version|from\b[^)]*|feat\.?[^)]*|with\b[^)]*)\)/gi, '')
    .replace(/\s*\[(?:explicit|clean|remaster(?:ed)?|official[^]]*)\]/gi, '');
  const primaryArtist = track.artist.split(/[,&]/)[0] || track.artist;
  return `${normalizeText(cleanTitle)}::${normalizeText(primaryArtist)}`;
}

function splitArtistNames(artistStr: string): string[] {
  return artistStr
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)
    .map((part) => normalizeText(part))
    .filter(Boolean);
}

const NOISE_WORDS = [
  'slowed',
  'sped up',
  'speed up',
  'reverb',
  'karaoke',
  'tribute',
  'type beat',
  '8d audio',
  'lullaby',
  'babies go',
  'synth version',
  'ringtone',
  'cover by',
  'originally performed by',
  'backing business',
  'in the style of',
  'performance track',
  'demonstration vocals',
  'made famous by',
  'backing track',
  'dj ',
  'remix',
  'parody',
];

function isUnofficialNoise(text: string, queryLower: string): boolean {
  const lower = text.toLowerCase();
  return NOISE_WORDS.some((word) => !queryLower.includes(word.trim()) && lower.includes(word));
}

function deduplicateTracks(tracks: MusicTrack[]): MusicTrack[] {
  const seen = new Set<string>();
  const out: MusicTrack[] = [];
  for (const track of tracks) {
    const key = buildDedupeKey(track);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(track);
  }
  return out;
}

function mapSaavnItem(item: SaavnRawTrack): MusicTrack | null {
  if (!item.id || !item.name || !item.downloadUrl || item.downloadUrl.length === 0) {
    return null;
  }
  const dlUrl = (d?: SaavnRawDownload) => d?.url || d?.link || '';
  const bestStream =
    dlUrl(item.downloadUrl.find((d) => d.quality === '320kbps')) ||
    dlUrl(item.downloadUrl.find((d) => d.quality === '160kbps')) ||
    dlUrl(item.downloadUrl[item.downloadUrl.length - 1]);

  if (!bestStream) return null;

  const duration = Number(item.duration) || 0;
  if (duration < 45) return null;

  const { artworkUrl, thumbnailUrl } = pickBestArtwork(item.image);
  const title = decodeEntities(item.name);
  const artistSource =
    item.artists?.primary && item.artists.primary.length > 0
      ? item.artists.primary
      : item.primaryArtists;
  const artist = extractArtistsString(artistSource);
  const album = decodeEntities(item.album?.name || 'Single');

  const langClean =
    item.language && item.language.toLowerCase() !== 'unknown'
      ? item.language.charAt(0).toUpperCase() + item.language.slice(1)
      : 'Studio';

  return {
    id: `saavn-${item.id}`,
    title,
    artist,
    album,
    year: item.year ? String(item.year) : '',
    genre: langClean,
    artworkUrl,
    thumbnailUrl,
    audioUrl: bestStream,
    fullDurationSec: Math.round(duration),
    isFullTrack: true,
    source: 'saavn',
  };
}

function scoreTrackRelevance(track: MusicTrack, query: string): number {
  const qNorm = normalizeText(query);
  const qLower = query.toLowerCase().trim();
  const tokens = qNorm.split(' ').filter(Boolean);
  const titleNorm = normalizeText(track.title);
  const artistNorm = normalizeText(track.artist);
  const artistParts = splitArtistNames(track.artist);

  let score = 0;

  if (track.isFullTrack) score += 25;
  if (track.fullDurationSec >= 110 && track.fullDurationSec <= 420) score += 10;

  const queryHasAnyArtist = artistParts.some(
    (part) => part.length >= 2 && qNorm.includes(part)
  );

  // Exact artist match gets top priority
  if (artistParts.includes(qNorm)) score += 95;
  else if (artistNorm === qNorm) score += 90;
  else if (queryHasAnyArtist) score += 60;
  else if (artistNorm.includes(qNorm)) score += 40;

  // Exact title match gets strong priority for specific song searches
  if (titleNorm === qNorm && queryHasAnyArtist) score += 75;
  else if (titleNorm === qNorm) score += 25;
  else if (titleNorm.includes(qNorm)) score += 20;

  for (const tok of tokens) {
    if (artistNorm.includes(tok)) score += 14;
    if (titleNorm.includes(tok)) score += 8;
  }

  // Strongly penalize fake re-uploads like "Tulus - Hati-Hati Di Jalan" by "Marshal"
  if (!queryHasAnyArtist && tokens.length >= 2) {
    const titleContainsArtistDash = /\s-\s/.test(track.title);
    if (titleContainsArtistDash) score -= 120;
    else score -= 35;
  }

  if (isUnofficialNoise(`${track.title} ${track.artist} ${track.album}`, qLower)) {
    score -= 100;
  }

  return score;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return null;
  }
}

async function fetchSaavnJson<T>(path: string, signal?: AbortSignal): Promise<{ data: T | null; host: SaavnHostConfig }> {
  const ordered = [
    SAAVN_HOSTS[activeSaavnHostIdx],
    ...SAAVN_HOSTS.filter((_, idx) => idx !== activeSaavnHostIdx),
  ];

  for (const host of ordered) {
    const res = await fetchJson<T>(`${host.base}${path}`, signal);
    if (res) {
      const idx = SAAVN_HOSTS.indexOf(host);
      if (idx >= 0) activeSaavnHostIdx = idx;
      return { data: res, host };
    }
  }
  return { data: null, host: ordered[0] };
}

export async function searchSaavnTracks(
  query: string,
  limit = 20,
  signal?: AbortSignal
): Promise<MusicTrack[]> {
  const { data: json } = await fetchSaavnJson<{ data?: { results?: SaavnRawTrack[] } }>(
    `/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`,
    signal
  );
  if (!json) {
    throw new Error('Could not reach music catalog servers right now.');
  }

  const mapped = (json.data?.results || [])
    .map(mapSaavnItem)
    .filter((t): t is MusicTrack => Boolean(t));

  return deduplicateTracks(
    mapped.sort((a, b) => scoreTrackRelevance(b, query) - scoreTrackRelevance(a, query))
  );
}

interface ResolvedArtist {
  id: string;
  name: string;
}

async function resolveExactOfficialArtist(
  query: string,
  signal?: AbortSignal
): Promise<ResolvedArtist | null> {
  const qNorm = normalizeText(query);
  if (!qNorm) return null;

  // 1. Direct artist search for exact name match
  const { data: artistJson } = await fetchSaavnJson<{ data?: { results?: SaavnRawArtistResult[] } }>(
    `/search/artists?query=${encodeURIComponent(query)}&limit=8`,
    signal
  );

  const exactArtist = (artistJson?.data?.results || []).find((a) => {
    if (!a.id || !a.name) return false;
    const nameNorm = normalizeText(a.name);
    return (
      nameNorm === qNorm &&
      !isUnofficialNoise(a.name, query.toLowerCase())
    );
  });

  if (exactArtist?.id && exactArtist.name) {
    return { id: exactArtist.id, name: decodeEntities(exactArtist.name) };
  }

  // 2. Fallback: look for exact primary artist inside song results (helps single-word names like "Tulus" or "Hindia")
  const { data: songJson } = await fetchSaavnJson<{ data?: { results?: SaavnRawTrack[] } }>(
    `/search/songs?query=${encodeURIComponent(query)}&limit=20`,
    signal
  );

  for (const s of songJson?.data?.results || []) {
    if (s.artists?.primary && s.artists.primary.length > 0) {
      const hit = s.artists.primary.find((a) => a.id && a.name && normalizeText(a.name) === qNorm);
      if (hit?.id && hit.name) {
        return { id: hit.id, name: decodeEntities(hit.name) };
      }
    }
    if (!s.primaryArtistsId || typeof s.primaryArtists !== 'string') continue;
    const names = s.primaryArtists.split(',').map((x) => x.trim());
    const ids = s.primaryArtistsId.split(',').map((x) => x.trim());
    const idx = names.findIndex((n) => normalizeText(n) === qNorm);
    if (idx >= 0 && ids[idx]) {
      return { id: ids[idx], name: decodeEntities(names[idx]) };
    }
  }

  return null;
}

function hasUnexpectedNonLatinScript(text: string, query: string): boolean {
  const queryHasNonLatin = /[^\u0000-\u024F\u1E00-\u1EFF\s.,'’"!?()[\]&/+-]/.test(query);
  if (queryHasNonLatin) return false;
  // Filter Cyrillic, Devanagari, Odia, Arabic, CJK namesake spam when searching Latin-script artists
  return /[\u0400-\u04FF\u0900-\u097F\u0B00-\u0B7F\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(
    text
  );
}

export async function fetchArtistDiscography(
  artistId: string,
  artistName: string,
  query: string,
  signal?: AbortSignal
): Promise<{ tracks: MusicTrack[]; albums: MusicAlbum[]; pageOneTracks: MusicTrack[] }> {
  const host = SAAVN_HOSTS[activeSaavnHostIdx];
  const basePage = host.zeroIndexedPages ? 0 : 1;

  const extractList = (
    res: { data?: { songs?: SaavnRawTrack[]; results?: SaavnRawTrack[] } } | null
  ) => res?.data?.songs || res?.data?.results || [];

  // Start fetching artist albums (pages 0..1) in parallel with song pages
  const albumsPromise = Promise.all([
    fetchSaavnJson<{ data?: { albums?: SaavnRawAlbum[]; results?: SaavnRawAlbum[] } }>(
      `/artists/${encodeURIComponent(artistId)}/albums?page=${basePage}`,
      signal
    ),
    fetchSaavnJson<{ data?: { albums?: SaavnRawAlbum[]; results?: SaavnRawAlbum[] } }>(
      `/artists/${encodeURIComponent(artistId)}/albums?page=${basePage + 1}`,
      signal
    ),
  ]);

  // Fetch /songs pages in parallel batches of 8 (up to 24 pages = 240 raw entries)
  const batchStarts = [0, 8, 16];
  const allSongLists: SaavnRawTrack[][] = [];
  for (const start of batchStarts) {
    const pages = Array.from({ length: 8 }, (_, i) => basePage + start + i);
    const responses = await Promise.all(
      pages.map((page) =>
        fetchSaavnJson<{ data?: { songs?: SaavnRawTrack[]; results?: SaavnRawTrack[] } }>(
          `/artists/${encodeURIComponent(artistId)}/songs?page=${page}`,
          signal
        )
      )
    );
    let lastHadItems = false;
    for (const res of responses) {
      const list = extractList(res?.data || null);
      if (list.length > 0) {
        allSongLists.push(list);
        lastHadItems = true;
      } else {
        lastHadItems = false;
      }
    }
    if (!lastHadItems) break;
  }

  // Expand up to 20 official albums (catches major album cuts missing from /songs like Backburner & Best Song Ever!)
  const albumResponses = await albumsPromise;
  const seenAlbumIds = new Set<string>();
  const albumIds: string[] = [];
  for (const res of albumResponses) {
    const list = res?.data?.data?.albums || res?.data?.data?.results || [];
    for (const alb of list) {
      if (!alb.id || seenAlbumIds.has(alb.id)) continue;
      seenAlbumIds.add(alb.id);
      albumIds.push(alb.id);
      if (albumIds.length >= 20) break;
    }
    if (albumIds.length >= 20) break;
  }

  const albumDetailLists = await Promise.all(
    albumIds.map((albId) =>
      fetchSaavnJson<{ data?: SaavnRawAlbum }>(
        `/albums?id=${encodeURIComponent(albId)}`,
        signal
      )
        .then((res) => res?.data?.data?.songs || [])
        .catch(() => [] as SaavnRawTrack[])
    )
  );

  const artistNorm = normalizeText(artistName);
  const qLower = query.toLowerCase();

  const filterValid = (items: SaavnRawTrack[]) =>
    items
      .map(mapSaavnItem)
      .filter((t): t is MusicTrack => {
        if (!t) return false;
        const parts = splitArtistNames(t.artist);
        if (!parts.includes(artistNorm)) return false;
        if (isUnofficialNoise(t.title, qLower)) return false;
        if (hasUnexpectedNonLatinScript(t.title, query)) return false;
        return true;
      });

  const pageOneTracks = deduplicateTracks(filterValid(allSongLists[0] || []));
  const allRawTracks = [...allSongLists.flat(), ...albumDetailLists.flat()];
  const mappedTracks = filterValid(allRawTracks);

  return {
    tracks: deduplicateTracks(mappedTracks),
    albums: [],
    pageOneTracks,
  };
}

export async function fetchAlbumTracks(
  albumId: string,
  signal?: AbortSignal
): Promise<{ albumName: string; tracks: MusicTrack[] }> {
  const { data: json } = await fetchSaavnJson<{ data?: SaavnRawAlbum }>(
    `/albums?id=${encodeURIComponent(albumId)}`,
    signal
  );

  const albumName = json?.data?.name ? decodeEntities(json.data.name) : 'Album';
  const songs = (json?.data?.songs || [])
    .map(mapSaavnItem)
    .filter((t): t is MusicTrack => Boolean(t));

  if (songs.length === 0) {
    throw new Error('Could not load tracks for this album.');
  }

  return { albumName, tracks: deduplicateTracks(songs) };
}

async function getAudiusHost(signal?: AbortSignal): Promise<string> {
  if (cachedAudiusHost) return cachedAudiusHost;
  const json = await fetchJson<{ data?: string[] }>('https://api.audius.co', signal);
  const picked = json?.data?.[0];
  if (picked && picked.startsWith('https://')) {
    cachedAudiusHost = picked.replace(/\/$/, '');
    return cachedAudiusHost;
  }
  return 'https://discoveryprovider.audius.co';
}

function mapAudiusItem(item: AudiusRawTrack, host: string): MusicTrack | null {
  if (!item.id || !item.title || item.is_streamable === false) return null;
  const duration = typeof item.duration === 'number' ? Math.round(item.duration) : 0;
  if (duration < 45) return null;

  const artworkUrl =
    item.artwork?.['480x480'] ||
    item.artwork?.['150x150'] ||
    item.artwork?.['1000x1000'] ||
    '/assets/midnight-kissa.jpg';

  const thumbnailUrl =
    item.artwork?.['150x150'] ||
    item.artwork?.['480x480'] ||
    '/assets/midnight-kissa.jpg';

  const artist = item.user?.name?.trim() || item.user?.handle || 'Independent Artist';

  return {
    id: `audius-${item.id}`,
    title: item.title.trim(),
    artist,
    album: item.genre ? `${item.genre} Single` : 'Single',
    year: item.release_date ? item.release_date.slice(0, 4) : '',
    genre: item.genre || 'Independent',
    artworkUrl,
    thumbnailUrl,
    audioUrl: `${host}/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
    fullDurationSec: duration,
    isFullTrack: true,
    source: 'audius',
  };
}

export async function searchAudiusTracks(
  query: string,
  limit = 10,
  signal?: AbortSignal
): Promise<MusicTrack[]> {
  const host = await getAudiusHost(signal);
  const url = `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&app_name=${AUDIUS_APP_NAME}`;
  const json = await fetchJson<{ data?: AudiusRawTrack[] }>(url, signal);
  if (!json) return [];

  const qLower = query.toLowerCase();
  const mapped: MusicTrack[] = [];
  for (const item of json.data || []) {
    const track = mapAudiusItem(item, host);
    if (!track) continue;
    if (isUnofficialNoise(`${track.title} ${track.artist}`, qLower)) continue;
    mapped.push(track);
  }
  return deduplicateTracks(mapped);
}

function mapItunesItem(item: ITunesRawTrack): MusicTrack | null {
  if (!item.trackId || !item.trackName || !item.artistName || !item.previewUrl) {
    return null;
  }
  const art = item.artworkUrl100
    ? item.artworkUrl100.replace('100x100bb', '600x600bb')
    : '/assets/midnight-kissa.jpg';

  return {
    id: `itunes-${item.trackId}`,
    title: item.trackName,
    artist: item.artistName,
    album: item.collectionName || 'Single',
    year: item.releaseDate ? item.releaseDate.slice(0, 4) : '',
    genre: item.primaryGenreName || 'Music',
    artworkUrl: art,
    thumbnailUrl: item.artworkUrl100 || art,
    audioUrl: item.previewUrl,
    fullDurationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 30,
    isFullTrack: false,
    source: 'itunes',
  };
}

export async function searchItunesTracks(
  query: string,
  limit = 10,
  signal?: AbortSignal,
  country?: string
): Promise<MusicTrack[]> {
  const suffix = country ? `&country=${country}` : '';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=${limit}${suffix}`;
  const data = await fetchJson<{ results?: ITunesRawTrack[] }>(url, signal);
  if (!data) return [];

  const mapped = (data.results || [])
    .map(mapItunesItem)
    .filter((t): t is MusicTrack => Boolean(t));

  return deduplicateTracks(mapped);
}

async function findSaavnArtistIdByTitles(
  canonicalName: string,
  titles: string[],
  signal?: AbortSignal
): Promise<string | null> {
  const targetArtist = normalizeText(canonicalName);
  const queries = titles.slice(0, 5);
  const responses = await Promise.allSettled(
    queries.map((t) =>
      fetchSaavnJson<{ data?: { results?: SaavnRawTrack[] } }>(
        `/search/songs?query=${encodeURIComponent(`${canonicalName} ${t}`)}&limit=8`,
        signal
      )
    )
  );

  for (const res of responses) {
    if (res.status !== 'fulfilled' || !res.value.data) continue;
    for (const s of res.value.data.data?.results || []) {
      const hit = s.artists?.primary?.find(
        (a) => a.id && a.name && normalizeText(a.name) === targetArtist
      );
      if (hit?.id) return hit.id;
    }
  }
  return null;
}

function hasStrongSongArtistMatch(track: MusicTrack, query: string): boolean {
  const tokens = normalizeText(query).split(' ').filter((t) => t.length >= 2);
  if (tokens.length < 2) return false;
  const titleNorm = normalizeText(track.title);
  const artistParts = splitArtistNames(track.artist);
  const hasArtist = artistParts.some((p) => p.length >= 2 && tokens.includes(p));
  const titleMatched = tokens.some(
    (tok) => !artistParts.some((p) => p === tok) && titleNorm.includes(tok)
  );
  return hasArtist && titleMatched;
}

async function fetchExactOfficialTrack(
  artist: string,
  title: string,
  signal?: AbortSignal
): Promise<MusicTrack | null> {
  const query = `${artist} ${title}`;
  const { data: json } = await fetchSaavnJson<{ data?: { results?: SaavnRawTrack[] } }>(
    `/search/songs?query=${encodeURIComponent(query)}&limit=12`,
    signal
  );
  const targetArtist = normalizeText(artist);
  const targetTitle = normalizeText(title);

  const candidates = (json?.data?.results || [])
    .map(mapSaavnItem)
    .filter((t): t is MusicTrack => {
      if (!t) return false;
      if (isUnofficialNoise(`${t.title} ${t.artist}`, query.toLowerCase())) return false;
      return splitArtistNames(t.artist).includes(targetArtist);
    });

  if (candidates.length === 0) return null;

  const exactTitle = candidates.find((c) => {
    const tNorm = normalizeText(c.title);
    return tNorm === targetTitle || tNorm.startsWith(targetTitle) || targetTitle.startsWith(tNorm);
  });

  return exactTitle ?? null;
}

async function fetchArtistTopTitlesFromItunes(
  artistQuery: string,
  signal?: AbortSignal
): Promise<{ canonicalName: string; titles: string[]; tracks: MusicTrack[] } | null> {
  const qNorm = normalizeText(artistQuery);
  const fetchStore = async (country?: string) => {
    const suffix = country ? `&country=${country}` : '';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(artistQuery)}&entity=song&attribute=artistTerm&limit=150${suffix}`;
    const data = await fetchJson<{ results?: ITunesRawTrack[] }>(url, signal);
    return (data?.results || []).filter(
      (item) =>
        item.artistName &&
        item.trackName &&
        splitArtistNames(item.artistName).includes(qNorm) &&
        !isUnofficialNoise(item.trackName, artistQuery.toLowerCase())
    );
  };

  const [usMatching, idMatching] = await Promise.all([
    fetchStore(),
    fetchStore('id'),
  ]);

  // Prefer the store with more exact matches, and merge both to capture regional & global hits
  const primaryList = idMatching.length > usMatching.length ? idMatching : usMatching;
  const secondaryList = idMatching.length > usMatching.length ? usMatching : idMatching;
  const matching = [...primaryList, ...secondaryList];

  if (matching.length === 0) return null;

  const canonicalName = matching[0].artistName!.trim();
  const seen = new Set<string>();
  const titles: string[] = [];
  const tracks: MusicTrack[] = [];

  for (const item of matching) {
    const clean = item.trackName!.replace(/\s*\([^)]*\)/g, '').trim();
    const key = normalizeText(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    titles.push(clean);
    const mapped = mapItunesItem(item);
    if (mapped) tracks.push(mapped);
    if (titles.length >= 60) break;
  }

  return titles.length > 0 ? { canonicalName, titles, tracks } : null;
}

const suggestionCache = new Map<string, MusicTrack[]>();

export async function fetchSearchSuggestions(
  query: string,
  signal?: AbortSignal
): Promise<MusicTrack[]> {
  const clean = query.trim();
  const key = normalizeText(clean);
  if (key.length < 2) return [];

  const cached = suggestionCache.get(key);
  if (cached) return cached;

  const { data: json } = await fetchSaavnJson<{ data?: { results?: SaavnRawTrack[] } }>(
    `/search/songs?query=${encodeURIComponent(clean)}&limit=20`,
    signal
  );
  if (!json) return [];

  const qLower = clean.toLowerCase();
  const mapped = (json.data?.results || [])
    .map(mapSaavnItem)
    .filter(
      (t): t is MusicTrack =>
        Boolean(t) && !isUnofficialNoise(`${t!.title} ${t!.artist} ${t!.album}`, qLower)
    );

  const ranked = deduplicateTracks(
    mapped.sort((a, b) => scoreTrackRelevance(b, clean) - scoreTrackRelevance(a, clean))
  ).slice(0, 5);

  if (ranked.length > 0) suggestionCache.set(key, ranked);
  return ranked;
}

interface ItunesDisambiguation {
  mode: 'title' | 'artist' | 'general';
  topTitleTracks: MusicTrack[];
  usRankMap: Map<string, number>;
  idRankMap: Map<string, number>;
}

const COVER_ALBUM_HINTS = [
  'cover sessions',
  'covers, vol',
  'covers vol',
  'piano pop covers',
  'tribute to',
  'made famous',
  'karaoke',
  "hello i'm",
  'acoustic covers',
  'guitar covers',
  'piano covers',
  'vitamin string quartet',
];

function isCoverOrTribute(track: MusicTrack, queryLower: string): boolean {
  const hay = `${track.title} ${track.artist} ${track.album}`.toLowerCase();
  return COVER_ALBUM_HINTS.some((hint) => !queryLower.includes(hint) && hay.includes(hint));
}

function buildTrackConsensusKey(track: MusicTrack): string {
  const cleanTitle = track.title
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*\[[^\]]*\]/g, '');
  const primaryArtist = (track.artist.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0] || track.artist)
    .replace(/\.+$/g, '')
    .trim();
  return `${normalizeText(cleanTitle)}::${normalizeText(primaryArtist)}`;
}

function rankBonus(rank: number | undefined, top: [number, number, number, number]): number {
  if (rank === undefined) return 0;
  if (rank === 0) return top[0];
  if (rank === 1) return top[1];
  if (rank === 2) return top[2];
  return top[3];
}

async function detectQueryIntent(
  query: string,
  signal?: AbortSignal
): Promise<ItunesDisambiguation> {
  const qNorm = normalizeText(query);
  const emptyMap = new Map<string, number>();
  if (!qNorm) return { mode: 'general', topTitleTracks: [], usRankMap: emptyMap, idRankMap: emptyMap };

  const fetchTop = async (country?: string) => {
    const suffix = country ? `&country=${country}` : '';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=12${suffix}`;
    const data = await fetchJson<{ results?: ITunesRawTrack[] }>(url, signal);
    return (data?.results || []).filter(
      (item) =>
        item.trackName &&
        item.artistName &&
        !isUnofficialNoise(`${item.trackName} ${item.artistName}`, query.toLowerCase())
    );
  };

  const [usItems, idItems] = await Promise.all([fetchTop(), fetchTop('id')]);

  const usRankMap = new Map<string, number>();
  const idRankMap = new Map<string, number>();
  const usMapped = deduplicateTracks(usItems.map(mapItunesItem).filter((t): t is MusicTrack => Boolean(t)));
  const idMapped = deduplicateTracks(idItems.map(mapItunesItem).filter((t): t is MusicTrack => Boolean(t)));
  usMapped.forEach((t, idx) => {
    const key = buildTrackConsensusKey(t);
    if (!usRankMap.has(key)) usRankMap.set(key, idx);
  });
  idMapped.forEach((t, idx) => {
    const key = buildTrackConsensusKey(t);
    if (!idRankMap.has(key)) idRankMap.set(key, idx);
  });

  const isTitleHit = (item?: ITunesRawTrack) => {
    if (!item?.trackName || !item?.artistName) return false;
    const tNorm = normalizeText(item.trackName.replace(/\s*\([^)]*\)/g, ''));
    const artists = splitArtistNames(item.artistName);
    return tNorm === qNorm && !artists.includes(qNorm);
  };
  const isArtistHit = (item?: ITunesRawTrack) => {
    if (!item?.artistName) return false;
    return splitArtistNames(item.artistName).includes(qNorm);
  };

  const idFirst = idItems[0];
  const usFirst = usItems[0];

  const idIsTitle = isTitleHit(idFirst);
  const idIsArtist = isArtistHit(idFirst);
  const usIsTitle = isTitleHit(usFirst);

  if (idIsTitle || (!idIsArtist && usIsTitle)) {
    // Interleave US + ID results so neither storefront dominates unfairly
    const interleaved: MusicTrack[] = [];
    const maxLen = Math.max(usMapped.length, idMapped.length);
    for (let i = 0; i < maxLen; i++) {
      if (usMapped[i]) interleaved.push(usMapped[i]);
      if (idMapped[i]) interleaved.push(idMapped[i]);
    }
    const filtered = deduplicateTracks(
      interleaved.filter((t) => {
        const tNorm = normalizeText(t.title.replace(/\s*\([^)]*\)/g, ''));
        return tNorm === qNorm || tNorm.includes(qNorm);
      })
    );
    return { mode: 'title', topTitleTracks: filtered.slice(0, 12), usRankMap, idRankMap };
  }

  if (idIsArtist || isArtistHit(usFirst)) {
    return { mode: 'artist', topTitleTracks: [], usRankMap, idRankMap };
  }

  return { mode: 'general', topTitleTracks: [], usRankMap, idRankMap };
}

export async function searchCatalog(
  query: string,
  signal?: AbortSignal
): Promise<CatalogSearchResult> {
  const clean = query.trim();
  const qLower = clean.toLowerCase();
  const cacheKey = normalizeText(clean);

  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const persisted = readSearchCache(cacheKey);
  if (persisted) {
    searchCache.set(cacheKey, persisted);
    return persisted;
  }

  // Run intent disambiguation, official artist lookup, generic song search, and iTunes artist lookup in parallel
  const [intent, resolvedArtist, songSearchRes, itunesArtist] = await Promise.all([
    detectQueryIntent(clean, signal).catch((): ItunesDisambiguation => ({
      mode: 'general',
      topTitleTracks: [],
      usRankMap: new Map<string, number>(),
      idRankMap: new Map<string, number>(),
    })),
    resolveExactOfficialArtist(clean, signal),
    searchSaavnTracks(clean, 24, signal).catch(() => [] as MusicTrack[]),
    fetchArtistTopTitlesFromItunes(clean, signal).catch(() => null),
  ]);

  // Title-first mode: rank ALL songs globally via 3-source consensus (Saavn + iTunes US + iTunes ID)
  // so the real original hit (e.g. Photograph - Ed Sheeran, Dandelions - Ruth B., Someone Like You - Adele,
  // Perfect - Ed Sheeran, Fix You - Coldplay, Tarot - Bad Bunny / .Feast) ALWAYS sits at the top,
  // never hijacked by cover albums or obscure regional results.
  if (intent.mode === 'title' && (intent.topTitleTracks.length > 0 || songSearchRes.length > 0)) {
    const qNorm = normalizeText(clean);
    const matchingSaavnTitle = songSearchRes.filter((t) => {
      if (isUnofficialNoise(`${t.title} ${t.artist} ${t.album}`, qLower)) return false;
      const tNorm = normalizeText(t.title.replace(/\s*\([^)]*\)/g, ''));
      return tNorm === qNorm || tNorm.includes(qNorm);
    });

    const saavnRankMap = new Map<string, number>();
    matchingSaavnTitle.forEach((t, idx) => {
      const key = buildTrackConsensusKey(t);
      if (!saavnRankMap.has(key)) saavnRankMap.set(key, idx);
    });

    // Resolve full-length Saavn streams for top iTunes candidates missing from songSearchRes
    const missingFromSaavn = intent.topTitleTracks
      .filter((t) => !saavnRankMap.has(buildTrackConsensusKey(t)))
      .slice(0, 6);

    const resolvedExtras = await Promise.allSettled(
      missingFromSaavn.map(async (itTrack) => {
        const primaryArtist = itTrack.artist.split(/[,&]/)[0].trim();
        const full = await fetchExactOfficialTrack(primaryArtist, itTrack.title, signal);
        return full ?? itTrack;
      })
    );
    const extraTracks = resolvedExtras
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter((t): t is MusicTrack => Boolean(t));

    // Prefer full-length Saavn copy whenever the same song exists in both Saavn & iTunes
    const mergedMap = new Map<string, MusicTrack>();
    for (const track of [...matchingSaavnTitle, ...extraTracks, ...intent.topTitleTracks]) {
      const key = buildTrackConsensusKey(track);
      const existing = mergedMap.get(key);
      if (!existing) {
        mergedMap.set(key, track);
      } else if (!existing.isFullTrack && track.isFullTrack) {
        mergedMap.set(key, track);
      }
    }

    const scoreConsensus = (track: MusicTrack): number => {
      const key = buildTrackConsensusKey(track);
      const sRank = saavnRankMap.get(key);
      const uRank = intent.usRankMap.get(key);
      const iRank = intent.idRankMap.get(key);
      const sourceCount =
        (sRank !== undefined ? 1 : 0) +
        (uRank !== undefined ? 1 : 0) +
        (iRank !== undefined ? 1 : 0);

      let score = 0;
      score += rankBonus(sRank, [45, 36, 28, 16]);
      score += rankBonus(uRank, [48, 38, 28, 16]);
      score += rankBonus(iRank, [48, 38, 28, 16]);

      // Strong consensus reward when multiple independent catalogs agree on the hit
      if (sourceCount >= 3) score += 95;
      else if (sourceCount === 2) score += 55;

      // Global #1 crown when BOTH Apple US and Indonesia agree the #1 hit is the exact same song
      // (protects mega-hits absent from Saavn like Adele - Someone Like You and Radiohead - Creep)
      if (uRank === 0 && iRank === 0) score += 65;

      const tNormNoParens = normalizeText(track.title.replace(/\s*\([^)]*\)/g, ''));
      if (tNormNoParens === qNorm) score += 42;
      else if (tNormNoParens.includes(qNorm)) score += 14;

      if (track.isFullTrack) score += 26;

      // Penalize cover albums, tributes, and derivative versions when the user didn't ask for them
      if (isUnofficialNoise(`${track.title} ${track.artist} ${track.album}`, qLower)) score -= 180;
      if (isCoverOrTribute(track, qLower)) score -= 120;

      const lowerTitle = track.title.toLowerCase();
      for (const variant of ['(cover', '(violin', '(piano', '(acoustic', '(live', '(remix', '(karaoke']) {
        if (!qLower.includes(variant.slice(1)) && lowerTitle.includes(variant)) {
          score -= 22;
        }
      }

      return score;
    };

    const ranked = deduplicateTracks(
      Array.from(mergedMap.values()).sort((a, b) => scoreConsensus(b) - scoreConsensus(a))
    );

    if (ranked.length > 0) {
      const result: CatalogSearchResult = {
        tracks: ranked,
        albums: [],
        matchedArtistName: null,
      };
      searchCache.set(cacheKey, result);
      writeSearchCache(cacheKey, result);
      return result;
    }
  }

  // Guard: never let an obscure namesake artist hijack a query when a famous song title
  // matches Saavn's #1 song result (e.g. "All of Me" -> John Legend, not band "All of Me").
  const saavnFirstTitle = songSearchRes[0]
    ? normalizeText(songSearchRes[0].title.replace(/\s*\([^)]*\)/g, ''))
    : '';
  const saavnFirstIsExactSongByOtherArtist =
    Boolean(songSearchRes[0]) &&
    saavnFirstTitle === normalizeText(clean) &&
    !splitArtistNames(songSearchRes[0].artist).includes(normalizeText(clean));

  // Prefer verified artist discography when exact artist matched on Saavn AND it's not a song-title query
  if (
    resolvedArtist &&
    intent.mode !== 'title' &&
    !(intent.mode === 'general' && saavnFirstIsExactSongByOtherArtist)
  ) {
    const discography = await fetchArtistDiscography(
      resolvedArtist.id,
      resolvedArtist.name,
      clean,
      signal
    );

    const artistNorm = normalizeText(resolvedArtist.name);
    const matchingFromSongSearch = songSearchRes.filter((t) =>
      splitArtistNames(t.artist).includes(artistNorm)
    );

    // Fetch extra iTunes top hits NOT already present in pages 0..6
    const foundKeys = new Set(
      [...discography.tracks, ...matchingFromSongSearch].map((t) =>
        normalizeText(t.title.replace(/\s*\([^)]*\)/g, ''))
      )
    );

    let verifiedTopTracks: MusicTrack[] = [];
    if (itunesArtist) {
      const missingTitles = itunesArtist.titles
        .filter((t) => !foundKeys.has(normalizeText(t)))
        .slice(0, 12);

      const resolvedHits = await Promise.allSettled(
        missingTitles.map((t) => fetchExactOfficialTrack(itunesArtist.canonicalName, t, signal))
      );
      const fetchedMissing = resolvedHits
        .map((r) => (r.status === 'fulfilled' ? r.value : null))
        .filter((t): t is MusicTrack => Boolean(t));

      const itunesTitleSet = new Set(itunesArtist.titles.map((t) => normalizeText(t)));
      const alreadyMatchedHits = [...discography.tracks, ...matchingFromSongSearch].filter((t) =>
        itunesTitleSet.has(normalizeText(t.title.replace(/\s*\([^)]*\)/g, '')))
      );

      verifiedTopTracks = deduplicateTracks([...alreadyMatchedHits, ...fetchedMissing]);
    }

    // Only reject explicitly conflicting KNOWN languages (e.g. Norwegian namesake songs
    // sharing the same artist ID as Indonesian Tulus). NEVER drop "Studio" (unknown language),
    // because JioSaavn leaves language="unknown" on flagship songs like Neck Deep's "December".
    const knownLangs = new Set(
      verifiedTopTracks
        .map((t) => t.genre)
        .filter((g) => g && g !== 'Studio')
    );

    const allowTrackLang = (t: MusicTrack) => {
      if (knownLangs.size === 0 || t.genre === 'Studio') return true;
      return knownLangs.has(t.genre);
    };

    const discTracks = discography.tracks.filter(allowTrackLang);
    const pageOneFiltered = discography.pageOneTracks.filter(allowTrackLang);

    // Rank undisputed overlap (tracks appearing in both iTunes top hits & Saavn page 1) first,
    // followed by the rest of Saavn's top page 1 (catches hits like "December"),
    // then remaining iTunes verified hits, then deeper discography pages.
    const pageOneKeys = new Set(pageOneFiltered.map(buildDedupeKey));
    const topOverlap = verifiedTopTracks.filter((t) => pageOneKeys.has(buildDedupeKey(t)));
    const remainingTop = verifiedTopTracks.filter((t) => !pageOneKeys.has(buildDedupeKey(t)));

    const fullCombined = deduplicateTracks([
      ...topOverlap,
      ...pageOneFiltered,
      ...remainingTop,
      ...discTracks,
      ...matchingFromSongSearch.filter(allowTrackLang),
    ]);

    const fullTitleKeys = new Set(
      fullCombined.map((t) => normalizeText(t.title.replace(/\s*\([^)]*\)/g, '')))
    );

    // Append ALL missing official tracks from iTunes (clearly labeled 30s) when absent from Saavn
    const missingPreviews = itunesArtist
      ? itunesArtist.tracks.filter(
          (t) => !fullTitleKeys.has(normalizeText(t.title.replace(/\s*\([^)]*\)/g, '')))
        )
      : [];

    const combined = deduplicateTracks([...fullCombined, ...missingPreviews]);

    if (combined.length > 0) {
      const result: CatalogSearchResult = {
        tracks: combined,
        albums: [],
        matchedArtistName: resolvedArtist.name,
      };
      searchCache.set(cacheKey, result);
      writeSearchCache(cacheKey, result);
      return result;
    }
  }

  // If iTunes recognized a real artist (like .Feast, Tulus, Hindia, NIKI, Raisa, Joji)
  // even when Saavn's top artist search returned a wrong namesake, resolve their real
  // Saavn artistId + full discography, and honestly include missing flagship tracks as 30s previews.
  if (itunesArtist) {
    const discoveredId = await findSaavnArtistIdByTitles(
      itunesArtist.canonicalName,
      itunesArtist.titles,
      signal
    );

    const [discography, resolvedHits] = await Promise.all([
      discoveredId
        ? fetchArtistDiscography(discoveredId, itunesArtist.canonicalName, clean, signal)
        : Promise.resolve({ tracks: [] as MusicTrack[], albums: [], pageOneTracks: [] as MusicTrack[] }),
      Promise.allSettled(
        itunesArtist.titles
          .slice(0, 14)
          .map((t) => fetchExactOfficialTrack(itunesArtist.canonicalName, t, signal))
      ),
    ]);

    const resolvedFull = resolvedHits
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter((t): t is MusicTrack => Boolean(t));

    // Reject foreign namesake songs sharing the same artist ID (e.g. Odia/Russian tracks under "Niki")
    const knownLangs = new Set(
      resolvedFull.map((t) => t.genre).filter((g) => g && g !== 'Studio')
    );
    const allowTrackLang = (t: MusicTrack) => {
      if (knownLangs.size === 0 || t.genre === 'Studio') return true;
      return knownLangs.has(t.genre);
    };

    const verifiedFullTracks = deduplicateTracks([
      ...resolvedFull,
      ...discography.pageOneTracks.filter(allowTrackLang),
      ...discography.tracks.filter(allowTrackLang),
    ]);

    const fullKeys = new Set(
      verifiedFullTracks.map((t) => normalizeText(t.title.replace(/\s*\([^)]*\)/g, '')))
    );

    // Include ALL missing official tracks from iTunes (clearly marked 30s) when absent from Saavn
    const missingPreviews = itunesArtist.tracks.filter(
      (t) => !fullKeys.has(normalizeText(t.title.replace(/\s*\([^)]*\)/g, '')))
    );

    const combined = deduplicateTracks([...verifiedFullTracks, ...missingPreviews]);

    if (combined.length > 0) {
      const result: CatalogSearchResult = {
        tracks: combined,
        albums: [],
        matchedArtistName: itunesArtist.canonicalName,
      };
      searchCache.set(cacheKey, result);
      writeSearchCache(cacheKey, result);
      return result;
    }
  }

  // Filter out unofficial noise from generic song search results
  const cleanedSongs = songSearchRes.filter(
    (t) => !isUnofficialNoise(`${t.title} ${t.artist} ${t.album}`, qLower)
  );

  // If a specific "song + artist" query (like "nina feast") has zero exact full-track match
  // on Saavn, check iTunes (including ID store) so real songs still appear clearly as 30s previews
  // instead of unrelated namesake matches like "Feast On Truth | Nina Stone".
  const hasExactFullMatch = cleanedSongs.some((t) => hasStrongSongArtistMatch(t, clean));
  if (!hasExactFullMatch && normalizeText(clean).split(' ').filter(Boolean).length >= 2) {
    const [itunesGlobal, itunesId] = await Promise.all([
      searchItunesTracks(clean, 8, signal).catch(() => [] as MusicTrack[]),
      searchItunesTracks(clean, 8, signal, 'id').catch(() => [] as MusicTrack[]),
    ]);
    const exactPreviews = deduplicateTracks([...itunesId, ...itunesGlobal]).filter(
      (t) =>
        hasStrongSongArtistMatch(t, clean) &&
        !isUnofficialNoise(`${t.title} ${t.artist} ${t.album}`, qLower)
    );
    if (exactPreviews.length > 0) {
      // Keep only genuinely relevant tracks instead of flooding with unrelated album noise
      const queryTokens = normalizeText(clean).split(' ').filter((tok) => tok.length >= 2);
      const relevantSaavn = cleanedSongs.filter((t) => {
        const hay = `${normalizeText(t.title)} ${normalizeText(t.artist)}`;
        return queryTokens.every((tok) => hay.includes(tok));
      });
      const combined = deduplicateTracks([...exactPreviews, ...relevantSaavn]);
      const result: CatalogSearchResult = {
        tracks: combined,
        albums: [],
        matchedArtistName: null,
      };
      searchCache.set(cacheKey, result);
      writeSearchCache(cacheKey, result);
      return result;
    }
  }

  if (cleanedSongs.length > 0) {
    const result: CatalogSearchResult = {
      tracks: cleanedSongs,
      albums: [],
      matchedArtistName: null,
    };
    searchCache.set(cacheKey, result);
    writeSearchCache(cacheKey, result);
    return result;
  }

  // Only fall back to Audius / iTunes when the primary official catalog has zero matches
  const audiusFallback = await searchAudiusTracks(clean, 10, signal);
  if (audiusFallback.length > 0) {
    return {
      tracks: audiusFallback,
      albums: [],
      matchedArtistName: null,
    };
  }

  const itunesFallback = await searchItunesTracks(clean, 10, signal);
  if (itunesFallback.length > 0) {
    return {
      tracks: itunesFallback,
      albums: [],
      matchedArtistName: null,
    };
  }

  return {
    tracks: [],
    albums: [],
    matchedArtistName: null,
  };
}

export async function loadStarterShelf(signal?: AbortSignal): Promise<CatalogSearchResult> {
  const starterCacheKey = '__waxline_starter_v2__';
  const cached = readSearchCache(starterCacheKey);
  if (cached && cached.tracks.length >= 12) {
    // Lightly rotate artist order on each visit so the home crate feels fresh
    const mixed = [...cached.tracks].sort(() => Math.random() - 0.5);
    return { ...cached, tracks: mixed };
  }

  const curated: { artist: string; title: string }[] = [
    { artist: 'Tulus', title: 'Hati-Hati di Jalan' },
    { artist: 'Chase Atlantic', title: 'Swim' },
    { artist: 'Neck Deep', title: 'December' },
    { artist: 'Laufey', title: 'From The Start' },
    { artist: 'NIKI', title: 'Every Summertime' },
    { artist: 'Hindia', title: 'Evaluasi' },
    { artist: 'Daniel Caesar', title: 'Best Part' },
    { artist: 'Frank Ocean', title: 'Pink + White' },
    { artist: 'Arctic Monkeys', title: 'I Wanna Be Yours' },
    { artist: 'Oasis', title: 'Wonderwall' },
    { artist: 'Nadhif Basalamah', title: 'Penjaga Hati' },
    { artist: 'The Weeknd', title: 'Blinding Lights' },
    { artist: 'Billie Eilish', title: 'BIRDS OF A FEATHER' },
    { artist: 'Paramore', title: 'Still into You' },
    { artist: 'My Chemical Romance', title: "I Don't Love You" },
    { artist: 'Sheila On 7', title: 'Sephia' },
    { artist: 'Bruno Mars', title: 'Just the Way You Are' },
    { artist: 'SZA', title: 'Snooze' },
    { artist: 'Coldplay', title: 'Yellow' },
    { artist: 'Cigarettes After Sex', title: 'Apocalypse' },
  ];

  const batches = await Promise.allSettled(
    curated.map((c) => fetchExactOfficialTrack(c.artist, c.title, signal))
  );

  const collected = batches
    .map((b) => (b.status === 'fulfilled' ? b.value : null))
    .filter((t): t is MusicTrack => Boolean(t));

  // Keep max 1 song per primary artist on the home crate & mix artist order
  const seenArtists = new Set<string>();
  const diverse = deduplicateTracks(collected).filter((t) => {
    const primary = normalizeText(t.artist.split(/[,&]/)[0] || t.artist);
    if (seenArtists.has(primary)) return false;
    seenArtists.add(primary);
    return true;
  });

  if (diverse.length === 0) {
    const fallback = await searchAudiusTracks('lofi jazz', 10, signal);
    if (fallback.length > 0) {
      return { tracks: fallback, albums: [], matchedArtistName: null };
    }
    throw new Error('Could not reach the online music catalog right now.');
  }

  const result: CatalogSearchResult = {
    tracks: diverse,
    albums: [],
    matchedArtistName: null,
  };
  writeSearchCache(starterCacheKey, result);
  return {
    ...result,
    tracks: [...diverse].sort(() => Math.random() - 0.5),
  };
}

export async function createTrackFromLocalFile(
  audioFile: File,
  lrcFile?: File | null
): Promise<MusicTrack> {
  const objectUrl = URL.createObjectURL(audioFile);
  const rawBase = audioFile.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const dashSplit = rawBase.split(/\s+-\s+/);
  const artist = dashSplit.length >= 2 ? dashSplit[0].trim() : 'Audio File';
  const title = dashSplit.length >= 2 ? dashSplit.slice(1).join(' - ').trim() : rawBase;

  const durationSec = await new Promise<number>((resolve) => {
    const probe = new Audio();
    probe.preload = 'metadata';
    const done = (sec: number) => {
      probe.src = '';
      resolve(sec);
    };
    probe.addEventListener('loadedmetadata', () => {
      done(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0);
    });
    probe.addEventListener('error', () => done(0));
    probe.src = objectUrl;
  });

  const lrcText = lrcFile ? await lrcFile.text() : undefined;

  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: title || 'Untitled Audio',
    artist,
    album: 'Local Audio File',
    year: String(new Date().getFullYear()),
    genre: audioFile.type.replace('audio/', '').toUpperCase() || 'AUDIO',
    artworkUrl: '/assets/midnight-kissa.jpg',
    thumbnailUrl: '/assets/midnight-kissa.jpg',
    audioUrl: objectUrl,
    fullDurationSec: durationSec,
    isFullTrack: true,
    source: 'local',
    lrcText,
  };
}

export function parseLrc(lrcText: string): LyricLine[] {
  const rows = lrcText.split(/\r?\n/);
  const parsed: LyricLine[] = [];
  const timeTag = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const row of rows) {
    const matches = [...row.matchAll(timeTag)];
    if (matches.length === 0) continue;
    const cleanText = row.replace(timeTag, '').trim();
    if (!cleanText) continue;

    for (const m of matches) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      const total = mins * 60 + secs + frac;
      parsed.push({ timeSec: total, text: cleanText });
    }
  }

  return parsed.sort((a, b) => a.timeSec - b.timeSec);
}

export async function fetchTrackLyrics(
  track: MusicTrack,
  signal?: AbortSignal
): Promise<LyricsResult> {
  if (track.lrcText) {
    const localLines = parseLrc(track.lrcText);
    if (localLines.length > 0) {
      return {
        mode: 'synced',
        lines: localLines,
        plainText: localLines.map((l) => l.text).join('\n'),
        suggestedOffsetSec: 0,
      };
    }
    return {
      mode: 'plain',
      lines: [],
      plainText: track.lrcText,
      suggestedOffsetSec: 0,
    };
  }

  const cachedLyrics = readLyricsCache(track.id);
  if (cachedLyrics) {
    return cachedLyrics;
  }

  const cleanTitle = track.title
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();
  const primaryArtist = track.artist.split(/[,&]/)[0].trim();
  const targetTitleNorm = normalizeText(cleanTitle);
  const trackArtistParts = splitArtistNames(track.artist);
  const targetDuration = track.fullDurationSec > 0 ? Math.round(track.fullDurationSec) : 0;

  const isSameRecording = (candidate: LrcLibRaw): boolean => {
    if (!candidate.syncedLyrics && !candidate.plainLyrics) return false;
    if (candidate.artistName) {
      const candArtists = splitArtistNames(candidate.artistName);
      const artistOverlap = candArtists.some(
        (ca) => ca.length >= 2 && trackArtistParts.includes(ca)
      );
      if (!artistOverlap) return false;
    }
    if (candidate.trackName) {
      const candTitleClean = candidate.trackName
        .replace(/\s*\([^)]*\)/g, '')
        .replace(/\s*\[[^\]]*\]/g, '')
        .trim();
      const candTitleNorm = normalizeText(candTitleClean);
      if (candTitleNorm !== targetTitleNorm) return false;
    }
    if (targetDuration > 0 && typeof candidate.duration === 'number' && candidate.duration > 0) {
      if (Math.abs(candidate.duration - targetDuration) > 20) return false;
    }
    return true;
  };

  const scoreLyricCandidate = (candidate: LrcLibRaw): number => {
    if (!isSameRecording(candidate)) return -999;
    let score = candidate.syncedLyrics ? 40 : 10;
    const candTitleNorm = normalizeText(candidate.trackName || '');
    if (candTitleNorm === normalizeText(track.title)) score += 25;
    if (
      candidate.albumName &&
      normalizeText(candidate.albumName) === normalizeText(track.album)
    ) {
      score += 20;
    }
    if (targetDuration > 0 && typeof candidate.duration === 'number' && candidate.duration > 0) {
      const diff = Math.abs(candidate.duration - targetDuration);
      if (diff <= 3) score += 80;
      else if (diff <= 7) score += 50;
      else if (diff <= 14) score += 20;
      else score -= 30;
    }
    // Avoid acoustic/live/remix lyrics when playing the studio track (and vice versa)
    const lowerTrack = track.title.toLowerCase();
    const lowerCand = (candidate.trackName || '').toLowerCase();
    for (const tag of ['acoustic', 'live', 'remix', 'slowed', 'sped up', 'instrumental']) {
      if (lowerCand.includes(tag) !== lowerTrack.includes(tag)) score -= 60;
    }
    return score;
  };

  const tryDirect = async () => {
    const durParam = targetDuration > 0 ? `&duration=${targetDuration}` : '';
    const url =
      `https://lrclib.net/api/get?artist_name=${encodeURIComponent(primaryArtist)}` +
      `&track_name=${encodeURIComponent(cleanTitle)}` +
      `&album_name=${encodeURIComponent(track.album)}${durParam}`;
    const res = await fetchJson<LrcLibRaw>(url, signal);
    return res && isSameRecording(res) ? res : null;
  };

  const trySearch = async () => {
    const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(primaryArtist)}`;
    let list = await fetchJson<LrcLibRaw[]>(url, signal);
    if (!Array.isArray(list) || list.length === 0) {
      const fallbackUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}`;
      list = await fetchJson<LrcLibRaw[]>(fallbackUrl, signal);
    }
    if (!Array.isArray(list) || list.length === 0) return null;

    const ranked = list
      .map((item) => ({ item, score: scoreLyricCandidate(item) }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score);

    return ranked[0]?.item || null;
  };

  // Prefer exact duration + album match; never fall back to title-only search (prevents wrong song lyrics!)
  let raw = await tryDirect();
  if (!raw || !raw.syncedLyrics) {
    const searched = await trySearch();
    if (searched) {
      if (!raw || (searched.syncedLyrics && !raw.syncedLyrics)) {
        raw = searched;
      }
    }
  }

  if (raw?.syncedLyrics) {
    const lines = parseLrc(raw.syncedLyrics);
    if (lines.length > 0) {
      const firstVocal = lines[0].timeSec;
      const suggestedOffsetSec =
        !track.isFullTrack && firstVocal > 24 ? Math.max(0, Math.floor(firstVocal - 2)) : 0;
      const result: LyricsResult = {
        mode: 'synced',
        lines,
        plainText: raw.plainLyrics || lines.map((l) => l.text).join('\n'),
        suggestedOffsetSec,
      };
      writeLyricsCache(track.id, result);
      return result;
    }
  }

  if (raw?.plainLyrics) {
    const result: LyricsResult = {
      mode: 'plain',
      lines: [],
      plainText: raw.plainLyrics,
      suggestedOffsetSec: 0,
    };
    writeLyricsCache(track.id, result);
    return result;
  }

  return {
    mode: 'none',
    lines: [],
    plainText: '',
    suggestedOffsetSec: 0,
  };
}

export const QUICK_DISCOVERY = [
  'Chase Atlantic',
  'Tulus',
  'Arctic Monkeys',
  'Laufey',
  'The Weeknd',
  'Hindia',
  'NIKI',
];
