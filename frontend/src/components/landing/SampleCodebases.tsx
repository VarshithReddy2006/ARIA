import React from 'react';
import type { ExampleRepo } from '../../lib/useRepoAnalysis';

interface Props {
  repos: ExampleRepo[];
  disabled?: boolean;
  onSelect: (url: string) => void;
}

export const SampleCodebases: React.FC<Props> = ({ repos, disabled = false, onSelect }) => {
  if (repos.length === 0) return null;

  return (
    <section aria-label="Sample codebases" className="flex flex-wrap items-center justify-center gap-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#71717A]">
        SAMPLE CODEBASES
      </span>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {repos.slice(0, 3).map((repo) => (
          <button
            key={repo.name}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(repo.url)}
            title={repo.description}
            className="luxury-glass-card rounded-full px-3.5 py-1.5 font-mono text-xs text-[#E4E4E7] hover:text-white
                       disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {repo.name}
          </button>
        ))}
      </div>
    </section>
  );
};

export default SampleCodebases;
