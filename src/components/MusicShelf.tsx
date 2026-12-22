import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { MusicTrack } from '../services/musicApi';
import { QUICK_DISCOVERY } from '../services/musicApi';
import type { UserPlaylist } from '../utils/userStorage';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  DownloadIcon,
  EditIcon,
  HeartIcon,
  ListMusicIcon,
  PlaylistPlusIcon,
  SearchIcon,
  TrashIcon,
  UploadDiscIcon,
} from './Icons';

interface MusicShelfProps {
  tracks: MusicTrack[];
  matchedArtistName: string | null;
  activeTrackId: string | null;
  isPlaying: boolean;
  savedTracks: MusicTrack[];
  playlists: UserPlaylist[];
  activePlaylistId: string | null;
  savedOnly: boolean;
  shelfState: 'loading' | 'ready' | 'error';
  shelfError: string | null;
  activeQueryLabel: string;
  onSelectTrack: (track: MusicTrack) => void;
  onToggleSave: (track: MusicTrack) => void;
  onToggleSavedOnly: () => void;
  onSelectPlaylist: (playlistId: string | null) => void;
  onCreatePlaylist: (name: string, initialTrack?: MusicTrack) => void;
  onRenamePlaylist: (playlistId: string, newName: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, track: MusicTrack) => void;
  onMoveTrackInPlaylist: (playlistId: string, trackId: string, direction: 'up' | 'down') => void;
  onAddAllSavedToPlaylist: (playlistId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onQuickSearch: (term: string) => void;
  onRetryShelf: () => void;
  onResetFilters: () => void;
  onUploadLocalFiles: (files: FileList) => void;
}

function formatMinSec(sec: number): string {
  if (!sec || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MusicShelf({
  tracks,
  matchedArtistName,
  activeTrackId,
  isPlaying,
  savedTracks,
  playlists,
  activePlaylistId,
  savedOnly,
  shelfState,
  shelfError,
  activeQueryLabel,
  onSelectTrack,
  onToggleSave,
  onToggleSavedOnly,
  onSelectPlaylist,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onToggleTrackInPlaylist,
  onMoveTrackInPlaylist,
  onAddAllSavedToPlaylist,
  onExportBackup,
  onImportBackup,
  onQuickSearch,
  onRetryShelf,
  onResetFilters,
  onUploadLocalFiles,
}: MusicShelfProps) {
  const prefersReduced = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamingPlaylist, setRenamingPlaylist] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);
  const [quickPlaylistName, setQuickPlaylistName] = useState('');
  const [libraryFilter, setLibraryFilter] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const activePlaylist = activePlaylistId
    ? playlists.find((p) => p.id === activePlaylistId) || null
    : null;
  const isLibraryView = savedOnly || Boolean(activePlaylist);

  const rawVisible = savedOnly
    ? savedTracks
    : activePlaylist
      ? activePlaylist.tracks
      : tracks;

  const filterNorm = libraryFilter.trim().toLowerCase();
  const visible =
    isLibraryView && filterNorm
      ? rawVisible.filter(
          (t) =>
            t.title.toLowerCase().includes(filterNorm) ||
            t.artist.toLowerCase().includes(filterNorm) ||
            t.album.toLowerCase().includes(filterNorm)
        )
      : rawVisible;

  const savedIdSet = new Set(savedTracks.map((t) => t.id));

  const displayEyebrow = savedOnly
    ? 'Saved Library'
    : activePlaylist
      ? 'Playlist'
      : matchedArtistName
        ? 'Official Discography'
        : 'Record Crate';

  const displayHeading = savedOnly
    ? 'Saved Tracks'
    : activePlaylist
      ? activePlaylist.name
      : activeQueryLabel;

  const displaySubtitle = savedOnly
    ? `${savedTracks.length} saved track${savedTracks.length === 1 ? '' : 's'} stored locally on this device.`
    : activePlaylist
      ? `${activePlaylist.tracks.length} track${activePlaylist.tracks.length === 1 ? '' : 's'} in this playlist.`
      : matchedArtistName
        ? `Official releases and top tracks by ${matchedArtistName} with synced lyrics.`
        : 'Stream official tracks online with real-time synced lyrics.';

  useEffect(() => {
    if (!confirmDeleteId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDeleteId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDeleteId]);

  const confirmDeletePlaylist = confirmDeleteId
    ? playlists.find((p) => p.id === confirmDeleteId) || null
    : null;

  useBodyScrollLock(Boolean(confirmDeletePlaylist));

  useEffect(() => {
    if (!menuTrackId) return;
    const onOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuTrackId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuTrackId(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuTrackId]);

  useEffect(() => {
    setRenamingPlaylist(false);
    setConfirmDeleteId(null);
    setLibraryFilter('');
  }, [activePlaylistId, savedOnly]);

  const handleBackupChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImportBackup(file);
    e.target.value = '';
  };

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    if (!activePlaylist) return;
    const clean = renameValue.trim();
    if (!clean) return;
    onRenamePlaylist(activePlaylist.id, clean);
    setRenamingPlaylist(false);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadLocalFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadLocalFiles(e.dataTransfer.files);
    }
  };

  const submitNewPlaylist = (e: FormEvent) => {
    e.preventDefault();
    const clean = newPlaylistName.trim();
    if (!clean) return;
    onCreatePlaylist(clean);
    setNewPlaylistName('');
    setCreatingPlaylist(false);
  };

  const submitQuickPlaylist = (e: FormEvent, track: MusicTrack) => {
    e.preventDefault();
    const clean = quickPlaylistName.trim();
    if (!clean) return;
    onCreatePlaylist(clean, track);
    setQuickPlaylistName('');
  };

  const missingSavedCount = activePlaylist
    ? savedTracks.filter((st) => !activePlaylist.tracks.some((pt) => pt.id === st.id)).length
    : 0;

  const headerArtTracks = isLibraryView ? rawVisible.slice(0, 4) : [];

  return (
    <section
      id="record-shelf"
      aria-labelledby="shelf-heading"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`mx-auto max-w-6xl scroll-mt-[88px] overflow-x-clip px-5 py-10 sm:px-8 sm:py-14 transition ${
        dragging ? 'rounded-3xl bg-[var(--surface)]/80 ring-2 ring-[var(--accent)]' : ''
      }`}
    >
      {/* Editorial Record Crate Header */}
      <div className="mb-6 flex flex-col justify-between gap-6 rounded-3xl bg-[var(--surface)] p-5 sm:p-7 md:flex-row md:items-center">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {headerArtTracks.length >= 4 ? (
            <div
              aria-hidden="true"
              className="grid h-28 w-28 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-2xl bg-[var(--surface-alt)] shadow-sm sm:h-32 sm:w-32"
            >
              {headerArtTracks.map((artTrack) => (
                <img
                  key={artTrack.id}
                  src={artTrack.thumbnailUrl || artTrack.artworkUrl}
                  alt=""
                  width={64}
                  height={64}
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                      e.currentTarget.src = '/assets/midnight-kissa.jpg';
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              ))}
            </div>
          ) : headerArtTracks.length >= 1 ? (
            <img
              src={headerArtTracks[0].artworkUrl || headerArtTracks[0].thumbnailUrl}
              alt={`${displayHeading} cover art`}
              width={128}
              height={128}
              onError={(e) => {
                if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                  e.currentTarget.src = '/assets/midnight-kissa.jpg';
                }
              }}
              className="h-28 w-28 shrink-0 rounded-2xl bg-[var(--surface-alt)] object-cover shadow-sm sm:h-32 sm:w-32"
            />
          ) : (
            <img
              src="/assets/vinyl-crate.jpg"
              alt="Wooden record crate filled with vinyl sleeves and studio headphones"
              width={220}
              height={165}
              className="h-28 w-36 shrink-0 rounded-2xl object-cover shadow-sm"
            />
          )}
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[var(--accent)]">
              {displayEyebrow}
            </p>
            {activePlaylist && renamingPlaylist ? (
              <form onSubmit={submitRename} className="mt-1.5 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  maxLength={40}
                  autoFocus
                  aria-label="New playlist name"
                  className="min-h-[40px] w-48 rounded-xl bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-ink)]"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingPlaylist(false)}
                  className="min-h-[40px] rounded-xl bg-[var(--bg)] px-3 text-xs font-semibold text-[var(--text-muted)]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <h2 id="shelf-heading" className="mt-1 text-3xl font-semibold text-[var(--text)] sm:text-4xl">
                {displayHeading}
              </h2>
            )}
            <p className="mt-1 text-xs text-[var(--text-muted)]">{displaySubtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activePlaylist && !renamingPlaylist && (
            <>
              {missingSavedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onAddAllSavedToPlaylist(activePlaylist.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] transition hover:opacity-90"
                >
                  <PlaylistPlusIcon className="h-3.5 w-3.5" />
                  <span>Add saved ({missingSavedCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setRenameValue(activePlaylist.name);
                  setRenamingPlaylist(true);
                  setConfirmDeleteId(null);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
              >
                <EditIcon className="h-3.5 w-3.5" />
                <span>Rename</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteId(activePlaylist.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--accent)]"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onExportBackup}
            disabled={savedTracks.length === 0 && playlists.length === 0}
            title="Export saved tracks and playlists as JSON backup"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)] disabled:opacity-45"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleBackupChange}
            className="sr-only"
            aria-label="Import Waxline JSON backup"
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            title="Import saved tracks and playlists from JSON backup"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
          >
            <UploadDiscIcon className="h-3.5 w-3.5" />
            <span>Restore</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.lrc"
            multiple
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Import your own audio or LRC file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
          >
            <UploadDiscIcon className="h-3.5 w-3.5" />
            <span>Import audio</span>
          </button>
        </div>
      </div>

      {/* Discovery Pills */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {QUICK_DISCOVERY.map((term) => (
          <button
            key={term}
            type="button"
            onClick={() => onQuickSearch(term)}
            className="min-h-[38px] rounded-full bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--accent)]"
          >
            {term}
          </button>
        ))}
      </div>

      {/* Personal Library & Playlists Bar (persisted per device in localStorage) */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleSavedOnly}
          aria-pressed={savedOnly}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
            savedOnly
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
          }`}
        >
          <HeartIcon filled={savedOnly} className="h-3.5 w-3.5" />
          <span>Saved ({savedTracks.length})</span>
        </button>

        {playlists.map((pl) => {
          const selected = activePlaylistId === pl.id && !savedOnly;
          return (
            <button
              key={pl.id}
              type="button"
              onClick={() => onSelectPlaylist(selected ? null : pl.id)}
              aria-pressed={selected}
              className={`inline-flex min-h-[38px] max-w-[200px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
                selected
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
              }`}
            >
              <ListMusicIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{pl.name}</span>
              <span className="shrink-0 opacity-75 tabular-nums">({pl.tracks.length})</span>
            </button>
          );
        })}

        {creatingPlaylist ? (
          <form onSubmit={submitNewPlaylist} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Playlist name..."
              autoFocus
              maxLength={40}
              className="min-h-[38px] w-40 rounded-full bg-[var(--surface)] px-3.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              className="min-h-[38px] rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-ink)]"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingPlaylist(false);
                setNewPlaylistName('');
              }}
              aria-label="Cancel new playlist"
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreatingPlaylist(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--surface)]/65 px-3.5 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]"
          >
            <PlaylistPlusIcon className="h-3.5 w-3.5" />
            <span>New playlist</span>
          </button>
        )}
      </div>

      {/* Inline Filter inside Saved / Playlist when list has tracks */}
      {isLibraryView && rawVisible.length > 1 && (
        <div className="mb-5 flex max-w-md items-center gap-2 rounded-full bg-[var(--surface)] px-3.5 py-1">
          <SearchIcon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <label htmlFor="library-filter" className="sr-only">
            Filter tracks in this list
          </label>
          <input
            id="library-filter"
            type="search"
            value={libraryFilter}
            onChange={(e) => setLibraryFilter(e.target.value)}
            placeholder="Filter tracks in this list..."
            className="min-h-[36px] min-w-0 flex-1 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {libraryFilter && (
            <button
              type="button"
              onClick={() => setLibraryFilter('')}
              aria-label="Clear filter"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Loading State (only for online crate/search, never blocks Saved/Playlist views) */}
      {!isLibraryView && shelfState === 'loading' && (
        <div role="status" className="rounded-2xl bg-[var(--surface)]/70 p-8">
          <p className="text-base font-semibold text-[var(--text)]">
            Pulling records from the crate...
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Fetching official songs and high-res covers.
          </p>
        </div>
      )}

      {/* Error State */}
      {!isLibraryView && shelfState === 'error' && (
        <div role="alert" className="rounded-2xl bg-[var(--surface)] p-8">
          <p className="text-base font-semibold text-[var(--text)]">
            Could not load tracks right now.
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {shelfError || 'Check your connection and retry.'}
          </p>
          <button
            type="button"
            onClick={onRetryShelf}
            className="mt-4 min-h-[44px] rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-ink)]"
          >
            Retry search
          </button>
        </div>
      )}

      {/* Empty State */}
      {(isLibraryView || shelfState === 'ready') && visible.length === 0 && (
        <div className="rounded-2xl bg-[var(--surface)]/70 p-8">
          <p className="text-base font-semibold text-[var(--text)]">
            {savedOnly
              ? 'No saved tracks yet.'
              : activePlaylist
                ? `"${activePlaylist.name}" is empty.`
                : 'No songs matched that search.'}
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {savedOnly
              ? 'Tap the heart button on any song to save it permanently on this device.'
              : activePlaylist
                ? 'Tap the playlist icon on any song to add it here.'
                : 'Try searching by official artist name or song title.'}
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 min-h-[44px] rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-ink)]"
          >
            Show featured crate
          </button>
        </div>
      )}

      {/* Unboxed, Borderless Tonal Track Cards */}
      {(isLibraryView || shelfState === 'ready') && visible.length > 0 && (
        <ul className="grid min-w-0 gap-3 md:grid-cols-2">
          {visible.map((item, idx) => {
            const active = item.id === activeTrackId;
            const saved = savedIdSet.has(item.id);
            const menuOpen = menuTrackId === item.id;
            const inActivePlaylist = activePlaylist
              ? activePlaylist.tracks.some((t) => t.id === item.id)
              : false;

            return (
              <motion.li
                key={item.id}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.18) }}
                className={`group relative flex min-w-0 items-center justify-between gap-2 rounded-2xl p-3 transition ${
                  menuOpen ? 'z-30' : 'z-0'
                } ${
                  active
                    ? 'bg-[var(--surface)] ring-2 ring-[var(--accent)]/60'
                    : 'bg-[var(--surface)]/55 hover:bg-[var(--surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(item)}
                  aria-current={active ? 'true' : undefined}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16">
                    <span
                      aria-hidden="true"
                      className="absolute top-1 -right-1.5 h-12 w-12 rounded-full bg-[#1a1613] transition-transform duration-300 group-hover:translate-x-1.5 sm:h-14 sm:w-14"
                    />
                    <img
                      key={item.thumbnailUrl || item.artworkUrl}
                      src={item.thumbnailUrl || item.artworkUrl}
                      alt={`Cover art for ${item.title}`}
                      width={64}
                      height={64}
                      loading={idx < 8 ? 'eager' : 'lazy'}
                      onError={(e) => {
                        if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                          e.currentTarget.src = '/assets/midnight-kissa.jpg';
                        }
                      }}
                      className="relative z-10 h-14 w-14 rounded-xl bg-[var(--surface-alt)] object-cover shadow-xs sm:h-16 sm:w-16"
                    />
                  </span>

                  <span className="min-w-0 flex-1 pl-1">
                    <span className="flex items-center gap-2">
                      <span
                        className={`truncate text-base font-semibold ${
                          active ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                        }`}
                      >
                        {item.title}
                      </span>
                      {active && (
                        <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--accent-ink)]">
                          {isPlaying ? 'Playing' : 'Cued'}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                      {item.artist} · {item.album}
                    </span>
                  </span>
                </button>

                  <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  <span className="hidden shrink-0 pr-1 text-xs font-medium text-[var(--text-muted)] tabular-nums sm:inline">
                    {item.isFullTrack ? formatMinSec(item.fullDurationSec) : '30s'}
                  </span>

                  {/* Reorder up/down inside playlist (when not filtered) */}
                  {activePlaylist && !filterNorm && activePlaylist.tracks.length > 1 && (
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => onMoveTrackInPlaylist(activePlaylist.id, item.id, 'up')}
                        disabled={idx === 0}
                        aria-label={`Move ${item.title} up`}
                        title="Move up"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg)]/70 hover:text-[var(--text)] disabled:opacity-30"
                      >
                        <ChevronUpIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveTrackInPlaylist(activePlaylist.id, item.id, 'down')}
                        disabled={idx === visible.length - 1}
                        aria-label={`Move ${item.title} down`}
                        title="Move down"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg)]/70 hover:text-[var(--text)] disabled:opacity-30"
                      >
                        <ChevronDownIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {/* Add / Remove from Playlist Popover Trigger */}
                  <div
                    className="relative"
                    ref={menuOpen ? menuContainerRef : undefined}
                  >
                    {activePlaylist && inActivePlaylist ? (
                      <button
                        type="button"
                        onClick={() => onToggleTrackInPlaylist(activePlaylist.id, item)}
                        aria-label={`Remove ${item.title} from ${activePlaylist.name}`}
                        title={`Remove from ${activePlaylist.name}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--bg)]/70 hover:text-[var(--accent)]"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setMenuTrackId(menuOpen ? null : item.id)}
                        aria-expanded={menuOpen}
                        aria-label={`Add ${item.title} to playlist`}
                        title="Add to playlist"
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                          menuOpen
                            ? 'bg-[var(--bg)] text-[var(--accent)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg)]/70 hover:text-[var(--text)]'
                        }`}
                      >
                        <PlaylistPlusIcon className="h-4 w-4" />
                      </button>
                    )}

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label={`Playlists for ${item.title}`}
                        className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-2xl bg-[var(--bg)] p-2 shadow-xl ring-1 ring-[var(--hairline)]"
                      >
                        <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Save to playlist
                        </p>

                        {playlists.length > 0 && (
                          <div className="mb-1.5 max-h-40 space-y-1 overflow-y-auto">
                            {playlists.map((pl) => {
                              const included = pl.tracks.some((t) => t.id === item.id);
                              return (
                                <button
                                  key={pl.id}
                                  type="button"
                                  role="menuitemcheckbox"
                                  aria-checked={included}
                                  onClick={() => onToggleTrackInPlaylist(pl.id, item)}
                                  className={`flex min-h-[36px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                                    included
                                      ? 'bg-[var(--accent)]/12 text-[var(--accent)]'
                                      : 'text-[var(--text)] hover:bg-[var(--surface)]'
                                  }`}
                                >
                                  <span className="truncate">{pl.name}</span>
                                  {included && <CheckIcon className="h-3.5 w-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => submitQuickPlaylist(e, item)}
                          className="flex items-center gap-1 pt-1"
                        >
                          <input
                            type="text"
                            value={quickPlaylistName}
                            onChange={(e) => setQuickPlaylistName(e.target.value)}
                            placeholder="New playlist..."
                            maxLength={40}
                            className="min-h-[34px] min-w-0 flex-1 rounded-lg bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                          />
                          <button
                            type="submit"
                            className="min-h-[34px] shrink-0 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-ink)]"
                          >
                            Add
                          </button>
                        </form>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleSave(item)}
                    aria-pressed={saved}
                    aria-label={saved ? `Unsave ${item.title}` : `Save ${item.title}`}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                      saved
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg)]/70 hover:text-[var(--text)]'
                    }`}
                  >
                    <HeartIcon filled={saved} className="h-4 w-4" />
                  </button>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}

      {/* Centered Confirmation Dialog for Playlist Deletion */}
      {confirmDeletePlaylist && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-playlist-title"
          aria-describedby="delete-playlist-desc"
          className="wax-backdrop-in fixed inset-0 z-50 flex touch-none items-end justify-center overscroll-contain bg-black/55 p-4 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteId(null);
          }}
        >
          <div className="wax-sheet-up max-h-[88dvh] w-full max-w-sm touch-pan-y overflow-y-auto overscroll-contain rounded-3xl bg-[var(--bg)] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)]">
                <TrashIcon className="h-5 w-5" />
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                aria-label="Cancel delete"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--text)]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <h3
              id="delete-playlist-title"
              className="mt-4 font-display text-2xl font-semibold text-[var(--text)]"
            >
              Delete &ldquo;{confirmDeletePlaylist.name}&rdquo;?
            </h3>
            <p id="delete-playlist-desc" className="mt-1.5 text-sm text-[var(--text-muted)]">
              This removes the playlist ({confirmDeletePlaylist.tracks.length} track
              {confirmDeletePlaylist.tracks.length === 1 ? '' : 's'}) from this device. Your Saved
              library will not be affected.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[44px] rounded-xl bg-[var(--surface)] text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePlaylist(confirmDeletePlaylist.id);
                  setConfirmDeleteId(null);
                }}
                className="min-h-[44px] rounded-xl bg-[var(--accent)] text-sm font-semibold text-[var(--accent-ink)] transition hover:opacity-90"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
