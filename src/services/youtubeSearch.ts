export interface YtMatchCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number;
}

const YT_CACHE_KEY = 'waxline_yt_cache_v1';
const YT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const memoryCache = new Map<string, YtMatchCandidate[]>();

function readLocalCache(): Record<string, { ts: number; items: YtMatchCandidate[] }> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(YT_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, { ts: number; items: YtMatchCandidate[] }>) : {};
  } catch {
    return {};
  }
}

function writeLocalCache(key: string, items: YtMatchCandidate[]) {
  if (typeof window === 'undefined') return;
  try {
    const store = readLocalCache();
    store[key] = { ts: Date.now(), items };
    const entries = Object.entries(store).sort((a, b) => b[1].ts - a[1].ts).slice(0, 60);
    window.localStorage.setItem(YT_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota errors
  }
}

export async function lookupYoutubeFallback(
  artist: string,
  title: string,
  durationSec: number,
  signal?: AbortSignal
): Promise<YtMatchCandidate[]> {
  const primaryArtist = artist.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || artist;
  const cleanTitle = title.replace(/\s*\([^)]*\)/g, '').trim() || title;
  const query = `${primaryArtist} ${cleanTitle}`.trim();
  const cacheKey = `${query.toLowerCase()}::${Math.round(durationSec / 5) * 5}`;

  const mem = memoryCache.get(cacheKey);
  if (mem) return mem;

  const store = readLocalCache();
  const cached = store[cacheKey];
  if (cached && Date.now() - cached.ts < YT_CACHE_TTL_MS && cached.items.length > 0) {
    memoryCache.set(cacheKey, cached.items);
    return cached.items;
  }

  const res = await fetch(
    `/api/yt-search?q=${encodeURIComponent(query)}&dur=${Math.round(durationSec)}`,
    { signal }
  );
  if (!res.ok) return [];

  const data = (await res.json()) as { candidates?: YtMatchCandidate[] };
  const items = Array.isArray(data.candidates) ? data.candidates.filter((c) => Boolean(c?.videoId)) : [];
  if (items.length > 0) {
    memoryCache.set(cacheKey, items);
    writeLocalCache(cacheKey, items);
  }
  return items;
}
