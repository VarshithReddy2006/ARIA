/**
 * Canonical metadata for the analysis dashboard tabs.
 *
 * This is deliberately icon-free plain data so it can be imported by lightweight
 * consumers (the command palette) without pulling the dashboard's dependency
 * graph — and by the dashboard itself, which maps each id onto a Lucide icon.
 *
 * Tab ids are part of the `?tab=` URL contract. Do not rename them.
 */

export type AnalysisTabId =
  | 'analysis' | 'reading_path' | 'chat'
  | 'issues'
  | 'pr_intelligence' | 'impact_analysis';

export type AnalysisTabGroup = 'Understand' | 'Quality & Reliability' | 'History & Change';

export interface AnalysisTabMeta {
  id: AnalysisTabId;
  label: string;
  group: AnalysisTabGroup;
  /** Shown as the secondary line in the command palette. */
  description: string;
  /** Extra search terms so the palette matches intent, not just the label. */
  keywords: string[];
}

export const ANALYSIS_TABS: AnalysisTabMeta[] = [
  {
    id: 'analysis',
    label: 'Overview',
    group: 'Understand',
    description: 'Architecture summary, tech stack, and repository KPIs',
    keywords: ['summary', 'dashboard', 'kpi', 'stack', 'structure', 'home'],
  },
  {
    id: 'reading_path',
    label: 'Reading Path',
    group: 'Understand',
    description: 'Ranked onboarding order — read the right files first',
    keywords: ['onboarding', 'order', 'learn', 'tour', 'guide', 'study'],
  },
  {
    id: 'chat',
    label: 'Chat',
    group: 'Understand',
    description: 'Ask questions grounded in retrieval, cited file by file',
    keywords: ['ask', 'question', 'ai', 'assistant', 'rag', 'retrieval'],
  },
  {
    id: 'issues',
    label: 'Issues',
    group: 'Quality & Reliability',
    description: 'Map GitHub issues onto the files most likely responsible',
    keywords: ['bugs', 'github', 'tickets', 'triage'],
  },
  {
    id: 'pr_intelligence',
    label: 'PR Review',
    group: 'History & Change',
    description: 'Blast radius, risk scoring, cycle detection, and architecture drift for a PR',
    keywords: ['pull request', 'review', 'blast radius', 'diff', 'risk', 'drift', 'cycles', 'coupling'],
  },
  {
    id: 'impact_analysis',
    label: 'Impact',
    group: 'History & Change',
    description: 'Downstream propagation paths for a changed symbol',
    keywords: ['propagation', 'downstream', 'blast', 'affected', 'ripple'],
  },
];

/** Ordered group labels, used for grouping palette results. */
export const ANALYSIS_TAB_GROUPS: AnalysisTabGroup[] = [
  'Understand',
  'Quality & Reliability',
  'History & Change',
];

const TAB_IDS = new Set<string>(ANALYSIS_TABS.map((t) => t.id));

/** Narrows an arbitrary string to a known tab id. */
export function isAnalysisTabId(value: string | null | undefined): value is AnalysisTabId {
  return !!value && TAB_IDS.has(value);
}
