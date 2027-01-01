/* WebGL2 renderer for the emotion stone: one full-screen pass over up to six stones' art (see glsl.ts).
 * Premultiplied output, so it sits on a dark ground as light and on a light ground as tinted glass. */
import { ART, artImage, MIX_IDS, OUTLINE_BINS, type ArtId, type Theme } from './art';
import { MAX_SLOTS, type Frame } from './compose';
import { JOIN_FS, STONE_FS, STONE_VS } from './glsl';
import { EMOTION_IDS } from './presets';

export type { Theme };
export interface DrawOptions {
  theme: Theme;
  /** 1 shows the whole art square; larger is closer */
  zoom?: number;
}
export interface StoneRenderer {
  readonly canvas: HTMLCanvasElement;
  /** false while some art this frame needs is still loading (nothing is drawn then) */
  draw(frame: Frame, opts: DrawOptions): boolean;
  dispose(): void;
}

/* outline rows: the twelve stones, the resting stone (calm's outline), the painted mixes (the order in compose.ts) */
const ROWS: ArtId[] = [...EMOTION_IDS, 'calm', ...MIX_IDS];
/** paintings kept on the GPU per canvas, about 6 MB each; the least recently drawn makes room */
const MAX_TEX = 14;

export class GLStoneRenderer implements StoneRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private vao: WebGLVertexArrayObject;
  private tex = new Map<string, WebGLTexture>();
  private join: { prog: WebGLProgram; fb: WebGLFramebuffer } | null = null;
  private outlineTex: WebGLTexture;
  lost = false;

  constructor(canvas: HTMLCanvasElement, preserve = false) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: preserve,
    });
    if (!gl) throw new Error('webgl2 unavailable');
    this.gl = gl;
    this.prog = program(gl, STONE_VS, STONE_FS);
    gl.useProgram(this.prog);
    for (const n of [
      'uRes',
      'uPull',
      'uPress',
      'uSep',
      'uParts',
      'uP',
      'uQ',
      'uZoom',
      'uOutline',
      'uRows',
      'uN',
      'uA',
      'uB',
      'uM0',
      'uM1',
      'uM2',
      'uW',
      'uWave',
      'uWobble',
      'uDark',
    ])
      this.u[n] = gl.getUniformLocation(this.prog, n);
    for (let i = 0; i < 6; i++) gl.uniform1i(gl.getUniformLocation(this.prog, `uT${i}`), i);
    gl.uniform1i(this.u.uOutline, 6);

    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'aP');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    /* outlines as a small float texture, repeating around the circle */
    const data = new Float32Array(OUTLINE_BINS * ROWS.length);
    ROWS.forEach((id, r) => data.set(ART[id].outline, r * OUTLINE_BINS));
    this.outlineTex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.outlineTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, OUTLINE_BINS, ROWS.length, 0, gl.RED, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
  }

  /** the painting of a stone as a texture in this context, uploaded the first time it is needed */
  private texture(id: ArtId, theme: Theme): WebGLTexture | null {
    const key = `${theme}/${id}`;
    const have = this.tex.get(key);
    if (have) {
      this.tex.delete(key);
      this.tex.set(key, have);
      return have;
    }
    const im = artImage(id, theme);
    if (!im) return null;
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    let t = this.blank();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, im);
    if (theme === 'light') t = this.joined(t, im.naturalWidth / 2, im.naturalHeight);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.tex.set(key, t);
    if (this.tex.size > MAX_TEX) {
      const [old, o] = this.tex.entries().next().value!;
      gl.deleteTexture(o);
      this.tex.delete(old);
    }
    return t;
  }
  /** an empty texture, bound to unit 7 */
  private blank(): WebGLTexture {
    const gl = this.gl,
      t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  /** a day painting's colour and coverage halves as one premultiplied texture (left bound to unit 7) */
  private joined(src: WebGLTexture, w: number, h: number): WebGLTexture {
    const gl = this.gl;
    if (!this.join) {
      const prog = program(gl, STONE_VS, JOIN_FS);
      gl.useProgram(prog);
      gl.uniform1i(gl.getUniformLocation(prog, 'uSrc'), 0);
      this.join = { prog, fb: gl.createFramebuffer()! };
    }
    const t = this.blank();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.join.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.join.prog);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteTexture(src);
    gl.activeTexture(gl.TEXTURE7);
    return t;
  }

  draw(fr: Frame, opts: DrawOptions): boolean {
    const gl = this.gl,
      u = this.u;
    if (this.lost) return false;
    const t = fr.touch,
      fits = t && t.sep > 0 && fr.slots.length + t.parts.length <= MAX_SLOTS,
      /* a part whose painting is not here yet keeps the stone whole, rather than stopping it */
      parts = fits && t.parts.every((s) => this.texture(s.art, opts.theme)) ? t.parts : [];
    const texs = [...fr.slots, ...parts].map((s) => this.texture(s.art, opts.theme));
    /* something is still loading: leave what is on the canvas */
    if (texs.some((t) => !t)) return false;
    const W = this.canvas.width,
      H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    texs.forEach((tx, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tx);
    });
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.outlineTex);
    const A = new Float32Array(24),
      B = new Float32Array(24),
      M0 = new Float32Array(24),
      M1 = new Float32Array(24),
      M2 = new Float32Array(24);
    fr.slots.forEach((s, i) => {
      const m = s.moves;
      A.set([s.w, s.band, s.turn, s.row], i * 4);
      B.set([s.center[0], s.center[1], s.desat, 0], i * 4);
      M0.set([m.scale, m.inner, m.swirl, m.counter], i * 4);
      M1.set([m.rise, m.sway, m.swayPh, m.ripple], i * 4);
      M2.set([m.ripplePh, m.tremor, m.tremorPh, m.glow], i * 4);
    });
    const P = new Float32Array(12),
      Q = new Float32Array(12);
    parts.forEach((s, j) => {
      const i = fr.slots.length + j;
      A.set([0, 0.5, 0, s.row], i * 4);
      B.set([s.center[0], s.center[1], 0, 0], i * 4);
      P.set([s.x, s.y, s.size, s.tail], j * 4);
      Q.set([s.shiver, s.phase, s.turn, s.glow], j * 4);
    });
    gl.uniform4f(u.uPull, t?.gx ?? 0, t?.gy ?? 0, t?.dx ?? 0, t?.dy ?? 0);
    gl.uniform2f(u.uPress, t?.press ?? 0, t?.dent ?? 0);
    gl.uniform1f(u.uSep, parts.length ? t!.sep : 0);
    gl.uniform1i(u.uParts, parts.length);
    gl.uniform4fv(u.uP, P);
    gl.uniform4fv(u.uQ, Q);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform1f(u.uZoom, opts.zoom ?? 1);
    gl.uniform1f(u.uRows, ROWS.length);
    gl.uniform1i(u.uN, fr.slots.length);
    gl.uniform4fv(u.uA, A);
    gl.uniform4fv(u.uB, B);
    gl.uniform4fv(u.uM0, M0);
    gl.uniform4fv(u.uM1, M1);
    gl.uniform4fv(u.uM2, M2);
    const W2 = new Float32Array(12);
    fr.slots.forEach((s, i) => W2.set([s.wf, s.wt], i * 2));
    gl.uniform2fv(u.uW, W2);
    const wv = fr.wave;
    gl.uniform4f(u.uWave, wv?.x ?? 0, wv?.y ?? 0, wv?.p ?? 0, wv ? (wv.back ? 2 : 1) : 0);
    gl.uniform1f(u.uWobble, fr.wobble);
    gl.uniform1i(u.uDark, opts.theme === 'dark' ? 1 : 0);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    return true;
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function program(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  return p;
}

/* a painting with real transparency, for the 2D fallback (the night's light, or the day's two halves) */
const cutOuts = new Map<string, HTMLCanvasElement>();
function cutOut(id: ArtId, im: HTMLImageElement, theme: Theme): HTMLCanvasElement {
  const key = `${theme}/${id}`;
  const have = cutOuts.get(key);
  if (have) return have;
  const n = 512,
    halves = theme === 'light' ? 2 : 1;
  const c = document.createElement('canvas');
  c.width = n * halves;
  c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(im, 0, 0, n * halves, n);
  const rgb = x.getImageData(0, 0, n, n),
    cov = halves === 2 ? x.getImageData(n, 0, n, n) : null,
    d = rgb.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = cov ? cov.data[i] : Math.max(d[i], d[i + 1], d[i + 2]);
    for (let k = 0; k < 3; k++) d[i + k] = a ? Math.min(255, (d[i + k] * 255) / a) : 0;
    d[i + 3] = a;
  }
  c.width = n;
  x.putImageData(rgb, 0, 0);
  cutOuts.set(key, c);
  return c;
}

/** Without WebGL2: the strongest stone's art, drawn as it is (no mixing, no motion). */
export class Canvas2DStoneRenderer implements StoneRenderer {
  readonly canvas: HTMLCanvasElement;
  private x: CanvasRenderingContext2D | null;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.x = canvas.getContext('2d');
  }
  draw(fr: Frame, opts: DrawOptions): boolean {
    const x = this.x;
    if (!x) return false;
    const { width: W, height: H } = this.canvas;
    const top = [...fr.slots].sort((a, b) => b.w - a.w)[0];
    const im = top && artImage(top.art, opts.theme);
    if (!im) return false;
    x.clearRect(0, 0, W, H);
    const s = (Math.min(W, H) * (opts.zoom ?? 1)) / (1 + 0.17 * (fr.touch?.press ?? 0));
    x.drawImage(
      cutOut(top.art, im, opts.theme),
      (W - s) / 2 - (top.center[0] * s) / 2,
      (H - s) / 2 + (top.center[1] * s) / 2,
      s,
      s,
    );
    return true;
  }
  dispose(): void {}
}

export function createRenderer(canvas: HTMLCanvasElement, preserve = false): StoneRenderer {
  try {
    return new GLStoneRenderer(canvas, preserve);
  } catch (e) {
    console.warn('emotion stone: WebGL2 unavailable, drawing in 2D', e);
    return new Canvas2DStoneRenderer(canvas);
  }
}
