import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isLocalRequest, mergeEnvContent } from '../src/lib/dockerRunner.ts';

describe('Docker Runner — Local-Only Guard & .env Merge', () => {
  it('allows localhost and 127.0.0.1 requests when not on Vercel', () => {
    const prev = process.env.VERCEL;
    delete process.env.VERCEL;
    try {
      assert.equal(
        isLocalRequest(new Request('http://localhost:4321/api/docker/status')),
        true
      );
      assert.equal(
        isLocalRequest(new Request('http://127.0.0.1:4321/api/docker/status')),
        true
      );
      assert.equal(
        isLocalRequest(new Request('https://aria.example.com/api/docker/status')),
        false
      );
    } finally {
      if (prev !== undefined) process.env.VERCEL = prev;
    }
  });

  it('merges BYOK keys into existing .env without clobbering unrelated variables', () => {
    const existing = [
      '# Custom comment',
      'APP_ENV=development',
      'GEMINI_API_KEY=old-key',
      'EMBEDDING_MODEL=BAAI/bge-base-en-v1.5',
    ].join('\n');

    const merged = mergeEnvContent(existing, {
      GEMINI_API_KEY: 'AIza_new_key',
      GITHUB_TOKEN: 'ghp_new_token',
    });

    assert.ok(merged.includes('# Custom comment'));
    assert.ok(merged.includes('APP_ENV=development'));
    assert.ok(merged.includes('EMBEDDING_MODEL=BAAI/bge-base-en-v1.5'));
    assert.ok(merged.includes('GEMINI_API_KEY=AIza_new_key'));
    assert.ok(merged.includes('GITHUB_TOKEN=ghp_new_token'));
    assert.ok(!merged.includes('old-key'));
  });
});
