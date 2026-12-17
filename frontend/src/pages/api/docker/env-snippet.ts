import type { APIRoute } from 'astro';
import { isLocalRequest, type LaunchInput } from '../../../lib/dockerRunner';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isLocalRequest(request)) {
    return new Response(JSON.stringify({ error: 'Local host only' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: LaunchInput = {};
  try {
    body = (await request.json()) as LaunchInput;
  } catch {
    body = {};
  }

  const lines = [
    '# ARIA Local & Docker Environment (.env)',
    `LLM_PROVIDER=${body.llmProvider === 'deepseek' ? 'deepseek' : 'gemini'}`,
    `GEMINI_API_KEY=${(body.geminiKey || '').trim()}`,
    `DEEPSEEK_API_KEY=${(body.nvidiaKey || '').trim()}`,
    `DEEPSEEK_BASE_URL=${(body.nvidiaBaseUrl || '').trim() || 'https://integrate.api.nvidia.com/v1'}`,
    `GITHUB_TOKEN=${(body.githubToken || '').trim()}`,
  ].join('\n');

  return new Response(JSON.stringify({ content: lines }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
