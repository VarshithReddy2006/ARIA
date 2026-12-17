import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CHAPTERS, TIMELINE } from './sceneConfiguration';
import { sampleElementTypography } from './ParticleTypography';
import CinematicUniverseCanvas, {
  type TransitionPayload,
} from './CinematicUniverseCanvas';
import ChapterNavigation from './ChapterNavigation';
import RepositoryInput from './RepositoryInput';

export const CinematicLanding: React.FC = () => {
  const [activeChapter, setActiveChapter] = useState(0);
  const [displayChapter, setDisplayChapter] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [htmlPhase, setHtmlPhase] = useState<'visible' | 'particles' | 'settling'>('visible');
  const [reducedMotion, setReducedMotion] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const measureRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const transitionRef = useRef<TransitionPayload | null>(null);
  const lockRef = useRef(false);
  const wheelCooldownRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const [measureChapter, setMeasureChapter] = useState(0);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const transitionTo = useCallback(
    async (targetIndex: number, forceImmediate = false) => {
      const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, targetIndex));
      if (clamped === activeChapter && !forceImmediate) return;
      if (lockRef.current && !forceImmediate) return;

      clearTimers();
      const direction: 1 | -1 = clamped >= activeChapter ? 1 : -1;

      if (reducedMotion || forceImmediate) {
        transitionRef.current = null;
        setActiveChapter(clamped);
        setDisplayChapter(clamped);
        setIsTransitioning(false);
        setHtmlPhase('visible');
        lockRef.current = false;
        return;
      }

      lockRef.current = true;
      setIsTransitioning(true);
      setMeasureChapter(clamped);

      // Ensure fonts are loaded before measuring glyph bitmaps
      try {
        await document.fonts.ready;
      } catch {
        // ignore if unsupported
      }

      // Wait one animation frame so hidden measureRef renders incoming heading layout
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const isMobile = window.innerWidth < 768;
      const maxP = isMobile ? 3200 : 8500;
      const fromParticles = sampleElementTypography(headingRef.current, maxP);
      const toParticles = sampleElementTypography(measureRef.current, maxP);

      transitionRef.current = {
        fromChapter: activeChapter,
        toChapter: clamped,
        direction,
        fromParticles,
        toParticles,
        startedAt: performance.now(),
      };

      setActiveChapter(clamped);
      // 0–120ms: selected nodes brighten; 120ms: progressive letter fragmentation
      const t1 = window.setTimeout(() => {
        setHtmlPhase('particles');
      }, TIMELINE.BRIGHTEN_END_MS);

      // 750ms: swap underlying semantic HTML to incoming chapter while hidden
      const t2 = window.setTimeout(() => {
        setDisplayChapter(clamped);
      }, TIMELINE.SCATTER_END_MS);

      // 1470ms: incoming typography has reconstructed, fade crisp HTML back in
      const t3 = window.setTimeout(() => {
        setHtmlPhase('settling');
      }, TIMELINE.RECONSTRUCT_END_MS - 80);

      // 1750ms: settle complete
      const t4 = window.setTimeout(() => {
        transitionRef.current = null;
        setHtmlPhase('visible');
        setIsTransitioning(false);
        lockRef.current = false;
      }, TIMELINE.TOTAL_MS);

      timersRef.current.push(t1, t2, t3, t4);
    },
    [activeChapter, clearTimers, reducedMotion]
  );

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('aria-chapter-changed', { detail: { chapter: activeChapter } })
    );
  }, [activeChapter]);

  // Listen for navbar direct navigation ("Analyze Repository →", "Overview", "Capabilities")
  useEffect(() => {
    const onGoto = (e: Event) => {
      const detail = (e as CustomEvent<{ chapter: number; immediate?: boolean }>).detail;
      if (detail && typeof detail.chapter === 'number') {
        transitionTo(detail.chapter, Boolean(detail.immediate));
      }
    };
    window.addEventListener('aria-goto-chapter', onGoto);
    if (window.location.hash === '#analyze') {
      transitionTo(4, true);
    }
    return () => window.removeEventListener('aria-goto-chapter', onGoto);
  }, [transitionTo]);

  // Wheel & trackpad navigation (1 deliberate gesture = 1 chapter)
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, button, [role="status"], a')) return;

      const el = stageRef.current;
      if (el && el.scrollHeight > el.clientHeight + 12) {
        // Allow natural scroll when viewport height is insufficient
        return;
      }

      if (Math.abs(e.deltaY) < 24) return;
      const now = Date.now();
      if (now - wheelCooldownRef.current < 950 || lockRef.current) return;

      wheelCooldownRef.current = now;
      if (e.deltaY > 0 && activeChapter < CHAPTERS.length - 1) {
        transitionTo(activeChapter + 1);
      } else if (e.deltaY < 0 && activeChapter > 0) {
        transitionTo(activeChapter - 1);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
  }, [activeChapter, transitionTo]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (activeChapter < CHAPTERS.length - 1) transitionTo(activeChapter + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (activeChapter > 0) transitionTo(activeChapter - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChapter, transitionTo]);

  // Touch swipe navigation on mobile
  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartYRef.current === null) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, button, [role="status"]')) return;

      const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
      const dy = touchStartYRef.current - endY;
      touchStartYRef.current = null;
      if (Math.abs(dy) < 48 || lockRef.current) return;

      if (dy > 0 && activeChapter < CHAPTERS.length - 1) {
        transitionTo(activeChapter + 1);
      } else if (dy < 0 && activeChapter > 0) {
        transitionTo(activeChapter - 1);
      }
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [activeChapter, transitionTo]);

  const chap = CHAPTERS[displayChapter] || CHAPTERS[0];
  const measureChap = CHAPTERS[measureChapter] || CHAPTERS[0];

  const headingClass =
    'font-sans font-semibold tracking-[-0.045em] leading-[1.03] text-[#F4F5F7] ' +
    'text-[clamp(40px,9vw,58px)] md:text-[clamp(54px,6vw,80px)] lg:text-[clamp(62px,4.9vw,96px)] ' +
    'max-w-[1380px] mx-auto select-text drop-shadow-[0_0_32px_rgba(115,125,255,0.16)]';

  const headingOpacity =
    htmlPhase === 'particles' ? 'opacity-0' : 'opacity-100';

  const secondaryOpacity =
    htmlPhase === 'particles'
      ? 'opacity-0 translate-y-3 blur-[1px]'
      : 'opacity-100 translate-y-0 blur-0';

  return (
    <div
      ref={stageRef}
      onMouseMove={(e) => {
        if (!stageRef.current || reducedMotion) return;
        stageRef.current.style.setProperty('--mx', `${e.clientX}px`);
        stageRef.current.style.setProperty('--my', `${e.clientY}px`);
      }}
      className="relative w-full h-[100dvh] min-h-[100vh] overflow-y-auto overflow-x-hidden flex flex-col items-center px-5 sm:px-8 pt-24 pb-32 select-text"
    >
      {/* Persistent WebGL2 Drifting Pixel Field + GPU Typography Disintegration */}
      <CinematicUniverseCanvas
        activeChapter={activeChapter}
        transitionRef={transitionRef}
        reducedMotion={reducedMotion}
      />

      {/* Breathing dashboard-aligned atmospheric indigo horizon glow */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 -z-[5] pointer-events-none ${reducedMotion ? '' : 'animate-pulse'}`}
        style={{
          animationDuration: '7s',
          background:
            'radial-gradient(ellipse 72% 52% at 50% 50%, rgba(115, 125, 255, 0.16) 0%, rgba(13, 16, 22, 0.42) 48%, rgba(3, 4, 7, 0) 84%)',
        }}
      />

      {/* Interactive pointer-following indigo spotlight */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="fixed inset-0 -z-[4] pointer-events-none transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(460px circle at var(--mx, 50%) var(--my, 50%), rgba(115, 125, 255, 0.11), transparent 70%)',
          }}
        />
      )}

      {/* Centered Foreground Typography (46-48% visual center on Ch 01-04) */}
      <div
        className={`relative z-10 w-full max-w-[1400px] mx-auto my-auto text-center ${
          displayChapter < 4 ? 'sm:-translate-y-[2vh]' : ''
        }`}
      >
        <p
          className={`font-mono text-[15px] sm:text-[17px] uppercase tracking-[0.24em] text-[#737DFF] mb-6 sm:mb-7 transition-all duration-500 ${secondaryOpacity}`}
        >
          {chap.chapterLabel}
        </p>

        <h1
          ref={headingRef}
          className={`${headingClass} transition-opacity duration-300 ${headingOpacity}`}
        >
          {chap.headingLines.map((line, i) =>
            line ? (
              <span key={i} data-typo-line className="block">
                {line}
              </span>
            ) : null
          )}
        </h1>

        <p
          className={`font-sans text-[18px] sm:text-[clamp(19px,1.4vw,26px)] font-normal text-[#C3C7D0] leading-relaxed max-w-[1080px] mx-auto mt-6 sm:mt-8 transition-all duration-700 delay-75 ease-out ${secondaryOpacity}`}
        >
          {chap.description}
        </p>

        {/* Chapter 01 minimal exploration link */}
        {chap.ctaLabel && (
          <div
            className={`mt-8 sm:mt-10 transition-all duration-700 delay-150 ease-out ${secondaryOpacity}`}
          >
            <button
              type="button"
              disabled={isTransitioning}
              onClick={() => transitionTo(1)}
              className="group font-sans text-base sm:text-lg font-normal text-[#F4F5F7] hover:text-white underline-offset-8 hover:underline decoration-[#737DFF]/70 transition-all cursor-pointer inline-flex items-center gap-2"
            >
              <span>Explore ARIA</span>
              <span
                aria-hidden="true"
                className="inline-block text-[#737DFF] transition-transform duration-300 group-hover:translate-y-1"
              >
                ↓
              </span>
            </button>
          </div>
        )}

        {/* Chapter 05 Repository Analysis minimal underline input */}
        {displayChapter === 4 && (
          <div className={`mt-8 sm:mt-10 transition-all duration-700 delay-100 ease-out ${secondaryOpacity}`}>
            <RepositoryInput />
          </div>
        )}
      </div>

      {/* Hidden offscreen mirror to measure incoming heading glyph coordinates */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none invisible flex flex-col items-center px-5 sm:px-8 pt-24 pb-32"
      >
        <div
          className={`w-full max-w-[1400px] mx-auto my-auto text-center ${
            measureChapter < 4 ? 'sm:-translate-y-[2vh]' : ''
          }`}
        >
          <p className="font-mono text-[14px] sm:text-[16px] uppercase tracking-[0.22em] mb-7 sm:mb-8">
            {measureChap.chapterLabel}
          </p>
          <h2 ref={measureRef} className={headingClass}>
            {measureChap.headingLines.map((line, i) =>
              line ? (
                <span key={i} data-typo-line className="block">
                  {line}
                </span>
              ) : null
            )}
          </h2>
          <p className="font-sans text-[16px] sm:text-[clamp(17px,1.15vw,23px)] leading-relaxed max-w-[1050px] mx-auto mt-6 sm:mt-7">
            {measureChap.description}
          </p>
          {measureChap.ctaLabel && (
            <div className="mt-8 sm:mt-10 font-sans text-sm sm:text-base">
              {measureChap.ctaLabel}
            </div>
          )}
        </div>
      </div>

      {/* Layer 7: Bottom Minimal Chapter Progress Timeline */}
      <ChapterNavigation
        activeChapter={activeChapter}
        onSelectChapter={(idx) => transitionTo(idx)}
      />
    </div>
  );
};

export default CinematicLanding;
