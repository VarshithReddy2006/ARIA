import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

describe('Cinematic 5-Chapter Pixel WebGL Landing Experience', () => {
  it('index.astro mounts CinematicLanding and CommandPalette', () => {
    const index = read('src/pages/index.astro');
    assert.ok(index.includes('CinematicLanding'));
    assert.ok(index.includes('CommandPalette'));
  });

  it('sceneConfiguration defines all 5 chapters without constellation graphs', () => {
    const cfg = read('src/components/landing/sceneConfiguration.ts');
    assert.ok(cfg.includes('01  /  05     ARCHITECTURE'));
    assert.ok(cfg.includes('05  /  05     GET STARTED'));
    assert.ok(!cfg.includes('makeGraph'));
    assert.ok(!cfg.toLowerCase().includes('zero hallucination'));
  });

  it('CinematicUniverseCanvas renders dashboard-palette drifting pixels and GPU particle typography', () => {
    const canvas = read('src/components/landing/CinematicUniverseCanvas.tsx');
    assert.ok(canvas.includes('webgl2'));
    assert.ok(canvas.includes('#030407'));
    assert.ok(canvas.includes('TYPO_VERT'));
    assert.ok(canvas.includes('document.hidden'));
  });

  it('ParticleTypography samples offscreen Canvas 2D glyph pixels', () => {
    const typo = read('src/components/landing/ParticleTypography.ts');
    assert.ok(typo.includes('sampleElementTypography'));
    assert.ok(typo.includes('getImageData'));
  });

  it('RepositoryInput preserves URL and ZIP submission without Local Path or enclosing cards', () => {
    const input = read('src/components/landing/RepositoryInput.tsx');
    assert.ok(input.includes('github.com/owner/repository'));
    assert.ok(input.includes('Upload ZIP ↑'));
    assert.ok(input.includes('Analyze Repository'));
    assert.ok(input.includes('Try a sample'));
    assert.ok(!input.includes('Local Path'));
  });
});
