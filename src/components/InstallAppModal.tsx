import { useEffect, useState } from 'react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { AddHomeIcon, CheckIcon, CloseIcon, IosShareIcon } from './Icons';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function detectInstallEnvironment() {
  if (typeof window === 'undefined') {
    return { isStandalone: false, isIos: false, isIosSafari: false };
  }
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|Line|MicroMessenger/i.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

  return {
    isStandalone,
    isIos,
    isIosSafari: isIos && !isOtherIosBrowser,
  };
}

interface InstallAppModalProps {
  open: boolean;
  isIos: boolean;
  isIosSafari: boolean;
  onClose: () => void;
}

export function InstallAppModal({
  open,
  isIos,
  isIosSafari,
  onClose,
}: InstallAppModalProps) {
  const [copied, setCopied] = useState(false);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      className="wax-backdrop-in fixed inset-0 z-50 flex touch-none items-end justify-center overscroll-contain bg-black/55 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wax-sheet-up max-h-[88dvh] w-full max-w-md touch-pan-y overflow-y-auto overscroll-contain rounded-3xl bg-[var(--bg)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/icons/apple-touch-icon.png"
              alt="Waxline app icon"
              width={52}
              height={52}
              className="h-13 w-13 shrink-0 rounded-2xl object-cover shadow-xs"
            />
            <div>
              <h2 id="install-modal-title" className="font-display text-2xl font-semibold text-[var(--text)]">
                Add Waxline to Home Screen
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Open full-screen like an app with saved playlists.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--text)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {isIos ? (
          <div className="mt-5 space-y-3">
            {!isIosSafari && (
              <div className="rounded-2xl bg-[var(--surface)] p-3.5 text-xs text-[var(--text)]">
                <p className="font-semibold text-[var(--accent)]">Open in Safari first</p>
                <p className="mt-1 text-[var(--text-muted)]">
                  On iPhone and iPad, Home Screen shortcuts must be added from Safari.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3 text-xs font-semibold text-[var(--text)]"
                >
                  {copied ? <CheckIcon className="h-3.5 w-3.5 text-[var(--accent)]" /> : null}
                  <span>{copied ? 'Link copied' : 'Copy app link'}</span>
                </button>
              </div>
            )}

            <ol className="space-y-2.5">
              <li className="flex items-center gap-3.5 rounded-2xl bg-[var(--surface)]/75 p-3.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg)] text-[var(--accent)]">
                  <IosShareIcon className="h-5 w-5" />
                </span>
                <span className="text-sm text-[var(--text)]">
                  Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                </span>
              </li>

              <li className="flex items-center gap-3.5 rounded-2xl bg-[var(--surface)]/75 p-3.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg)] text-[var(--accent)]">
                  <AddHomeIcon className="h-5 w-5" />
                </span>
                <span className="text-sm text-[var(--text)]">
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </span>
              </li>

              <li className="flex items-center gap-3.5 rounded-2xl bg-[var(--surface)]/75 p-3.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg)] text-xs font-bold text-[var(--accent)]">
                  3
                </span>
                <span className="text-sm text-[var(--text)]">
                  Tap <strong>Add</strong> in the top-right corner to install Waxline.
                </span>
              </li>
            </ol>

            <p className="pt-1 text-xs text-[var(--text-muted)]">
              Apple does not allow one-tap automatic install buttons on iOS Safari, so these 3 taps create the full-screen app shortcut.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            <p className="text-sm text-[var(--text-muted)]">
              Open the browser menu (three dots) and choose <strong>Install app</strong> or{' '}
              <strong>Add to Home screen</strong> to install Waxline.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[44px] w-full rounded-xl bg-[var(--accent)] text-sm font-semibold text-[var(--accent-ink)]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
