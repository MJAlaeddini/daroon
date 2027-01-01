/* The stone shader: one full-screen pass.
 *
 * For a pixel p (units: half the shorter side, so the stone's art spans −1..1):
 *  1. motion: p is displaced by the weighted sum of the stones' motion primitives (choreo.ts);
 *  2. outline: the combination's outline R(θ) is a soft maximum of the stones' own outlines,
 *     (Σ wᵢ·rᵢ(θ − turnᵢ)³)^⅓, so points and tips survive a mix instead of being averaged away;
 *  3. each stone's art is sampled at the same relative depth ρ = |p|/R(θ) inside its own outline, so every stone
 *     is fitted into the shared outline (a single stone maps exactly onto its own art);
 *  4. layers: each stone owns a soft band of depth (envelope to core), with gently wavy boundaries;
 *  5. wave: a feeling chosen in the picker enters at the side its word stands on and travels through the body; the
 *     weights then differ from place to place, a soft crest of light rides the front, and the outline follows it;
 *  6. ground: each ground has its own paintings. By night they are light and are added as they are; by day they are
 *     tinted glass, already premultiplied by their coverage, so layers of glass blend without a fringe. */

export const STONE_VS = /* glsl */ `#version 300 es
in vec2 aP;
void main() { gl_Position = vec4(aP, 0.0, 1.0); }`;

export const STONE_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;
uniform float uZoom;
uniform sampler2D uT0;
uniform sampler2D uT1;
uniform sampler2D uT2;
uniform sampler2D uT3;
uniform sampler2D uT4;
uniform sampler2D uT5;
uniform sampler2D uOutline; // 256 × rows, one outline per row
uniform float uRows;
uniform int uN;
uniform vec4 uA[6];  // weight, band, turn, outline row
uniform vec4 uB[6];  // art centre xy, desaturation, 0
uniform vec4 uM0[6]; // scale, inner, swirl, counter
uniform vec4 uM1[6]; // rise, sway, sway phase, ripple
uniform vec4 uM2[6]; // ripple phase, tremor, tremor phase, glow
uniform float uWobble;
uniform int uDark;
uniform vec2 uW[6];   // while a wave travels: weight before, weight after
uniform vec4 uWave;   // the wave: where it enters (xy), how far it is (0..1), and 0 none / 1 going in / 2 drawn out
uniform vec4 uPull;   // where it is held (xy) and how far that place has been drawn (xy)
uniform vec2 uPress;  // how far it is pressed in (negative while it swells back), and the dent under the finger
uniform float uSep;   // 0 one body, 1 come apart into its feelings
uniform int uParts;
uniform vec4 uP[3];   // a part's place xy, its size, how much of a tail still ties it to the middle
uniform vec4 uQ[3];   // shiver, shiver phase, turn, glow
out vec4 outColor;

const float TAU = 6.28318530718;

vec4 painting(int i, vec2 uv) {
  if (i == 0) return texture(uT0, uv);
  if (i == 1) return texture(uT1, uv);
  if (i == 2) return texture(uT2, uv);
  if (i == 3) return texture(uT3, uv);
  if (i == 4) return texture(uT4, uv);
  return texture(uT5, uv);
}
/* the art at a place of its square (-1..1, y up): past its edge there is nothing, not the edge's last specks drawn on and
   on as faint lines */
vec4 art(int i, vec2 at) {
  vec2 d = abs(at);
  return painting(i, vec2(at.x * 0.5 + 0.5, 0.5 - at.y * 0.5)) * (1.0 - smoothstep(0.9, 1.0, pow(pow(d.x, 8.0) + pow(d.y, 8.0), 0.125)));
}
float outline(int i, float a) {
  return texture(uOutline, vec2(a / TAU, (uA[i].w + 0.5) / uRows)).r;
}
/* how far the wave has changed the stone at p: 0 still as before, 1 already as after */
float waveAt(vec2 p) {
  if (uWave.w < 0.5) return 0.0;
  float d = clamp(length(p - uWave.xy) / 1.75, 0.0, 1.0);
  if (uWave.w > 1.5) d = 1.0 - d;
  float e = 1.0 - pow(1.0 - uWave.z, 1.7);
  return smoothstep(0.0, 1.0, (e * 1.6 - d) / 0.6);
}
float wt(int i, float v) { return uWave.w < 0.5 ? uA[i].x : mix(uW[i].x, uW[i].y, v); }
float outlineMix(float th) {
  float v = waveAt(0.72 * vec2(cos(th), sin(th)));
  float s = 0.0;
  for (int i = 0; i < uN; i++) {
    float r = outline(i, th - uA[i].z);
    s += wt(i, v) * r * r * r;
  }
  return pow(max(s, 1e-6), 1.0 / 3.0);
}

/* where a point of a drawn-out body came from: the far side stays, the near side follows, the waist grows thin */
vec2 drawn(vec2 p, vec2 d, float thin) {
  float L = length(d);
  if (L < 1e-4) return p;
  vec2 u = d / L;
  float a = dot(p, u);
  float t = smoothstep(-0.62, 0.7 + L, a);
  vec2 side = (p - a * u) * (1.0 + L * (0.22 + thin * 4.0 * t * (1.0 - t)));
  return u * (a - L * t) + side;
}
/* the give of the whole body under a finger */
vec2 give(vec2 p) {
  vec2 g = uPull.xy, d = uPull.zw;
  vec2 to = p - (g + d);
  p -= 0.38 * d * exp(-dot(to, to) / 0.36);
  p = drawn(p, 0.62 * d, 0.55);
  vec2 r = p - g;
  float near = exp(-dot(r, r) / 0.2);
  float n = length(g);
  p += uPress.y * near * (0.2 * smoothstep(0.1, 0.5, n) * g / max(n, 1e-3) + 0.5 * r * (1.0 - smoothstep(0.1, 0.5, n)));
  return p * (1.0 + 0.17 * uPress.x);
}
/* one feeling on its own, once the body has come apart */
vec4 part(int j, vec2 p) {
  int i = uN + j;
  vec4 a = uP[j], m = uQ[j];
  vec2 q = (p - a.xy) / a.z;
  q = drawn(q, -a.xy * a.w, 1.1);
  float cs = cos(m.z), sn = sin(m.z);
  q = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  q += m.x * vec2(sin(m.y + q.y * 9.0), cos(1.3 * m.y + q.x * 9.0));
  vec2 src = uB[i].xy + q;
  return art(i, src) * (1.0 + m.w * pow(1.0 - min(length(q), 1.0), 1.5));
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / (0.5 * min(uRes.x, uRes.y)) / uZoom;
  vec2 p0 = p;
  if (uPress != vec2(0.0) || uPull.zw != vec2(0.0)) p = give(p);
  float v = waveAt(p);
  float crest = uWave.w < 0.5 ? 0.0 : 4.0 * v * (1.0 - v);
  vec2 away = p - uWave.xy;
  p -= (uWave.w > 1.5 ? -1.0 : 1.0) * 0.035 * crest * away / max(length(away), 0.2);

  /* 1. motion */
  float R0 = outlineMix(atan(p.y, p.x));
  float rho0 = length(p) / R0;
  float k = pow(1.0 - min(rho0, 1.0), 2.0);
  float scale = 0.0, swirl = 0.0, rise = 0.0, glow = 0.0, ripple = 0.0;
  float sway = 0.0;
  vec2 shiver = vec2(0.0);
  for (int i = 0; i < uN; i++) {
    float w = wt(i, v);
    vec4 m0 = uM0[i], m1 = uM1[i], m2 = uM2[i];
    scale += w * (m0.x + m0.y * k);
    swirl += w * (m0.z * k + m0.w * (1.0 - 2.0 * smoothstep(0.3, 0.75, rho0)));
    rise += w * m1.x * k;
    sway += w * m1.y * sin(m1.z - 2.6 * p.y) * smoothstep(-0.7, 0.8, p.y);
    ripple += w * m1.w * sin(16.0 * rho0 - m2.x);
    shiver += w * m2.y * vec2(sin(m2.z + p.y * 9.0), cos(1.3 * m2.z + p.x * 9.0));
    glow += w * m2.w;
  }
  vec2 q = p / (1.0 + scale);
  float cs = cos(-swirl), sn = sin(-swirl);
  q = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  q.y -= rise;
  q.x -= sway;
  q *= 1.0 + ripple;
  q += shiver;

  /* 2–4. outline, depth, layers */
  float th = atan(q.y, q.x);
  float R = outlineMix(th);
  float rho = length(q) / R;
  float rb = rho + 0.06 * sin(2.0 * th + uWobble) + 0.04 * sin(3.0 * th - 1.7 * uWobble);
  vec4 sum = vec4(0.0), was = vec4(0.0), will = vec4(0.0);
  float msum = 0.0;
  vec2 ends = vec2(0.0);
  for (int i = 0; i < uN; i++) {
    float layer = exp(-pow((rb - uA[i].y) / 0.3, 2.0)) + 1e-5;
    float g = wt(i, v) * layer;
    float phi = th - uA[i].z;
    vec2 src = uB[i].xy + vec2(cos(phi), sin(phi)) * rho * outline(i, phi);
    vec4 c = art(i, src);
    c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.45, 0.25))), uB[i].z);
    sum += g * c;
    msum += g;
    was += uW[i].x * layer * c;
    will += uW[i].y * layer * c;
    ends += uW[i] * layer;
  }
  sum /= max(msum, 1e-6);
  /* the painted light around the body is not part of it: the wave would cut it along a line, so all of it turns together */
  if (uWave.w > 0.5) {
    vec4 around = mix(was / max(ends.x, 1e-6), will / max(ends.y, 1e-6), smoothstep(0.0, 1.0, uWave.z));
    sum = mix(sum, around, smoothstep(0.94, 1.08, rho));
  }
  if (uSep > 0.0) {
    vec4 o = vec4(0.0);
    for (int j = 0; j < uParts; j++) {
      vec4 c = min(part(j, p0), vec4(1.0));
      o = uDark == 1 ? 1.0 - (1.0 - o) * (1.0 - c) : c + o * (1.0 - c.a);
    }
    sum = mix(sum, o, uSep);
  }
  float lift = glow * pow(1.0 - min(rho, 1.0), 1.5) + 0.26 * crest * (1.0 - smoothstep(0.7, 1.05, rho));

  /* 6. ground */
  if (uDark == 1) {
    vec3 light = min(sum.rgb * (1.0 + lift), vec3(1.0));
    outColor = vec4(light, max(max(light.r, light.g), light.b));
  } else {
    // more light through glass is paler glass; less is deeper
    vec3 c = lift > 0.0 ? mix(sum.rgb, vec3(sum.a), min(0.8 * lift, 0.4)) : sum.rgb * (1.0 + 0.6 * lift);
    outColor = vec4(min(c, vec3(sum.a)), sum.a);
  }
}`;

/** Joins a day painting's two halves (premultiplied colour | coverage) into one texture, once, when it is uploaded. */
export const JOIN_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
out vec4 outColor;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  float a = texelFetch(uSrc, q + ivec2(textureSize(uSrc, 0).x / 2, 0), 0).g;
  a = max(0.0, (a - 0.008) / 0.992); // what compression leaves of nothing
  outColor = vec4(min(texelFetch(uSrc, q, 0).rgb, vec3(a)), a);
}`;
