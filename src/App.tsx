import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createTrackFromLocalFile,
  fetchSearchSuggestions,
  fetchTrackLyrics,
  loadStarterShelf,
  searchCatalog,
  type LyricsResult,
  type MusicTrack,
} from './services/musicApi';
import { musicPlayer } from './audio/audioPlayer';
import { TurntableStage } from './components/TurntableStage';
import { LyricsSheet } from './components/LyricsSheet';
import { MusicShelf } from './components/MusicShelf';
import { ShortcutsModal } from './components/ShortcutsModal';
import { BottomPlayerBar } from './components/BottomPlayerBar';
import { WaxlineLogo } from './components/WaxlineLogo';
import { SplashScreen } from './components/SplashScreen';
import { QueueDrawer } from './components/QueueDrawer';
import { MiniVinylSpinner } from './components/VinylLoader';
import { YouTubeStagePlayer } from './components/YouTubeStagePlayer';
import { lookupYoutubeFallback, type YtMatchCandidate } from './services/youtubeSearch';
import {
  InstallAppModal,
  detectInstallEnvironment,
  type BeforeInstallPromptEvent,
} from './components/InstallAppModal';
import {
  ClockIcon,
  CloseIcon,
  InstallAppIcon,
  MenuIcon,
  MoonIcon,
  PipPopupIcon,
  SearchIcon,
  SunIcon,
} from './components/Icons';
import { floatingLyricsPip, pickLyricWindow } from './utils/floatingLyricsPip';
import {
  buildBackupJson,
  loadLastTrack,
  loadPlaylists,
  loadPrefs,
  loadRecentSearches,
  loadSavedTracks,
  parseBackupJson,
  persistLastTrack,
  persistPlaylists,
  persistPrefs,
  persistRecentSearches,
  persistSavedTracks,
  type RepeatMode,
  type UserPlaylist,
} from './utils/userStorage';

export function App() {
  const initialPrefs = loadPrefs();
  const initialLastTrack = loadLastTrack();

  const [theme, setTheme] = useState<'light' | 'dark'>(initialPrefs.theme);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [matchedArtistName, setMatchedArtistName] = useState<string | null>(null);
  const [activeTrack, setActiveTrack] = useState<MusicTrack | null>(initialLastTrack);
  const [shelfState, setShelfState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [shelfError, setShelfError] = useState<string | null>(null);
  const [activeQueryLabel, setActiveQueryLabel] = useState('Featured Vinyl Crate');
  const [searchInput, setSearchInput] = useState('');

  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsState, setLyricsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [syncOffsetSec, setSyncOffsetSec] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(initialLastTrack?.fullDurationSec ?? 0);
  const [rpm, setRpm] = useState<33 | 45>(initialPrefs.rpm);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [isMuted, setIsMuted] = useState(initialPrefs.isMuted);
  const [crackleEnabled, setCrackleEnabled] = useState(initialPrefs.crackleEnabled);
  const [shuffle, setShuffle] = useState(initialPrefs.shuffle);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initialPrefs.repeatMode);
  const [savedTracks, setSavedTracks] = useState<MusicTrack[]>(loadSavedTracks);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(loadPlaylists);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const [searchSuggestions, setSearchSuggestions] = useState<MusicTrack[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileStageTab, setMobileStageTab] = useState<'deck' | 'lyrics'>('deck');
  const [queueOpen, setQueueOpen] = useState(false);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [libraryNotice, setLibraryNotice] = useState<{ tone: 'ok' | 'error'; message: string } | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [ytCandidates, setYtCandidates] = useState<YtMatchCandidate[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytFailed, setYtFailed] = useState(false);
  const [ytFallbackUrl, setYtFallbackUrl] = useState<string | null>(null);
  const [ytSeekRequest, setYtSeekRequest] = useState<{ seq: number; sec: number } | null>(null);
  const ytLookupAbortRef = useRef<AbortController | null>(null);
  const searchFormRef = useRef<HTMLFormElement | null>(null);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installEnv] = useState(() => detectInstallEnvironment());
  const [isInstalled, setIsInstalled] = useState(() => detectInstallEnvironment().isStandalone);
  const [deferredInstall, setDeferredInstall] = useState<BeforeInstallPromptEvent | null>(null);
  const pipSupported = typeof window !== 'undefined' && floatingLyricsPip.isSupported();
  const shortcutsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Keep a ref for auto-advancing cleanly when a full song ends
  const trackEndedRef = useRef<() => void>(() => {});

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    persistPrefs({ theme, volume, isMuted, rpm, crackleEnabled, shuffle, repeatMode });
  }, [crackleEnabled, isMuted, repeatMode, rpm, shuffle, theme, volume]);

  useEffect(() => {
    if (!libraryNotice) return;
    const t = window.setTimeout(() => setLibraryNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [libraryNotice]);

  useEffect(() => {
    persistSavedTracks(savedTracks);
  }, [savedTracks]);

  useEffect(() => {
    persistPlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    persistLastTrack(activeTrack);
  }, [activeTrack]);

  useEffect(() => {
    if (!searchFocused) return;
    const clean = searchInput.trim();
    if (clean.length < 2) {
      setSearchSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchSearchSuggestions(clean, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) setSearchSuggestions(items);
        })
        .catch(() => {});
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchFocused, searchInput]);

  useEffect(() => {
    persistRecentSearches(recentSearches);
  }, [recentSearches]);

  useEffect(() => {
    if (!searchFocused) return;
    const onOutside = (e: MouseEvent) => {
      if (searchFormRef.current && !searchFormRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [searchFocused]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstall(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredInstall(null);
      setInstallModalOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallClick = useCallback(async () => {
    if (deferredInstall && !installEnv.isIos) {
      try {
        await deferredInstall.prompt();
        const choice = await deferredInstall.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
        setDeferredInstall(null);
        return;
      } catch {
        setDeferredInstall(null);
      }
    }
    setInstallModalOpen(true);
  }, [deferredInstall, installEnv.isIos]);

  useEffect(() => {
    return () => {
      floatingLyricsPip.close();
      musicPlayer.dispose();
    };
  }, []);

  const loadLyricsForTrack = useCallback((track: MusicTrack, signal?: AbortSignal) => {
    setLyricsState('loading');
    setLyricsError(null);
    setSyncOffsetSec(0);
    fetchTrackLyrics(track, signal)
      .then((res) => {
        if (signal?.aborted) return;
        setLyrics(res);
        setSyncOffsetSec(
          track.source === 'itunes' ? 0 : res.suggestedOffsetSec
        );
        setLyricsState('ready');
      })
      .catch((err) => {
        if (signal?.aborted) return;
        setLyricsError(err instanceof Error ? err.message : 'Unable to fetch lyrics.');
        setLyricsState('error');
      });
  }, []);

  const loadStarter = useCallback(() => {
    const controller = new AbortController();
    setShelfState('loading');
    setShelfError(null);
    setMatchedArtistName(null);
    setActiveQueryLabel('Featured Vinyl Crate');
    loadStarterShelf(controller.signal)
      .then((res) => {
        setTracks(res.tracks);
        setMatchedArtistName(res.matchedArtistName);
        setShelfState('ready');
        if (res.tracks.length > 0) {
          setActiveTrack((prev) => prev ?? res.tracks[0]);
          setDurationSec((prev) => (prev > 0 ? prev : res.tracks[0].fullDurationSec));
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setShelfError(err instanceof Error ? err.message : 'Failed to load featured songs.');
        setShelfState('error');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const cancel = loadStarter();
    return cancel;
  }, [loadStarter]);

  useEffect(() => {
    if (!activeTrack) return;
    const controller = new AbortController();
    loadLyricsForTrack(activeTrack, controller.signal);
    return () => controller.abort();
  }, [activeTrack, loadLyricsForTrack]);

  const ytModeActive = Boolean(activeTrack && !activeTrack.isFullTrack && ytCandidates.length > 0 && !ytFailed);

  // Full-length YouTube streams always start at 0:00, never apply a 30s-preview lyric offset
  useEffect(() => {
    if (ytModeActive) {
      setSyncOffsetSec(0);
    }
  }, [ytModeActive]);

  const startNativeAudio = useCallback(
    async (track: MusicTrack) => {
      setAudioError(null);
      const ok = await musicPlayer.loadAndPlay(track.audioUrl, {
        volume,
        muted: isMuted,
        crackle: crackleEnabled,
        rpm,
        onTimeUpdate: (sec, dur) => {
          setCurrentTimeSec(sec);
          if (dur > 0) setDurationSec(dur);
        },
        onEnded: () => {
          setIsPlaying(false);
          trackEndedRef.current();
        },
        onError: (msg) => {
          setAudioError(msg);
          setIsPlaying(false);
        },
      });
      if (ok) setIsPlaying(true);
    },
    [crackleEnabled, isMuted, rpm, volume]
  );

  const startTrackAudio = useCallback(
    async (track: MusicTrack) => {
      if (ytLookupAbortRef.current) {
        ytLookupAbortRef.current.abort();
        ytLookupAbortRef.current = null;
      }
      setAudioError(null);
      setYtSeekRequest(null);

      // For tracks absent in full on JioSaavn (source === 'itunes'), automatically resolve the
      // official full-length YouTube embed instead of cutting off at 30 seconds!
      if (!track.isFullTrack && track.source === 'itunes') {
        musicPlayer.pause();
        setYtCandidates([]);
        setYtFailed(false);
        setYtFallbackUrl(null);
        setYtLoading(true);
        setIsPlaying(true);
        const controller = new AbortController();
        ytLookupAbortRef.current = controller;
        try {
          const matches = await lookupYoutubeFallback(
            track.artist,
            track.title,
            track.fullDurationSec,
            controller.signal
          );
          if (controller.signal.aborted) return;
          setYtLoading(false);
          if (matches.length > 0) {
            setYtFallbackUrl(`https://www.youtube.com/watch?v=${matches[0].videoId}`);
            setYtCandidates(matches);
            return;
          }
          setYtFailed(true);
          await startNativeAudio(track);
        } catch (err) {
          if ((err as Error).name === 'AbortError' || controller.signal.aborted) return;
          setYtLoading(false);
          setYtFailed(true);
          await startNativeAudio(track);
        }
        return;
      }

      setYtCandidates([]);
      setYtLoading(false);
      setYtFailed(false);
      setYtFallbackUrl(null);
      await startNativeAudio(track);
    },
    [startNativeAudio]
  );

  const queueTracks = savedOnly
    ? savedTracks
    : activePlaylistId
      ? playlists.find((p) => p.id === activePlaylistId)?.tracks || tracks
      : tracks;

  const handleNextTrack = useCallback(() => {
    if (!activeTrack || queueTracks.length === 0) return;
    const idx = queueTracks.findIndex((t) => t.id === activeTrack.id);
    let nextIdx = (idx + 1) % queueTracks.length;
    if (shuffle && queueTracks.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queueTracks.length);
      } while (nextIdx === idx);
    }
    const next = queueTracks[nextIdx];
    setActiveTrack(next);
    setCurrentTimeSec(0);
    setDurationSec(next.fullDurationSec);
    void startTrackAudio(next);
  }, [activeTrack, queueTracks, shuffle, startTrackAudio]);

  const handleTrackEnded = useCallback(() => {
    if (!activeTrack || queueTracks.length === 0) return;
    if (repeatMode === 'one') {
      if (ytModeActive) {
        setYtSeekRequest((prev) => ({ seq: (prev?.seq || 0) + 1, sec: 0 }));
        setCurrentTimeSec(0);
        setIsPlaying(true);
      } else {
        musicPlayer.seek(0);
        setCurrentTimeSec(0);
        void startTrackAudio(activeTrack);
      }
      return;
    }
    const idx = queueTracks.findIndex((t) => t.id === activeTrack.id);
    if (!shuffle && repeatMode === 'off' && idx === queueTracks.length - 1) {
      setCurrentTimeSec(0);
      return;
    }
    handleNextTrack();
  }, [activeTrack, handleNextTrack, queueTracks, repeatMode, shuffle, startTrackAudio, ytModeActive]);

  useEffect(() => {
    trackEndedRef.current = handleTrackEnded;
  }, [handleTrackEnded]);

  const handleToggleShuffle = useCallback(() => {
    setShuffle((prev) => !prev);
  }, []);

  const handleCycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const handlePrevTrack = useCallback(() => {
    if (!activeTrack || queueTracks.length === 0) return;
    const idx = queueTracks.findIndex((t) => t.id === activeTrack.id);
    const prev = queueTracks[(idx - 1 + queueTracks.length) % queueTracks.length];
    setActiveTrack(prev);
    setCurrentTimeSec(0);
    setDurationSec(prev.fullDurationSec);
    void startTrackAudio(prev);
  }, [activeTrack, queueTracks, startTrackAudio]);

  const handleSeek = useCallback(
    (sec: number) => {
      if (ytModeActive) {
        setYtSeekRequest((prev) => ({ seq: (prev?.seq || 0) + 1, sec }));
      } else {
        musicPlayer.seek(sec);
      }
      setCurrentTimeSec(sec);
    },
    [ytModeActive]
  );

  const handleTogglePlay = useCallback(() => {
    if (!activeTrack) return;
    if (ytModeActive) {
      setIsPlaying((prev) => !prev);
      return;
    }
    if (isPlaying) {
      musicPlayer.pause();
      setIsPlaying(false);
    } else {
      void startTrackAudio(activeTrack);
    }
  }, [activeTrack, isPlaying, startTrackAudio, ytModeActive]);

  const handleSelectTrack = useCallback(
    (track: MusicTrack) => {
      setActiveTrack(track);
      setCurrentTimeSec(0);
      setDurationSec(track.fullDurationSec);
      void startTrackAudio(track);
    },
    [startTrackAudio]
  );

  const runSearch = useCallback(
    async (query: string) => {
      const clean = query.trim();
      if (!clean) {
        loadStarter();
        return;
      }
      setShelfState('loading');
      setShelfError(null);
      setSavedOnly(false);
      setActivePlaylistId(null);
      setSearchFocused(false);
      setActiveQueryLabel(`Results for "${clean}"`);
      setRecentSearches((prev) => [
        clean,
        ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, 6));
      try {
        const res = await searchCatalog(clean);
        setTracks(res.tracks);
        setMatchedArtistName(res.matchedArtistName);
        if (res.matchedArtistName) {
          setActiveQueryLabel(res.matchedArtistName);
        }
        setShelfState('ready');
      } catch (err) {
        setShelfError(err instanceof Error ? err.message : 'Search failed.');
        setShelfState('error');
      }
    },
    [loadStarter]
  );

  const scrollToShelf = useCallback((always = false) => {
    const shelf = document.getElementById('record-shelf');
    if (!shelf) return;
    if (!always) {
      const rect = shelf.getBoundingClientRect();
      if (rect.top >= 0 && rect.top <= window.innerHeight * 0.45) return;
    }
    shelf.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    scrollToShelf(true);
    void runSearch(searchInput);
  };

  const handleUploadLocalFiles = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList);
      const audioFiles = files.filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|flac|wav|ogg|m4a|aac)$/i.test(f.name)
      );
      const lrcFiles = files.filter((f) => /\.(lrc|txt)$/i.test(f.name));

      if (audioFiles.length === 0 && lrcFiles.length > 0 && activeTrack) {
        const lrcText = await lrcFiles[0].text();
        const updated = { ...activeTrack, lrcText };
        setActiveTrack(updated);
        setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        return;
      }

      if (audioFiles.length === 0) return;

      const created: MusicTrack[] = [];
      for (const audio of audioFiles) {
        const base = audio.name.replace(/\.[^.]+$/, '').toLowerCase();
        const matchedLrc =
          lrcFiles.find((lf) => lf.name.replace(/\.[^.]+$/, '').toLowerCase() === base) ??
          (audioFiles.length === 1 ? lrcFiles[0] : undefined);
        created.push(await createTrackFromLocalFile(audio, matchedLrc));
      }

      setTracks((prev) => [...created, ...prev]);
      setShelfState('ready');
      setSavedOnly(false);
      handleSelectTrack(created[0]);
    },
    [activeTrack, handleSelectTrack]
  );

  const handleUploadLrc = useCallback(
    async (file: File) => {
      if (!activeTrack) return;
      const lrcText = await file.text();
      const updated: MusicTrack = { ...activeTrack, lrcText };
      setActiveTrack(updated);
      setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    },
    [activeTrack]
  );

  const handleToggleRpm = useCallback(() => {
    const next: 33 | 45 = rpm === 33 ? 45 : 33;
    setRpm(next);
    musicPlayer.setRpm(next);
  }, [rpm]);

  const handleVolumeChange = useCallback((val: number) => {
    setVolume(val);
    const mutedNext = val === 0;
    setIsMuted(mutedNext);
    musicPlayer.setVolume(val, mutedNext);
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      musicPlayer.setVolume(volume, next);
      return next;
    });
  }, [volume]);

  const handleToggleCrackle = useCallback(() => {
    setCrackleEnabled((prev) => {
      const next = !prev;
      musicPlayer.setCrackle(next, isPlaying);
      return next;
    });
  }, [isPlaying]);

  const handleToggleSave = useCallback((track: MusicTrack) => {
    setSavedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      setLibraryNotice({
        tone: 'ok',
        message: exists ? `Removed "${track.title}" from Saved.` : `Saved "${track.title}".`,
      });
      return exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
    });
  }, []);

  const handleCreatePlaylist = useCallback((name: string, initialTrack?: MusicTrack) => {
    const clean = name.trim();
    if (!clean) return;
    const newPlaylist: UserPlaylist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      tracks: initialTrack ? [initialTrack] : [],
      createdAt: Date.now(),
    };
    setPlaylists((prev) => [newPlaylist, ...prev]);
    if (!initialTrack) {
      setSavedOnly(false);
      setActivePlaylistId(newPlaylist.id);
    }
  }, []);

  const handleRenamePlaylist = useCallback((playlistId: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? { ...pl, name: clean } : pl))
    );
    setLibraryNotice({ tone: 'ok', message: `Renamed playlist to "${clean}".` });
  }, []);

  const handleDeletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    setActivePlaylistId((prev) => (prev === playlistId ? null : prev));
    setLibraryNotice({ tone: 'ok', message: 'Playlist deleted.' });
  }, []);

  const handleExportBackup = useCallback(() => {
    try {
      const json = buildBackupJson(savedTracks, playlists);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `waxline-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setLibraryNotice({
        tone: 'ok',
        message: `Exported ${savedTracks.length} saved tracks and ${playlists.length} playlists.`,
      });
    } catch {
      setLibraryNotice({ tone: 'error', message: 'Could not export backup file.' });
    }
  }, [playlists, savedTracks]);

  const handleImportBackup = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const backup = parseBackupJson(text);

      setSavedTracks((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const merged = [...prev];
        for (const t of backup.savedTracks) {
          if (!seen.has(t.id)) {
            seen.add(t.id);
            merged.push(t);
          }
        }
        return merged;
      });

      setPlaylists((prev) => {
        const byId = new Map(prev.map((p) => [p.id, p]));
        for (const incoming of backup.playlists) {
          const existing = byId.get(incoming.id);
          if (!existing) {
            byId.set(incoming.id, incoming);
          } else {
            const seenTracks = new Set(existing.tracks.map((t) => t.id));
            const mergedTracks = [...existing.tracks];
            for (const t of incoming.tracks) {
              if (!seenTracks.has(t.id)) {
                seenTracks.add(t.id);
                mergedTracks.push(t);
              }
            }
            byId.set(incoming.id, { ...existing, tracks: mergedTracks });
          }
        }
        return Array.from(byId.values());
      });

      setLibraryNotice({
        tone: 'ok',
        message: `Restored ${backup.savedTracks.length} saved tracks and ${backup.playlists.length} playlists.`,
      });
    } catch (err) {
      setLibraryNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not read backup file.',
      });
    }
  }, []);

  const handleToggleTrackInPlaylist = useCallback((playlistId: string, track: MusicTrack) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.tracks.some((t) => t.id === track.id);
        setLibraryNotice({
          tone: 'ok',
          message: exists
            ? `Removed "${track.title}" from "${pl.name}".`
            : `Added "${track.title}" to "${pl.name}".`,
        });
        return {
          ...pl,
          tracks: exists ? pl.tracks.filter((t) => t.id !== track.id) : [...pl.tracks, track],
        };
      })
    );
  }, []);

  const handleAddAllSavedToPlaylist = useCallback(
    (playlistId: string) => {
      let addedCount = 0;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const existingIds = new Set(pl.tracks.map((t) => t.id));
          const toAdd = savedTracks.filter((st) => !existingIds.has(st.id));
          addedCount = toAdd.length;
          return toAdd.length > 0 ? { ...pl, tracks: [...pl.tracks, ...toAdd] } : pl;
        })
      );
      if (addedCount > 0) {
        setLibraryNotice({
          tone: 'ok',
          message: `Added ${addedCount} saved track${addedCount === 1 ? '' : 's'} to playlist.`,
        });
      }
    },
    [savedTracks]
  );

  const handleMoveTrackInPlaylist = useCallback(
    (playlistId: string, trackId: string, direction: 'up' | 'down') => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const idx = pl.tracks.findIndex((t) => t.id === trackId);
          if (idx < 0) return pl;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= pl.tracks.length) return pl;
          const copy = [...pl.tracks];
          const [moved] = copy.splice(idx, 1);
          copy.splice(targetIdx, 0, moved);
          return { ...pl, tracks: copy };
        })
      );
    },
    []
  );

  const buildPipState = useCallback(() => {
    const mode =
      lyricsState === 'loading'
        ? 'loading'
        : lyrics?.mode ?? 'none';
    const win =
      lyrics?.mode === 'synced'
        ? pickLyricWindow(lyrics.lines, currentTimeSec + syncOffsetSec)
        : { prevLine: '', activeLine: '', nextLine: '' };

    return {
      track: activeTrack,
      isPlaying,
      currentTimeSec,
      durationSec,
      prevLine: win.prevLine,
      activeLine: win.activeLine,
      nextLine: win.nextLine,
      lyricsMode: mode,
      theme,
    } as const;
  }, [activeTrack, currentTimeSec, durationSec, isPlaying, lyrics, lyricsState, syncOffsetSec, theme]);

  useEffect(() => {
    floatingLyricsPip.setCallbacks({
      onTogglePlay: handleTogglePlay,
      onPrevTrack: handlePrevTrack,
      onNextTrack: handleNextTrack,
      onClose: () => setPipOpen(false),
    });
  }, [handleNextTrack, handlePrevTrack, handleTogglePlay]);

  useEffect(() => {
    if (pipOpen) {
      floatingLyricsPip.update(buildPipState());
    }
  }, [buildPipState, pipOpen]);

  const handleTogglePip = useCallback(async () => {
    if (pipOpen || floatingLyricsPip.isOpen()) {
      floatingLyricsPip.close();
      setPipOpen(false);
      return;
    }

    const opened = await floatingLyricsPip.open(buildPipState(), {
      onTogglePlay: handleTogglePlay,
      onPrevTrack: handlePrevTrack,
      onNextTrack: handleNextTrack,
      onClose: () => setPipOpen(false),
    });
    setPipOpen(opened);
  }, [buildPipState, handleNextTrack, handlePrevTrack, handleTogglePlay, pipOpen]);

  // Sync Chrome Media Session for hardware keys and cross-tab playback controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !activeTrack) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: activeTrack.title,
      artist: activeTrack.artist,
      album: activeTrack.album,
      artwork: [
        { src: activeTrack.thumbnailUrl || activeTrack.artworkUrl, sizes: '150x150', type: 'image/jpeg' },
        { src: activeTrack.artworkUrl, sizes: '500x500', type: 'image/jpeg' },
      ],
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', () => {
      if (!isPlaying) void startTrackAudio(activeTrack);
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      if (isPlaying) {
        musicPlayer.pause();
        setIsPlaying(false);
      }
    });
    navigator.mediaSession.setActionHandler('previoustrack', handlePrevTrack);
    navigator.mediaSession.setActionHandler('nexttrack', handleNextTrack);
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        musicPlayer.seek(details.seekTime);
        setCurrentTimeSec(details.seekTime);
      }
    });
  }, [activeTrack, handleNextTrack, handlePrevTrack, isPlaying, startTrackAudio]);

  const handleCloseShortcuts = useCallback(() => {
    setShortcutsOpen(false);
    shortcutsTriggerRef.current?.focus();
  }, []);

  const handleCloseMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
    menuTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (shortcutsOpen || mobileMenuOpen) {
        if (e.key === 'Escape' && mobileMenuOpen) {
          e.preventDefault();
          handleCloseMobileMenu();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevTrack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextTrack();
      } else if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      } else if (e.key.toLowerCase() === 'c') {
        handleToggleCrackle();
      } else if (e.key.toLowerCase() === 't') {
        setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCloseMobileMenu,
    handleNextTrack,
    handlePrevTrack,
    handleToggleCrackle,
    handleToggleMute,
    handleTogglePlay,
    mobileMenuOpen,
    shortcutsOpen,
  ]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SplashScreen />
      {/* Frosted Borderless Header (single glass element per R-10) */}
      <header className="sticky top-0 z-40 bg-[var(--bg)]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:flex-nowrap sm:px-8">
          <div className="flex items-center gap-6">
            <a
              href="#turntable"
              aria-label="Waxline home"
              className="inline-flex min-h-[44px] items-center rounded-xl transition hover:opacity-85"
            >
              <WaxlineLogo />
            </a>

            <nav aria-label="Primary" className="hidden items-center gap-5 lg:flex">
              <a
                href="#turntable"
                className="whitespace-nowrap py-2 text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
              >
                Listening Room
              </a>
              <a
                href="#record-shelf"
                className="whitespace-nowrap py-2 text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
              >
                Record Crate
              </a>
            </nav>
          </div>

          {/* Tonal Pill Search Form with Recent Searches */}
          <form
            ref={searchFormRef}
            onSubmit={handleSearchSubmit}
            className="relative order-3 flex w-full items-center gap-2 rounded-full bg-[var(--surface)] px-3.5 py-1 sm:order-2 sm:w-auto sm:min-w-[240px] lg:min-w-[280px] xl:min-w-[320px]"
          >
            <SearchIcon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <label htmlFor="song-search" className="sr-only">
              Search full songs or artists
            </label>
            <input
              id="song-search"
              type="search"
              value={searchInput}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search full songs or artists..."
              className="min-h-[38px] min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={shelfState === 'loading'}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg)] px-3.5 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--surface-alt)] disabled:opacity-80"
            >
              {shelfState === 'loading' ? (
                <>
                  <MiniVinylSpinner className="h-3.5 w-3.5" />
                  <span>Finding</span>
                </>
              ) : (
                'Search'
              )}
            </button>

            {searchFocused &&
              (searchInput.trim().length >= 2
                ? searchSuggestions.length > 0
                : recentSearches.length > 0) && (
                <div
                  aria-label={searchInput.trim().length >= 2 ? 'Search suggestions' : 'Recent searches'}
                  className="absolute inset-x-0 top-full z-50 mt-2 rounded-2xl bg-[var(--bg)] p-2 shadow-xl ring-1 ring-[var(--hairline)]"
                >
                  {searchInput.trim().length >= 2 ? (
                    <>
                      <div className="px-2.5 pb-1.5 pt-0.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Quick matches
                        </span>
                      </div>
                      <ul className="space-y-0.5">
                        {searchSuggestions.map((track) => (
                          <li key={track.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchFocused(false);
                                setRecentSearches((prev) => [
                                  track.title,
                                  ...prev.filter((q) => q.toLowerCase() !== track.title.toLowerCase()),
                                ].slice(0, 6));
                                handleSelectTrack(track);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-[var(--surface)]"
                            >
                              <img
                                src={track.thumbnailUrl || track.artworkUrl}
                                alt=""
                                width={34}
                                height={34}
                                onError={(e) => {
                                  if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                                    e.currentTarget.src = '/assets/midnight-kissa.jpg';
                                  }
                                }}
                                className="h-8.5 w-8.5 shrink-0 rounded-lg object-cover"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-semibold text-[var(--text)]">
                                  {track.title}
                                </span>
                                <span className="block truncate text-[11px] text-[var(--text-muted)]">
                                  {track.artist}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between px-2.5 pb-1.5 pt-0.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Recent searches
                        </span>
                        <button
                          type="button"
                          onClick={() => setRecentSearches([])}
                          className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent)]"
                        >
                          Clear
                        </button>
                      </div>
                      <ul className="space-y-0.5">
                        {recentSearches.map((item) => (
                          <li key={item} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSearchInput(item);
                                scrollToShelf(true);
                                void runSearch(item);
                              }}
                              className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface)]"
                            >
                              <ClockIcon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                              <span className="truncate">{item}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRecentSearches((prev) => prev.filter((q) => q !== item))
                              }
                              aria-label={`Remove ${item} from recent searches`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                            >
                              <CloseIcon className="h-3 w-3" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
          </form>

          <div className="order-2 flex items-center gap-2 sm:order-3">
            {!isInstalled && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                aria-label="Install Waxline app"
                title="Install Waxline app"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
              >
                <InstallAppIcon className="h-4 w-4 text-[var(--accent)]" />
                <span className="hidden lg:inline">Install</span>
              </button>
            )}

            {pipSupported && (
              <button
                type="button"
                onClick={() => void handleTogglePip()}
                aria-pressed={pipOpen}
                aria-label={pipOpen ? 'Close floating lyrics pop-up' : 'Open floating lyrics pop-up'}
                className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition ${
                  pipOpen
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                <PipPopupIcon className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">{pipOpen ? 'Pop-up On' : 'Pop-up Lyrics'}</span>
              </button>
            )}

            <button
              ref={shortcutsTriggerRef}
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Open keyboard shortcuts"
              className="hidden h-11 items-center rounded-xl bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)] sm:inline-flex"
            >
              Keys
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to night mode' : 'Switch to daylight mode'}
              aria-pressed={theme === 'dark'}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
            >
              {theme === 'light' ? (
                <>
                  <MoonIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Night</span>
                </>
              ) : (
                <>
                  <SunIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Daylight</span>
                </>
              )}
            </button>

            <button
              ref={menuTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--text)] lg:hidden"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 bg-black/50 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseMobileMenu();
          }}
        >
          <div className="ml-auto flex h-full w-72 flex-col bg-[var(--bg)] p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-4">
              <WaxlineLogo size="sm" />
              <button
                type="button"
                onClick={handleCloseMobileMenu}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--text)]"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile primary" className="mt-2 flex flex-col gap-1.5">
              <a
                href="#turntable"
                onClick={handleCloseMobileMenu}
                className="min-h-[44px] rounded-xl bg-[var(--surface)]/60 px-4 py-3 text-base font-medium text-[var(--text)]"
              >
                Listening Room
              </a>
              <a
                href="#record-shelf"
                onClick={handleCloseMobileMenu}
                className="min-h-[44px] rounded-xl bg-[var(--surface)]/60 px-4 py-3 text-base font-medium text-[var(--text)]"
              >
                Record Crate
              </a>
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleInstallClick();
                  }}
                  className="mt-2 flex min-h-[44px] items-center gap-2.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-left text-sm font-semibold text-[var(--accent-ink)]"
                >
                  <InstallAppIcon className="h-4 w-4" />
                  <span>{installEnv.isIos ? 'Add to Home Screen' : 'Install Waxline App'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShortcutsOpen(true);
                }}
                className="mt-2 min-h-[44px] rounded-xl bg-[var(--surface)] px-4 py-2 text-left text-sm font-semibold text-[var(--text)]"
              >
                Keyboard shortcuts (?)
              </button>
            </nav>
          </div>
        </div>
      )}

      <main className="overflow-x-clip">
        {/* Main Asymmetric Editorial Split: Turntable Deck (Left) + Real-Time Synced Lyrics (Right) */}
        <section
          id="turntable"
          aria-label="Active vinyl turntable and live lyrics"
          className="mx-auto max-w-6xl scroll-mt-[88px] px-5 py-6 sm:px-8 sm:py-12"
        >
          {/* Compact Mobile View Switcher so Lyrics are 1 tap away on phones */}
          <div
            role="tablist"
            aria-label="Listening room view"
            className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--surface)] p-1.5 lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileStageTab === 'deck'}
              onClick={() => setMobileStageTab('deck')}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
                mobileStageTab === 'deck'
                  ? 'bg-[var(--bg)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Turntable
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileStageTab === 'lyrics'}
              onClick={() => setMobileStageTab('lyrics')}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
                mobileStageTab === 'lyrics'
                  ? 'bg-[var(--bg)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Live Lyrics
            </button>
          </div>

          <div className="grid min-w-0 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            <div className={`min-w-0 lg:col-span-5 lg:block ${mobileStageTab === 'deck' ? 'block' : 'hidden'}`}>
              <TurntableStage
                track={activeTrack}
                isPlaying={isPlaying}
                currentTimeSec={currentTimeSec}
                durationSec={durationSec}
                rpm={rpm}
                volume={volume}
                isMuted={isMuted}
                crackleEnabled={crackleEnabled}
                isSaved={activeTrack ? savedTracks.some((t) => t.id === activeTrack.id) : false}
                shuffle={shuffle}
                repeatMode={repeatMode}
                audioError={audioError}
                ytModeActive={ytModeActive}
                ytLoading={ytLoading}
                ytFallbackUrl={ytFallbackUrl}
                onTogglePlay={handleTogglePlay}
                onPrevTrack={handlePrevTrack}
                onNextTrack={handleNextTrack}
                onToggleShuffle={handleToggleShuffle}
                onCycleRepeat={handleCycleRepeat}
                onSeek={handleSeek}
                onToggleRpm={handleToggleRpm}
                onVolumeChange={handleVolumeChange}
                onToggleMute={handleToggleMute}
                onToggleCrackle={handleToggleCrackle}
                onToggleSaved={() => activeTrack && handleToggleSave(activeTrack)}
                onRetryAudio={() => activeTrack && void startTrackAudio(activeTrack)}
              />
            </div>

            <div className={`min-w-0 lg:col-span-7 lg:block ${mobileStageTab === 'lyrics' ? 'block' : 'hidden'}`}>
              <LyricsSheet
                track={activeTrack}
                lyrics={lyrics}
                lyricsState={lyricsState}
                lyricsError={lyricsError}
                currentTimeSec={currentTimeSec}
                syncOffsetSec={syncOffsetSec}
                ytModeActive={ytModeActive}
                pipSupported={pipSupported}
                pipOpen={pipOpen}
                onChangeOffset={setSyncOffsetSec}
                onSeek={handleSeek}
                onRetryLyrics={() => activeTrack && loadLyricsForTrack(activeTrack)}
                onUploadLrc={handleUploadLrc}
                onTogglePip={() => void handleTogglePip()}
              />
            </div>
          </div>

          {/* Separate full-length YouTube source bar OUTSIDE the turntable card (card ends cleanly at Gain) */}
          {ytModeActive && (
            <YouTubeStagePlayer
              candidates={ytCandidates}
              isPlaying={isPlaying}
              volume={volume}
              isMuted={isMuted}
              seekRequest={ytSeekRequest}
              onTimeUpdate={(sec, dur) => {
                setCurrentTimeSec(sec);
                if (dur > 0) setDurationSec(dur);
              }}
              onPlayingChange={setIsPlaying}
              onEnded={() => {
                setIsPlaying(false);
                trackEndedRef.current();
              }}
              onExhausted={() => {
                setYtFailed(true);
                if (activeTrack) void startNativeAudio(activeTrack);
              }}
            />
          )}
        </section>

        <MusicShelf
          tracks={tracks}
          matchedArtistName={matchedArtistName}
          activeTrackId={activeTrack?.id || null}
          isPlaying={isPlaying}
          savedTracks={savedTracks}
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          savedOnly={savedOnly}
          shelfState={shelfState}
          shelfError={shelfError}
          activeQueryLabel={activeQueryLabel}
          onSelectTrack={handleSelectTrack}
          onToggleSave={handleToggleSave}
          onToggleSavedOnly={() => {
            setSavedOnly((v) => !v);
            setActivePlaylistId(null);
          }}
          onSelectPlaylist={(playlistId) => {
            setActivePlaylistId(playlistId);
            setSavedOnly(false);
          }}
          onCreatePlaylist={handleCreatePlaylist}
          onRenamePlaylist={handleRenamePlaylist}
          onDeletePlaylist={handleDeletePlaylist}
          onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
          onMoveTrackInPlaylist={handleMoveTrackInPlaylist}
          onAddAllSavedToPlaylist={handleAddAllSavedToPlaylist}
          onExportBackup={handleExportBackup}
          onImportBackup={(file) => void handleImportBackup(file)}
          onQuickSearch={(term) => {
            setSearchInput(term);
            void runSearch(term);
          }}
          onRetryShelf={() => void runSearch(searchInput)}
          onResetFilters={() => {
            setSearchInput('');
            setSavedOnly(false);
            setActivePlaylistId(null);
            loadStarter();
          }}
          onUploadLocalFiles={handleUploadLocalFiles}
        />
      </main>

      <footer className="bg-[var(--surface)]/70 pb-24">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-3 px-5 py-8 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:px-8">
          <p>
            Waxline. Official online catalog, synced lyrics via LRCLIB, and floating Chrome lyrics pop-up.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span>Space: Play/Pause</span>
            <span>Left/Right: Track</span>
            <a href="#turntable" className="font-semibold text-[var(--text)] hover:text-[var(--accent)]">
              Back to turntable
            </a>
          </div>
        </div>
      </footer>

      <BottomPlayerBar
        track={activeTrack}
        isPlaying={isPlaying}
        currentTimeSec={currentTimeSec}
        durationSec={durationSec}
        volume={volume}
        isMuted={isMuted}
        isSaved={activeTrack ? savedTracks.some((t) => t.id === activeTrack.id) : false}
        shuffle={shuffle}
        repeatMode={repeatMode}
        queueOpen={queueOpen}
        pipSupported={pipSupported}
        pipOpen={pipOpen}
        onTogglePlay={handleTogglePlay}
        onPrevTrack={handlePrevTrack}
        onNextTrack={handleNextTrack}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={handleCycleRepeat}
        onToggleQueue={() => setQueueOpen((v) => !v)}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleSaved={() => activeTrack && handleToggleSave(activeTrack)}
        onTogglePip={() => void handleTogglePip()}
      />

      {libraryNotice && (
        <div
          role={libraryNotice.tone === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold shadow-lg transition ${
            libraryNotice.tone === 'error'
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'bg-[var(--deck-surface)] text-[var(--deck-ink)]'
          }`}
        >
          {libraryNotice.message}
        </div>
      )}

      <ShortcutsModal open={shortcutsOpen} onClose={handleCloseShortcuts} />
      <QueueDrawer
        open={queueOpen}
        queueTracks={queueTracks}
        activeTrackId={activeTrack?.id || null}
        queueLabel={
          savedOnly
            ? 'Saved Tracks'
            : activePlaylistId
              ? playlists.find((p) => p.id === activePlaylistId)?.name || 'Playlist'
              : activeQueryLabel
        }
        isPlaying={isPlaying}
        shuffle={shuffle}
        onToggleShuffle={handleToggleShuffle}
        onSelectTrack={(track) => {
          handleSelectTrack(track);
          setQueueOpen(false);
        }}
        onClose={() => setQueueOpen(false)}
      />
      <InstallAppModal
        open={installModalOpen}
        isIos={installEnv.isIos}
        isIosSafari={installEnv.isIosSafari}
        onClose={() => setInstallModalOpen(false)}
      />
    </div>
  );
}

export default App;
