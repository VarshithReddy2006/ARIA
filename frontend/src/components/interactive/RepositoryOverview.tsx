import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  GitPullRequest,
  Layers3,
  MessageSquareCode,
  Package,
  Target,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { type Insight } from '../../lib/repoInsights';
import { groupTech } from '../../lib/techCategories';
import { type ComplexityResult } from '../../lib/repoMetrics';
import { deriveRepoBrief } from '../../lib/repoBrief';

export type OverviewTabTarget =
  | 'analysis'
  | 'reading_path'
  | 'chat'
  | 'issues'
  | 'pr_intelligence'
  | 'impact_analysis';

export interface ComponentRelationship {
  source: string;
  target: string;
  relationship_type: string;
  description: string;
}

export interface RepositoryOverviewProps {
  owner: string;
  repoSlug: string;
  repoName: string;
  summary: string;
  analysis: {
    structure: Record<string, string[]>;
    dependencies: string[];
    tech_stack: string[];
    metadata: Record<string, string>;
  };
  architecture: {
    summary: string;
    reading_order: string[];
    relationships: ComponentRelationship[];
  };
  complexity: ComplexityResult;
  primaryLanguage: string | null;
  readingMinutes: number;
  readingSteps: number;
  fileCount: number;
  directoryCount: number;
  dependencyCount: number;
  componentCount: number;
  entryPoints: string[];
  groupedEntryPoints: { name: string; paths: string[]; count: number }[];
  circularDependencies: string[][];
  insights: Insight[];
  indexedAt: number | null;
  onNavigateTab: (tab: OverviewTabTarget, file?: string | null) => void;
  onSelectFile?: (file: string) => void;
  onAskAboutFile?: (file: string) => void;
  onViewInGraph?: (file: string) => void;
}

export const RepositoryOverview: React.FC<RepositoryOverviewProps> = ({
  repoName,
  summary,
  analysis,
  architecture,
  complexity,
  primaryLanguage,
  readingMinutes,
  readingSteps,
  fileCount,
  directoryCount,
  dependencyCount,
  groupedEntryPoints,
  circularDependencies,
  onNavigateTab,
  onSelectFile,
}) => {
  const brief = useMemo(
    () =>
      deriveRepoBrief({
        repoName,
        summary: summary || architecture?.summary || '',
        techStack: analysis?.tech_stack || [],
        dependencies: analysis?.dependencies || [],
        structure: analysis?.structure || {},
        entryPoints: groupedEntryPoints.flatMap((g) => g.paths),
        relationships: architecture?.relationships || [],
      }),
    [repoName, summary, architecture, analysis, groupedEntryPoints],
  );

  const techGroups = useMemo(() => groupTech(analysis?.tech_stack || []), [analysis?.tech_stack]);

  const metrics = [
    { label: 'Files', value: fileCount.toLocaleString() },
    { label: 'Directories', value: directoryCount.toLocaleString() },
    { label: 'Dependencies', value: dependencyCount.toLocaleString() },
    { label: 'Language', value: primaryLanguage || '—' },
    { label: 'Complexity', value: complexity.label },
    { label: 'Read Time', value: readingSteps > 0 ? `~${readingMinutes}m` : '—' },
  ];

  const quickActions: {
    id: OverviewTabTarget;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'reading_path',
      title: 'Reading Path',
      description:
        readingSteps > 0
          ? `Follow ${readingSteps} ranked files (~${readingMinutes} min) to understand the codebase.`
          : 'Step-by-step onboarding order across key files.',
      icon: BookOpen,
    },
    {
      id: 'chat',
      title: 'Ask ARIA',
      description: 'Ask questions grounded in AST structure and retrieved source files.',
      icon: MessageSquareCode,
    },
    {
      id: 'pr_intelligence',
      title: 'PR Review',
      description: 'Evaluate merge risk, blast radius, cycles, and architecture drift for a PR.',
      icon: GitPullRequest,
    },
    {
      id: 'impact_analysis',
      title: 'Impact Analysis',
      description: 'Trace downstream files and symbols affected by changing a module.',
      icon: Target,
    },
    {
      id: 'issues',
      title: 'Issues',
      description: 'Map a GitHub issue or bug report to the files most likely responsible.',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-10 fade-up" aria-label="Repository Overview">
      {/* 1. Summary */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/90 p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-mono uppercase tracking-[0.14em] text-[#818CF8]">
            Repository Summary
          </h2>
          {circularDependencies.length > 0 && (
            <span className="text-xs font-mono text-[#FCD34D]">
              {circularDependencies.length} circular {circularDependencies.length === 1 ? 'dependency' : 'dependencies'}
            </span>
          )}
        </div>

        <p className="text-sm sm:text-[15px] text-[#F8FAFC] leading-relaxed font-sans">
          {brief.about}
        </p>

        {(brief.purpose || brief.primaryUse) && (
          <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {brief.purpose && (
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">
                  Purpose
                </span>
                <p className="text-[#CBD5E1] leading-relaxed">{brief.purpose}</p>
              </div>
            )}
            {brief.primaryUse && (
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">
                  Primary Use
                </span>
                <p className="text-[#CBD5E1] leading-relaxed">{brief.primaryUse}</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Tech Stack & Metrics */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0A0D14]/90 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Layers3 className="h-4 w-4 text-[#818CF8]" aria-hidden="true" />
          <h2 className="text-xs font-mono uppercase tracking-[0.14em] text-[#F8FAFC]">
            Tech Stack &amp; Metrics
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {metrics.map((m) => (
            <div key={m.label} className="rounded-lg bg-[#050608]/80 border border-white/[0.06] px-3 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748B]">{m.label}</div>
              <div className="text-sm sm:text-base font-mono font-semibold text-[#F8FAFC] mt-0.5 truncate" title={m.value}>
                {m.value}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-white/[0.06] space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
            <Package className="h-3.5 w-3.5 text-[#818CF8]" aria-hidden="true" />
            <span>Detected Stack</span>
          </div>

          {techGroups.length === 0 ? (
            <p className="text-xs text-[#64748B]">No specific frameworks or packages detected.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {techGroups.flatMap((g) => g.items).map((tech) => (
                <span
                  key={tech}
                  className="px-2.5 py-1 rounded-md text-xs font-mono text-[#CBD5E1] bg-[#050608] border border-white/[0.08]"
                >
                  {tech}
                </span>
              ))}
            </div>
          )}
        </div>

        {groupedEntryPoints.length > 0 && (
          <div className="pt-3 border-t border-white/[0.06] space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
              Entry Points ({groupedEntryPoints.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {groupedEntryPoints.slice(0, 6).map((ep) => (
                <button
                  key={ep.name}
                  type="button"
                  onClick={() => {
                    onSelectFile?.(ep.paths[0]);
                    onNavigateTab('reading_path', ep.paths[0]);
                  }}
                  title={ep.paths.join('\n')}
                  className="px-2.5 py-1 rounded-md text-xs font-mono text-[#F8FAFC] bg-[#050608] border border-white/[0.08] hover:border-[#818CF8]/50 transition-colors truncate max-w-xs"
                >
                  {ep.name}
                  {ep.count > 1 ? ` (${ep.count})` : ''}
                </button>
              ))}
              {groupedEntryPoints.length > 6 && (
                <span className="px-2 py-1 text-xs font-mono text-[#64748B]">
                  +{groupedEntryPoints.length - 6} more
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-xs font-mono uppercase tracking-[0.14em] text-[#94A3B8] px-1">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigateTab(action.id)}
                className="text-left rounded-xl border border-white/[0.08] bg-[#0A0D14]/90 hover:border-[#818CF8]/50 hover:bg-[#0D1220] p-4 transition-colors group flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC] group-hover:text-[#A5B4FC] transition-colors">
                      <Icon className="h-4 w-4 text-[#818CF8]" aria-hidden="true" />
                      <span>{action.title}</span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[#64748B] group-hover:text-[#818CF8] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{action.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default RepositoryOverview;
