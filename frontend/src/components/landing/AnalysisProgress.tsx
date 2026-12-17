import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useReducedMotion } from './hooks';
import type { AnalysisStep } from '../../lib/useRepoAnalysis';

interface Stage {
  id: string;
  index: string;
  label: string;
  sub: string;
  steps: string[];
}

const STAGES: Stage[] = [
  { id: 'clone', index: '01', label: 'Clone', sub: 'Fetching & unpacking repository tree', steps: ['cloning'] },
  { id: 'detect', index: '02', label: 'Detect', sub: 'Identifying languages & manifests', steps: ['detecting'] },
  { id: 'parse', index: '03', label: 'Parse', sub: 'Extracting AST symbols & syntax', steps: ['parsing'] },
  { id: 'embed', index: '04', label: 'Embed', sub: 'Generating semantic code vectors', steps: ['generating_embeddings'] },
  {
    id: 'index',
    index: '05',
    label: 'Index',
    sub: 'Building symbol & dependency graphs',
    steps: ['building_symbols', 'building_dependency', 'building_call', 'building_api'],
  },
  { id: 'analyze', index: '06', label: 'Analyze', sub: 'Computing centrality & blast radius', steps: ['computing_intel'] },
  { id: 'complete', index: '07', label: 'Complete', sub: 'Compiling repository intelligence', steps: ['generating_report'] },
];

type StageStatus = 'pending' | 'active' | 'completed';

interface Props {
  steps: AnalysisStep[];
  progress?: number;
  jobStartedAt?: number;
  jobElapsedSeconds?: number;
  jobStats?: Record<string, any>;
}

const clampPct = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0);

/**
 * Minimal monochrome constellation-aligned analysis progress strip.
 * Replaces the heavy dashboard card on Slide 05 while preserving real backend
 * stage tracking, elapsed time, and authoritative progress percentage.
 */
export const AnalysisProgress: React.FC<Props> = ({
  steps,
  progress,
  jobStartedAt,
  jobElapsedSeconds,
  jobStats,
}) => {
  const reduced = useReducedMotion();
  const [now, setNow] = useState(() => Date.now());
  const startedAtRef = useRef(jobStartedAt ? jobStartedAt * 1000 : Date.now());
  const highestPctRef = useRef(0);

  useEffect(() => {
    if (jobStartedAt && jobStartedAt > 0) {
      startedAtRef.current = jobStartedAt * 1000;
    }
  }, [jobStartedAt]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const stageStatuses = useMemo<StageStatus[]>(() => {
    return STAGES.map((stage) => {
      const matched = stage.steps
        .map((id) => steps.find((s) => s.id === id))
        .filter((s): s is AnalysisStep => Boolean(s));

      if (matched.length === 0) return 'pending';
      if (matched.every((s) => s.status === 'completed')) return 'completed';
      if (matched.some((s) => s.status === 'active' || s.status === 'completed')) {
        return 'active';
      }
      return 'pending';
    });
  }, [steps]);

  const activeIndex = useMemo(() => {
    const idx = stageStatuses.findIndex((s) => s === 'active');
    if (idx >= 0) return idx;
    const completedCount = stageStatuses.filter((s) => s === 'completed').length;
    if (completedCount === STAGES.length) return STAGES.length - 1;
    return 0;
  }, [stageStatuses]);

  const activeStage = STAGES[activeIndex] || STAGES[0];
  const activeDetail = useMemo(() => {
    const activeStep = steps.find((s) => s.status === 'active');
    return activeStep?.label || activeStage.sub;
  }, [steps, activeStage]);

  const overallPct = useMemo(() => {
    const completedCount = stageStatuses.filter((s) => s === 'completed').length;
    const raw =
      typeof progress === 'number' && Number.isFinite(progress)
        ? progress
        : Math.round((completedCount / STAGES.length) * 100);
    const clamped = clampPct(raw);
    if (clamped > highestPctRef.current) {
      highestPctRef.current = clamped;
    }
    return highestPctRef.current;
  }, [progress, stageStatuses]);

  const elapsedSec =
    typeof jobElapsedSeconds === 'number' && jobElapsedSeconds >= 0
      ? jobElapsedSeconds
      : Math.max(0, (now - startedAtRef.current) / 1000);

  const etaLabel = useMemo(() => {
    if (overallPct >= 99) return 'Finalizing';
    if (overallPct <= 3 || elapsedSec < 2) return null;
    const estTotal = elapsedSec / (overallPct / 100);
    const rem = Math.max(1, Math.round(estTotal - elapsedSec));
    return `~${rem}s left`;
  }, [overallPct, elapsedSec]);

  const statsSummary = useMemo(() => {
    if (!jobStats) return null;
    const files = jobStats.files_parsed ?? jobStats.total_files;
    const chunks = jobStats.chunks_embedded ?? jobStats.total_chunks;
    const parts: string[] = [];
    if (typeof files === 'number' && files > 0) parts.push(`${files.toLocaleString()} files`);
    if (typeof chunks === 'number' && chunks > 0) parts.push(`${chunks.toLocaleString()} chunks`);
    return parts.length > 0 ? parts.join(' · ') : null;
  }, [jobStats]);

  return (
    <div
      aria-label="Analysis progress"
      className="w-full max-w-[780px] mx-auto pt-3 space-y-4 select-none"
    >
      {/* Top status & telemetry row */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`h-2 w-2 rounded-full bg-[#FFFFFF] shrink-0 ${
              reduced ? '' : 'animate-pulse shadow-[0_0_8px_rgba(255,255,255,0.85)]'
            }`}
            aria-hidden="true"
          />
          <span className="uppercase tracking-[0.16em] text-[#FFFFFF] shrink-0">
            {activeStage.index} / 07 {activeStage.label}
          </span>
          <span className="text-[#888888] truncate font-sans text-xs sm:text-[13px]">
            — {activeDetail}
          </span>
        </div>

        <div className="flex items-center gap-3 text-[#B8B8B8] tabular-nums shrink-0">
          {statsSummary && <span className="hidden sm:inline text-[#888888]">{statsSummary}</span>}
          <span>{elapsedSec.toFixed(1)}s</span>
          {etaLabel && <span className="text-[#888888]">{etaLabel}</span>}
          <span className="text-[#FFFFFF] font-medium">{overallPct}%</span>
        </div>
      </div>

      {/* Thin monochrome animated progress line */}
      <div className="relative h-[1.5px] w-full bg-white/15 overflow-visible">
        <div
          className="h-full bg-[#FFFFFF] transition-all duration-500 ease-out relative"
          style={{ width: `${Math.max(2, overallPct)}%` }}
        >
          <span
            aria-hidden="true"
            className={`absolute right-0 top-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-[#FFFFFF] ${
              reduced ? '' : 'shadow-[0_0_10px_rgba(255,255,255,0.95)]'
            }`}
          />
        </div>
      </div>

      {/* 7-stage constellation node rail */}
      <div className="grid grid-cols-7 gap-1 pt-0.5">
        {STAGES.map((stage, i) => {
          const st = stageStatuses[i];
          return (
            <div key={stage.id} className="flex flex-col items-center gap-1.5 text-center">
              <div className="flex items-center justify-center h-4">
                {st === 'completed' ? (
                  <span className="h-3.5 w-3.5 rounded-full bg-[#FFFFFF] text-[#000000] flex items-center justify-center">
                    <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                  </span>
                ) : st === 'active' ? (
                  <span
                    className={`h-2.5 w-2.5 rounded-full bg-[#FFFFFF] ${
                      reduced ? '' : 'ring-4 ring-white/20 animate-pulse'
                    }`}
                  />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-white/25" />
                )}
              </div>
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                  st === 'completed'
                    ? 'text-[#D0D0D0]'
                    : st === 'active'
                      ? 'text-[#FFFFFF] font-medium'
                      : 'text-[#666666]'
                }`}
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AnalysisProgress;
