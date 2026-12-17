import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Github, Loader2, Upload } from 'lucide-react';
import { AnalysisProgress } from './AnalysisProgress';
import { SampleCodebases } from './SampleCodebases';
import { useRepoAnalysis } from '../../lib/useRepoAnalysis';
import { describeInvalidUrl } from '../../lib/repoUrl';
import { FALLBACK_SAMPLES } from './data';

/* ─────────────────────────────────────────────────────────────────────────────
 * RepositoryAnalyzer — chapters 10 and 11.
 *
 * The single moment of conversion, placed only after the story has been told.
 * One large command-line style field: a prompt glyph, a monospace target, a
 * keyboard affordance, and one action. All streaming, validation and navigation
 * behaviour lives in useRepoAnalysis so this file stays presentational.
 * ────────────────────────────────────────────────────────────────────────── */

export const RepositoryAnalyzer: React.FC = () => {
  const {
    url,
    setUrl,
    parsed,
    validation,
    isAnalyzing,
    errorMessage,
    analysisSteps,
    examples,
    canSubmit,
    jobProgress,
    jobStats,
    jobStartedAt,
    jobElapsedSeconds,
    analyze,
    analyzeZip,
  } = useRepoAnalysis();

  const [inputMode, setInputMode] = useState<'url' | 'zip'>('url');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // "/" focuses the field the way a command palette would, without hijacking typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const samples = examples.length > 0 ? examples : FALLBACK_SAMPLES;

  // The field itself reports state through its border and glow.
  const frame =
    validation === 'invalid'
      ? 'border-danger/45'
      : focused
        ? 'border-primary/55'
        : validation === 'valid'
          ? 'border-primary/35'
          : 'border-white/[0.09] hover:border-white/[0.16]';

  /*
    Submit handoff, derived entirely from state the client genuinely holds:

      resolving — the analyze request is in flight and the backend has not yet
                  reported a completed stage
      analyzing — at least one pipeline stage has actually completed

    No timers, no synthetic progress. If the backend is slow the surface stays on
    RESOLVING for as long as that is the truth, rather than advancing on a clock.
  */
  const completedSteps = analysisSteps.filter((s) => s.status === 'completed').length;
  const handoff: 'idle' | 'resolving' | 'analyzing' = !isAnalyzing
    ? 'idle'
    : completedSteps === 0
      ? 'resolving'
      : 'analyzing';

  return (
    <div className="space-y-14 sm:space-y-16">
      {/* ── The command field ─────────────────────────────────────────────── */}
      <div>
        <form
          id="repo-analyzer-form"
          name="repo_analyzer_form"
          onSubmit={(e) => {
            e.preventDefault();
            if (inputMode === 'url' && canSubmit) analyze(url);
            else if (inputMode === 'zip' && zipFile && !isAnalyzing) analyzeZip(zipFile);
          }}
        >
          <div
            data-pointer="command"
            className={`luxury-glass relative overflow-hidden ${
              focused
                ? 'ring-1 ring-white/35 border-white/40'
                : validation === 'valid'
                ? 'ring-1 ring-white/30 border-white/35'
                : 'hover:border-white/25'
            } flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 rounded-2xl px-4 sm:px-5 py-3 sm:py-3.5 transition-all duration-300`}
          >
            {isAnalyzing && <div className="laser-scanner-beam z-10" />}

            <span
              className="shrink-0 font-mono text-base sm:text-lg text-[#A1A1AA] font-medium select-none leading-none"
              aria-hidden="true"
            >
              $
            </span>

            {inputMode === 'url' && (
              <>
                <label htmlFor="repo-url" className="sr-only">
                  GitHub repository URL
                </label>
                <input
                  id="repo-url"
                  name="repo_url"
                  ref={inputRef}
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isAnalyzing}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  placeholder="github.com/owner/repository"
                  aria-invalid={validation === 'invalid'}
                  aria-describedby="repo-url-status"
                  style={{ caretColor: '#818CF8' }}
                  className="flex-1 min-w-0 bg-transparent border-0 outline-none font-mono
                             text-[15px] sm:text-xl text-[#F8FAFC] placeholder:text-[#64748B]
                             disabled:opacity-60"
                />

                {/* Live validation glyph */}
                <span className="shrink-0 flex items-center" aria-hidden="true">
                  {validation === 'checking' && (
                    <Loader2 className="h-4 w-4 text-[#94A3B8] animate-spin" />
                  )}
                  {validation === 'valid' && (
                    <CheckCircle2 className="h-4 w-4 text-[#34D399] animate-pop-in" />
                  )}
                  {validation === 'invalid' && (
                    <AlertCircle className="h-4 w-4 text-[#FF4D6D] animate-pop-in" />
                  )}
                </span>

                {/* Keyboard affordance, retired once the field is in use */}
                {!url && !focused && !isAnalyzing && (
                  <kbd
                    className="hidden sm:inline-flex shrink-0 items-center justify-center h-6 px-2 rounded
                               border border-white/[0.09] bg-[#0A0D14] font-mono text-[11px] text-[#94A3B8] select-none"
                  >
                    /
                  </kbd>
                )}
              </>
            )}

            {inputMode === 'zip' && (
              <div className="flex-1 min-w-0 flex items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip"
                  disabled={isAnalyzing}
                  onChange={(e) => setZipFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg border border-white/[0.12] bg-[#0A0D14] hover:border-[#818CF8]/60 text-xs font-mono text-[#F8FAFC] flex items-center gap-2 transition-colors shrink-0"
                >
                  <Upload className="h-3.5 w-3.5 text-[#818CF8]" />
                  <span>{zipFile ? 'CHANGE ZIP' : 'CHOOSE .ZIP FILE'}</span>
                </button>
                <span className="font-mono text-xs sm:text-sm text-[#CBD5E1] truncate">
                  {zipFile
                    ? `${zipFile.name} (${(zipFile.size / (1024 * 1024)).toFixed(2)} MB)`
                    : 'Select a .zip archive of any codebase'}
                </span>
              </div>
            )}

            {/* Inline URL | ZIP Segmented Glass Toggle */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.12] shrink-0" role="tablist" aria-label="Input source">
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'url'}
                disabled={isAnalyzing}
                onClick={() => setInputMode('url')}
                className={`px-2.5 py-1 rounded-md font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  inputMode === 'url'
                    ? 'bg-white/[0.16] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                URL
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'zip'}
                disabled={isAnalyzing}
                onClick={() => setInputMode('zip')}
                className={`px-2.5 py-1 rounded-md font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  inputMode === 'zip'
                    ? 'bg-white/[0.16] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                ZIP
              </button>
            </div>

            <button
              id="analyze-submit-btn"
              type="submit"
              disabled={
                isAnalyzing ||
                (inputMode === 'url' && !canSubmit) ||
                (inputMode === 'zip' && !zipFile)
              }
              className="relative group shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl
                         bg-[#F5F6F8] hover:bg-white text-black
                         font-sans text-xs sm:text-sm font-semibold transition-all duration-200
                         hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60
                         disabled:opacity-40 disabled:hover:translate-y-0 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="relative z-10">
                {isAnalyzing ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Analyzing…</span>
                  </span>
                ) : (
                  'Analyze'
                )}
              </span>
              {!isAnalyzing && (
                <span className="relative z-10 group-hover:translate-x-0.5 transition-transform duration-200">
                  →
                </span>
              )}
            </button>
          </div>
        </form>

        {/* Status line — resolved target, or why the value was rejected */}
        <div
          id="repo-url-status"
          role="status"
          aria-live="polite"
          className="mt-5 min-h-[1.5rem] flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          {validation === 'valid' && parsed && (
            <span className="font-mono text-[11px] text-text animate-pop-in">
              <span className="text-text-subtle mr-2 tracking-[0.2em]">
                {isAnalyzing ? 'INDEXING' : 'TARGET'}
              </span>
              <span>{parsed.owner} / {parsed.repo}</span>
              {!isAnalyzing && (
                <span className="text-text-subtle ml-3 hidden sm:inline">· ↵ to execute</span>
              )}
            </span>
          )}

          {/*
            The handoff. Between pressing Analyze and the page changing, the
            surface says what is actually happening — and only what is actually
            happening. Both labels are reflections of real state.
          */}
          {handoff !== 'idle' && (
            <span
              className={`command-phase is-shown mono-label mono-label-accent`}
              style={{ letterSpacing: '0.2em' }}
            >
              {handoff === 'resolving' ? 'RESOLVING REPOSITORY' : 'ANALYZING STRUCTURE'}
            </span>
          )}

          {validation === 'invalid' && (
            <span className="font-mono text-[11px] text-danger/90 animate-pop-in">
              {describeInvalidUrl(url)}
            </span>
          )}

          {(validation === 'empty' || validation === 'checking') && !isAnalyzing && (
            <div className="w-full flex items-center justify-between gap-4">
              <span className="mono-detail" style={{ fontSize: 10, letterSpacing: '0.16em' }}>
                DETERMINISTIC AST PARSER · GRAPH INTELLIGENCE · ZERO WRITEBACK
              </span>
              <span className="mono-detail hidden sm:inline" style={{ fontSize: 10 }}>
                Press / to focus
              </span>
            </div>
          )}
        </div>

        {/* Live pipeline while indexing */}
        {isAnalyzing && (
          <div className="mt-10" role="status">
            <AnalysisProgress
              steps={analysisSteps}
              progress={jobProgress}
              jobStartedAt={jobStartedAt}
              jobElapsedSeconds={jobElapsedSeconds}
              jobStats={jobStats}
            />
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-7 flex items-start gap-3.5 border border-danger/25 bg-danger/[0.04] p-5"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-danger" aria-hidden="true" />
            <div className="space-y-1.5">
              <span className="mono-label block" style={{ color: 'var(--danger)' }}>
                ANALYSIS FAILED
              </span>
              <p className="text-[13px] text-text-muted leading-relaxed">{errorMessage}</p>
              {/(quota|429|RESOURCE_EXHAUSTED|rate limit)/i.test(errorMessage) && (
                <p className="mono-detail" style={{ fontSize: 10 }}>
                  AI provider rate limit reached — wait a moment before retrying.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Sample codebases ──────────────────────────────────────────────── */}
      {!isAnalyzing && (
        <SampleCodebases
          repos={samples}
          disabled={isAnalyzing}
          onSelect={(sampleUrl) => {
            setUrl(sampleUrl);
            analyze(sampleUrl);
          }}
        />
      )}
    </div>
  );
};

export default RepositoryAnalyzer;
