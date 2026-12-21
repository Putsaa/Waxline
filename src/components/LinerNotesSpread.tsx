import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { VinylRecord } from '../data/records';

interface LinerNotesSpreadProps {
  record: VinylRecord;
}

type SpreadTab = 'story' | 'specs';

export function LinerNotesSpread({ record }: LinerNotesSpreadProps) {
  const [activeTab, setActiveTab] = useState<SpreadTab>('story');
  const prefersReduced = useReducedMotion();

  return (
    <section
      id="liner-notes"
      aria-labelledby="liner-notes-heading"
      className="border-y border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left 7 cols: Editorial typography + interactive tab content */}
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold tracking-widest uppercase text-[var(--accent)]">
              Liner Notes · {record.catalogNo}
            </p>
            <h2
              id="liner-notes-heading"
              className="mt-2 text-3xl leading-[1.12] font-semibold text-[var(--text)] sm:text-5xl"
            >
              <span className="italic font-medium">{record.linerHeadline}</span>
            </h2>

            {/* Accessible Tab Switcher */}
            <div
              role="tablist"
              aria-label="Sleeve details"
              className="mt-7 inline-flex border-b border-[var(--border)]"
            >
              <button
                type="button"
                role="tab"
                id="tab-story"
                aria-selected={activeTab === 'story'}
                aria-controls="panel-story"
                onClick={() => setActiveTab('story')}
                className={`relative min-h-[44px] px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === 'story'
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Sleeve Story
                {activeTab === 'story' && (
                  <motion.span
                    layoutId="liner-tab-underline"
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-[var(--accent)]"
                    transition={prefersReduced ? { duration: 0 } : { duration: 0.25 }}
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                id="tab-specs"
                aria-selected={activeTab === 'specs'}
                aria-controls="panel-specs"
                onClick={() => setActiveTab('specs')}
                className={`relative min-h-[44px] px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === 'specs'
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Session Specs
                {activeTab === 'specs' && (
                  <motion.span
                    layoutId="liner-tab-underline"
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-[var(--accent)]"
                    transition={prefersReduced ? { duration: 0 } : { duration: 0.25 }}
                  />
                )}
              </button>
            </div>

            <div className="mt-6 min-h-[190px]">
              <AnimatePresence mode="wait">
                {activeTab === 'story' ? (
                  <motion.div
                    key={`story-${record.id}`}
                    role="tabpanel"
                    id="panel-story"
                    aria-labelledby="tab-story"
                    initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="space-y-5"
                  >
                    <p className="text-base leading-relaxed text-[var(--text)] sm:text-lg">
                      {record.linerStory}
                    </p>
                    <div className="border-l-2 border-[var(--accent)] pl-4">
                      <p className="text-xs font-semibold tracking-wider uppercase text-[var(--text-muted)]">
                        Room Pairing
                      </p>
                      <p className="mt-1 text-sm text-[var(--text)]">
                        {record.listeningPairing}
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`specs-${record.id}`}
                    role="tabpanel"
                    id="panel-specs"
                    aria-labelledby="tab-specs"
                    initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                  >
                    <dl className="grid gap-4 sm:grid-cols-2">
                      <div className="border-t border-[var(--border)] pt-3">
                        <dt className="text-xs font-medium text-[var(--text-muted)]">Pressing</dt>
                        <dd className="mt-1 text-sm font-semibold text-[var(--text)]">
                          {record.pressingNote}
                        </dd>
                      </div>
                      <div className="border-t border-[var(--border)] pt-3">
                        <dt className="text-xs font-medium text-[var(--text-muted)]">Master Speed</dt>
                        <dd className="mt-1 text-sm font-semibold text-[var(--text)] tabular-nums">
                          {record.defaultRpm === 45 ? '45 RPM Cut' : '33 1/3 RPM LP'}
                        </dd>
                      </div>
                      <div className="border-t border-[var(--border)] pt-3 sm:col-span-2">
                        <dt className="text-xs font-medium text-[var(--text-muted)]">
                          Instrumentation
                        </dt>
                        <dd className="mt-2 flex flex-wrap gap-2">
                          {record.instrumentation.map((inst) => (
                            <span
                              key={inst}
                              className="border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text)]"
                            >
                              {inst}
                            </span>
                          ))}
                        </dd>
                      </div>
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right 5 cols: Large framed vinyl sleeve print */}
          <div className="lg:col-span-5">
            <AnimatePresence mode="wait">
              <motion.figure
                key={record.id}
                initial={prefersReduced ? false : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden rounded-xs border border-[var(--border)] bg-[var(--bg)] p-3"
              >
                <img
                  src={record.coverSrc}
                  alt={record.coverAlt}
                  width={640}
                  height={640}
                  loading="lazy"
                  className="block aspect-square w-full object-cover"
                />
                <figcaption className="flex items-center justify-between gap-3 pt-3 text-xs text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text)]">{record.title}</span>
                  <span className="tabular-nums">
                    {record.artist}, {record.year}
                  </span>
                </figcaption>
              </motion.figure>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
