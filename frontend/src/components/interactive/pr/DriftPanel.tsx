import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode,
  ListChecks,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';

export interface DependencyEdge {
  source: string;
  target: string;
}

export interface CouplingChange {
  file: string;
  before: number;
  after: number;
}

export interface PRDriftResult {
  repo: string;
  pr_number: number;
  architecture_risk_score: number;
  architecture_risk_level: string;
  architecture_improvement_score: number;
  top_findings: string[];
  drift_categories: string[];
  architectural_hotspots: string[];
  added_dependencies: DependencyEdge[];
  removed_dependencies: DependencyEdge[];
  new_cycles: string[][];
  resolved_cycles: string[][];
  coupling_increase: CouplingChange[];
  coupling_decrease: CouplingChange[];
  new_entry_points: string[];
  removed_entry_points: string[];
  analyzed_at: string;
}

interface DriftPanelProps {
  driftResult: PRDriftResult | null;
  driftLoading: boolean;
  driftError: string | null;
  onRetryDrift: () => void;
  onOpenImpact: (file?: string) => void;
  onOpenChat: (customPrompt?: string) => void;
}

const T = {
  accent: '#818CF8',
  verified: '#34D399',
  attention: '#FCD34D',
  risk: '#FF758F',
  secondary: '#CBD5E1',
  muted: '#94A3B8',
} as const;

function riskColor(score: number): string {
  if (score > 50) return T.risk;
  if (score > 25) return T.attention;
  return T.verified;
}

function riskLabel(level: string): string {
  return (level || 'unknown').toUpperCase();
}

function relativeTime(iso: string): string {
  try {
    const diff = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (diff < 1) return 'just now';
    if (diff < 60) return `${diff} min ago`;
    return `${Math.round(diff / 60)}h ago`;
  } catch {
    return iso;
  }
}

export const DriftPanel: React.FC<DriftPanelProps> = ({
  driftResult,
  driftLoading,
  driftError,
  onRetryDrift,
  onOpenImpact,
  onOpenChat,
}) => {
  const [findingSearch, setFindingSearch] = useState('');
  const [findingsLimit, setFindingsLimit] = useState(8);
  const [expandedMatrixRow, setExpandedMatrixRow] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const handleCopy = (e: React.MouseEvent, text: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedPath(text);
    setTimeout(() => setCopiedPath(null), 1500);
  };

  const filteredFindings = useMemo(() => {
    if (!driftResult?.top_findings) return [];
    if (!findingSearch.trim()) return driftResult.top_findings;
    const q = findingSearch.toLowerCase();
    return driftResult.top_findings.filter((f) => f.toLowerCase().includes(q));
  }, [driftResult, findingSearch]);

  const isSearchActive = Boolean(findingSearch.trim());
  const displayedFindings = useMemo(() => {
    if (isSearchActive) return filteredFindings;
    return filteredFindings.slice(0, findingsLimit);
  }, [filteredFindings, isSearchActive, findingsLimit]);

  const verdict = useMemo(() => {
    if (!driftResult) return null;
    const risk = driftResult.architecture_risk_score;
    const newCycles = driftResult.new_cycles?.length ?? 0;
    const couplingInc = driftResult.coupling_increase?.length ?? 0;
    const findingsCount = driftResult.top_findings?.length ?? 0;

    if (risk >= 65 || newCycles > 0) {
      return {
        label: 'HIGH ARCHITECTURAL RISK',
        tone: 'text-[#FF758F]',
        toneBorder: 'border-[#FF758F]/25',
        toneBg: 'bg-[#FF758F]/10',
        why: 'Static AST and dependency graph comparison detected critical architectural boundary violations (e.g. introduced circular dependencies or severe coupling degradation).',
        whatChanged: `Introduced ${newCycles} new dependency cycle(s) and increased coupling in ${couplingInc} file(s).`,
        whatShouldReview: 'Refactor imports to break the dependency cycle before merging. Inspect downstream impact in Impact Analysis.',
        nextAction: 'High-risk architectural deviation detected. Request refactoring before approval.',
      };
    }
    if (risk >= 30 || couplingInc > 0) {
      return {
        label: 'REVIEW REQUIRED',
        tone: 'text-[#FCD34D]',
        toneBorder: 'border-[#FCD34D]/25',
        toneBg: 'bg-[#FCD34D]/10',
        why: 'The pull request introduces coupling shifts or modifies central architectural hotspots without introducing closed circular dependencies.',
        whatChanged: `Coupling increased across ${couplingInc} file(s) with ${driftResult.added_dependencies?.length ?? 0} added dependency edge(s).`,
        whatShouldReview: 'Verify that newly established dependencies do not violate intended package layering boundaries.',
        nextAction: 'Architectural review recommended. Run downstream regression tests.',
      };
    }
    if (findingsCount > 0) {
      return {
        label: 'MINOR DRIFT',
        tone: 'text-[#818CF8]',
        toneBorder: 'border-[#818CF8]/25',
        toneBg: 'bg-[#818CF8]/10',
        why: 'Isolated structural modifications detected. The changes conform to repository module hierarchy with negligible coupling increase.',
        whatChanged: `${findingsCount} minor architectural observation(s) noted. Zero cycles introduced.`,
        whatShouldReview: 'Check that new entry points or exported symbols follow naming conventions.',
        nextAction: 'No architectural blocker detected. Standard code review acceptable.',
      };
    }
    return {
      label: 'NO SIGNIFICANT DRIFT',
      tone: 'text-[#34D399]',
      toneBorder: 'border-[#34D399]/25',
      toneBg: 'bg-[#34D399]/10',
      why: 'Indexed baseline comparison found zero newly introduced cycles, zero coupling spikes, and zero entry-point regressions.',
      whatChanged: 'No detected architectural deviations against the indexed codebase baseline.',
      whatShouldReview: 'Unit and integration behavior remains outside static architecture comparison.',
      nextAction: 'No architectural blocker detected.',
    };
  }, [driftResult]);

  if (driftLoading) {
    return (
      <div className="p-6 rounded-xl bg-[#0D1220]/90 border border-white/[0.08] flex items-center gap-3 text-xs font-mono text-[#CBD5E1]">
        <Loader2 className="h-4 w-4 text-[#818CF8] animate-spin shrink-0" />
        <span>Computing before/after dependency graph drift, cycles, and coupling shifts...</span>
      </div>
    );
  }

  if (driftError) {
    return (
      <div className="p-4 rounded-xl bg-[#FF758F]/10 border border-[#FF758F]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2 text-[#FF758F]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Architecture drift analysis unavailable: {driftError}</span>
        </div>
        <button
          type="button"
          onClick={onRetryDrift}
          className="px-3 py-1.5 rounded-md bg-[#0D1220] border border-white/[0.12] hover:bg-[#131A2E] text-[#F8FAFC] flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <RefreshCw className="h-3 w-3" />
          <span>RETRY DRIFT</span>
        </button>
      </div>
    );
  }

  if (!driftResult) return null;

  const dimensions: {
    key: string;
    label: string;
    count: number;
    color: string;
    interpretation: (count: number) => string;
    renderExpanded: () => React.ReactNode;
  }[] = [
    {
      key: 'new_cycles',
      label: 'NEW CYCLES',
      count: driftResult.new_cycles?.length ?? 0,
      color: T.risk,
      interpretation: (c) =>
        c === 0
          ? 'Clean build. No new dependency cycles introduced.'
          : `Introduced ${c} circular dependency loop(s). Click to view trace.`,
      renderExpanded: () => (
        <div className="p-3 space-y-2.5 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.new_cycles.map((cycle, idx) => (
            <div key={idx} className="space-y-1">
              <span className="text-[10px] font-mono text-[#FF4D6D] font-bold block">LOOP #{idx + 1}</span>
              <div className="flex items-center gap-1.5 flex-wrap text-xs font-mono text-[#CBD5E1]">
                {cycle.map((node, nIdx) => (
                  <span key={nIdx} className="flex items-center gap-1.5">
                    <span className="text-[#F8FAFC]">{node.split('/').pop()}</span>
                    <span className="text-[#818CF8]">&rarr;</span>
                  </span>
                ))}
                <span className="text-[#FF4D6D]">{cycle[0].split('/').pop()}</span>
              </div>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'resolved_cycles',
      label: 'RESOLVED CYCLES',
      count: driftResult.resolved_cycles?.length ?? 0,
      color: T.verified,
      interpretation: (c) =>
        c === 0
          ? 'No existing dependency cycles resolved.'
          : `Resolved ${c} cyclic dependency loop(s). Architectural cleanup.`,
      renderExpanded: () => (
        <div className="p-3 space-y-2.5 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.resolved_cycles.map((cycle, idx) => (
            <div key={idx} className="space-y-1">
              <span className="text-[10px] font-mono text-[#34D399] font-bold block">RESOLVED LOOP #{idx + 1}</span>
              <div className="flex items-center gap-1.5 flex-wrap text-xs font-mono text-[#CBD5E1]">
                {cycle.map((node, nIdx) => (
                  <span key={nIdx} className="flex items-center gap-1.5">
                    <span className="text-[#F8FAFC]">{node.split('/').pop()}</span>
                    <span className="text-[#34D399]">&rarr;</span>
                  </span>
                ))}
                <span className="text-[#34D399]">{cycle[0].split('/').pop()}</span>
              </div>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'coupling_increase',
      label: 'COUPLING INCREASED',
      count: driftResult.coupling_increase?.length ?? 0,
      color: T.attention,
      interpretation: (c) =>
        c === 0 ? 'No significant coupling increases detected.' : `${c} file(s) exhibited increased import degree.`,
      renderExpanded: () => (
        <div className="p-3 space-y-1.5 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.coupling_increase.map((c, idx) => (
            <div key={idx} className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#F8FAFC] truncate max-w-md">{c.file}</span>
              <span className="text-[#FCD34D]">
                {c.before} &rarr; {c.after} (+{c.after - c.before})
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'coupling_decrease',
      label: 'COUPLING DECREASED',
      count: driftResult.coupling_decrease?.length ?? 0,
      color: T.verified,
      interpretation: (c) =>
        c === 0 ? 'No coupling decreases (cleanups) observed.' : `${c} file(s) decoupled successfully.`,
      renderExpanded: () => (
        <div className="p-3 space-y-1.5 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.coupling_decrease.map((c, idx) => (
            <div key={idx} className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#F8FAFC] truncate max-w-md">{c.file}</span>
              <span className="text-[#34D399]">
                {c.before} &rarr; {c.after} ({c.after - c.before})
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'added_dependencies',
      label: 'DEPENDENCIES ADDED',
      count: driftResult.added_dependencies?.length ?? 0,
      color: T.accent,
      interpretation: (c) =>
        c === 0 ? 'No new dependency edges established.' : `${c} new import edge(s) added.`,
      renderExpanded: () => (
        <div className="p-3 space-y-1.5 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.added_dependencies.map((edge, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs font-mono">
              <span className="text-[#F8FAFC] truncate">{edge.source}</span>
              <span className="text-[#818CF8]">&rarr;</span>
              <span className="text-[#CBD5E1] truncate">{edge.target}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'removed_dependencies',
      label: 'DEPENDENCIES REMOVED',
      count: driftResult.removed_dependencies?.length ?? 0,
      color: T.secondary,
      interpretation: (c) =>
        c === 0 ? 'No dependency edges deleted.' : `${c} existing import edge(s) removed.`,
      renderExpanded: () => (
        <div className="p-3 space-y-1.5 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.removed_dependencies.map((edge, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs font-mono">
              <span className="text-[#F8FAFC] truncate">{edge.source}</span>
              <span className="text-[#64748B]">&rarr;</span>
              <span className="text-[#CBD5E1] truncate">{edge.target}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'new_entry_points',
      label: 'ENTRY POINTS ADDED',
      count: driftResult.new_entry_points?.length ?? 0,
      color: T.accent,
      interpretation: (c) =>
        c === 0 ? 'No new modules qualified as application entry points.' : `${c} new entry point(s) detected.`,
      renderExpanded: () => (
        <div className="p-3 space-y-1 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.new_entry_points.map((p, idx) => (
            <div key={idx} className="text-xs font-mono text-[#F8FAFC] truncate">
              {p}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'removed_entry_points',
      label: 'ENTRY POINTS REMOVED',
      count: driftResult.removed_entry_points?.length ?? 0,
      color: T.secondary,
      interpretation: (c) =>
        c === 0 ? 'No existing application entry points were removed.' : `${c} entry point(s) removed.`,
      renderExpanded: () => (
        <div className="p-3 space-y-1 bg-[#0A0D14] border-t border-white/[0.08]">
          {driftResult.removed_entry_points.map((p, idx) => (
            <div key={idx} className="text-xs font-mono text-[#F8FAFC] truncate">
              {p}
            </div>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Executive Delta Brief */}
      <section aria-labelledby="executive-delta-brief" className="p-4 sm:p-5 rounded-xl space-y-3.5 bg-gradient-to-b from-[#0D1220]/90 to-[#070A12]/95 backdrop-blur-xl border border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-white/[0.08]">
          <div>
            <span className="text-[9.5px] font-mono font-bold text-[#818CF8] uppercase tracking-widest block">
              EXECUTIVE DELTA BRIEF
            </span>
            <h3 id="executive-delta-brief" className="font-mono text-sm font-bold text-[#F8FAFC] mt-0.5">
              PR #{driftResult.pr_number} &middot; {driftResult.repo}
            </h3>
          </div>
          <span className="px-2.5 py-0.5 rounded text-[10px] font-mono text-[#CBD5E1] bg-[#0D1220] border border-white/[0.08] self-start sm:self-auto">
            ANALYZED {relativeTime(driftResult.analyzed_at).toUpperCase()}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px rounded-lg overflow-hidden font-mono bg-white/[0.08] border border-white/[0.08]">
          <div className="p-3 space-y-0.5 bg-[#0A0D14]">
            <span className="text-2xl font-bold block leading-none" style={{ color: riskColor(driftResult.architecture_risk_score) }}>
              {driftResult.architecture_risk_score}
              <span className="text-xs text-[#64748B]">/100</span>
            </span>
            <span className="text-[9px] font-bold uppercase tracking-widest block" style={{ color: riskColor(driftResult.architecture_risk_score) }}>
              {riskLabel(driftResult.architecture_risk_level)}
            </span>
            <span className="text-[8.5px] font-bold text-[#64748B] uppercase tracking-widest block">ARCH RISK</span>
          </div>

          <div className="p-3 space-y-0.5 bg-[#0A0D14]">
            <span className={`text-xl font-bold block leading-none ${(driftResult.new_cycles?.length ?? 0) > 0 ? 'text-[#FF4D6D]' : 'text-[#64748B]'}`}>
              {driftResult.new_cycles?.length ?? 0}
            </span>
            <span className="text-[9px] font-bold text-[#64748B] uppercase tracking-widest block">NEW CYCLES</span>
          </div>

          <div className="p-3 space-y-0.5 bg-[#0A0D14]">
            <span className={`text-xl font-bold block leading-none ${(driftResult.resolved_cycles?.length ?? 0) > 0 ? 'text-[#34D399]' : 'text-[#64748B]'}`}>
              {driftResult.resolved_cycles?.length ?? 0}
            </span>
            <span className="text-[9px] font-bold text-[#64748B] uppercase tracking-widest block">RESOLVED CYCLES</span>
          </div>

          <div className="p-3 space-y-0.5 bg-[#0A0D14]">
            <span className={`text-xl font-bold block leading-none ${(driftResult.coupling_increase?.length ?? 0) > 0 ? 'text-[#FCD34D]' : 'text-[#64748B]'}`}>
              {driftResult.coupling_increase?.length ?? 0}
            </span>
            <span className="text-[9px] font-bold text-[#64748B] uppercase tracking-widest block">COUPLING UP</span>
          </div>

          <div className="p-3 space-y-0.5 bg-[#0A0D14]">
            <span className={`text-xl font-bold block leading-none ${(driftResult.coupling_decrease?.length ?? 0) > 0 ? 'text-[#34D399]' : 'text-[#64748B]'}`}>
              {driftResult.coupling_decrease?.length ?? 0}
            </span>
            <span className="text-[9px] font-bold text-[#64748B] uppercase tracking-widest block">COUPLING DOWN</span>
          </div>

          <div className="p-3 space-y-0.5 bg-[#0A0D14]">
            <span className={`text-xl font-bold block leading-none ${driftResult.architecture_improvement_score > 20 ? 'text-[#34D399]' : 'text-[#F8FAFC]'}`}>
              {driftResult.architecture_improvement_score}
              <span className="text-xs text-[#64748B]">/100</span>
            </span>
            <span className="text-[9px] font-bold text-[#64748B] uppercase tracking-widest block">IMPROVEMENT</span>
          </div>
        </div>

        {driftResult.drift_categories?.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap pt-0.5 text-[10.5px] font-mono text-[#CBD5E1]">
            <span className="text-[#64748B] uppercase text-[9.5px] font-bold tracking-wider">DRIFT SIGNALS:</span>
            {driftResult.drift_categories.map((cat, idx) => (
              <span key={idx} className="px-2 py-0.5 rounded text-[#F8FAFC] text-[10px] bg-[#0D1220] border border-white/[0.08]">
                {cat.replace(/_/g, ' ')}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Prioritized Findings */}
      <section aria-labelledby="prioritized-findings-heading" className="p-4 sm:p-5 rounded-xl space-y-3.5 bg-gradient-to-b from-[#0D1220]/90 to-[#070A12]/95 backdrop-blur-xl border border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-white/[0.08]">
          <div>
            <h3 id="prioritized-findings-heading" className="text-xs font-bold font-mono text-[#F8FAFC] uppercase tracking-wider flex items-center gap-2">
              <ListChecks className="h-3.5 w-3.5 text-[#818CF8]" />
              PRIORITIZED FINDINGS ({filteredFindings.length})
            </h3>
            <p className="text-[10.5px] text-[#CBD5E1] font-sans mt-0.5">
              Architectural changes that deserve engineering attention before merge.
            </p>
          </div>

          <div className="relative min-w-[200px] sm:min-w-[240px]">
            <Search className="h-3 w-3 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={findingSearch}
              onChange={(e) => setFindingSearch(e.target.value)}
              placeholder="Filter findings..."
              className="w-full rounded-md pl-8 pr-7 py-1 text-xs font-mono text-[#F8FAFC] placeholder-[#64748B] bg-[#07090E] border border-white/[0.10] focus:border-[#818CF8] focus:ring-1 focus:ring-[#818CF8]/30 focus-visible:outline-none transition-colors"
            />
            {findingSearch && (
              <button
                type="button"
                onClick={() => setFindingSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F8FAFC]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          isSearchActive ? (
            <div className="p-4 text-center rounded-lg text-xs font-mono text-[#CBD5E1] space-y-1 bg-[#0A0D14] border border-white/[0.08]">
              <p>No findings matching &ldquo;{findingSearch}&rdquo;</p>
              <button type="button" onClick={() => setFindingSearch('')} className="text-[#818CF8] hover:underline">
                Clear filter
              </button>
            </div>
          ) : (
            <div className="rounded-lg space-y-3 p-4 bg-[#0A0D14] border border-white/[0.08] border-l-2 border-l-[#34D399]">
              <div className="flex items-center gap-2 text-[#34D399] font-mono text-xs font-bold uppercase tracking-wider">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>NO SIGNIFICANT ARCHITECTURAL DRIFT DETECTED</span>
              </div>
              <p className="text-[11.5px] text-[#CBD5E1] font-sans leading-relaxed">
                The indexed baseline comparison found no detected architectural deviations in the analyzed PR.
              </p>
            </div>
          )
        ) : (
          <div className="space-y-2">
            {displayedFindings.map((finding, idx) => {
              const isCycle = finding.toLowerCase().includes('cycle');
              const isCoupling = finding.toLowerCase().includes('coupling');
              const isHotspot = finding.toLowerCase().includes('hotspot');

              const severityTag = isCycle ? 'HIGH RISK' : isCoupling ? 'COUPLING SHIFT' : isHotspot ? 'HOTSPOT' : 'ARCHITECTURAL';
              const tagStyles = isCycle
                ? { color: '#FF4D6D', borderColor: 'rgba(255,77,109,0.30)', background: 'rgba(255,77,109,0.12)' }
                : isCoupling
                  ? { color: '#FCD34D', borderColor: 'rgba(252,211,77,0.30)', background: 'rgba(252,211,77,0.12)' }
                  : { color: '#818CF8', borderColor: 'rgba(129,140,248,0.35)', background: 'rgba(129,140,248,0.12)' };

              return (
                <div key={idx} className="p-3 rounded-lg hover:border-white/[0.14] transition-all space-y-1.5 text-xs bg-[#0A0D14] border border-white/[0.08]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-mono font-bold text-[#64748B] shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase" style={{ ...tagStyles, border: `1px solid ${tagStyles.borderColor}` }}>
                        {severityTag}
                      </span>
                      <span className="font-medium text-[#F8FAFC] text-xs leading-snug">{finding}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="text-[11px] text-[#CBD5E1] font-sans leading-relaxed flex-1">
                      Static AST graph comparison identified this change as a structural delta relative to the indexed baseline.
                    </div>
                    <div className="flex items-center gap-2.5 font-mono text-[10px] shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenImpact()}
                        className="text-[#CBD5E1] hover:text-[#818CF8] flex items-center gap-1 uppercase transition-colors"
                      >
                        <span>IMPACT</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChat(`Review this architectural drift finding for PR #${driftResult.pr_number}: "${finding}"`)}
                        className="text-[#CBD5E1] hover:text-[#818CF8] flex items-center gap-1 uppercase transition-colors"
                      >
                        <span>CHAT</span>
                        <Sparkles className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {!isSearchActive && filteredFindings.length > 8 && (
              <div className="pt-1.5 flex items-center justify-between text-xs font-mono">
                <span className="text-[#64748B]">
                  SHOWING {displayedFindings.length} OF {filteredFindings.length} FINDINGS
                </span>
                {findingsLimit < filteredFindings.length ? (
                  <button
                    type="button"
                    onClick={() => setFindingsLimit((prev) => Math.min(prev + 8, filteredFindings.length))}
                    className="px-3 py-1 rounded-md bg-[#0D1220] border border-white/[0.08] hover:bg-[#131A2E] text-[#F8FAFC] text-xs font-mono transition-colors flex items-center gap-1.5"
                  >
                    <span>SHOW MORE ({displayedFindings.length} &rarr; {Math.min(findingsLimit + 8, filteredFindings.length)})</span>
                    <ChevronDown className="h-3 w-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFindingsLimit(8)}
                    className="px-3 py-1 rounded-md bg-[#0D1220] border border-white/[0.08] hover:bg-[#131A2E] text-[#CBD5E1] hover:text-[#F8FAFC] text-xs font-mono transition-colors flex items-center gap-1.5"
                  >
                    <span>COLLAPSE TO 8</span>
                    <ChevronUp className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Architectural Hotspots */}
      <section aria-labelledby="hotspots-heading" className="p-4 sm:p-5 rounded-xl space-y-3 bg-gradient-to-b from-[#0D1220]/90 to-[#070A12]/95 backdrop-blur-xl border border-white/[0.08]">
        <div className="pb-2.5 border-b border-white/[0.08]">
          <h3 id="hotspots-heading" className="text-xs font-bold font-mono text-[#F8FAFC] uppercase tracking-wider flex items-center gap-2">
            <Zap className="h-3.5 w-3.5 text-[#FCD34D]" />
            ARCHITECTURAL HOTSPOTS IMPACTED ({driftResult.architectural_hotspots?.length ?? 0})
          </h3>
          <p className="text-[10.5px] text-[#CBD5E1] font-sans mt-0.5">
            Modules at the intersection of high centrality, coupling, or entry points modified by this PR.
          </p>
        </div>

        {!driftResult.architectural_hotspots || driftResult.architectural_hotspots.length === 0 ? (
          <div className="px-3 py-2 rounded-lg text-[11px] font-mono text-[#64748B] flex items-center gap-2 bg-[#0A0D14] border border-white/[0.08]">
            <ShieldCheck className="h-3 w-3 text-[#34D399] shrink-0" />
            NO MODIFIED ARCHITECTURAL HOTSPOTS DETECTED
          </div>
        ) : (
          <div className="space-y-1.5">
            {driftResult.architectural_hotspots.map((hotspot, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg hover:border-white/[0.14] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-[#0A0D14] border border-white/[0.08]"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="text-[10px] font-mono font-bold text-[#64748B]">#{String(idx + 1).padStart(2, '0')}</span>
                  <FileCode className="h-3.5 w-3.5 text-[#FCD34D] shrink-0" />
                  <span className="font-mono text-xs text-[#F8FAFC] font-medium truncate" title={hotspot}>
                    {hotspot}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleCopy(e, hotspot)}
                    className="text-[#64748B] hover:text-[#F8FAFC] p-0.5 shrink-0 transition-colors"
                    title="Copy path"
                  >
                    {copiedPath === hotspot ? <Check className="h-3 w-3 text-[#34D399]" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>

                <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0 font-mono text-[10px]">
                  <button
                    type="button"
                    onClick={() => onOpenImpact(hotspot)}
                    className="text-[#CBD5E1] hover:text-[#818CF8] flex items-center gap-1 uppercase transition-colors"
                  >
                    <span>IMPACT</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenChat(`What is the architectural blast radius of modifying hotspot ${hotspot}?`)}
                    className="text-[#CBD5E1] hover:text-[#818CF8] flex items-center gap-1 uppercase transition-colors"
                  >
                    <span>CHAT</span>
                    <Sparkles className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Change Matrix */}
      <section aria-labelledby="change-matrix-heading" className="p-4 sm:p-5 rounded-xl space-y-3 bg-gradient-to-b from-[#0D1220]/90 to-[#070A12]/95 backdrop-blur-xl border border-white/[0.08]">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
          <div>
            <h3 id="change-matrix-heading" className="text-xs font-bold font-mono text-[#F8FAFC] uppercase tracking-wider flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#818CF8]" />
              CHANGE MATRIX
            </h3>
            <p className="text-[10.5px] text-[#CBD5E1] font-sans mt-0.5">
              Structural deltas across eight architectural dimensions. Click a non-zero row to expand evidence.
            </p>
          </div>
          <span className="text-[10px] text-[#64748B] font-mono">BASELINE &rarr; PR</span>
        </div>

        <div className="hidden sm:grid sm:grid-cols-[minmax(0,35fr)_80px_minmax(0,55fr)] gap-3 px-3 py-1.5 text-[9.5px] font-mono font-bold text-[#64748B] uppercase tracking-wider border-b border-white/[0.08]">
          <span>CHANGE TYPE</span>
          <span className="text-right">COUNT</span>
          <span>EVIDENCE / INTERPRETATION</span>
        </div>

        <div className="space-y-1 font-mono text-xs">
          {dimensions.map((dim) => {
            const isExpanded = expandedMatrixRow === dim.key;
            return (
              <div key={dim.key} className="rounded-lg overflow-hidden bg-[#0A0D14] border border-white/[0.08]">
                <div
                  onClick={() => dim.count > 0 && setExpandedMatrixRow(isExpanded ? null : dim.key)}
                  className={`p-2.5 flex flex-col sm:grid sm:grid-cols-[minmax(0,35fr)_80px_minmax(0,55fr)] gap-1.5 sm:gap-3 items-start sm:items-center ${dim.count > 0 ? 'cursor-pointer hover:bg-white/[0.04]' : ''}`}
                  role={dim.count > 0 ? 'button' : undefined}
                  tabIndex={dim.count > 0 ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (dim.count > 0 && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setExpandedMatrixRow(isExpanded ? null : dim.key);
                    }
                  }}
                  aria-expanded={dim.count > 0 ? isExpanded : undefined}
                >
                  <span className="font-bold text-[#F8FAFC] flex items-center gap-2">
                    {dim.count > 0 && <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: dim.color }} />}
                    {dim.label}
                  </span>
                  <span className="text-right font-bold sm:justify-self-end" style={{ color: dim.count > 0 ? dim.color : T.muted }}>
                    {dim.count}
                  </span>
                  <span className="text-xs text-[#CBD5E1] font-sans">{dim.interpretation(dim.count)}</span>
                </div>
                {isExpanded && dim.count > 0 && dim.renderExpanded()}
              </div>
            );
          })}
        </div>
      </section>

      {/* Architecture Decision */}
      {verdict && (
        <section aria-labelledby="architecture-decision-heading" className="p-4 sm:p-5 rounded-xl space-y-3.5 bg-gradient-to-b from-[#0D1220]/90 to-[#070A12]/95 backdrop-blur-xl border border-white/[0.08]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-white/[0.08]">
            <div>
              <span className="text-[9.5px] font-mono font-bold text-[#818CF8] uppercase tracking-widest block">
                ARCHITECTURE DECISION
              </span>
              <h3 id="architecture-decision-heading" className="font-mono text-sm font-bold text-[#F8FAFC] mt-0.5">
                CONFORMANCE VERDICT
              </h3>
            </div>
            <span className={`px-2.5 py-0.5 rounded text-xs font-mono font-bold uppercase border ${verdict.tone} ${verdict.toneBorder} ${verdict.toneBg}`}>
              {verdict.label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg space-y-1 bg-[#0A0D14] border border-white/[0.08]">
              <span className="text-[9.5px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">WHY</span>
              <p className="text-[#CBD5E1] font-sans leading-relaxed text-[11.5px]">{verdict.why}</p>
            </div>
            <div className="p-3 rounded-lg space-y-1 bg-[#0A0D14] border border-white/[0.08]">
              <span className="text-[9.5px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">WHAT CHANGED</span>
              <p className="text-[#CBD5E1] font-sans leading-relaxed text-[11.5px]">{verdict.whatChanged}</p>
            </div>
            <div className="p-3 rounded-lg space-y-1 bg-[#0A0D14] border border-white/[0.08]">
              <span className="text-[9.5px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">WHAT SHOULD BE REVIEWED</span>
              <p className="text-[#CBD5E1] font-sans leading-relaxed text-[11.5px]">{verdict.whatShouldReview}</p>
            </div>
            <div className="p-3 rounded-lg space-y-1 bg-[#0A0D14] border border-white/[0.08]">
              <span className="text-[9.5px] font-mono font-bold text-[#64748B] uppercase tracking-wider block">NEXT ACTION</span>
              <p className="text-[#F8FAFC] font-sans font-medium leading-relaxed text-[11.5px]">{verdict.nextAction}</p>
            </div>
          </div>

          <p className="text-[10px] font-mono text-[#64748B] uppercase tracking-wider pt-0.5">
            STATIC ANALYSIS ONLY &mdash; This verdict evaluates indexed dependency boundaries. Runtime, integration, and business-logic correctness are outside scope.
          </p>
        </section>
      )}
    </div>
  );
};
