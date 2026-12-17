export interface ByokConfig {
  githubToken: string;
  geminiKey: string;
  nvidiaKey: string;
  nvidiaBaseUrl: string;
  llmProvider: 'gemini' | 'deepseek';
}

export const DEFAULT_NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const STORAGE_KEY = 'aria_byok_config';

export const EMPTY_BYOK_CONFIG: ByokConfig = {
  githubToken: '',
  geminiKey: '',
  nvidiaKey: '',
  nvidiaBaseUrl: DEFAULT_NVIDIA_BASE_URL,
  llmProvider: 'gemini',
};

export function loadByokConfig(): ByokConfig {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...EMPTY_BYOK_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_BYOK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ByokConfig>;
    return {
      githubToken: typeof parsed.githubToken === 'string' ? parsed.githubToken.trim() : '',
      geminiKey: typeof parsed.geminiKey === 'string' ? parsed.geminiKey.trim() : '',
      nvidiaKey: typeof parsed.nvidiaKey === 'string' ? parsed.nvidiaKey.trim() : '',
      nvidiaBaseUrl:
        typeof parsed.nvidiaBaseUrl === 'string' && parsed.nvidiaBaseUrl.trim()
          ? parsed.nvidiaBaseUrl.trim()
          : DEFAULT_NVIDIA_BASE_URL,
      llmProvider: parsed.llmProvider === 'deepseek' ? 'deepseek' : 'gemini',
    };
  } catch {
    return { ...EMPTY_BYOK_CONFIG };
  }
}

export function saveByokConfig(config: ByokConfig): ByokConfig {
  const normalized: ByokConfig = {
    githubToken: config.githubToken.trim(),
    geminiKey: config.geminiKey.trim(),
    nvidiaKey: config.nvidiaKey.trim(),
    nvidiaBaseUrl: config.nvidiaBaseUrl.trim() || DEFAULT_NVIDIA_BASE_URL,
    llmProvider: config.llmProvider === 'deepseek' ? 'deepseek' : 'gemini',
  };
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent('aria-byok-updated', { detail: normalized }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function clearByokConfig(): void {
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(
        new CustomEvent('aria-byok-updated', { detail: { ...EMPTY_BYOK_CONFIG } })
      );
    } catch {
      // Ignore
    }
  }
}

export function hasAnyByokKey(config?: ByokConfig): boolean {
  const c = config ?? loadByokConfig();
  return Boolean(c.githubToken || c.geminiKey || c.nvidiaKey);
}

export function getByokHeaders(): Record<string, string> {
  const c = loadByokConfig();
  const headers: Record<string, string> = {};
  if (c.githubToken) headers['X-GitHub-Token'] = c.githubToken;
  if (c.geminiKey) headers['X-Gemini-Key'] = c.geminiKey;
  if (c.nvidiaKey) headers['X-Nvidia-Key'] = c.nvidiaKey;
  if (c.nvidiaBaseUrl && c.nvidiaBaseUrl !== DEFAULT_NVIDIA_BASE_URL) {
    headers['X-Nvidia-Base-Url'] = c.nvidiaBaseUrl;
  }
  if (c.geminiKey || c.nvidiaKey) {
    headers['X-Llm-Provider'] = c.llmProvider;
  }
  return headers;
}
