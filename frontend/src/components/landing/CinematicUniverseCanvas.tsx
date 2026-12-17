import React, { useEffect, useRef } from 'react';
import { CHAPTERS, TIMELINE } from './sceneConfiguration';
import type { SampledParticle } from './ParticleTypography';

export interface TransitionPayload {
  fromChapter: number;
  toChapter: number;
  direction: 1 | -1;
  fromParticles: SampledParticle[];
  toParticles: SampledParticle[];
  startedAt: number;
}

interface Props {
  activeChapter: number;
  transitionRef: React.MutableRefObject<TransitionPayload | null>;
  reducedMotion: boolean;
}

const AMBIENT_VERT = `#version 300 es
precision highp float;
in vec3 aPos;
in float aSize;
in float aAlpha;
in float aPhase;
in float aFreq;
in float aTint; // 0 = white/silver, 1 = dashboard indigo (#737DFF)
uniform float uTime;
uniform vec2 uParallax;
uniform vec3 uCam;
uniform float uDpr;
uniform float uWarp;
out float vAlpha;
out float vTint;

void main() {
  float depth = max(0.3, aPos.z - uCam.z * 0.22);
  // Gentle continuous cinematic drift + transition warp
  vec2 drift = vec2(uTime * 0.008 / depth, uTime * 0.0035 / depth);
  vec2 radial = (aPos.xy + drift) * (1.0 + uWarp * (0.38 / depth));
  vec2 shifted = radial - uCam.xy * (0.18 / depth) - uParallax * (0.018 / depth);
  vec2 wrapped = mod(shifted + 1.2, 2.4) - 1.2;

  // Interactive cursor proximity boost & gentle repulsion
  vec2 toCursor = wrapped - uParallax;
  float cDist = length(toCursor);
  float cursorInfluence = smoothstep(0.45, 0.0, cDist);
  wrapped += normalize(toCursor + vec2(0.0001)) * cursorInfluence * (0.025 / depth);

  float shimmer = 0.50 + 0.50 * sin(uTime * aFreq + aPhase);
  vAlpha = clamp(aAlpha * shimmer + cursorInfluence * 0.45, 0.0, 1.0);
  vTint = clamp(aTint + cursorInfluence * 0.45, 0.0, 1.0);
  gl_Position = vec4(wrapped.x, wrapped.y, 0.0, 1.0);
  gl_PointSize = clamp((aSize + cursorInfluence * 1.4) * uDpr / depth, 1.0, 5.5);
}`;

const AMBIENT_FRAG = `#version 300 es
precision highp float;
in float vAlpha;
in float vTint;
out vec4 outColor;
void main() {
  // Crisp square depth-of-field light pixels matching #F4F5F7 and #737DFF
  vec3 whiteCol = vec3(0.957, 0.961, 0.969);
  vec3 indigoCol = vec3(0.451, 0.490, 1.000);
  vec3 col = mix(whiteCol, indigoCol, vTint);
  outColor = vec4(col, vAlpha);
}`;

const TYPO_VERT = `#version 300 es
precision highp float;
in vec2 aStart;
in vec2 aTarget;
in vec4 aSeed; // x: noiseAngle, y: speed, z: depth, w: directionalRelease (0..1)
uniform vec2 uViewport;
uniform float uProgress;   // 0..1 across 1750ms
uniform float uDirection;  // +1 or -1
uniform float uDpr;
out float vAlpha;
out float vTint;

float easeInOutCubic(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
  float front = uDirection > 0.0 ? aSeed.w : (1.0 - aSeed.w);

  float releaseAt = 0.068 + front * 0.205;
  float disintegrateT = clamp((p - releaseAt) / 0.28, 0.0, 1.0);

  float reconstructAt = 0.56 + front * 0.14;
  float reconstructT = clamp((p - reconstructAt) / 0.26, 0.0, 1.0);

  float outCurve = pow(disintegrateT, 1.45) * (1.0 - smoothstep(0.55, 0.92, p));
  float inCurve = pow(1.0 - reconstructT, 1.5) * smoothstep(0.42, 0.62, p);

  float driftAngle = aSeed.x * 0.6 + (uDirection > 0.0 ? -0.32 : 2.82);
  float dist = (58.0 + 195.0 * aSeed.y) * (outCurve + inCurve * 0.72);
  vec2 offset = vec2(cos(driftAngle), sin(driftAngle)) * dist;
  offset.x += uDirection * (outCurve * 105.0 - inCurve * 80.0);
  offset.y += (aSeed.z - 0.5) * 42.0 * (outCurve + inCurve);

  float morphT = easeInOutCubic(clamp((p - 0.30) / 0.44, 0.0, 1.0));
  vec2 base = mix(aStart, aTarget, morphT);
  vec2 px = base + offset;

  vec2 ndc = vec2((px.x / uViewport.x) * 2.0 - 1.0, 1.0 - (px.y / uViewport.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);

  float sizePx = mix(1.15, 2.5, aSeed.z) * (1.0 - 0.2 * outCurve);
  gl_PointSize = clamp(sizePx * uDpr, 1.0, 3.8);

  float outFade = 1.0 - smoothstep(0.28, 0.54, disintegrateT);
  float inFade = smoothstep(0.05, 0.65, reconstructT);
  float vis = p < 0.5
    ? outFade * smoothstep(0.04, 0.09, p)
    : inFade * (1.0 - smoothstep(0.94, 1.0, p));
  vAlpha = vis * mix(0.78, 1.0, aSeed.z);
  // Subtle indigo glint on mid-flight dispersed particles
  vTint = smoothstep(0.25, 0.75, aSeed.z) * (outCurve + inCurve) * 0.55;
}`;

const TYPO_FRAG = `#version 300 es
precision highp float;
in float vAlpha;
in float vTint;
out vec4 outColor;
void main() {
  vec3 whiteCol = vec3(0.957, 0.961, 0.969);
  vec3 indigoCol = vec3(0.451, 0.490, 1.000);
  outColor = vec4(mix(whiteCol, indigoCol, vTint), vAlpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

/**
 * Pure pixel-cinematic WebGL2 background & typography particle engine.
 * Zero constellation lines or node-edge patterns — uses the dashboard's
 * #030407 obsidian canvas, drifting #F4F5F7 / #737DFF light pixels, and GPU glyph fragmentation.
 */
export const CinematicUniverseCanvas: React.FC<Props> = ({
  activeChapter,
  transitionRef,
  reducedMotion,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(activeChapter);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    activeRef.current = activeChapter;
  }, [activeChapter]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      return setupCanvas2DFallback(canvas);
    }

    const ambProg = createProgram(gl, AMBIENT_VERT, AMBIENT_FRAG);
    const typoProg = createProgram(gl, TYPO_VERT, TYPO_FRAG);
    if (!ambProg || !typoProg) return;

    const isMobile = window.innerWidth < 768;
    const pixelCount = isMobile ? 160 : 440;
    const pixelData = new Float32Array(pixelCount * 8);
    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 8;
      const roll = (i * 37) % 100;
      const tier = roll < 65 ? 0 : roll < 92 ? 1 : 2;
      pixelData[idx] = (Math.random() - 0.5) * 2.2;
      pixelData[idx + 1] = (Math.random() - 0.5) * 2.2;
      pixelData[idx + 2] = tier === 0 ? 1.5 : tier === 1 ? 1.0 : 0.65;
      pixelData[idx + 3] = tier === 0 ? 1.2 : tier === 1 ? 1.9 : 2.6;
      pixelData[idx + 4] = tier === 0 ? 0.28 : tier === 1 ? 0.48 : 0.72;
      pixelData[idx + 5] = Math.random() * Math.PI * 2;
      pixelData[idx + 6] = 0.6 + Math.random() * 1.1;
      pixelData[idx + 7] = i % 4 === 0 ? 0.85 : 0.0; // ~25% subtle dashboard indigo pixels
    }

    const ambVao = gl.createVertexArray();
    const ambBuf = gl.createBuffer();
    gl.bindVertexArray(ambVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, ambBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pixelData, gl.STATIC_DRAW);
    const sPos = gl.getAttribLocation(ambProg, 'aPos');
    const sSize = gl.getAttribLocation(ambProg, 'aSize');
    const sAlpha = gl.getAttribLocation(ambProg, 'aAlpha');
    const sPhase = gl.getAttribLocation(ambProg, 'aPhase');
    const sFreq = gl.getAttribLocation(ambProg, 'aFreq');
    const sTint = gl.getAttribLocation(ambProg, 'aTint');
    gl.enableVertexAttribArray(sPos);
    gl.vertexAttribPointer(sPos, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(sSize);
    gl.vertexAttribPointer(sSize, 1, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(sAlpha);
    gl.vertexAttribPointer(sAlpha, 1, gl.FLOAT, false, 32, 16);
    gl.enableVertexAttribArray(sPhase);
    gl.vertexAttribPointer(sPhase, 1, gl.FLOAT, false, 32, 20);
    gl.enableVertexAttribArray(sFreq);
    gl.vertexAttribPointer(sFreq, 1, gl.FLOAT, false, 32, 24);
    gl.enableVertexAttribArray(sTint);
    gl.vertexAttribPointer(sTint, 1, gl.FLOAT, false, 32, 28);

    const typoVao = gl.createVertexArray();
    const typoBuf = gl.createBuffer();
    gl.bindVertexArray(typoVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, typoBuf);
    const tStart = gl.getAttribLocation(typoProg, 'aStart');
    const tTarget = gl.getAttribLocation(typoProg, 'aTarget');
    const tSeed = gl.getAttribLocation(typoProg, 'aSeed');
    gl.enableVertexAttribArray(tStart);
    gl.vertexAttribPointer(tStart, 2, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(tTarget);
    gl.vertexAttribPointer(tTarget, 2, gl.FLOAT, false, 32, 8);
    gl.enableVertexAttribArray(tSeed);
    gl.vertexAttribPointer(tSeed, 4, gl.FLOAT, false, 32, 16);

    let lastUploadedTransition: TransitionPayload | null = null;
    let typoCount = 0;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    let targetMouseX = 0;
    let targetMouseY = 0;
    let mouseX = 0;
    let mouseY = 0;
    const onPointerMove = (e: PointerEvent) => {
      targetMouseX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetMouseY = -(e.clientY / Math.max(1, height) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let camX = CHAPTERS[activeRef.current].camera.x;
    let camY = CHAPTERS[activeRef.current].camera.y;
    let camZ = CHAPTERS[activeRef.current].camera.z;
    const startMs = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (document.hidden) return;

      const tSec = (now - startMs) / 1000;
      mouseX += (targetMouseX - mouseX) * 0.05;
      mouseY += (targetMouseY - mouseY) * 0.05;

      const activeChap = CHAPTERS[activeRef.current] || CHAPTERS[0];
      camX += (activeChap.camera.x - camX) * 0.04;
      camY += (activeChap.camera.y - camY) * 0.04;
      camZ += (activeChap.camera.z - camZ) * 0.04;

      // Dashboard obsidian canvas #030407
      gl.clearColor(0.012, 0.016, 0.027, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const trans = transitionRef.current;
      let transitionProgress = 1;
      if (trans && !reducedRef.current) {
        transitionProgress = Math.min(1, (now - trans.startedAt) / TIMELINE.TOTAL_MS);
      }
      const warpPulse =
        trans && !reducedRef.current && transitionProgress < 1
          ? Math.sin(transitionProgress * Math.PI) * 0.52 * trans.direction
          : 0;

      // 1. Drifting depth-of-field light pixels
      gl.useProgram(ambProg);
      gl.uniform1f(gl.getUniformLocation(ambProg, 'uTime'), tSec);
      gl.uniform2f(gl.getUniformLocation(ambProg, 'uParallax'), mouseX, mouseY);
      gl.uniform3f(gl.getUniformLocation(ambProg, 'uCam'), camX, camY, camZ);
      gl.uniform1f(gl.getUniformLocation(ambProg, 'uDpr'), dpr);
      gl.uniform1f(gl.getUniformLocation(ambProg, 'uWarp'), warpPulse);
      gl.bindVertexArray(ambVao);
      gl.drawArrays(gl.POINTS, 0, pixelCount);

      // 2. GPU Typography Pixel Disintegration & Reconstruction
      if (trans && !reducedRef.current && transitionProgress < 1) {
        if (lastUploadedTransition !== trans) {
          lastUploadedTransition = trans;
          const fromList = trans.fromParticles;
          const toList = trans.toParticles;
          const count = Math.max(fromList.length, toList.length);
          const bufData = new Float32Array(count * 8);
          for (let i = 0; i < count; i++) {
            const fp =
              fromList[i % Math.max(1, fromList.length)] || {
                x: width * 0.5,
                y: height * 0.45,
                nx: 0.5,
                ny: 0.5,
                alpha: 1,
              };
            const tp =
              toList[i % Math.max(1, toList.length)] || {
                x: width * 0.5,
                y: height * 0.45,
                nx: 0.5,
                ny: 0.5,
                alpha: 1,
              };
            const o = i * 8;
            bufData[o] = fp.x;
            bufData[o + 1] = fp.y;
            bufData[o + 2] = tp.x;
            bufData[o + 3] = tp.y;
            bufData[o + 4] = ((i * 73) % 628) / 100;
            bufData[o + 5] = 0.35 + ((i * 37) % 65) / 100;
            bufData[o + 6] = ((i * 53) % 100) / 100;
            const lowFreq = Math.sin(fp.nx * 7.5 + fp.ny * 4.2) * 0.08;
            const jitter = (((i * 29) % 100) / 100 - 0.5) * 0.1;
            const release = fp.nx * 0.72 + fp.ny * 0.14 + lowFreq + jitter;
            bufData[o + 7] = Math.max(0, Math.min(1, release));
          }
          typoCount = count;
          gl.bindBuffer(gl.ARRAY_BUFFER, typoBuf);
          gl.bufferData(gl.ARRAY_BUFFER, bufData, gl.DYNAMIC_DRAW);
        }

        if (typoCount > 0) {
          gl.useProgram(typoProg);
          gl.uniform2f(gl.getUniformLocation(typoProg, 'uViewport'), width, height);
          gl.uniform1f(gl.getUniformLocation(typoProg, 'uProgress'), transitionProgress);
          gl.uniform1f(gl.getUniformLocation(typoProg, 'uDirection'), trans.direction);
          gl.uniform1f(gl.getUniformLocation(typoProg, 'uDpr'), dpr);
          gl.bindVertexArray(typoVao);
          gl.drawArrays(gl.POINTS, 0, typoCount);
        }
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      gl.deleteBuffer(ambBuf);
      gl.deleteBuffer(typoBuf);
      gl.deleteVertexArray(ambVao);
      gl.deleteVertexArray(typoVao);
      gl.deleteProgram(ambProg);
      gl.deleteProgram(typoProg);
    };
  }, [transitionRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none -z-10 bg-[#030407]"
    />
  );
};

function setupCanvas2DFallback(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const pixels = Array.from({ length: 160 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    s: 1 + Math.random() * 1.6,
    a: 0.25 + Math.random() * 0.55,
    indigo: i % 4 === 0,
  }));

  let rafId = 0;
  const draw = () => {
    rafId = requestAnimationFrame(draw);
    if (document.hidden) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.fillStyle = '#030407';
    ctx.fillRect(0, 0, w, h);

    for (const p of pixels) {
      ctx.fillStyle = p.indigo
        ? `rgba(115,125,255,${p.a})`
        : `rgba(244,245,247,${p.a})`;
      ctx.fillRect(p.x * w, p.y * h, p.s, p.s);
    }
  };
  rafId = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}

export default CinematicUniverseCanvas;
