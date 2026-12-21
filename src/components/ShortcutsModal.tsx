import { useEffect, useRef } from 'react';
import { CloseIcon } from './Icons';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', action: 'Drop or pause the turntable needle' },
  { key: 'Arrow Left / Right', action: 'Previous or next track on current LP' },
  { key: 'M', action: 'Mute or restore master volume' },
  { key: 'C', action: 'Toggle analog vinyl crackle texture' },
  { key: 'T', action: 'Switch between Night Lounge and Daylight mode' },
  { key: 'Escape', action: 'Close open dialogs or mobile menu' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg)] p-6 text-[var(--text)] shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4">
          <h2 id="shortcuts-title" className="text-2xl font-semibold">
            Listening Room Keys
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <dl className="space-y-2">
          {SHORTCUTS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 rounded-xl bg-[var(--surface)] px-3.5 py-2.5"
            >
              <dt className="text-sm text-[var(--text-muted)]">{item.action}</dt>
              <dd className="shrink-0 rounded-lg bg-[var(--bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]">
                {item.key}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
