import type { LyricLine, MusicTrack } from '../services/musicApi';

export interface FloatingPipState {
  track: MusicTrack | null;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  activeLine: string;
  prevLine: string;
  nextLine: string;
  lyricsMode: 'synced' | 'plain' | 'none' | 'loading';
  theme: 'light' | 'dark';
}

interface FloatingPipCallbacks {
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onClose: () => void;
}

declare global {
  interface Window {
    documentPictureInPicture?: {
      window: Window | null;
      requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
    };
  }
}

function fmt(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function pickLyricWindow(
  lines: LyricLine[],
  effectiveTime: number
): { prevLine: string; activeLine: string; nextLine: string } {
  if (lines.length === 0) {
    return { prevLine: '', activeLine: '', nextLine: '' };
  }
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeSec <= effectiveTime + 0.15) idx = i;
    else break;
  }
  if (idx < 0) {
    return {
      prevLine: '',
      activeLine: lines[0].text,
      nextLine: lines[1]?.text ?? '',
    };
  }
  return {
    prevLine: idx > 0 ? lines[idx - 1].text : '',
    activeLine: lines[idx].text,
    nextLine: lines[idx + 1]?.text ?? '',
  };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgIcon(
  doc: Document,
  kind: 'prev' | 'next' | 'play' | 'pause'
): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', kind === 'play' || kind === 'pause' ? '20' : '18');
  svg.setAttribute('height', kind === 'play' || kind === 'pause' ? '20' : '18');
  svg.setAttribute('aria-hidden', 'true');

  if (kind === 'play') {
    svg.setAttribute('fill', 'currentColor');
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M7.5 5.25v13.5l10.5-6.75L7.5 5.25Z');
    svg.appendChild(path);
  } else if (kind === 'pause') {
    svg.setAttribute('fill', 'currentColor');
    const r1 = doc.createElementNS(SVG_NS, 'rect');
    r1.setAttribute('x', '6.5');
    r1.setAttribute('y', '5');
    r1.setAttribute('width', '4');
    r1.setAttribute('height', '14');
    r1.setAttribute('rx', '0.75');
    const r2 = doc.createElementNS(SVG_NS, 'rect');
    r2.setAttribute('x', '13.5');
    r2.setAttribute('y', '5');
    r2.setAttribute('width', '4');
    r2.setAttribute('height', '14');
    r2.setAttribute('rx', '0.75');
    svg.append(r1, r2);
  } else if (kind === 'prev') {
    svg.setAttribute('fill', 'none');
    const line = doc.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', 'M6 6v12');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1.9');
    line.setAttribute('stroke-linecap', 'square');
    const tri = doc.createElementNS(SVG_NS, 'path');
    tri.setAttribute('d', 'M18 6.5 9.5 12 18 17.5V6.5Z');
    tri.setAttribute('fill', 'currentColor');
    svg.append(line, tri);
  } else {
    svg.setAttribute('fill', 'none');
    const line = doc.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', 'M18 6v12');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '1.9');
    line.setAttribute('stroke-linecap', 'square');
    const tri = doc.createElementNS(SVG_NS, 'path');
    tri.setAttribute('d', 'M6 6.5 14.5 12 6 17.5V6.5Z');
    tri.setAttribute('fill', 'currentColor');
    svg.append(line, tri);
  }

  return svg;
}

class FloatingLyricsController {
  private pipWin: Window | null = null;
  private callbacks: FloatingPipCallbacks | null = null;
  private lastIsPlaying: boolean | null = null;

  // DOM references inside Document PiP window (updated safely via textContent)
  private els: {
    root: HTMLElement;
    art: HTMLImageElement;
    title: HTMLElement;
    artist: HTMLElement;
    badge: HTMLElement;
    prevLyric: HTMLElement;
    activeLyric: HTMLElement;
    nextLyric: HTMLElement;
    timeText: HTMLElement;
    barFill: HTMLElement;
    playBtn: HTMLButtonElement;
  } | null = null;

  // Fallback Canvas Video PiP
  private fallbackCanvas: HTMLCanvasElement | null = null;
  private fallbackVideo: HTMLVideoElement | null = null;
  private fallbackArtImg: HTMLImageElement | null = null;
  private fallbackArtSrc = '';

  isSupported(): boolean {
    return Boolean(
      window.documentPictureInPicture ||
        (document.pictureInPictureEnabled &&
          typeof HTMLCanvasElement.prototype.captureStream === 'function')
    );
  }

  setCallbacks(callbacks: FloatingPipCallbacks) {
    this.callbacks = callbacks;
  }

  isOpen(): boolean {
    return Boolean(
      (this.pipWin && !this.pipWin.closed) ||
        (this.fallbackVideo && document.pictureInPictureElement === this.fallbackVideo)
    );
  }

  async open(
    initialState: FloatingPipState,
    callbacks: FloatingPipCallbacks
  ): Promise<boolean> {
    this.callbacks = callbacks;

    if (window.documentPictureInPicture) {
      try {
        if (this.pipWin && !this.pipWin.closed) {
          this.update(initialState);
          this.pipWin.focus();
          return true;
        }

        const win = await window.documentPictureInPicture.requestWindow({
          width: 390,
          height: 330,
        });

        // Hint bottom-right placement in Chrome if browser permits window move
        try {
          const x = Math.max(0, window.screen.availWidth - 414);
          const y = Math.max(0, window.screen.availHeight - 374);
          win.moveTo(x, y);
        } catch {
          // Some OS/browser policies ignore moveTo
        }

        this.buildDocumentPip(win, initialState);
        win.addEventListener('pagehide', () => {
          this.pipWin = null;
          this.els = null;
          this.lastIsPlaying = null;
          this.callbacks?.onClose();
        });

        this.pipWin = win;
        this.update(initialState);
        return true;
      } catch {
        // Fall through to canvas video PiP fallback
      }
    }

    return this.openVideoFallback(initialState);
  }

  private buildDocumentPip(win: Window, state: FloatingPipState) {
    const doc = win.document;
    doc.title = 'Waxline · Floating Lyrics';

    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
        height: 100vh;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 16px;
        transition: background 180ms ease, color 180ms ease;
      }
      body[data-theme="light"] {
        background: #F8F4EC;
        color: #171412;
        --surf: #EFE9DD;
        --muted: #595046;
        --accent: #B83B14;
        --accent-ink: #FAF6F0;
      }
      body[data-theme="dark"] {
        background: #161412;
        color: #F4EFE6;
        --surf: #211E1A;
        --muted: #BDB3A6;
        --accent: #E86A3A;
        --accent-ink: #161412;
      }
      .top {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .art {
        width: 48px;
        height: 48px;
        border-radius: 10px;
        object-fit: cover;
        flex-shrink: 0;
        background: var(--surf);
      }
      .meta { min-width: 0; flex: 1; }
      .title {
        font-size: 14px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .sub {
        font-size: 12px;
        color: var(--muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 2px;
      }
      .badge {
        font-size: 10px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
        background: var(--surf);
        color: var(--accent);
        flex-shrink: 0;
      }
      .lyrics-box {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 8px;
        background: var(--surf);
        border-radius: 16px;
        padding: 14px 16px;
        margin: 12px 0;
        overflow: hidden;
      }
      .line-prev, .line-next {
        font-size: 12px;
        color: var(--muted);
        line-height: 1.35;
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .line-active {
        font-family: Georgia, serif;
        font-size: 20px;
        font-weight: 700;
        line-height: 1.25;
        color: inherit;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .bar {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: var(--surf);
        overflow: hidden;
        margin-bottom: 10px;
      }
      .bar-fill {
        height: 100%;
        width: 0%;
        background: var(--accent);
        border-radius: 999px;
        transition: width 150ms linear;
      }
      .controls {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .time {
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        color: var(--muted);
      }
      .btns { display: flex; align-items: center; gap: 8px; }
      button {
        border: none;
        cursor: pointer;
        border-radius: 999px;
        width: 36px;
        height: 36px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--surf);
        color: inherit;
        transition: opacity 140ms ease, transform 120ms ease;
      }
      button:hover { opacity: 0.88; }
      button:active { transform: scale(0.95); }
      button.primary {
        width: 40px;
        height: 40px;
        background: var(--accent);
        color: var(--accent-ink);
      }
      button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    `;
    doc.head.appendChild(style);

    const body = doc.body;
    body.setAttribute('data-theme', state.theme);

    const top = doc.createElement('div');
    top.className = 'top';

    const art = doc.createElement('img');
    art.className = 'art';
    art.alt = '';

    const meta = doc.createElement('div');
    meta.className = 'meta';
    const title = doc.createElement('div');
    title.className = 'title';
    const artist = doc.createElement('div');
    artist.className = 'sub';
    meta.append(title, artist);

    const badge = doc.createElement('span');
    badge.className = 'badge';
    top.append(art, meta, badge);

    const lyricsBox = doc.createElement('div');
    lyricsBox.className = 'lyrics-box';
    const prevLyric = doc.createElement('div');
    prevLyric.className = 'line-prev';
    const activeLyric = doc.createElement('div');
    activeLyric.className = 'line-active';
    const nextLyric = doc.createElement('div');
    nextLyric.className = 'line-next';
    lyricsBox.append(prevLyric, activeLyric, nextLyric);

    const bar = doc.createElement('div');
    bar.className = 'bar';
    const barFill = doc.createElement('div');
    barFill.className = 'bar-fill';
    bar.appendChild(barFill);

    const controls = doc.createElement('div');
    controls.className = 'controls';
    const timeText = doc.createElement('span');
    timeText.className = 'time';

    const btns = doc.createElement('div');
    btns.className = 'btns';
    const prevBtn = doc.createElement('button');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Previous track');
    prevBtn.setAttribute('title', 'Previous track');
    prevBtn.appendChild(createSvgIcon(doc, 'prev'));
    prevBtn.addEventListener('click', () => this.callbacks?.onPrevTrack());

    const playBtn = doc.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'primary';
    playBtn.setAttribute('aria-label', state.isPlaying ? 'Pause' : 'Play');
    playBtn.setAttribute('title', state.isPlaying ? 'Pause' : 'Play');
    playBtn.appendChild(createSvgIcon(doc, state.isPlaying ? 'pause' : 'play'));
    playBtn.addEventListener('click', () => this.callbacks?.onTogglePlay());
    this.lastIsPlaying = state.isPlaying;

    const nextBtn = doc.createElement('button');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Next track');
    nextBtn.setAttribute('title', 'Next track');
    nextBtn.appendChild(createSvgIcon(doc, 'next'));
    nextBtn.addEventListener('click', () => this.callbacks?.onNextTrack());

    btns.append(prevBtn, playBtn, nextBtn);
    controls.append(timeText, btns);

    body.append(top, lyricsBox, bar, controls);

    this.els = {
      root: body,
      art,
      title,
      artist,
      badge,
      prevLyric,
      activeLyric,
      nextLyric,
      timeText,
      barFill,
      playBtn,
    };
  }

  private async openVideoFallback(state: FloatingPipState): Promise<boolean> {
    try {
      if (!this.fallbackCanvas) {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 360;
        this.fallbackCanvas = canvas;
      }
      if (!this.fallbackVideo) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.style.position = 'fixed';
        video.style.width = '1px';
        video.style.height = '1px';
        video.style.opacity = '0';
        video.style.pointerEvents = 'none';
        document.body.appendChild(video);

        const stream = this.fallbackCanvas.captureStream(10);
        video.srcObject = stream;
        video.addEventListener('leavepictureinpicture', () => {
          this.callbacks?.onClose();
        });
        this.fallbackVideo = video;
      }

      this.drawFallbackCanvas(state);
      await this.fallbackVideo.play();
      await this.fallbackVideo.requestPictureInPicture();
      return true;
    } catch {
      return false;
    }
  }

  private drawFallbackCanvas(state: FloatingPipState) {
    const canvas = this.fallbackCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dark = state.theme === 'dark';
    ctx.fillStyle = dark ? '#161412' : '#F8F4EC';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = dark ? '#211E1A' : '#EFE9DD';
    ctx.fillRect(24, 96, 592, 206);

    const artSrc = state.track?.thumbnailUrl || '/assets/midnight-kissa.jpg';
    if (this.fallbackArtSrc !== artSrc) {
      this.fallbackArtSrc = artSrc;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = artSrc;
      this.fallbackArtImg = img;
    }
    if (this.fallbackArtImg && this.fallbackArtImg.complete && this.fallbackArtImg.naturalWidth > 0) {
      ctx.drawImage(this.fallbackArtImg, 24, 22, 56, 56);
    }

    ctx.fillStyle = dark ? '#F4EFE6' : '#171412';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText((state.track?.title || 'Waxline').slice(0, 38), 96, 46);

    ctx.fillStyle = dark ? '#BDB3A6' : '#595046';
    ctx.font = '16px sans-serif';
    ctx.fillText((state.track?.artist || '').slice(0, 44), 96, 70);

    ctx.fillStyle = dark ? '#BDB3A6' : '#595046';
    ctx.font = '18px sans-serif';
    ctx.fillText((state.prevLine || '').slice(0, 52), 44, 146);

    ctx.fillStyle = dark ? '#F4EFE6' : '#171412';
    ctx.font = 'bold 28px Georgia, serif';
    const active = state.activeLine || (state.lyricsMode === 'loading' ? 'Loading lyrics...' : 'Listening...');
    ctx.fillText(active.slice(0, 38), 44, 205);

    ctx.fillStyle = dark ? '#BDB3A6' : '#595046';
    ctx.font = '18px sans-serif';
    ctx.fillText((state.nextLine || '').slice(0, 52), 44, 260);

    const dur = Math.max(1, state.durationSec || state.track?.fullDurationSec || 1);
    const pct = Math.min(1, Math.max(0, state.currentTimeSec / dur));
    ctx.fillStyle = dark ? '#342F29' : '#D6CBB9';
    ctx.fillRect(24, 326, 592, 6);
    ctx.fillStyle = dark ? '#E86A3A' : '#B83B14';
    ctx.fillRect(24, 326, Math.round(592 * pct), 6);
  }

  update(state: FloatingPipState) {
    if (this.pipWin && !this.pipWin.closed && this.els) {
      const { els } = this;
      els.root.setAttribute('data-theme', state.theme);
      els.art.src = state.track?.thumbnailUrl || '/assets/midnight-kissa.jpg';
      els.title.textContent = state.track?.title || 'Waxline';
      els.artist.textContent = state.track?.artist || 'Select a track';
      if (state.track && !state.track.isFullTrack) {
        els.badge.textContent = '30S';
        els.badge.style.display = 'inline-block';
      } else {
        els.badge.textContent = '';
        els.badge.style.display = 'none';
      }

      if (state.lyricsMode === 'loading') {
        els.prevLyric.textContent = '';
        els.activeLyric.textContent = 'Fetching synced lyrics...';
        els.nextLyric.textContent = '';
      } else if (state.activeLine) {
        els.prevLyric.textContent = state.prevLine;
        els.activeLyric.textContent = state.activeLine;
        els.nextLyric.textContent = state.nextLine;
      } else if (state.lyricsMode === 'plain') {
        els.prevLyric.textContent = 'Full lyrics loaded';
        els.activeLyric.textContent = 'Unsynced text mode (view sheet in main tab)';
        els.nextLyric.textContent = '';
      } else {
        els.prevLyric.textContent = '';
        els.activeLyric.textContent = 'No synced lyrics for this track';
        els.nextLyric.textContent = '';
      }

      const dur = Math.max(1, state.durationSec || state.track?.fullDurationSec || 0);
      const pct = dur > 0 ? Math.min(100, (state.currentTimeSec / dur) * 100) : 0;
      els.barFill.style.width = `${pct.toFixed(1)}%`;
      els.timeText.textContent = `${fmt(state.currentTimeSec)} / ${fmt(dur)}`;
      if (this.lastIsPlaying !== state.isPlaying && this.pipWin) {
        this.lastIsPlaying = state.isPlaying;
        const label = state.isPlaying ? 'Pause' : 'Play';
        els.playBtn.setAttribute('aria-label', label);
        els.playBtn.setAttribute('title', label);
        els.playBtn.replaceChildren(
          createSvgIcon(this.pipWin.document, state.isPlaying ? 'pause' : 'play')
        );
      }
    } else if (this.fallbackVideo && document.pictureInPictureElement === this.fallbackVideo) {
      this.drawFallbackCanvas(state);
    }
  }

  close() {
    if (this.pipWin && !this.pipWin.closed) {
      this.pipWin.close();
      this.pipWin = null;
      this.els = null;
      this.lastIsPlaying = null;
    }
    if (this.fallbackVideo && document.pictureInPictureElement === this.fallbackVideo) {
      void document.exitPictureInPicture();
    }
  }
}

export const floatingLyricsPip = new FloatingLyricsController();
