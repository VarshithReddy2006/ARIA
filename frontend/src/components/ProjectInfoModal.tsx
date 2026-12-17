import React, { useEffect, useState } from 'react';
import { ExternalLink, Info, X } from 'lucide-react';

type InfoTab = 'about' | 'limits' | 'faq';

const FAQS = [
  {
    q: 'Where are my API keys stored?',
    a: 'Keys are saved only in your browser localStorage and sent directly to your local backend. Clicking Run with Docker writes them to your local .env file.',
  },
  {
    q: 'Does ARIA work without an LLM key?',
    a: 'Repository cloning, Tree-sitter AST parsing, dependency graphs, and reading paths work locally. Grounded Chat, Issue Fix Plans, and PR Summaries require a Gemini or NVIDIA key.',
  },
  {
    q: 'When should I use ZIP upload instead of a GitHub URL?',
    a: 'Use ZIP upload for local, private, or unpushed repositories to skip remote git cloning.',
  },
  {
    q: 'Can I run ARIA completely offline?',
    a: 'AST parsing, NetworkX graphs, and ONNX BGE embeddings run locally in Docker or Python; LLM answers require Gemini or NVIDIA NIM API access.',
  },
] as const;

export const ProjectInfoModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<InfoTab>('about');

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: InfoTab }>).detail;
      setTab(detail?.tab ?? 'about');
      setOpen(true);
    };
    window.addEventListener('aria-open-project-info', onOpen);
    return () => window.removeEventListener('aria-open-project-info', onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-info-title"
        className="w-full max-w-2xl bg-[#080A0F] border border-[#20242D] rounded-xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#20242D]">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 text-[#737DFF]" aria-hidden="true" />
            <h2
              id="project-info-title"
              className="font-sans text-base font-semibold text-[#F4F5F7] tracking-tight"
            >
              About ARIA — Repository Intelligence
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close About ARIA dialog"
            onClick={() => setOpen(false)}
            className="p-1.5 text-[#818895] hover:text-[#F4F5F7] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-6 px-6 pt-3 border-b border-[#20242D] font-mono text-xs uppercase tracking-[0.12em]">
          {(
            [
              { id: 'about', label: 'About & Builder' },
              { id: 'limits', label: 'Strengths & Limits' },
              { id: 'faq', label: 'FAQ' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-[#737DFF] text-[#F4F5F7]'
                  : 'border-transparent text-[#818895] hover:text-[#C3C7D0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 text-sm text-[#C3C7D0]">
          {tab === 'about' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#737DFF] mb-1.5">
                  What ARIA Does
                </h3>
                <p className="leading-relaxed">
                  ARIA transforms any GitHub repository or ZIP archive into a searchable engineering
                  workspace—combining Tree-sitter AST parsing, NetworkX call &amp; dependency graphs,
                  and local ONNX BGE embeddings to power grounded Q&amp;A, onboarding reading paths,
                  issue fix plans, PR reviews, and change impact analysis.
                </p>
              </div>

              <div className="pt-3 border-t border-[#20242D] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#818895] block">
                    Built By
                  </span>
                  <span className="font-sans text-sm font-medium text-[#F4F5F7]">
                    Varshith Reddy
                  </span>
                </div>
                <div className="flex items-center gap-5 font-mono text-xs">
                  <a
                    href="https://github.com/VarshithReddy2006/ARIA"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#C3C7D0] hover:text-[#F4F5F7] underline underline-offset-4 decoration-white/25"
                  >
                    <span>GitHub Repo</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <a
                    href="https://github.com/VarshithReddy2006"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#C3C7D0] hover:text-[#F4F5F7] underline underline-offset-4 decoration-white/25"
                  >
                    <span>Profile</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {tab === 'limits' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.04] p-4 space-y-2">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-300">
                  Strengths (Positives)
                </h3>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#C3C7D0] list-disc pl-4">
                  <li>Local-first &amp; Docker-ready with Bring-Your-Own-Key (BYOK) support.</li>
                  <li>Deterministic Tree-sitter AST + NetworkX dependency &amp; call graphs.</li>
                  <li>Line-level grounded citations across Chat, Issues, PR Review, and Impact.</li>
                  <li>Works with both public GitHub URLs and local ZIP archives.</li>
                </ul>
              </div>

              <div className="rounded-lg border border-amber-400/20 bg-amber-500/[0.04] p-4 space-y-2">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-300">
                  Known Limits (Flaws)
                </h3>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#C3C7D0] list-disc pl-4">
                  <li>Very large repositories take longer to chunk and embed on CPU-only machines.</li>
                  <li>Static AST parsing can miss dynamic runtime reflection or metaprogramming.</li>
                  <li>LLM answer quality and throughput depend on your Gemini/NVIDIA API quota.</li>
                  <li>One-click Docker launch requires Docker Desktop running on the host.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'faq' && (
            <div className="space-y-3">
              {FAQS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-lg border border-[#20242D] bg-[#06070B] p-3.5 space-y-1"
                >
                  <p className="font-sans text-xs sm:text-sm font-medium text-[#F4F5F7]">
                    {item.q}
                  </p>
                  <p className="font-sans text-xs text-[#818895] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectInfoModal;
