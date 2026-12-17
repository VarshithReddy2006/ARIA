import type { APIRoute } from 'astro';
import { startDockerLaunch, type LaunchInput } from '../../../lib/dockerRunner';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: LaunchInput = {};
  try {
    body = (await request.json()) as LaunchInput;
  } catch {
    body = {};
  }

  const result = await startDockerLaunch(request, body);
  return new Response(JSON.stringify(result.payload), {
    status: result.status,
    headers: { 'Content-Type': 'application/json' },
  });
};
