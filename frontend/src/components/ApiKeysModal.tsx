import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Container,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiUrl,
  getApiHeaders,
  getCustomBackendUrl,
  setCustomBackendUrl,
} from '../lib/api';
import type { DockerStage, DockerStatusPayload } from '../lib/dockerRunner';
import {
  DEFAULT_NVIDIA_BASE_URL,
  EMPTY_BYOK_CONFIG,
  clearByokConfig,
  loadByokConfig,
  saveByokConfig,
  type ByokConfig,
} from '../lib/byokKeys';

interface KeyStatusResponse {
  github: 'header' | 'env' | 'missing';
  gemini: 'header' | 'env' | 'missing';
  nvidia: 'header' | 'env' | 'missing';
  llm_provider?: string;
  nvidia_base_url?: string;
}

const KEY_LINKS = {
  github: {
    label: 'Create GitHub Personal Access Token',
    url: 'https://github.com/settings/tokens',
  },
  gemini: {
    label: 'Get Gemini API Key (Google AI Studio)',
    url: 'https://aistudio.google.com/apikey',
  },
  nvidia: {
    label: 'Get NVIDIA NIM API Key',
    url: 'https://build.nvidia.com/settings/api-keys',
  },
  nvidiaModels: {
    label: 'Browse NVIDIA NIM Models',
    url: 'https://build.nvidia.com/explore/discover',
  },
} as const;

function StatusBadge({ status }: { status?: 'header' | 'env' | 'missing' }) {
  if (status === 'header') {
    return (
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 rounded border border-emerald-400/35 text-emerald-300 bg-emerald-500/10">
        Browser Key
      </span>
    );
  }
  if (status === 'env') {
    return (
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 rounded border border-white/20 text-[#CDCDCD] bg-white/5">
        Server .env
      </span>
    );
  }
  return (
    <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 rounded border border-white/10 text-[#888888]">
      Not Set
    </span>
  );
}

export const ApiKeysModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<ByokConfig>({ ...EMPTY_BYOK_CONFIG });
  const [showGithub, setShowGithub] = useState(false);
  const [showGemini, setShowGemini] = useState(false);
  const [showNvidia, setShowNvidia] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [serverStatus, setServerStatus] = useState<KeyStatusResponse | null>(null);
  const [dockerStatus, setDockerStatus] = useState<DockerStatusPayload | null>(null);
  const [dockerBusy, setDockerBusy] = useState(false);
  const [backendUrl, setBackendUrl] = useState('');
  const [backendConnected, setBackendConnected] = useState<boolean | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const testBackendHealth = useCallback(async (overrideUrl?: string) => {
    const base = (overrideUrl !== undefined ? overrideUrl : getCustomBackendUrl()).replace(/\/$/, '');
    const target = base ? `${base}/health` : apiUrl('/health');
    try {
      const resp = await fetch(target);
      setBackendConnected(resp.ok);
      return resp.ok;
    } catch {
      setBackendConnected(false);
      return false;
    }
  }, []);

  const refreshDockerStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/docker/status');
      const data = (await resp.json()) as DockerStatusPayload;
      setDockerStatus(data);
      return data;
    } catch {
      // Non-local or server unavailable
    }
    return null;
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const resp = await fetch(apiUrl('/api/v1/keys/status'), {
        headers: getApiHeaders(),
      });
      if (resp.ok) {
        const data = (await resp.json()) as KeyStatusResponse;
        setServerStatus(data);
      }
    } catch {
      // Backend offline; browser local status still works
    }
  }, []);

  useEffect(() => {
    const onOpen = () => {
      setConfig(loadByokConfig());
      const curUrl = getCustomBackendUrl();
      setBackendUrl(curUrl);
      setBackendConnected(null);
      setSavedNotice(false);
      setCopiedEnv(false);
      setCopiedCmd(false);
      setOpen(true);
      refreshStatus();
      refreshDockerStatus();
      testBackendHealth(curUrl);
    };
    window.addEventListener('aria-open-api-keys', onOpen);
    return () => window.removeEventListener('aria-open-api-keys', onOpen);
  }, [refreshStatus, refreshDockerStatus, testBackendHealth]);

  useEffect(() => {
    if (!open || !dockerBusy) return;
    const timer = window.setInterval(async () => {
      const st = await refreshDockerStatus();
      if (st && (st.stage === 'ready' || st.stage === 'error' || st.stage === 'idle')) {
        setDockerBusy(false);
        refreshStatus();
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [open, dockerBusy, refreshDockerStatus, refreshStatus]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveByokConfig(config);
    setConfig(saved);
    setCustomBackendUrl(backendUrl);
    setSavedNotice(true);
    refreshStatus();
    testBackendHealth(backendUrl);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleCopyEnv = async () => {
    try {
      const resp = await fetch('/api/docker/env-snippet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { content?: string };
      if (!data.content) return;
      await navigator.clipboard.writeText(data.content);
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleClear = () => {
    clearByokConfig();
    setConfig({ ...EMPTY_BYOK_CONFIG });
    refreshStatus();
  };

  const handleRunWithDocker = async () => {
    const saved = saveByokConfig(config);
    setConfig(saved);
    setDockerBusy(true);
    try {
      const resp = await fetch('/api/docker/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saved),
      });
      const data = (await resp.json()) as DockerStatusPayload;
      setDockerStatus(data);
      if (!resp.ok || data.stage === 'error' || data.stage === 'ready') {
        setDockerBusy(false);
      }
    } catch {
      setDockerBusy(false);
      setDockerStatus({
        localAllowed: true,
        dockerInstalled: false,
        dockerRunning: false,
        stage: 'error',
        progress: 0,
        apiHealthy: false,
        containers: { api: 'stopped', frontend: 'stopped' },
        message: 'Could not reach local Docker launcher.',
        error: 'Make sure the local Astro server is running.',
      });
    }
  };

  const isLaunching =
    dockerBusy ||
    (dockerStatus?.stage !== undefined &&
      ['checking', 'env', 'building', 'starting', 'health'].includes(dockerStatus.stage));
  const isDockerReady = dockerStatus?.stage === 'ready' && dockerStatus?.apiHealthy;
  const activeStage: DockerStage = dockerStatus?.stage ?? 'idle';
  const progressPct = dockerStatus?.progress ?? 0;

  const stageSteps: Array<{ id: string; label: string; done: boolean; active: boolean }> = [
    {
      id: 'docker',
      label: 'Docker Desktop',
      done: Boolean(dockerStatus?.dockerRunning),
      active: activeStage === 'checking',
    },
    {
      id: 'env',
      label: '.env Keys',
      done: progressPct >= 30 || isDockerReady,
      active: activeStage === 'env',
    },
    {
      id: 'build',
      label: 'Build & Start',
      done: progressPct >= 90 || isDockerReady,
      active: activeStage === 'building' || activeStage === 'starting',
    },
    {
      id: 'ready',
      label: 'API Ready',
      done: isDockerReady,
      active: activeStage === 'health',
    },
  ];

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
        aria-labelledby="api-keys-modal-title"
        className="w-full max-w-2xl bg-[#080808] border border-white/15 rounded-xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-[#FFFFFF]" aria-hidden="true" />
            <h2
              id="api-keys-modal-title"
              className="font-sans text-base font-semibold text-[#FFFFFF] tracking-tight"
            >
              API Keys &amp; Local Docker Setup
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close API Keys dialog"
            onClick={() => setOpen(false)}
            className="p-1.5 text-[#888888] hover:text-[#FFFFFF] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          <p className="font-sans text-xs sm:text-sm text-[#B8B8B8] leading-relaxed">
            Paste your own keys to run ARIA locally or in Docker without rebuilding. Keys are
            saved only in your browser&apos;s local storage and sent directly to your local backend.
          </p>

          {/* 1. GitHub API Key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="byok-github"
                className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFFFFF]"
              >
                GitHub Personal Access Token
              </label>
              <StatusBadge
                status={
                  config.githubToken ? 'header' : serverStatus?.github || 'missing'
                }
              />
            </div>
            <div className="relative flex items-center">
              <input
                id="byok-github"
                type={showGithub ? 'text' : 'password'}
                value={config.githubToken}
                onChange={(e) => setConfig({ ...config, githubToken: e.target.value })}
                placeholder="ghp_... or github_pat_..."
                autoComplete="off"
                spellCheck={false}
                className="w-full bg-[#000000] border border-white/15 focus:border-white/50 rounded-lg px-3.5 py-2.5 pr-10 font-mono text-xs sm:text-sm text-[#FFFFFF] placeholder:text-[#666666] outline-none transition-colors"
              />
              <button
                type="button"
                aria-label={showGithub ? 'Hide GitHub key' : 'Show GitHub key'}
                onClick={() => setShowGithub((v) => !v)}
                className="absolute right-3 text-[#888888] hover:text-[#FFFFFF] cursor-pointer"
              >
                {showGithub ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <a
                href={KEY_LINKS.github.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-sans text-xs text-[#D0D0D0] hover:text-[#FFFFFF] underline underline-offset-4 decoration-white/30"
              >
                <span>{KEY_LINKS.github.label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <span className="font-sans text-[11px] text-[#777777]">
                Private repos, Issues, PR Review &amp; 5,000 req/hr
              </span>
            </div>
          </div>

          {/* 2. Gemini API Key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="byok-gemini"
                className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFFFFF]"
              >
                Google Gemini API Key
              </label>
              <StatusBadge
                status={
                  config.geminiKey ? 'header' : serverStatus?.gemini || 'missing'
                }
              />
            </div>
            <div className="relative flex items-center">
              <input
                id="byok-gemini"
                type={showGemini ? 'text' : 'password'}
                value={config.geminiKey}
                onChange={(e) => setConfig({ ...config, geminiKey: e.target.value })}
                placeholder="AIza..."
                autoComplete="off"
                spellCheck={false}
                className="w-full bg-[#000000] border border-white/15 focus:border-white/50 rounded-lg px-3.5 py-2.5 pr-10 font-mono text-xs sm:text-sm text-[#FFFFFF] placeholder:text-[#666666] outline-none transition-colors"
              />
              <button
                type="button"
                aria-label={showGemini ? 'Hide Gemini key' : 'Show Gemini key'}
                onClick={() => setShowGemini((v) => !v)}
                className="absolute right-3 text-[#888888] hover:text-[#FFFFFF] cursor-pointer"
              >
                {showGemini ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <a
                href={KEY_LINKS.gemini.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-sans text-xs text-[#D0D0D0] hover:text-[#FFFFFF] underline underline-offset-4 decoration-white/30"
              >
                <span>{KEY_LINKS.gemini.label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <span className="font-sans text-[11px] text-[#777777]">
                Primary LLM for Chat, Reading Path &amp; PR Review
              </span>
            </div>
          </div>

          {/* 3. NVIDIA API Key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="byok-nvidia"
                className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFFFFF]"
              >
                NVIDIA NIM API Key
              </label>
              <StatusBadge
                status={
                  config.nvidiaKey ? 'header' : serverStatus?.nvidia || 'missing'
                }
              />
            </div>
            <div className="relative flex items-center">
              <input
                id="byok-nvidia"
                type={showNvidia ? 'text' : 'password'}
                value={config.nvidiaKey}
                onChange={(e) => setConfig({ ...config, nvidiaKey: e.target.value })}
                placeholder="nvapi-..."
                autoComplete="off"
                spellCheck={false}
                className="w-full bg-[#000000] border border-white/15 focus:border-white/50 rounded-lg px-3.5 py-2.5 pr-10 font-mono text-xs sm:text-sm text-[#FFFFFF] placeholder:text-[#666666] outline-none transition-colors"
              />
              <button
                type="button"
                aria-label={showNvidia ? 'Hide NVIDIA key' : 'Show NVIDIA key'}
                onClick={() => setShowNvidia((v) => !v)}
                className="absolute right-3 text-[#888888] hover:text-[#FFFFFF] cursor-pointer"
              >
                {showNvidia ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-0.5">
              <a
                href={KEY_LINKS.nvidia.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-sans text-xs text-[#D0D0D0] hover:text-[#FFFFFF] underline underline-offset-4 decoration-white/30"
              >
                <span>{KEY_LINKS.nvidia.label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={KEY_LINKS.nvidiaModels.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-sans text-xs text-[#9E9E9E] hover:text-[#FFFFFF] underline underline-offset-4 decoration-white/20"
              >
                <span>{KEY_LINKS.nvidiaModels.label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Primary Provider & NVIDIA Base URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-white/10">
            <div className="space-y-1.5 pt-2">
              <label
                htmlFor="byok-provider"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8B8B8]"
              >
                Primary LLM Provider
              </label>
              <select
                id="byok-provider"
                value={config.llmProvider}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    llmProvider: e.target.value === 'deepseek' ? 'deepseek' : 'gemini',
                  })
                }
                className="w-full bg-[#000000] border border-white/15 rounded-lg px-3 py-2 font-mono text-xs text-[#FFFFFF] outline-none focus:border-white/50"
              >
                <option value="gemini">Google Gemini (Default)</option>
                <option value="deepseek">NVIDIA NIM (DeepSeek / Llama)</option>
              </select>
            </div>
            <div className="space-y-1.5 pt-2">
              <label
                htmlFor="byok-nvidia-url"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8B8B8]"
              >
                NVIDIA NIM Base URL
              </label>
              <input
                id="byok-nvidia-url"
                type="url"
                value={config.nvidiaBaseUrl}
                onChange={(e) => setConfig({ ...config, nvidiaBaseUrl: e.target.value })}
                placeholder={DEFAULT_NVIDIA_BASE_URL}
                className="w-full bg-[#000000] border border-white/15 rounded-lg px-3 py-2 font-mono text-xs text-[#FFFFFF] placeholder:text-[#666666] outline-none focus:border-white/50"
              />
            </div>
          </div>

          {/* Backend Target (supports Vercel -> Local Docker or Hosted Proxy) */}
          <div className="rounded-lg border border-white/10 bg-[#040404] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="byok-backend-url"
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8B8B8]"
              >
                Backend Connection Target
              </label>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={() => {
                    setBackendUrl('http://127.0.0.1:8001');
                    setCustomBackendUrl('http://127.0.0.1:8001');
                    testBackendHealth('http://127.0.0.1:8001');
                  }}
                  className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                    backendUrl === 'http://127.0.0.1:8001'
                      ? 'border-[#737DFF] bg-[#737DFF]/15 text-[#F4F5F7]'
                      : 'border-white/15 text-[#888888] hover:text-[#FFFFFF]'
                  }`}
                >
                  Local Docker (:8001)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBackendUrl('');
                    setCustomBackendUrl('');
                    testBackendHealth('');
                  }}
                  className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                    !backendUrl
                      ? 'border-[#737DFF] bg-[#737DFF]/15 text-[#F4F5F7]'
                      : 'border-white/15 text-[#888888] hover:text-[#FFFFFF]'
                  }`}
                >
                  Default Proxy
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="byok-backend-url"
                type="text"
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                placeholder="Default (auto) — or http://127.0.0.1:8001 for Local Docker"
                className="flex-1 bg-[#000000] border border-white/15 rounded-lg px-3 py-1.5 font-mono text-xs text-[#FFFFFF] placeholder:text-[#666666] outline-none focus:border-white/50"
              />
              <button
                type="button"
                onClick={() => {
                  setCustomBackendUrl(backendUrl);
                  testBackendHealth(backendUrl);
                  refreshStatus();
                }}
                className="px-3 py-1.5 rounded-lg border border-white/15 hover:border-white/35 font-mono text-[11px] text-[#E5E5E5] cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                {backendConnected === true && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                <span>{backendConnected === true ? 'Connected' : backendConnected === false ? 'Offline' : 'Test'}</span>
              </button>
            </div>
            {dockerStatus?.localAllowed === false && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[#888888]">
                <span>Hosted Vercel UI? Start API locally: <code className="text-[#C3C7D0]">docker compose up -d --build api</code></span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText('docker compose up -d --build api');
                      setCopiedCmd(true);
                      window.setTimeout(() => setCopiedCmd(false), 2000);
                    } catch {}
                  }}
                  className="text-[#C3C7D0] hover:text-[#FFFFFF] underline underline-offset-4 cursor-pointer"
                >
                  {copiedCmd ? 'Copied cmd' : 'Copy cmd'}
                </button>
              </div>
            )}
          </div>

          {/* Local Docker Engine & Animated Progress */}
          <div className="rounded-lg border border-white/10 bg-[#040404] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isDockerReady
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                      : dockerStatus?.dockerRunning
                        ? 'bg-emerald-400'
                        : 'bg-amber-400'
                  }`}
                />
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5E5E5]">
                  {isDockerReady
                    ? 'Docker Ready'
                    : dockerStatus?.dockerRunning
                      ? 'Docker Desktop Running'
                      : 'Ensure Docker Desktop Is Running'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => refreshDockerStatus()}
                aria-label="Refresh Docker status"
                className="p-1 text-[#888888] hover:text-[#FFFFFF] transition-colors cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLaunching ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {(isLaunching || isDockerReady || dockerStatus?.error) && (
              <div className="space-y-2.5">
                {/* Animated progress bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className={dockerStatus?.error ? 'text-[#FF758F]' : 'text-[#B8B8B8]'}>
                      {dockerStatus?.error || dockerStatus?.message}
                    </span>
                    <span className="text-[#FFFFFF] tabular-nums">{progressPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ease-out ${
                        dockerStatus?.error
                          ? 'bg-[#FF758F]'
                          : isDockerReady
                            ? 'bg-emerald-400'
                            : 'bg-[#FFFFFF] animate-pulse'
                      }`}
                      style={{ width: `${Math.max(dockerStatus?.error ? 100 : 4, progressPct)}%` }}
                    />
                  </div>
                </div>

                {/* 4-stage live checklist */}
                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {stageSteps.map((st) => (
                    <div
                      key={st.id}
                      className={`flex items-center gap-1 rounded px-2 py-1 border text-[10px] font-mono ${
                        st.done
                          ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                          : st.active
                            ? 'border-white/30 bg-white/10 text-[#FFFFFF]'
                            : 'border-white/10 text-[#777777]'
                      }`}
                    >
                      {st.done ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                      ) : st.active ? (
                        <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0 mx-0.5" />
                      )}
                      <span className="truncate">{st.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyEnv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 hover:border-white/35 font-mono text-[11px] uppercase tracking-[0.12em] text-[#DCDCDC] hover:text-[#FFFFFF] transition-colors cursor-pointer"
              >
                {copiedEnv ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedEnv ? 'Copied .env' : 'Copy .env'}</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg font-mono text-[11px] uppercase tracking-[0.12em] text-[#888888] hover:text-[#FF758F] transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                id="run-with-docker-btn"
                type="button"
                disabled={isLaunching || dockerStatus?.localAllowed === false || !dockerStatus?.dockerRunning}
                onClick={handleRunWithDocker}
                title={
                  !dockerStatus?.dockerRunning
                    ? 'Start Docker Desktop first'
                    : 'Write .env and run ARIA in Docker'
                }
                className={`px-4 py-2 rounded-lg border font-sans text-xs sm:text-sm font-medium transition-all cursor-pointer inline-flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed ${
                  isDockerReady
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/25 bg-white/[0.06] hover:bg-white/[0.12] text-[#FFFFFF]'
                }`}
              >
                {isDockerReady ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Docker Ready</span>
                  </>
                ) : isLaunching ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Starting ({progressPct}%)</span>
                  </>
                ) : (
                  <>
                    <Container className="h-4 w-4" />
                    <span>Run with Docker</span>
                  </>
                )}
              </button>

              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#FFFFFF] text-[#000000] hover:bg-[#E8E8E8] font-sans text-xs sm:text-sm font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Saved</span>
                  </>
                ) : (
                  <span>Save Keys</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ApiKeysModal;
