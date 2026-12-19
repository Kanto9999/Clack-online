import type { EnhancementParams } from '../types';

export interface ShaderTransformOptions {
  zoom: number;
  panX: number;
  panY: number;
  rotationRad: number;
  fogOn?: boolean;
  fogIntensity?: number; // 0..1
  fogBlurCount?: number; // 1..16
}

const DEFAULT_TRANSFORM: ShaderTransformOptions = {
  zoom: 1,
  panX: 0,
  panY: 0,
  rotationRad: 0,
  fogOn: false,
  fogIntensity: 0,
  fogBlurCount: 8,
};

const VERTEX_SHADER = `
attribute vec2 aPosition;
attribute vec2 aTexCoord;
varying vec2 vUv;
void main() {
  vUv = aTexCoord;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

varying vec2 vUv;
uniform sampler2D uCurrTex;
uniform sampler2D uPrevTex;
uniform vec2 uTexelSize;
uniform float uHasPrev;

// Edit transform uniforms (Zoom / Pan / Rotation / Shake / Face Tracking)
uniform float uZoom;
uniform vec2 uPan;
uniform float uRotation;
uniform float uAspect;

uniform float uSharpen;          // 0..1
uniform float uDenoise;          // 0..1
uniform float uDetail;           // 0..1
uniform float uDeblock;          // 0..1
uniform float uContrast;         // 0.5..1.5
uniform float uSaturation;       // 0..2.0
uniform float uFrameBlend;       // 0 or 1
uniform float uMotionBlurOn;     // 0 or 1
uniform float uMotionStrength;   // 0..1
uniform float uShutterRatio;     // 0..1
uniform float uBlurSamples;      // 1..12
uniform float uMotionSens;       // 0..1
uniform float uEdgeProtect;      // 0..1
uniform float uFogOn;            // 0 or 1
uniform float uFogIntensity;     // 0..1
uniform float uFogBlurCount;     // 1..16

vec2 transformUv(vec2 uv) {
  vec2 centered = uv - vec2(0.5);
  centered.x *= uAspect;
  float cosR = cos(-uRotation);
  float sinR = sin(-uRotation);
  vec2 rotated = vec2(
    centered.x * cosR - centered.y * sinR,
    centered.x * sinR + centered.y * cosR
  );
  rotated.x /= max(uAspect, 0.1);
  vec2 zoomed = rotated / max(uZoom, 1.0);
  return clamp(zoomed + uPan + vec2(0.5), vec2(0.0), vec2(1.0));
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 sampleCurr(vec2 uv) {
  return texture2D(uCurrTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
}

vec3 samplePrev(vec2 uv) {
  return texture2D(uPrevTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
}

vec3 applySCurveContrast(vec3 color, float contrastVal) {
  vec3 c = (color - 0.5) * contrastVal + 0.5;
  c = clamp(c, 0.0, 1.0);
  float sBoost = clamp((contrastVal - 1.0) * 0.65, -0.25, 0.45);
  vec3 sCurve = c * c * (3.0 - 2.0 * c);
  return mix(c, sCurve, sBoost);
}

vec3 applySmartSaturation(vec3 color, float satVal) {
  float y = luma(color);
  float maxC = max(color.r, max(color.g, color.b));
  float minC = min(color.r, min(color.g, color.b));
  float curSat = maxC - minC;
  float vibranceFactor = mix(satVal, 1.0 + (satVal - 1.0) * 0.55, smoothstep(0.45, 0.9, curSat));
  return clamp(mix(vec3(y), color, vibranceFactor), 0.0, 1.0);
}

void main() {
  vec2 uv = transformUv(vUv);
  vec2 px = uTexelSize / max(uZoom, 1.0);
  vec3 c = sampleCurr(uv);

  vec3 n  = sampleCurr(uv + vec2( 0.0, -px.y));
  vec3 s  = sampleCurr(uv + vec2( 0.0,  px.y));
  vec3 w  = sampleCurr(uv + vec2(-px.x,  0.0));
  vec3 e  = sampleCurr(uv + vec2( px.x,  0.0));
  vec3 nw = sampleCurr(uv + vec2(-px.x, -px.y));
  vec3 ne = sampleCurr(uv + vec2( px.x, -px.y));
  vec3 sw = sampleCurr(uv + vec2(-px.x,  px.y));
  vec3 se = sampleCurr(uv + vec2( px.x,  px.y));

  float gx = luma(ne + 2.0 * e + se - nw - 2.0 * w - sw);
  float gy = luma(sw + 2.0 * s + se - nw - 2.0 * n - ne);
  float edgeMag = sqrt(gx * gx + gy * gy);
  float edgeMask = smoothstep(0.06, 0.35 + (1.0 - uEdgeProtect) * 0.35, edgeMag);

  // 1. Edge-aware bilateral denoise & macroblock deblocking
  float softAmt = uDenoise * 0.72 + uDeblock * 0.55;
  vec3 base = c;
  if (softAmt > 0.01) {
    float sigma = mix(0.045, 0.20, clamp(softAmt, 0.0, 1.0)) * (1.0 - edgeMask * uEdgeProtect * 0.78);
    float invTwoSigmaSq = 1.0 / max(2.0 * sigma * sigma, 0.0002);

    vec3 sum = c * 1.35;
    float wSum = 1.35;

    float wn  = exp(-dot(n  - c, n  - c) * invTwoSigmaSq);
    float ws  = exp(-dot(s  - c, s  - c) * invTwoSigmaSq);
    float ww  = exp(-dot(w  - c, w  - c) * invTwoSigmaSq);
    float we  = exp(-dot(e  - c, e  - c) * invTwoSigmaSq);
    float wnw = exp(-dot(nw - c, nw - c) * invTwoSigmaSq) * 0.7;
    float wne = exp(-dot(ne - c, ne - c) * invTwoSigmaSq) * 0.7;
    float wsw = exp(-dot(sw - c, sw - c) * invTwoSigmaSq) * 0.7;
    float wse = exp(-dot(se - c, se - c) * invTwoSigmaSq) * 0.7;

    sum += n * wn + s * ws + w * ww + e * we + nw * wnw + ne * wne + sw * wsw + se * wse;
    wSum += wn + ws + ww + we + wnw + wne + wsw + wse;

    vec3 bilateral = sum / max(wSum, 1.0);
    if (uDeblock > 0.02) {
      vec3 wideAvg = (
        sampleCurr(uv + vec2( 2.0 * px.x,  0.0)) +
        sampleCurr(uv + vec2(-2.0 * px.x,  0.0)) +
        sampleCurr(uv + vec2( 0.0,  2.0 * px.y)) +
        sampleCurr(uv + vec2( 0.0, -2.0 * px.y))
      ) * 0.25;
      float flatMask = 1.0 - smoothstep(0.015, 0.085, length(wideAvg - c));
      bilateral = mix(bilateral, wideAvg, flatMask * uDeblock * 0.45);
    }
    base = mix(c, bilateral, clamp(softAmt * (1.0 - edgeMask * uEdgeProtect * 0.65), 0.0, 0.92));
  }

  // 2. Contrast Adaptive Sharpening (AMD FidelityFX CAS-inspired)
  vec3 sharpened = base;
  if (uSharpen > 0.005) {
    vec3 minRGB = min(min(min(n, s), min(w, e)), base);
    vec3 maxRGB = max(max(max(n, s), max(w, e)), base);
    vec3 minRGB2 = min(minRGB, min(min(nw, ne), min(sw, se)));
    vec3 maxRGB2 = max(maxRGB, max(max(nw, ne), max(sw, se)));
    minRGB = (minRGB + minRGB2) * 0.5;
    maxRGB = (maxRGB + maxRGB2) * 0.5;

    vec3 ampRGB = clamp(min(minRGB, 2.0 - maxRGB) / max(maxRGB, vec3(0.0001)), 0.0, 1.0);
    ampRGB = sqrt(ampRGB);

    float peak = -1.0 / mix(9.2, 4.35, clamp(uSharpen, 0.0, 1.0));
    vec3 wCAS = ampRGB * peak;
    wCAS *= mix(1.0, 1.0 - edgeMask * 0.42, uEdgeProtect);

    vec3 crossSum = n + s + w + e;
    vec3 rcpWeight = 1.0 / (1.0 + 4.0 * wCAS);
    vec3 casOut = clamp((crossSum * wCAS + base) * rcpWeight, 0.0, 1.0);

    float extraPunch = smoothstep(0.55, 1.0, uSharpen) * 0.48;
    vec3 hiFreq = base - (n + s + w + e) * 0.25;
    casOut = clamp(casOut + hiFreq * extraPunch * (1.0 - edgeMask * 0.35), 0.0, 1.0);

    sharpened = casOut;
  }

  // 3. Multi-scale local micro-contrast / detail recovery
  vec3 detailed = sharpened;
  if (uDetail > 0.01) {
    vec3 blurWide = (
      sampleCurr(uv + vec2( 2.2 * px.x,  2.2 * px.y)) +
      sampleCurr(uv + vec2(-2.2 * px.x,  2.2 * px.y)) +
      sampleCurr(uv + vec2( 2.2 * px.x, -2.2 * px.y)) +
      sampleCurr(uv + vec2(-2.2 * px.x, -2.2 * px.y)) +
      sampleCurr(uv + vec2( 3.6 * px.x,  0.0)) +
      sampleCurr(uv + vec2(-3.6 * px.x,  0.0)) +
      sampleCurr(uv + vec2( 0.0,  3.6 * px.y)) +
      sampleCurr(uv + vec2( 0.0, -3.6 * px.y))
    ) * 0.125;

    vec3 midFreq = sharpened - blurWide;
    float l = luma(sharpened);
    float toneMask = smoothstep(0.02, 0.18, l) * (1.0 - smoothstep(0.84, 0.99, l));
    float detailBoost = uDetail * 0.92 * (0.45 + 0.55 * toneMask);
    detailed = clamp(sharpened + midFreq * detailBoost, 0.0, 1.0);
  }

  // 4. Temporal Frame Blending & Motion-Adaptive Shutter Blur
  vec3 finalRgb = detailed;
  if (uHasPrev > 0.5 && (uFrameBlend > 0.5 || (uMotionBlurOn > 0.5 && uMotionStrength > 0.01))) {
    vec3 prevC = samplePrev(uv);
    float diff = length(c - prevC);
    float motionThresh = mix(0.16, 0.025, uMotionSens);
    float motionWeight = smoothstep(motionThresh, motionThresh + 0.24, diff);

    if (uFrameBlend > 0.5) {
      float blendFactor = mix(0.0, 0.22, motionWeight * (1.0 - edgeMask * 0.35));
      finalRgb = mix(finalRgb, prevC, blendFactor);
    }

    if (uMotionBlurOn > 0.5 && uMotionStrength > 0.01 && motionWeight > 0.01) {
      float dPx = luma(samplePrev(uv + vec2(px.x, 0.0))) - luma(samplePrev(uv - vec2(px.x, 0.0)));
      float dPy = luma(samplePrev(uv + vec2(0.0, px.y))) - luma(samplePrev(uv - vec2(0.0, px.y)));
      vec2 grad = vec2(dPx, dPy);
      vec2 dir = length(grad) > 0.004 ? normalize(grad) : vec2(1.0, 0.0);

      float maxRadiusPx = (uShutterRatio * uMotionStrength) * 11.0 * motionWeight;
      maxRadiusPx *= mix(1.0, 1.0 - edgeMask * 0.45, uEdgeProtect * 0.7);

      vec3 accum = finalRgb;
      float wTotal = 1.0;
      int steps = int(clamp(uBlurSamples, 1.0, 12.0));

      for (int i = 1; i <= 12; i++) {
        if (i > steps) break;
        float t = float(i) / float(steps);
        vec2 offset = dir * (px * maxRadiusPx * t);
        float wTap = (1.0 - t * 0.65);
        vec3 tapFwd = mix(sampleCurr(uv + offset), samplePrev(uv + offset), 0.28);
        vec3 tapBack = mix(sampleCurr(uv - offset), samplePrev(uv - offset), 0.28);
        accum += (tapFwd + tapBack) * wTap;
        wTotal += wTap * 2.0;
      }

      vec3 motionBlurred = accum / max(wTotal, 1.0);
      finalRgb = mix(finalRgb, motionBlurred, motionWeight * clamp(uMotionStrength * 1.15, 0.0, 1.0));
    }
  }

  // 5. Filmic S-Curve Contrast & Smart Vibrance
  finalRgb = applySCurveContrast(finalRgb, uContrast);
  finalRgb = applySmartSaturation(finalRgb, uSaturation);

  // 6. Bright Fog (luminous brightening + controllable multi-layer blur object count)
  if (uFogOn > 0.5 && uFogIntensity > 0.002) {
    float countF = clamp(uFogBlurCount, 1.0, 16.0);
    int countI = int(countF);
    float spread = uFogIntensity * 0.042;
    vec3 fogAccum = finalRgb;
    float fogWeight = 1.0;

    // Golden-angle spiral creates organic overlapping hazy blur objects
    for (int i = 1; i <= 16; i++) {
      if (i > countI) break;
      float fi = float(i);
      float angle = fi * 2.3999632; // golden angle in radians
      float dist = sqrt(fi / countF) * spread;
      vec2 offset = vec2(cos(angle) / max(uAspect, 0.25), sin(angle)) * dist;
      vec3 tap = sampleCurr(uv + offset);
      float w = mix(1.0, 0.65, fi / 16.0);
      fogAccum += tap * w;
      fogWeight += w;
    }

    vec3 blurredFog = fogAccum / max(fogWeight, 1.0);
    // Bright luminous mist color (cool-white atmospheric bloom)
    vec3 mistColor = vec3(0.96, 0.98, 1.0);
    float brightnessLift = pow(uFogIntensity, 0.95) * 0.86;
    // Screen blend keeps soft dreamy bright glow while rising toward white haze
    vec3 brightened = 1.0 - (1.0 - blurredFog) * (1.0 - vec3(uFogIntensity * 0.72));
    vec3 fogged = mix(brightened, mistColor, brightnessLift * 0.78);
    // Softly blend blurred & brightened result over the frame
    finalRgb = mix(finalRgb, fogged, clamp(uFogIntensity * 0.96, 0.0, 1.0));
  }

  gl_FragColor = vec4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('WebGL shader creation failed');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createVideoTexture(gl: WebGLRenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('WebGL texture creation failed');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

export class WebGLVideoEnhancer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private currTex: WebGLTexture;
  private prevTex: WebGLTexture;
  private hasPrev = false;
  private lastVideoTime = -1;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, options?: { preserveDrawingBuffer?: boolean }) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: options?.preserveDrawingBuffer ?? true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL is not supported');
    }
    this.gl = gl;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!program) throw new Error('WebGL program creation failed');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'WebGL link failed');
    }
    this.program = program;
    gl.useProgram(program);

    const quad = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    const uvLoc = gl.getAttribLocation(program, 'aTexCoord');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

    this.currTex = createVideoTexture(gl);
    this.prevTex = createVideoTexture(gl);

    const names = [
      'uCurrTex',
      'uPrevTex',
      'uTexelSize',
      'uHasPrev',
      'uZoom',
      'uPan',
      'uRotation',
      'uAspect',
      'uSharpen',
      'uDenoise',
      'uDetail',
      'uDeblock',
      'uContrast',
      'uSaturation',
      'uFrameBlend',
      'uMotionBlurOn',
      'uMotionStrength',
      'uShutterRatio',
      'uBlurSamples',
      'uMotionSens',
      'uEdgeProtect',
      'uFogOn',
      'uFogIntensity',
      'uFogBlurCount',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(program, n);
    }

    gl.uniform1i(this.uniforms.uCurrTex, 0);
    gl.uniform1i(this.uniforms.uPrevTex, 1);
  }

  public resetTemporal() {
    this.hasPrev = false;
    this.lastVideoTime = -1;
  }

  public render(
    video: HTMLVideoElement,
    width: number,
    height: number,
    params: EnhancementParams,
    transform: ShaderTransformOptions = DEFAULT_TRANSFORM,
  ) {
    const gl = this.gl;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);

    const isNewFrame = !this.hasPrev || Math.abs(video.currentTime - this.lastVideoTime) > 0.0005;
    if (isNewFrame) {
      if (this.hasPrev) {
        const tmp = this.prevTex;
        this.prevTex = this.currTex;
        this.currTex = tmp;
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.currTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

      if (!this.hasPrev) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        this.hasPrev = true;
      } else {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
      }

      this.lastVideoTime = video.currentTime;
    } else {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.currTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
    }

    gl.uniform2f(this.uniforms.uTexelSize, 1 / Math.max(1, width), 1 / Math.max(1, height));
    gl.uniform1f(this.uniforms.uHasPrev, this.hasPrev ? 1 : 0);
    gl.uniform1f(this.uniforms.uZoom, Math.max(1, transform.zoom));
    gl.uniform2f(this.uniforms.uPan, transform.panX, transform.panY);
    gl.uniform1f(this.uniforms.uRotation, transform.rotationRad);
    gl.uniform1f(this.uniforms.uAspect, width / Math.max(1, height));
    gl.uniform1f(this.uniforms.uSharpen, params.sharpen / 100);
    gl.uniform1f(this.uniforms.uDenoise, params.denoise / 100);
    gl.uniform1f(this.uniforms.uDetail, params.detailRecovery / 100);
    gl.uniform1f(this.uniforms.uDeblock, params.deblock / 100);
    gl.uniform1f(this.uniforms.uContrast, params.contrast / 100);
    gl.uniform1f(this.uniforms.uSaturation, params.saturation / 100);
    gl.uniform1f(this.uniforms.uFrameBlend, params.frameBlending ? 1 : 0);
    gl.uniform1f(this.uniforms.uMotionBlurOn, params.motionBlurEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms.uMotionStrength, params.motionBlurStrength / 100);
    gl.uniform1f(this.uniforms.uShutterRatio, params.shutterAngle / 360);
    gl.uniform1f(this.uniforms.uBlurSamples, params.blurSamples);
    gl.uniform1f(this.uniforms.uMotionSens, params.motionSensitivity / 100);
    gl.uniform1f(this.uniforms.uEdgeProtect, params.edgeProtection / 100);
    gl.uniform1f(this.uniforms.uFogOn, transform.fogOn ? 1 : 0);
    gl.uniform1f(this.uniforms.uFogIntensity, Math.max(0, Math.min(1, transform.fogIntensity ?? 0)));
    gl.uniform1f(this.uniforms.uFogBlurCount, Math.max(1, Math.min(16, transform.fogBlurCount ?? 8)));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  public dispose() {
    const gl = this.gl;
    gl.deleteTexture(this.currTex);
    gl.deleteTexture(this.prevTex);
    gl.deleteProgram(this.program);
  }
}
