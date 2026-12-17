/**
 * ParticleTypography — measures the actual visible HTML heading in the DOM,
 * renders matching typography to an offscreen Canvas 2D buffer using the loaded
 * font metrics, and samples visible glyph pixels into particle coordinates for
 * WebGL disintegration and reconstruction.
 */

export interface SampledParticle {
  x: number;
  y: number;
  /** Normalized horizontal position within text bounds (0..1) */
  nx: number;
  /** Normalized vertical position within text bounds (0..1) */
  ny: number;
  alpha: number;
}

/**
 * Sample visible glyph pixels from an HTML heading element.
 * Returns viewport-relative CSS pixel coordinates matching the rendered text.
 */
export function sampleElementTypography(
  el: HTMLElement | null,
  maxParticles: number
): SampledParticle[] {
  if (!el || typeof window === 'undefined') return [];

  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return [];

  const style = window.getComputedStyle(el);
  const dpr = 1; // Sample in CSS pixel space for crisp 1–3px square fragments
  const pad = 16;
  const width = Math.ceil(rect.width + pad * 2);
  const height = Math.ceil(rect.height + pad * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#F5F5F5';
  ctx.textBaseline = 'top';
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

  // Collect exact visual lines using Range.getClientRects() on text nodes,
  // or fall back to explicit line children if present.
  const lineElements = el.querySelectorAll<HTMLElement>('[data-typo-line]');
  const textAlign = style.textAlign;

  if (lineElements.length > 0) {
    lineElements.forEach((lineEl) => {
      const text = (lineEl.textContent || '').trim();
      if (!text) return;
      const lineRect = lineEl.getBoundingClientRect();
      const lineStyle = window.getComputedStyle(lineEl);
      ctx.font = `${lineStyle.fontWeight} ${lineStyle.fontSize} ${lineStyle.fontFamily}`;
      const drawY = lineRect.top - rect.top + pad;
      let drawX = lineRect.left - rect.left + pad;
      if (textAlign === 'center') {
        ctx.textAlign = 'center';
        drawX = lineRect.left - rect.left + lineRect.width / 2 + pad;
      } else {
        ctx.textAlign = 'left';
      }
      ctx.fillText(text, drawX, drawY);
    });
  } else {
    const text = (el.textContent || '').trim();
    if (!text) return [];
    ctx.textAlign = textAlign === 'center' ? 'center' : 'left';
    const drawX = textAlign === 'center' ? width / 2 : pad;
    ctx.fillText(text, drawX, pad);
  }

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const candidates: SampledParticle[] = [];

  // Adaptive stride so we sample cleanly without exceeding GPU point budget
  const estArea = width * height;
  const step = estArea > 160000 ? 3 : 2;

  for (let py = 0; py < canvas.height; py += step) {
    for (let px = 0; px < canvas.width; px += step) {
      const a = img[(py * canvas.width + px) * 4 + 3];
      if (a > 40) {
        const vx = rect.left - pad + px;
        const vy = rect.top - pad + py;
        candidates.push({
          x: vx,
          y: vy,
          nx: Math.max(0, Math.min(1, (vx - rect.left) / Math.max(1, rect.width))),
          ny: Math.max(0, Math.min(1, (vy - rect.top) / Math.max(1, rect.height))),
          alpha: a / 255,
        });
      }
    }
  }

  if (candidates.length <= maxParticles) {
    return candidates;
  }

  // Uniform deterministic stride subsampling to stay under maxParticles
  const sampled: SampledParticle[] = [];
  const ratio = candidates.length / maxParticles;
  for (let i = 0; i < maxParticles; i++) {
    sampled.push(candidates[Math.floor(i * ratio)]);
  }
  return sampled;
}
