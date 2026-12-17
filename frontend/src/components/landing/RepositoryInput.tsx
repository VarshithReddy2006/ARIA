import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { AnalysisProgress } from './AnalysisProgress';
import { useRepoAnalysis } from '../../lib/useRepoAnalysis';
import { describeInvalidUrl } from '../../lib/repoUrl';
import { FALLBACK_SAMPLES } from './data';

interface Props {}

/**
 * Scene 05 — Minimal underline-based repository analyzer with dashboard indigo accents.
 */
export const RepositoryInput: React.FC<Props> = () => {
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
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      event.preventDefault();
      setInputMode('url');
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const samples = (examples.length > 0 ? examples : FALLBACK_SAMPLES).slice(0, 3);

  const handleAnalyzeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputMode === 'url' && canSubmit) {
      analyze(url);
    } else if (inputMode === 'zip' && zipFile && !isAnalyzing) {
      analyzeZip(zipFile);
    }
  };

  return (
    <div className="w-full max-w-[900px] mx-auto space-y-3">
      <form
        id="repo-analyzer-form"
        name="repo_analyzer_form"
        data-protected-ui="repo-form"
        onSubmit={handleAnalyzeSubmit}
        className="space-y-3.5"
      >
        {/* Input + Submit row above the single authoritative underline */}
        <div className="relative">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6 pb-3">
            {inputMode === 'url' ? (
              <div className="flex-1 min-w-0">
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
                  placeholder="github.com/owner/repository"
                  aria-invalid={validation === 'invalid'}
                  aria-describedby="repo-url-status"
                  className="w-full bg-transparent border-0 outline-none text-left font-mono
                             text-base sm:text-lg lg:text-xl text-[#F4F5F7] placeholder:text-[#818895]
                             disabled:opacity-50"
                />
              </div>
            ) : (
              <div className="flex-1 flex items-center gap-3 min-w-0">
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
                  className="font-mono text-sm sm:text-base text-[#FFFFFF] underline underline-offset-4 decoration-white/50 hover:decoration-white transition-colors cursor-pointer"
                >
                  {zipFile ? 'Change .zip archive' : 'Select .zip archive'}
                </button>
                {zipFile && (
                  <span className="font-mono text-xs text-[#CDCDCD] truncate">
                    {zipFile.name} ({(zipFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                )}
              </div>
            )}

            <button
              id="analyze-submit-btn"
              type="submit"
              disabled={
                isAnalyzing ||
                (inputMode === 'url' && !canSubmit) ||
                (inputMode === 'zip' && !zipFile)
              }
              className="shrink-0 font-sans text-base sm:text-lg font-medium text-[#F4F5F7] hover:text-white
                         underline-offset-8 hover:underline decoration-[#737DFF]/70
                         inline-flex items-center gap-2 transition-all duration-200
                         disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed cursor-pointer self-end sm:self-auto"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Analyzing…</span>
                </>
              ) : (
                <>
                  <span>Analyze Repository</span>
                  <span aria-hidden="true">→</span>
                </>
              )}
            </button>
          </div>

          {/* Single horizontal underline with dashboard indigo accent */}
          <div
            aria-hidden="true"
            className={`w-full h-[1.5px] transition-colors duration-300 ${
              validation === 'invalid'
                ? 'bg-[#FF758F]/80'
                : validation === 'valid'
                  ? 'bg-[#737DFF] shadow-[0_0_12px_rgba(115,125,255,0.45)]'
                  : 'bg-gradient-to-r from-[#737DFF]/70 via-[#F4F5F7]/75 to-[#737DFF]/70'
            }`}
          />
        </div>

        {/* Upload ZIP / Use GitHub URL plain text control */}
        <div className="flex justify-center pt-0.5">
          <button
            id="toggle-input-mode-btn"
            type="button"
            disabled={isAnalyzing}
            onClick={() => {
              if (inputMode === 'url') {
                setInputMode('zip');
              } else {
                setInputMode('url');
                window.setTimeout(() => inputRef.current?.focus(), 50);
              }
            }}
            className="font-sans text-sm text-[#D8D8D8] hover:text-[#FFFFFF] transition-colors disabled:opacity-40 cursor-pointer"
          >
            {inputMode === 'url' ? 'Upload ZIP ↑' : 'Use GitHub URL'}
          </button>
        </div>
      </form>

      {/* Compact validation status (only renders height when needed or subtle target) */}
      <div
        id="repo-url-status"
        role="status"
        aria-live="polite"
        className="min-h-[1rem] text-center"
      >
        {inputMode === 'url' && validation === 'valid' && parsed && !isAnalyzing && (
          <span className="font-mono text-[11px] text-[#CDCDCD] tracking-wider">
            Target: {parsed.owner}/{parsed.repo}
          </span>
        )}
        {inputMode === 'url' && validation === 'invalid' && (
          <span className="font-mono text-[11px] text-[#FF758F]">
            {describeInvalidUrl(url)}
          </span>
        )}
      </div>

      {/* Sample repositories */}
      {!isAnalyzing && (
        <div
          data-protected-ui="samples"
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm"
        >
          <span className="font-sans text-[#9A9A9A]">Try a sample</span>
          {samples.map((repo) => (
            <button
              key={repo.name}
              type="button"
              onClick={() => {
                setInputMode('url');
                setUrl(repo.url);
                analyze(repo.url);
              }}
              className="font-mono text-xs sm:text-[13px] text-[#FFFFFF] hover:underline underline-offset-4 transition-colors cursor-pointer"
            >
              {repo.name}
            </button>
          ))}
        </div>
      )}

      {/* Real backend progress — shown ONLY after analysis starts */}
      {isAnalyzing && (
        <div className="pt-2 text-left" role="status">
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
          className="flex items-start justify-center gap-2.5 text-center pt-1"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#FF758F]" aria-hidden="true" />
          <p className="font-sans text-xs sm:text-sm text-[#FF758F]">{errorMessage}</p>
        </div>
      )}
    </div>
  );
};

export default RepositoryInput;
