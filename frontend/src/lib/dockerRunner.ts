import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type DockerStage =
  | 'idle'
  | 'checking'
  | 'env'
  | 'building'
  | 'starting'
  | 'health'
  | 'ready'
  | 'error';

export interface DockerStatusPayload {
  localAllowed: boolean;
  dockerInstalled: boolean;
  dockerRunning: boolean;
  stage: DockerStage;
  progress: number;
  apiHealthy: boolean;
  containers: { api: string; frontend: string };
  message: string;
  error?: string;
}

interface LaunchTracker {
  stage: DockerStage;
  progress: number;
  message: string;
  error?: string;
  inFlight: boolean;
  startedAt: number;
}

const tracker: LaunchTracker = {
  stage: 'idle',
  progress: 0,
  message: 'Ready to launch with Docker',
  inFlight: false,
  startedAt: 0,
};

export function isLocalRequest(request: Request): boolean {
  if (process.env.VERCEL === '1') return false;
  try {
    const url = new URL(request.url);
    const host = (request.headers.get('host') || url.hostname || '').split(':')[0].toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function findRepoRoot(startDir: string = process.cwd()): string {
  const candidates = [startDir, resolve(startDir, '..')];
  for (const dir of candidates) {
    if (existsSync(resolve(dir, 'docker-compose.yml'))) {
      return dir;
    }
  }
  return startDir;
}

/**
 * Safely merges key/value updates into a .env file without clobbering unrelated variables.
 */
export function mergeEnvContent(existing: string, updates: Record<string, string>): string {
  const lines = existing ? existing.split(/\r?\n/) : [];
  const seen = new Set<string>();
  const out = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
      return line;
    }
    const eqIdx = line.indexOf('=');
    const key = line.slice(0, eqIdx).trim();
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      seen.add(key);
      return `${key}=${updates[key]}`;
    }
    return line;
  });

  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) {
      out.push(`${k}=${v}`);
    }
  }

  return out.join('\n').replace(/\n+$/, '') + '\n';
}

async function checkDockerEngine(): Promise<{ installed: boolean; running: boolean }> {
  try {
    await execFileAsync('docker', ['info', '--format', '{{.ServerVersion}}'], {
      timeout: 3500,
    });
    return { installed: true, running: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'ENOENT') {
      return { installed: false, running: false };
    }
    return { installed: true, running: false };
  }
}

async function checkApiHealth(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2000);
    const resp = await fetch('http://127.0.0.1:8001/health', { signal: ctrl.signal });
    clearTimeout(timer);
    return resp.ok;
  } catch {
    return false;
  }
}

async function isPortServingHttp(port: number): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 800);
    await fetch(`http://127.0.0.1:${port}/`, { signal: ctrl.signal });
    clearTimeout(timer);
    return true;
  } catch {
    return false;
  }
}

async function getComposeContainerStates(
  repoRoot: string
): Promise<{ api: string; frontend: string }> {
  const result = { api: 'stopped', frontend: 'stopped' };
  try {
    const { stdout } = await execFileAsync(
      'docker',
      ['compose', 'ps', '--format', 'json'],
      { cwd: repoRoot, timeout: 3500 }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return result;

    const items: Array<{ Service?: string; State?: string; Health?: string }> = [];
    if (trimmed.startsWith('[')) {
      items.push(...JSON.parse(trimmed));
    } else {
      for (const line of trimmed.split(/\r?\n/)) {
        if (line.trim()) items.push(JSON.parse(line));
      }
    }
    for (const item of items) {
      const svc = (item.Service || '').toLowerCase();
      const state = item.Health ? `${item.State} (${item.Health})` : item.State || 'unknown';
      if (svc === 'api') result.api = state;
      if (svc === 'frontend') result.frontend = state;
    }
  } catch {
    // Ignore compose ps errors when no containers exist
  }
  return result;
}

export async function getDockerStatus(request: Request): Promise<DockerStatusPayload> {
  if (!isLocalRequest(request)) {
    return {
      localAllowed: false,
      dockerInstalled: false,
      dockerRunning: false,
      stage: 'idle',
      progress: 0,
      apiHealthy: false,
      containers: { api: 'unavailable', frontend: 'unavailable' },
      message: 'Docker launch is available only when running locally.',
    };
  }

  const repoRoot = findRepoRoot();
  const engine = await checkDockerEngine();
  if (!engine.installed || !engine.running) {
    return {
      localAllowed: true,
      dockerInstalled: engine.installed,
      dockerRunning: false,
      stage: tracker.stage === 'error' ? 'error' : 'idle',
      progress: 0,
      apiHealthy: false,
      containers: { api: 'stopped', frontend: 'stopped' },
      message: engine.installed
        ? 'Docker Desktop is not running. Start Docker Desktop first.'
        : 'Docker CLI not found on this system.',
      error: tracker.error,
    };
  }

  const [containers, apiHealthy] = await Promise.all([
    getComposeContainerStates(repoRoot),
    checkApiHealth(),
  ]);

  if (tracker.inFlight) {
    // If containers are up & API is healthy while polling, advance to ready
    if (apiHealthy && containers.api.includes('running')) {
      tracker.inFlight = false;
      tracker.stage = 'ready';
      tracker.progress = 100;
      tracker.message = 'ARIA is running in Docker and ready to use.';
    } else if (containers.api.includes('running') && !apiHealthy && tracker.progress < 90) {
      tracker.stage = 'health';
      tracker.progress = 90;
      tracker.message = 'Waiting for ARIA API health check…';
    }
    return {
      localAllowed: true,
      dockerInstalled: true,
      dockerRunning: true,
      stage: tracker.stage,
      progress: tracker.progress,
      apiHealthy,
      containers,
      message: tracker.message,
      error: tracker.error,
    };
  }

  if (apiHealthy && containers.api.includes('running')) {
    return {
      localAllowed: true,
      dockerInstalled: true,
      dockerRunning: true,
      stage: 'ready',
      progress: 100,
      apiHealthy: true,
      containers,
      message: 'ARIA is running in Docker.',
    };
  }

  return {
    localAllowed: true,
    dockerInstalled: true,
    dockerRunning: true,
    stage: tracker.stage === 'error' ? 'error' : 'idle',
    progress: tracker.stage === 'error' ? 0 : 0,
    apiHealthy,
    containers,
    message: 'Docker Desktop is running.',
    error: tracker.error,
  };
}

export interface LaunchInput {
  githubToken?: string;
  geminiKey?: string;
  nvidiaKey?: string;
  nvidiaBaseUrl?: string;
  llmProvider?: string;
}

export async function startDockerLaunch(
  request: Request,
  keys: LaunchInput
): Promise<{ ok: boolean; status: number; payload: DockerStatusPayload }> {
  if (!isLocalRequest(request)) {
    return {
      ok: false,
      status: 403,
      payload: await getDockerStatus(request),
    };
  }

  if (tracker.inFlight) {
    return {
      ok: true,
      status: 202,
      payload: await getDockerStatus(request),
    };
  }

  const engine = await checkDockerEngine();
  if (!engine.installed || !engine.running) {
    return {
      ok: false,
      status: 409,
      payload: {
        localAllowed: true,
        dockerInstalled: engine.installed,
        dockerRunning: false,
        stage: 'error',
        progress: 0,
        apiHealthy: false,
        containers: { api: 'stopped', frontend: 'stopped' },
        message: 'Docker Desktop is not running.',
        error: 'Please start Docker Desktop and wait for the engine to initialize.',
      },
    };
  }

  const repoRoot = findRepoRoot();
  tracker.inFlight = true;
  tracker.error = undefined;
  tracker.startedAt = Date.now();
  tracker.stage = 'env';
  tracker.progress = 20;
  tracker.message = 'Writing API keys to .env…';

  // Merge user keys safely into repo root .env
  const envPath = resolve(repoRoot, '.env');
  const existingEnv = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
  const merged = mergeEnvContent(existingEnv, {
    LLM_PROVIDER: keys.llmProvider === 'deepseek' ? 'deepseek' : 'gemini',
    GEMINI_API_KEY: (keys.geminiKey || '').trim(),
    DEEPSEEK_API_KEY: (keys.nvidiaKey || '').trim(),
    DEEPSEEK_BASE_URL:
      (keys.nvidiaBaseUrl || '').trim() || 'https://integrate.api.nvidia.com/v1',
    GITHUB_TOKEN: (keys.githubToken || '').trim(),
  });
  writeFileSync(envPath, merged, 'utf8');

  // Avoid port 4321 conflict if user is currently viewing the local dev server on 4321
  const devFrontendActive = await isPortServingHttp(4321);
  const composeArgs = devFrontendActive
    ? ['compose', 'up', '-d', '--build', 'api']
    : ['compose', 'up', '-d', '--build'];

  tracker.stage = 'building';
  tracker.progress = 35;
  tracker.message = devFrontendActive
    ? 'Building & starting API container in Docker…'
    : 'Building & starting Docker containers…';

  const child = spawn('docker', composeArgs, {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const handleOutput = (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    if (text.includes('DONE') || text.includes('exporting to image')) {
      tracker.progress = Math.max(tracker.progress, 70);
    } else if (text.includes('Building') || text.includes('Step ')) {
      tracker.progress = Math.min(68, Math.max(tracker.progress + 3, 40));
    } else if (text.includes('Creating') || text.includes('Starting')) {
      tracker.stage = 'starting';
      tracker.progress = Math.max(tracker.progress, 82);
      tracker.message = 'Starting ARIA containers…';
    }
  };

  child.stdout?.on('data', handleOutput);
  child.stderr?.on('data', handleOutput);

  child.on('error', (err) => {
    tracker.inFlight = false;
    tracker.stage = 'error';
    tracker.progress = 0;
    tracker.error = err.message || 'Failed to run docker compose.';
    tracker.message = 'Docker launch failed.';
  });

  child.on('close', async (code) => {
    if (code !== 0) {
      tracker.inFlight = false;
      tracker.stage = 'error';
      tracker.progress = 0;
      tracker.error = `docker compose exited with code ${code}. Ensure ports 8001/4321 are free and Docker Desktop is healthy.`;
      tracker.message = 'Docker compose failed.';
      return;
    }

    tracker.stage = 'health';
    tracker.progress = 90;
    tracker.message = 'Waiting for ARIA API health check…';

    // Poll /health for up to 60s before handing off
    for (let attempt = 0; attempt < 30; attempt++) {
      if (await checkApiHealth()) {
        tracker.inFlight = false;
        tracker.stage = 'ready';
        tracker.progress = 100;
        tracker.message = 'ARIA is running in Docker and ready to use.';
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }

    tracker.inFlight = false;
    tracker.stage = 'ready';
    tracker.progress = 100;
    tracker.message = 'Docker containers started (API still warming up).';
  });

  return {
    ok: true,
    status: 202,
    payload: await getDockerStatus(request),
  };
}
