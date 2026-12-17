/**
 * IssueMapper — ARIA Issue Intelligence & Engineering Investigation Workspace
 *
 * 10/10 PRODUCTION UI/UX DESIGN SYSTEM:
 * - Canvas & Glass Cards: Deep Obsidian bg-[#080A0F]/60 border-white/[0.08]
 * - Electric Indigo / Violet: #6366F1 / #818CF8 (Primary Brand & Accent Glows)
 * - Emerald Vitality: #10B981 / #34D399 (Success, Pipeline Done, Safe/Local Change)
 * - Luminous Amber: #FFB800 / #FCD34D (Medium Complexity, Warnings, Investigation)
 * - Orchid / Purple: #A855F7 / #C084FC (Components, Domains, Structural Units)
 * - Vivid Rose: #FF4D6D / #FF758F (High Complexity, Breaking Impact, Bugs)
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { apiUrl, extractErrorMessage } from '../../lib/api';
import {
  AlertTriangle, ArrowRight, Loader2,
  Copy, Check, Sparkles, Layers, FileCode,
  SlidersHorizontal, Terminal, ArrowUpRight, ListChecks,
  CheckCircle2, Circle, ChevronDown, ChevronUp,
  FolderGit2, CornerDownRight, CheckSquare, Square,
  History, MessageSquareCode
} from 'lucide-react';
import { FilePath } from '../ui/FilePath';

// ── Types ───────────────────────────────────────────────────────────────────

export interface Step {
  step_number: number;
  description: string;
  files_to_modify: string[];
}

export interface Plan {
  issue_summary: string;
  issue_type: string;
  relevant_files: string[];
  affected_components: string[];
  implementation_plan: Step[];
  complexity: string;
  confidence: number;
  verified: boolean;
  sources: string[];
}

interface IssueMapperProps {
  repoName?: string;
}

type PipelineStageId = 'issue' | 'modules' | 'symbols' | 'dependencies' | 'impact' | 'plan';

interface PipelineStage {
  id: PipelineStageId;
  num: string;
  label: string;
}

const PIPELINE_STAGES: PipelineStage[] = [
  { id: 'issue', num: '01', label: 'ISSUE' },
  { id: 'modules', num: '02', label: 'MODULES' },
  { id: 'symbols', num: '03', label: 'SYMBOLS' },
  { id: 'dependencies', num: '04', label: 'DEPENDENCIES' },
  { id: 'impact', num: '05', label: 'IMPACT' },
  { id: 'plan', num: '06', label: 'PLAN' },
];

interface ModuleGroup {
  groupName: string;
  files: string[];
}

interface OpenGitHubIssue {
  number: number;
  title: string;
  html_url: string;
  body: string;
  labels: string[];
}

interface SavedIssueEntry {
  id: string;
  title: string;
  savedAt: string;
  plan: Plan;
  completedSteps: Record<number, boolean>;
}

function getIssueHistoryKey(repo: string): string {
  return `aria-issue-history:${(repo || 'default').trim().toLowerCase()}`;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function groupModules(files: string[]): ModuleGroup[] {
  const groups: Record<string, string[]> = {};

  files.forEach((file) => {
    const parts = file.replace(/\\/g, '/').split('/');
    let group = 'CORE / ROOT REPOSITORY';
    if (parts.length > 1) {
      const top = parts[0].toLowerCase();
      if (top === 'services' || top === 'service') group = 'SERVICES';
      else if (top === 'packages' || top === 'pkg') group = `PACKAGES / ${parts[1]?.toUpperCase() || 'COMMON'}`;
      else if (top === 'apps' || top === 'frontend' || top === 'web') group = `FRONTEND / ${parts[1]?.toUpperCase() || 'CLIENT'}`;
      else if (top === 'backend' || top === 'api' || top === 'routers') group = 'API LAYER / BACKEND';
      else if (top === 'models' || top === 'schema' || top === 'db' || top === 'database') group = 'DATA & MODELS';
      else if (top === 'tests' || top === 'test') group = 'TEST SUITE';
      else group = top.toUpperCase();
    }
    if (!groups[group]) groups[group] = [];
    groups[group].push(file);
  });

  return Object.entries(groups).map(([groupName, files]) => ({ groupName, files }));
}

function getImpactInterpretation(plan: Plan) {
  const fileCount = plan.relevant_files.length;
  const compCount = plan.affected_components.length;
  const complexity = plan.complexity.toLowerCase();

  if (complexity === 'high' || fileCount > 8 || compCount > 3) {
    return {
      label: 'HIGH CHANGE SURFACE',
      badgeClass: 'text-[#FF758F] border-[#FF4D6D]/30 bg-[#FF4D6D]/12',
      description: 'Static analysis indicates affected modules span multiple repository subsystems. Modifications will require multi-component integration testing and review of downstream consumers before release.',
    };
  } else if (complexity === 'medium' || fileCount > 3 || compCount > 1) {
    return {
      label: 'MODERATE CHANGE SURFACE',
      badgeClass: 'text-[#D8AE47] border-[#FFB800]/30 bg-[#FFB800]/12',
      description: 'Strongly inferred from repository graph: affected modules are concentrated across related service boundaries. Review downstream callers and verify interface contracts remain backwards-compatible.',
    };
  } else {
    return {
      label: 'LOCALIZED CHANGE SURFACE',
      badgeClass: 'text-[#35D3A0] border-[#10B981]/30 bg-[#10B981]/12',
      description: 'Static analysis indicates targeted modification isolated to specific file scopes. Minimal risk of cross-domain regression side effects.',
    };
  }
}

// ── Main Component ─────────────────────────────────────────────────────────

export const IssueMapper: React.FC<IssueMapperProps> = ({ repoName }) => {
  const [selectedRepo, setSelectedRepo] = useState(() => {
    if (repoName) return repoName;
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const owner = urlParams.get('owner');
      const repo = urlParams.get('repo');
      if (owner && repo) return `${owner}/${repo}`;
      const stored = localStorage.getItem('activeRepo');
      if (stored) return stored;
    }
    return '';
  });

  const [recentRepos, setRecentRepos] = useState<{ name: string }[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(-1);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedPlan, setCopiedPlan] = useState(false);
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [isCommandExpanded, setIsCommandExpanded] = useState(true);
  const [selectedModuleFile, setSelectedModuleFile] = useState<string | null>(null);
  const [openIssues, setOpenIssues] = useState<OpenGitHubIssue[]>([]);
  const [loadingOpenIssues, setLoadingOpenIssues] = useState(false);
  const [issueHistory, setIssueHistory] = useState<SavedIssueEntry[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Sync selectedRepo with repoName prop changes
  useEffect(() => {
    if (repoName && repoName !== selectedRepo) {
      setSelectedRepo(repoName);
      setPlan(null);
      setCompletedSteps({});
      setErrorMsg('');
      setActiveStageIdx(-1);
      setIsCommandExpanded(true);
      setSelectedModuleFile(null);
    }
  }, [repoName]);

  // Sync global active-repo events
  useEffect(() => {
    const handleRepoChanged = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail && customEvent.detail !== selectedRepo) {
        setSelectedRepo(customEvent.detail);
        setPlan(null);
        setCompletedSteps({});
        setErrorMsg('');
        setActiveStageIdx(-1);
        setIsCommandExpanded(true);
        setSelectedModuleFile(null);
      }
    };
    window.addEventListener('active-repo-changed', handleRepoChanged);
    return () => window.removeEventListener('active-repo-changed', handleRepoChanged);
  }, [selectedRepo]);

  // Fetch open GitHub issues & load saved issue history for selectedRepo
  useEffect(() => {
    if (!selectedRepo || typeof window === 'undefined') {
      setOpenIssues([]);
      setIssueHistory([]);
      return;
    }

    try {
      const raw = localStorage.getItem(getIssueHistoryKey(selectedRepo));
      setIssueHistory(raw ? JSON.parse(raw) : []);
    } catch {
      setIssueHistory([]);
    }

    const [owner, repo] = selectedRepo.split('/');
    if (!owner || !repo || owner.toLowerCase() === 'local') {
      setOpenIssues([]);
      return;
    }

    let cancelled = false;
    setLoadingOpenIssues(true);
    fetch(apiUrl(`/api/v1/issues/open?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&limit=6`))
      .then((res) => (res.ok ? res.json() : { issues: [] }))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.issues)) {
          setOpenIssues(data.issues);
        }
      })
      .catch(() => {
        if (!cancelled) setOpenIssues([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingOpenIssues(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRepo]);

  // Fetch recent repositories
  useEffect(() => {
    fetch(apiUrl('/api/v1/repos'))
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setRecentRepos(data);
      })
      .catch(() => {});
  }, []);

  // Keyboard Shortcuts: '/' focuses Command Center, 'Ctrl+Enter' submits
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement !== titleRef.current &&
        document.activeElement !== descriptionRef.current &&
        !(document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        titleRef.current?.focus();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        if (title.trim() && selectedRepo.trim() && !isLoading) {
          e.preventDefault();
          handleMapIssue();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [title, description, selectedRepo, isLoading]);

  // Execute Mapping Pipeline
  const handleMapIssue = async (e?: React.FormEvent, overrideTitle?: string, overrideDesc?: string) => {
    if (e) e.preventDefault();
    const effectiveTitle = (overrideTitle ?? title).trim();
    const effectiveDesc = (overrideDesc ?? description).trim();
    if (!effectiveTitle || !selectedRepo.trim() || isLoading) return;

    if (overrideTitle !== undefined) setTitle(overrideTitle);
    if (overrideDesc !== undefined) setDescription(overrideDesc);

    const [owner, repo] = selectedRepo.split('/');
    if (!owner || !repo) {
      setErrorMsg('Invalid repository target. Please format as owner/repo.');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    setPlan(null);
    setCompletedSteps({});
    setSelectedModuleFile(null);
    setShowHistory(false);
    setActiveStageIdx(0);

    // Progressive stage simulation
    const stageTimers: NodeJS.Timeout[] = [];
    PIPELINE_STAGES.forEach((_, idx) => {
      if (idx > 0) {
        stageTimers.push(
          setTimeout(() => {
            setActiveStageIdx((prev) => (prev < idx ? idx : prev));
          }, idx * 600)
        );
      }
    });

    try {
      const res = await fetch(apiUrl('/api/v1/issues/map'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: selectedRepo,
          repo_name: selectedRepo,
          title: effectiveTitle,
          issue_title: effectiveTitle,
          description: effectiveDesc,
          issue_description: effectiveDesc,
          owner,
        }),
      });

      stageTimers.forEach((t) => clearTimeout(t));

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errorData) || `Issue mapping failed with status ${res.status}`);
      }

      const data: Plan = await res.json();
      setPlan(data);
      setActiveStageIdx(5); // Stage 06: PLAN completed
      setIsCommandExpanded(false); // Collapse command center to focus on results

      // Persist in per-repo Issue History
      if (typeof window !== 'undefined' && selectedRepo) {
        const entryId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const entry: SavedIssueEntry = {
          id: entryId,
          title: data.issue_summary || effectiveTitle,
          savedAt: new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
          plan: data,
          completedSteps: {},
        };
        setActiveHistoryId(entryId);
        setIssueHistory((prev) => {
          const next = [entry, ...prev.filter((h) => h.title !== entry.title)].slice(0, 15);
          try {
            localStorage.setItem(getIssueHistoryKey(selectedRepo), JSON.stringify(next));
          } catch {
            // ignore storage quota errors
          }
          return next;
        });
      }

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } catch (err: any) {
      stageTimers.forEach((t) => clearTimeout(t));
      setErrorMsg(extractErrorMessage(err));
      setActiveStageIdx(-1);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleStep = (stepNum: number) => {
    setCompletedSteps((prev) => {
      const next = { ...prev, [stepNum]: !prev[stepNum] };
      if (activeHistoryId && selectedRepo && typeof window !== 'undefined') {
        setIssueHistory((hist) => {
          const updated = hist.map((item) =>
            item.id === activeHistoryId ? { ...item, completedSteps: next } : item
          );
          try {
            localStorage.setItem(getIssueHistoryKey(selectedRepo), JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
      }
      return next;
    });
  };

  const handleCopyMarkdownPlan = () => {
    if (!plan) return;
    const lines = [
      `# ARIA Implementation Plan: ${plan.issue_summary}`,
      `**Repository:** ${selectedRepo}`,
      `**Complexity:** ${plan.complexity.toUpperCase()} | **Confidence:** ${plan.confidence <= 1 ? Math.round(plan.confidence * 100) : Math.round(plan.confidence)}%`,
      '',
      '## Target Files & Components',
      ...plan.relevant_files.map((f) => `- \`${f}\``),
      '',
      '## Execution Steps',
      ...plan.implementation_plan.map(
        (s) => `### Step ${s.step_number}\n${s.description}\n**Files:** ${s.files_to_modify.map((f) => `\`${f}\``).join(', ')}\n`
      ),
      '---',
      '*Compiled by ARIA Issue Intelligence*',
    ];
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(lines.join('\n'));
      setCopiedPlan(true);
      setTimeout(() => setCopiedPlan(false), 2000);
    }
  };

  const handleCopyFile = (filePath: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(filePath);
      setCopiedFile(filePath);
      setTimeout(() => setCopiedFile(null), 1500);
    }
  };

  const openInImpactAnalysis = (filePath: string, customQuery?: string) => {
    const queryText =
      customQuery ||
      (filePath
        ? `Refactor and assess downstream impact of ${filePath}`
        : plan?.issue_summary
          ? `Assess impact of resolving issue: ${plan.issue_summary}`
          : '');
    window.dispatchEvent(
      new CustomEvent('aria-open-impact', {
        detail: {
          repo: selectedRepo,
          path: filePath,
          file: filePath,
          query: queryText,
          source: 'issue-mapper',
        },
      })
    );
  };

  const openInChat = () => {
    if (!plan) return;
    const [owner, repo] = selectedRepo.split('/');
    const prompt = `I am resolving issue "${plan.issue_summary}" on ${selectedRepo}. Plan outlines ${plan.implementation_plan.length} steps across ${plan.relevant_files.join(', ')}. How should I start Step 1?`;
    window.dispatchEvent(
      new CustomEvent('aria-open-chat', {
        detail: { owner, repo, prompt, source: 'issue-mapper' },
      })
    );
  };

  const openStepInChat = (step: Step) => {
    if (!plan) return;
    const [owner, repo] = selectedRepo.split('/');
    const files = step.files_to_modify.length > 0 ? step.files_to_modify.join(', ') : plan.relevant_files.join(', ');
    const prompt = `Draft the code fix for Step ${step.step_number} of issue "${plan.issue_summary}" in ${selectedRepo}.\n\nStep requirement: ${step.description}\nTarget files: ${files}`;
    window.dispatchEvent(
      new CustomEvent('aria-open-chat', {
        detail: { owner, repo, prompt, source: 'issue-mapper-step' },
      })
    );
  };

  const handleLoadHistoryEntry = (entry: SavedIssueEntry) => {
    setPlan(entry.plan);
    setTitle(entry.title);
    setCompletedSteps(entry.completedSteps || {});
    setActiveHistoryId(entry.id);
    setShowHistory(false);
    setIsCommandExpanded(false);
    setErrorMsg('');
  };

  const moduleGroups = useMemo(() => {
    if (!plan) return [];
    return groupModules(plan.relevant_files);
  }, [plan]);

  const impactInterpretation = useMemo(() => {
    if (!plan) return null;
    return getImpactInterpretation(plan);
  }, [plan]);

  const completedCount = useMemo(() => {
    return Object.values(completedSteps).filter(Boolean).length;
  }, [completedSteps]);

  const canSubmit = !isLoading && Boolean(title.trim()) && Boolean(selectedRepo.trim());

  return (
    <div className="flex flex-col text-[#F5F7FA] min-w-0 space-y-6 font-sans">
      {/* ── 1. ISSUE WORKSPACE HEADER ───────────────────────────────────────── */}
      <header className="min-w-0 pb-4 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 max-w-2xl space-y-1">
            <h2 className="text-xl sm:text-2xl font-sans font-bold text-[#F4F5F7]">
              Issues
            </h2>
            <p className="text-sm text-[#818895] leading-relaxed font-sans">
              Map a bug report, error trace, or GitHub issue to the affected files and a step-by-step fix plan.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
            {issueHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-sans font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showHistory
                    ? 'border-[#38BDF8] bg-[#737DFF]/[0.10] text-white'
                    : 'border-white/[0.08] bg-[#080A0F]/60 text-[#C3C7D0] hover:text-white hover:border-slate-500'
                }`}
              >
                <History className="h-3.5 w-3.5 text-[#737DFF]" />
                <span>History ({issueHistory.length})</span>
              </button>
            )}

            <div className="px-3 py-1.5 rounded-lg bg-[#080A0F]/60 border border-white/[0.08] text-xs font-mono text-[#C3C7D0] flex items-center gap-2">
              <span className="text-[#737DFF] font-semibold">Repo:</span>
              <span className="text-[#F4F5F7]">{selectedRepo || 'None selected'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* ── SAVED ISSUE HISTORY PANEL ──────────────────────────────────────── */}
      {showHistory && (
        <section className="p-5 rounded-xl border border-white/[0.08] bg-[#080A0F]/60 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
            <div>
              <h3 className="text-sm font-sans font-semibold text-[#F4F5F7]">
                Mapped Issue History
              </h3>
              <p className="text-xs font-sans text-[#818895] mt-0.5">
                Revisit previously analyzed issues for {selectedRepo}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs font-sans px-3 py-1.5 rounded-lg border border-white/[0.08] text-[#C3C7D0] hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {issueHistory.map((entry) => {
              const doneCount = Object.values(entry.completedSteps || {}).filter(Boolean).length;
              const totalSteps = entry.plan.implementation_plan.length;
              const isCurrent = entry.id === activeHistoryId;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => handleLoadHistoryEntry(entry)}
                  className={`p-4 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
                    isCurrent
                      ? 'border-[#737DFF] bg-[#737DFF]/[0.08]'
                      : 'border-white/[0.08] bg-transparent hover:border-slate-500'
                  }`}
                >
                  <span className="text-sm font-sans font-semibold text-[#F4F5F7] line-clamp-2">
                    {entry.title}
                  </span>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#818895] w-full pt-2 border-t border-white/[0.07]">
                    <span>{entry.plan.relevant_files.length} files · {doneCount}/{totalSteps} done</span>
                    <span>{entry.savedAt}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ── 2. ISSUE INPUT FORM (COLLAPSIBLE) ──────────────────────────────── */}
      <div className="rounded-xl border border-white/[0.08] bg-[#080A0F]/60 overflow-hidden transition-all">
        {/* Title Bar */}
        <div
          onClick={() => setIsCommandExpanded((p) => !p)}
          className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-transparent border-b border-white/[0.07] cursor-pointer select-none hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center gap-2.5 font-sans text-sm">
            <Terminal className="h-4 w-4 text-[#737DFF]" />
            <span className="font-semibold text-[#F4F5F7]">
              Map an Issue
            </span>
            {plan && !isCommandExpanded && (
              <span className="text-xs font-mono text-[#818895] truncate max-w-md hidden sm:inline">
                &mdash; {title}
              </span>
            )}
          </div>

          <div className="flex items-center">
            {isCommandExpanded ? <ChevronUp className="h-4 w-4 text-[#818895]" /> : <ChevronDown className="h-4 w-4 text-[#818895]" />}
          </div>
        </div>

        {/* Input Form Body */}
        {isCommandExpanded && (
          <form onSubmit={handleMapIssue} className="p-4 sm:p-6 space-y-4 font-sans">
            {/* Title / Issue URL */}
            <div className="space-y-1.5">
              <label htmlFor="issue-title-input" className="text-xs font-semibold text-[#C3C7D0] block">
                Issue Title or GitHub URL
              </label>
              <input
                id="issue-title-input"
                ref={titleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Fix CSRF protection or https://github.com/owner/repo/issues/123"
                required
                className="w-full bg-[#06070B] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-[#F4F5F7] placeholder-[#64748B] focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8] focus-visible:outline-none transition-all"
              />
            </div>

            {/* Description / Trace */}
            <div className="space-y-1.5">
              <label htmlFor="issue-desc-input" className="text-xs font-semibold text-[#C3C7D0] block">
                Description, Error Trace, or Logs
              </label>
              <textarea
                id="issue-desc-input"
                ref={descriptionRef}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Paste stack trace, reproduction details, logs, or requirements..."
                rows={4}
                className="w-full bg-[#06070B] border border-white/[0.08] rounded-lg p-3.5 text-sm text-[#F4F5F7] placeholder-[#64748B] focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8] focus-visible:outline-none transition-all font-sans resize-y"
              />
            </div>

            {/* Submit Action Row */}
            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                disabled={!canSubmit}
                className="px-5 py-2.5 rounded-lg bg-[#737DFF] hover:bg-[#9199FF] text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Analyzing…</span>
                  </>
                ) : (
                  <>
                    <span>Map Issue &amp; Analyze</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* ── 3. ANALYSIS PIPELINE (ONLY WHILE LOADING) ───────────────────────── */}
      {isLoading && (
        <div className="p-4 bg-[#080A0F]/60 border border-white/[0.08] rounded-xl space-y-3">
        <div className="flex items-center justify-between text-[11px] font-mono text-[#818895] uppercase tracking-wider">
          <span className="font-bold text-[#737DFF]">ANALYSIS PIPELINE</span>
          <span className={isLoading ? 'text-[#737DFF] font-bold' : plan ? 'text-[#35D3A0] font-bold' : 'text-[#818895]'}>
            {isLoading ? 'EXECUTING PIPELINE…' : plan ? 'PIPELINE COMPLETE' : 'STANDBY'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {PIPELINE_STAGES.map((stg, idx) => {
            const isDone = plan ? true : activeStageIdx > idx;
            const isActive = isLoading && activeStageIdx === idx;

            return (
              <div
                key={stg.id}
                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 font-mono text-xs transition-all ${
                  isDone
                    ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#35D3A0] shadow-[0_0_12px_rgba(16,185,129,0.12)]'
                    : isActive
                    ? 'bg-[#6366F1]/20 border-[#818CF8] text-white shadow-[0_0_16px_rgba(99,102,241,0.25)]'
                    : 'bg-[#07090E] border-white/[0.06] text-[#818895]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`text-[10px] font-bold shrink-0 ${isDone ? 'text-[#35D3A0]' : isActive ? 'text-[#737DFF]' : 'text-[#818895]'}`}>
                    {stg.num}
                  </span>
                  <span className="font-semibold truncate text-[11px]">
                    {stg.label}
                  </span>
                </div>

                {isDone ? (
                  <Check className="h-4 w-4 text-[#35D3A0] shrink-0" />
                ) : isActive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#737DFF] shrink-0" />
                ) : (
                  <Circle className="h-2 w-2 text-zinc-700 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
        </div>
      )}

      {/* ── OPEN GITHUB ISSUES PICKER (WHEN IDLE) ──────────────────────────── */}
      {!plan && !isLoading && !showHistory && (loadingOpenIssues || openIssues.length > 0) && (
        <section className="p-5 rounded-xl border border-white/[0.08] bg-[#080A0F]/60 space-y-3.5">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.07]">
            <div>
              <h3 className="text-sm font-sans font-semibold text-[#F4F5F7]">
                Open GitHub Issues
              </h3>
              <p className="text-xs font-sans text-[#818895] mt-0.5">
                Click any open issue from {selectedRepo} to map affected files and a fix plan.
              </p>
            </div>
            {loadingOpenIssues && (
              <Loader2 className="h-4 w-4 animate-spin text-[#737DFF]" />
            )}
          </div>

          {openIssues.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {openIssues.map((gh) => (
                <button
                  key={gh.number}
                  type="button"
                  onClick={() => handleMapIssue(undefined, gh.title, gh.body || gh.html_url)}
                  className="p-3.5 rounded-lg border border-white/[0.08] bg-transparent hover:border-[#737DFF] text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-sans font-medium text-[#F4F5F7] line-clamp-2">
                      {gh.title}
                    </span>
                    <span className="text-xs font-mono text-[#737DFF] shrink-0">
                      #{gh.number}
                    </span>
                  </div>
                  {gh.labels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {gh.labels.slice(0, 3).map((lbl) => (
                        <span
                          key={lbl}
                          className="px-2 py-0.5 rounded bg-[#080A0F]/60 border border-white/[0.08] text-[11px] font-sans text-[#C3C7D0]"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── ERROR ALERT ────────────────────────────────────────────────────── */}
      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-[#FF4D6D]/40 bg-[#1A1118] flex items-start gap-3.5 text-xs"
        >
          <AlertTriangle className="h-5 w-5 text-[#FF4D6D] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5 font-mono">
            <span className="font-bold text-[#FF758F] block text-sm">ISSUE MAPPING FAILED</span>
            <p className="text-[#E2E8F0] font-sans leading-relaxed text-xs">{errorMsg}</p>
            <button
              type="button"
              onClick={() => handleMapIssue()}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF4D6D]/20 hover:bg-[#FF4D6D]/30 text-[#FF758F] border border-[#FF4D6D]/40 text-xs font-bold uppercase transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      )}



      {/* ── RESULTS ACTIVE VIEWPORT ────────────────────────────────────────── */}
      {plan && (
        <div ref={resultsRef} className="space-y-6">
          {/* ── 4. ISSUE SUMMARY CARD ──────────────────────────────────────── */}
          <div className="p-5 sm:p-6 rounded-xl border border-white/[0.08] bg-[#080A0F]/60 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-sans font-semibold text-[#737DFF]">
                  Issue Summary
                </span>
                <span className="text-[11px] font-mono text-[#FF758F] uppercase px-2.5 py-0.5 rounded-md bg-[#FF4D6D]/10 border border-[#FF4D6D]/30 font-semibold">
                  {plan.issue_type || 'BUG'}
                </span>
              </div>
              {plan.affected_components && plan.affected_components.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {plan.affected_components.map((c, i) => (
                    <span key={i} className="px-2.5 py-0.5 rounded-md bg-transparent border border-white/[0.08] text-[#C3C7D0] text-xs font-sans">
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <h3 className="font-sans text-lg sm:text-xl font-semibold text-[#F4F5F7] leading-snug">
              {plan.issue_summary}
            </h3>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-lg bg-transparent border border-white/[0.07]">
                <span className="text-xl sm:text-2xl font-bold font-mono text-[#F4F5F7] block">
                  {plan.relevant_files.length}
                </span>
                <span className="text-xs font-sans text-[#818895] block mt-1">
                  Target Files
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-transparent border border-white/[0.07]">
                <span className="text-xl sm:text-2xl font-bold font-mono text-[#35D3A0] block">
                  {plan.confidence <= 1 ? Math.round(plan.confidence * 100) : Math.round(plan.confidence)}%
                </span>
                <span className="text-xs font-sans text-[#818895] block mt-1">
                  Confidence
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-transparent border border-white/[0.07]">
                <span className={`text-xl sm:text-2xl font-bold font-mono uppercase block ${
                  plan.complexity.toLowerCase() === 'high' ? 'text-[#FF758F]' : plan.complexity.toLowerCase() === 'medium' ? 'text-[#D8AE47]' : 'text-[#35D3A0]'
                }`}>
                  {plan.complexity || 'LOW'}
                </span>
                <span className="text-xs font-sans text-[#818895] block mt-1">
                  Complexity
                </span>
              </div>
            </div>
          </div>

          {/* ── 5. MODULAR GRID: AFFECTED FILES + BLAST RADIUS ─────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Module: Affected Files */}
            <section className="lg:col-span-7 p-5 rounded-xl border border-white/[0.08] bg-[#080A0F]/60 space-y-4">
              <div className="pb-3 border-b border-white/[0.07]">
                <h4 className="font-sans text-sm font-semibold text-[#F4F5F7] flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#737DFF]" />
                  Affected Files ({plan.relevant_files.length})
                </h4>
              </div>

              <div className="space-y-4">
                {moduleGroups.map((group, gIdx) => (
                  <div key={gIdx} className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-sans font-medium text-[#818895]">
                      <FolderGit2 className="h-3.5 w-3.5 text-[#737DFF]" />
                      <span>{group.groupName}</span>
                    </div>

                    <div className="space-y-2">
                      {group.files.map((file, fIdx) => {
                        const isSelected = selectedModuleFile === file;
                        const isCopied = copiedFile === file;

                        return (
                          <div
                            key={fIdx}
                            onClick={() => setSelectedModuleFile(isSelected ? null : file)}
                            className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 text-xs font-mono ${
                              isSelected
                                ? 'bg-[#737DFF]/[0.08] border-[#737DFF]'
                                : 'bg-transparent border-white/[0.07] hover:border-slate-500/70'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileCode className="h-4 w-4 text-[#737DFF] shrink-0" />
                              <FilePath
                                path={file}
                                tone="primary"
                                size="sm"
                                active={isSelected}
                                className="min-w-0 font-medium"
                              />
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyFile(file);
                                }}
                                className="text-[#818895] hover:text-white p-1.5 rounded transition-colors cursor-pointer"
                                title="Copy file path"
                              >
                                {isCopied ? <Check className="h-3.5 w-3.5 text-[#35D3A0]" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openInImpactAnalysis(file);
                                }}
                                className="px-2.5 py-1 rounded bg-[#080A0F]/60 border border-white/[0.08] text-[#C3C7D0] hover:text-white hover:border-[#818CF8] flex items-center gap-1 font-sans text-xs transition-colors cursor-pointer"
                              >
                                <span>Impact</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Right Module: Scope & Blast Radius */}
            <section className="lg:col-span-5 p-5 rounded-xl border border-white/[0.08] bg-[#080A0F]/60 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                <h4 className="font-sans text-sm font-semibold text-[#F4F5F7] flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#737DFF]" />
                  Blast Radius &amp; Scope
                </h4>
                <button
                  type="button"
                  onClick={() =>
                openInImpactAnalysis(
                  plan.relevant_files[0] || '',
                  plan.issue_summary
                    ? `Assess impact of resolving "${plan.issue_summary}" across ${plan.relevant_files.slice(0, 3).join(', ')}`
                    : undefined
                )
              }
                  className="text-xs font-sans font-medium text-[#737DFF] hover:text-[#A5B4FC] flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>Full Impact</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 font-mono">
                <div className="p-3 bg-transparent border border-white/[0.07] rounded-lg">
                  <span className="text-lg font-bold text-[#F4F5F7] block">{plan.relevant_files.length}</span>
                  <span className="text-[11px] font-sans text-[#818895] block mt-0.5">Affected Files</span>
                </div>
                <div className="p-3 bg-transparent border border-white/[0.07] rounded-lg">
                  <span className="text-lg font-bold text-[#C084FC] block">{plan.affected_components.length || 1}</span>
                  <span className="text-[11px] font-sans text-[#818895] block mt-0.5">Components</span>
                </div>
                <div className="p-3 bg-transparent border border-white/[0.07] rounded-lg">
                  <span className="text-lg font-bold text-[#F4F5F7] block">{plan.implementation_plan.length}</span>
                  <span className="text-[11px] font-sans text-[#818895] block mt-0.5">Action Steps</span>
                </div>
                <div className="p-3 bg-transparent border border-white/[0.07] rounded-lg">
                  <span className={`text-lg font-bold uppercase block ${
                    plan.complexity.toLowerCase() === 'high' ? 'text-[#FF758F]' : plan.complexity.toLowerCase() === 'medium' ? 'text-[#D8AE47]' : 'text-[#35D3A0]'
                  }`}>
                    {plan.complexity === 'high' ? 'HIGH' : plan.complexity === 'medium' ? 'MODERATE' : 'LOW'}
                  </span>
                  <span className="text-[11px] font-sans text-[#818895] block mt-0.5">Blast Radius</span>
                </div>
              </div>

              {impactInterpretation && (
                <div className="p-3.5 bg-transparent border border-white/[0.07] rounded-lg space-y-2">
                  <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border inline-block ${impactInterpretation.badgeClass}`}>
                    {impactInterpretation.label}
                  </span>
                  <p className="text-xs sm:text-[13px] text-[#C3C7D0] font-sans leading-relaxed">
                    {impactInterpretation.description}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* ── 9. IMPLEMENTATION PLAN (VERTICAL TIMELINE WITH CHECKBOXES) ───── */}
          <section className="p-5 sm:p-6 rounded-xl border border-white/[0.08] bg-[#080A0F]/60 space-y-4  shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <div>
                <h4 className="font-mono text-xs sm:text-sm font-bold text-[#F4F5F7] uppercase tracking-wider flex items-center gap-2">
                  <ListChecks className="h-4 w-4 text-[#737DFF]" />
                  ACTION PLAN ({plan.implementation_plan.length} STEPS)
                </h4>
                <p className="text-xs text-[#818895] font-sans mt-0.5">
                  Ordered chronological steps compiled from static code relationships and AST references.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto font-mono text-xs">
                <span className="text-[#35D3A0] font-bold">
                  {completedCount} OF {plan.implementation_plan.length} COMPLETED
                </span>
              </div>
            </div>

            {/* Vertical Timeline */}
            <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-px before:bg-white/10">
              {plan.implementation_plan.map((step) => {
                const isChecked = Boolean(completedSteps[step.step_number]);

                return (
                  <div key={step.step_number} className="relative group">
                    {/* Node Dot */}
                    <div
                      onClick={() => handleToggleStep(step.step_number)}
                      className={`absolute -left-6 top-1 h-5 w-5 rounded-full border flex items-center justify-center cursor-pointer transition-all ${
                        isChecked
                          ? 'border-[#10B981] bg-[#10B981]/20 text-[#35D3A0] shadow-[0_0_8px_rgba(52,211,153,0.5)]'
                          : 'border-[#818CF8] bg-[#0A0D14] text-[#737DFF]'
                      }`}
                      title={isChecked ? 'Mark step as incomplete' : 'Mark step as completed'}
                    >
                      {isChecked ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#818CF8]" />
                      )}
                    </div>

                    {/* Step Card */}
                    <div
                      className={`p-4 sm:p-5 rounded-xl border transition-all space-y-3 font-mono ${
                        isChecked
                          ? 'bg-[#07090E]/60 border-white/[0.04] opacity-70'
                          : 'bg-[#07090E] border-white/[0.08] hover:border-[#818CF8]/40 hover:bg-[#0D1424] shadow-md'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-[10.5px] font-bold text-[#737DFF] uppercase tracking-wider">
                            STEP {String(step.step_number).padStart(2, '0')}
                          </span>
                          <span className="text-[10px] text-[#818895]">·</span>
                          <span className="text-[10.5px] text-[#818895]">
                            {step.files_to_modify.length} FILE TARGET{step.files_to_modify.length === 1 ? '' : 'S'}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openStepInChat(step)}
                            className="flex items-center gap-1 text-[11px] font-sans font-medium text-[#737DFF] hover:text-white transition-colors cursor-pointer"
                            title="Draft fix for this step in Chat"
                          >
                            <MessageSquareCode className="h-3.5 w-3.5" />
                            <span>Draft Fix</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStep(step.step_number)}
                            className="flex items-center gap-1.5 text-[11px] text-[#818895] hover:text-white uppercase transition-colors cursor-pointer"
                          >
                            {isChecked ? (
                              <>
                                <CheckSquare className="h-4 w-4 text-[#35D3A0]" />
                                <span className="text-[#35D3A0] font-bold">DONE</span>
                              </>
                            ) : (
                              <>
                                <Square className="h-4 w-4" />
                                <span>MARK DONE</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Description */}
                      <p className={`text-sm font-sans leading-relaxed ${isChecked ? 'text-[#818895] line-through' : 'text-[#F4F5F7]'}`}>
                        {step.description}
                      </p>

                      {/* Files to modify */}
                      {step.files_to_modify && step.files_to_modify.length > 0 && (
                        <div className="pt-2.5 border-t border-white/[0.07] flex items-center gap-2 flex-wrap text-xs">
                          <CornerDownRight className="h-3.5 w-3.5 text-[#818895] shrink-0" />
                          <span className="text-[10px] text-[#818895] uppercase">FILES:</span>
                          {step.files_to_modify.map((f, fIdx) => (
                            <button
                              key={fIdx}
                              type="button"
                              onClick={() => openInImpactAnalysis(f)}
                              className="px-2.5 py-1 rounded-md bg-transparent border border-white/[0.08] text-[#C3C7D0] hover:text-white hover:border-[#818CF8] text-xs flex items-center gap-1 transition-colors cursor-pointer"
                              title="Inspect impact of this file"
                            >
                              <span>{f}</span>
                              <ArrowUpRight className="h-3 w-3 text-[#737DFF]" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ── 10. PERSISTENT BOTTOM ACTION BAR ─────────────────────────────── */}
          <div className="p-4 bg-[#080A0F]/60 border border-white/[0.08] rounded-xl flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                openInImpactAnalysis(
                  plan.relevant_files[0] || '',
                  plan.issue_summary
                    ? `Assess impact of resolving "${plan.issue_summary}" across ${plan.relevant_files.slice(0, 3).join(', ')}`
                    : undefined
                )
              }
              className="px-5 py-2.5 rounded-lg bg-[#737DFF] hover:bg-[#9199FF] text-white text-sm font-semibold font-sans flex items-center gap-2 transition-colors focus-visible:outline-none cursor-pointer"
            >
              <span>View Impact Analysis</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={openInChat}
                className="px-4 py-2 rounded-lg bg-transparent hover:bg-white/[0.04] border border-white/[0.08] text-[#C3C7D0] hover:text-white text-xs font-sans font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-[#737DFF]" />
                <span>Open in Chat</span>
              </button>

              <button
                type="button"
                onClick={handleCopyMarkdownPlan}
                className="px-3.5 py-2 rounded-lg bg-transparent hover:bg-white/[0.04] border border-white/[0.08] text-[#C3C7D0] hover:text-white text-xs font-sans font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                {copiedPlan ? (
                  <>
                    <Check className="h-4 w-4 text-[#35D3A0]" />
                    <span className="text-[#35D3A0]">PLAN COPIED</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#737DFF]" />
                    <span>COPY PLAN</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IssueMapper;
