import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CHAPTERS } from './sceneConfiguration';

interface Props {
  activeChapter: number;
  onSelectChapter: (index: number) => void;
}

/**
 * Bottom progress timeline matching the reference design:
 * - Single horizontal line starting at node 0 center and ending at node 4 center.
 * - Exactly ONE active white indicator (no duplicate glow circles), measured
 *   from actual DOM button centers via getBoundingClientRect + ResizeObserver.
 */
export const ChapterNavigation: React.FC<Props> = ({ activeChapter, onSelectChapter }) => {
  const active = CHAPTERS[activeChapter] || CHAPTERS[0];
  const containerRef = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [nodeXs, setNodeXs] = useState<number[]>([]);

  const measurePositions = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    if (cRect.width <= 0) return;
    const xs = CHAPTERS.map((_, i) => {
      const el = dotRefs.current[i];
      if (!el) return (i / Math.max(1, CHAPTERS.length - 1)) * cRect.width;
      const r = el.getBoundingClientRect();
      return r.left - cRect.left + r.width / 2;
    });
    setNodeXs(xs);
  }, []);

  useEffect(() => {
    measurePositions();
    const ro = new ResizeObserver(measurePositions);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', measurePositions);
    document.fonts?.ready?.then(measurePositions);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measurePositions);
    };
  }, [measurePositions]);

  const firstX = nodeXs[0] ?? 0;
  const lastX = nodeXs[CHAPTERS.length - 1] ?? 0;
  const activeX = nodeXs[activeChapter] ?? firstX;
  const hasMeasured = nodeXs.length === CHAPTERS.length && lastX > firstX;

  return (
    <nav
      aria-label="Chapter progress"
      data-protected-ui="timeline"
      className="fixed bottom-0 left-0 right-0 z-30 px-[4vw] pb-6 pt-3 pointer-events-auto"
    >
      <div className="w-full mx-auto">
        {/* Mobile simplified timeline */}
        <div className="flex sm:hidden items-center justify-between gap-4 mb-2.5">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FFFFFF]">
            {active.num} {active.navLabel}
          </span>
          <div className="flex items-center gap-1">
            {CHAPTERS.map((chap) => {
              const isCurrent = chap.index === activeChapter;
              return (
                <button
                  key={chap.num}
                  type="button"
                  aria-label={`Chapter ${chap.num}: ${chap.navLabel}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onSelectChapter(chap.index)}
                  className="p-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FFFFFF] rounded-full cursor-pointer"
                >
                  <span
                    className={`block rounded-full transition-all duration-300 ${
                      isCurrent
                        ? 'h-2 w-2 bg-[#FFFFFF]'
                        : 'h-1.5 w-1.5 bg-[#777777]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop continuous line from first node center to last node center */}
        <div ref={containerRef} className="hidden sm:block relative px-[2%]">
          {hasMeasured && (
            <>
              <div
                aria-hidden="true"
                className="absolute top-[4px] h-[1px] bg-white/[0.16] pointer-events-none"
                style={{ left: `${firstX}px`, width: `${lastX - firstX}px` }}
              />
              {/* Single authoritative active indicator in dashboard indigo */}
              <div
                aria-hidden="true"
                className="absolute top-[4px] -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full bg-[#737DFF] shadow-[0_0_10px_rgba(115,125,255,0.85)] transition-all duration-700 ease-out pointer-events-none z-10"
                style={{ left: `${activeX}px` }}
              />
            </>
          )}

          <div className="relative flex items-start justify-between">
            {CHAPTERS.map((chap, i) => {
              const isCurrent = chap.index === activeChapter;
              return (
                <button
                  key={chap.num}
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onSelectChapter(chap.index)}
                  className="group flex flex-col items-center cursor-pointer focus-visible:outline-none focus-visible:underline"
                >
                  <span
                    ref={(el) => {
                      dotRefs.current[i] = el;
                    }}
                    className={`block h-2 w-2 rounded-full transition-colors duration-300 ${
                      isCurrent
                        ? hasMeasured
                          ? 'bg-transparent'
                          : 'bg-[#FFFFFF]'
                        : 'bg-[#828282] scale-75 group-hover:bg-[#C0C0C0]'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`mt-3 font-sans text-[12px] tracking-[0.02em] transition-colors duration-300 whitespace-nowrap ${
                      isCurrent
                        ? 'text-[#F4F5F7] font-medium'
                        : 'text-[#818895] font-normal group-hover:text-[#C3C7D0]'
                    }`}
                  >
                    <span className="mr-1.5">{chap.num}</span>
                    <span>{chap.navLabel}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default ChapterNavigation;
