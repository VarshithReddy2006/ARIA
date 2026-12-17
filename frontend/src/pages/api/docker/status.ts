import type { APIRoute } from 'astro';
import { getDockerStatus } from '../../../lib/dockerRunner';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const status = await getDockerStatus(request);
  return new Response(JSON.stringify(status), {
    status: status.localAllowed ? 200 : 403,
    headers: { 'Content-Type': 'application/json' },
  });
};
