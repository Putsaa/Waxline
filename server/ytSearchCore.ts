export interface YtCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number;
}

function parseDurationText(text?: string): number {
  if (!text) return 0;
  const parts = text.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function scoreCandidate(
  cand: YtCandidate,
  queryLower: string,
  targetDurationSec: number
): number {
  const titleLower = cand.title.toLowerCase();
  const channelLower = cand.channel.toLowerCase();
  let score = 0;

  if (channelLower.endsWith('- topic')) score += 50;
  if (titleLower.includes('unofficial')) score -= 60;
  if (titleLower.includes('official audio')) score += 45;
  else if (titleLower.includes('official lyric')) score += 42;
  else if (titleLower.includes('official music video') || titleLower.includes('official video')) score += 34;
  else if (titleLower.includes('lyrics') || titleLower.includes('lirik')) score += 16;

  // Reject junk versions unless the user explicitly searched for them
  const badWords = [
    'unofficial',
    'fan video',
    'karaoke',
    'cover',
    'reaction',
    'tutorial',
    'lesson',
    'slowed',
    'sped up',
    'speed up',
    'nightcore',
    '8d audio',
    '1 hour',
    'loop',
    'instrumental',
    'parody',
  ];
  for (const word of badWords) {
    if (!queryLower.includes(word) && titleLower.includes(word)) {
      score -= 80;
    }
  }
  if (!queryLower.includes('live') && /\blive\b/.test(titleLower)) {
    score -= 22;
  }

  // Prefer durations closest to the real studio length (keeps LRCLIB synced lyrics aligned!)
  if (cand.durationSec > 0 && cand.durationSec < 60) {
    score -= 90;
  } else if (cand.durationSec > 900) {
    score -= 100;
  } else if (targetDurationSec > 0 && cand.durationSec > 0) {
    const diff = Math.abs(cand.durationSec - targetDurationSec);
    if (diff <= 4) score += 50;
    else if (diff <= 10) score += 36;
    else if (diff <= 20) score += 18;
    else if (diff <= 45) score += 4;
    else score -= 35;
  }

  return score;
}

export async function searchYoutubeCandidates(
  rawQuery: string,
  targetDurationSec = 0
): Promise<YtCandidate[]> {
  const clean = rawQuery.trim();
  if (!clean) return [];

  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${clean} official audio`
  )}`;

  const res = await fetch(searchUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });

  if (!res.ok) return [];
  const html = await res.text();
  const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/s);
  if (!match) return [];

  const data = JSON.parse(match[1]) as {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{
                  videoRenderer?: {
                    videoId?: string;
                    title?: { runs?: Array<{ text?: string }> };
                    ownerText?: { runs?: Array<{ text?: string }> };
                    lengthText?: { simpleText?: string };
                  };
                }>;
              };
            }>;
          };
        };
      };
    };
  };

  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
      ?.contents || [];

  const found: YtCandidate[] = [];
  const seen = new Set<string>();
  for (const sec of sections) {
    for (const item of sec?.itemSectionRenderer?.contents || []) {
      const v = item?.videoRenderer;
      if (!v?.videoId || seen.has(v.videoId)) continue;
      seen.add(v.videoId);
      const durationSec = parseDurationText(v.lengthText?.simpleText);
      found.push({
        videoId: v.videoId,
        title: v.title?.runs?.[0]?.text || '',
        channel: v.ownerText?.runs?.[0]?.text || '',
        durationSec,
      });
      if (found.length >= 10) break;
    }
    if (found.length >= 10) break;
  }

  const queryLower = clean.toLowerCase();
  return found
    .sort(
      (a, b) =>
        scoreCandidate(b, queryLower, targetDurationSec) -
        scoreCandidate(a, queryLower, targetDurationSec)
    )
    .slice(0, 5);
}
