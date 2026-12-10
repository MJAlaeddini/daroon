/* The stone shader: one full-screen pass.
 *
 * For a pixel p (units: half the shorter side, so the stone's art spans −1..1):
 *  1. motion: p is displaced by the weighted sum of the stones' motion primitives (choreo.ts);
 *  2. outline: the combination's outline R(θ) is a soft maximum of the stones' own outlines,
 *     (Σ wᵢ·rᵢ(θ − turnᵢ)³)^⅓, so points and tips survive a mix instead of being averaged away;
 *  3. each stone's art is sampled at the same relative depth ρ = |p|/R(θ) inside its own outline, so every stone
 *     is fitted into the shared outline (a single stone maps exactly onto its own art);
 *  4. layers: each stone owns a soft band of depth (envelope to core), with gently wavy boundaries;
 *  5. colour: on a dark ground the light is added as is; on a light ground it is the same glass in daylight
 *     (vivid colour that never goes dark, white threads where the light peaks, a pale halo of its own colour). */

export const STONE_VS = /* glsl */ `#version 300 es
in vec2 aP;
void main() { gl_Position = vec4(aP, 0.0, 1.0); }`;

/**
 * How the chosen feelings are put together: 0 is today's mix (one shared outline, layers by depth); 1 the
 * «relational» mix (each feeling keeps its own outline, art and movement, as veils); 2 the «lantern» under review
 * (the heaviest feeling's painting is the glass, the others are soft light inside it). See the blocks in main.
 */
export type MixMode = 0 | 1 | 2;
export const stoneFS = (mix: MixMode = 0) => /* glsl */ `#version 300 es
#define MIX ${mix}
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
uniform vec4 uC[6];  // relational mix: offset xy inside the envelope, tension, contain
uniform float uWobble;
uniform int uDark;
out vec4 outColor;

const float TAU = 6.28318530718;

vec3 art(int i, vec2 uv) {
  if (i == 0) return texture(uT0, uv).rgb;
  if (i == 1) return texture(uT1, uv).rgb;
  if (i == 2) return texture(uT2, uv).rgb;
  if (i == 3) return texture(uT3, uv).rgb;
  if (i == 4) return texture(uT4, uv).rgb;
  return texture(uT5, uv).rgb;
}
/* a blurred copy of a stone's art, from its mip chain (level l: a blur about 2^l texels wide) */
vec3 artLod(int i, vec2 uv, float l) {
  if (i == 0) return textureLod(uT0, uv, l).rgb;
  if (i == 1) return textureLod(uT1, uv, l).rgb;
  if (i == 2) return textureLod(uT2, uv, l).rgb;
  if (i == 3) return textureLod(uT3, uv, l).rgb;
  if (i == 4) return textureLod(uT4, uv, l).rgb;
  return textureLod(uT5, uv, l).rgb;
}
float peak(vec3 c) { return max(max(c.r, c.g), c.b); }
float outline(int i, float a) {
  return texture(uOutline, vec2(a / TAU, (uA[i].w + 0.5) / uRows)).r;
}
float outlineMix(float th) {
  float s = 0.0;
  for (int i = 0; i < uN; i++) {
    float r = outline(i, th - uA[i].z);
    s += uA[i].x * r * r * r;
  }
  return pow(max(s, 1e-6), 1.0 / 3.0);
}

/* a hue at full brightness -> a little more saturated, and never darker than a floor lightness */
vec3 dayColour(vec3 hue) {
  vec3 c = pow(hue, vec3(1.4));
  float L = pow(dot(pow(c, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)), 1.0 / 3.0);
  return mix(c, vec3(1.0), clamp((0.7 - L) / max(1.0 - L, 1e-4), 0.0, 1.0));
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / (0.5 * min(uRes.x, uRes.y)) / uZoom;

#if MIX == 0
  /* 1. motion */
  float R0 = outlineMix(atan(p.y, p.x));
  float rho0 = length(p) / R0;
  float k = pow(1.0 - min(rho0, 1.0), 2.0);
  float scale = 0.0, swirl = 0.0, rise = 0.0, glow = 0.0, ripple = 0.0;
  float sway = 0.0;
  vec2 shiver = vec2(0.0);
  for (int i = 0; i < uN; i++) {
    float w = uA[i].x;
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
  vec3 light = vec3(0.0);
  float msum = 0.0;
  float crisp = 0.0; // the light before any desaturation: the threads are measured against it
  vec2 uvs[6];
  float gs[6];
  for (int i = 0; i < uN; i++) {
    float g = uA[i].x * exp(-pow((rb - uA[i].y) / 0.3, 2.0)) + 1e-5 * uA[i].x;
    float phi = th - uA[i].z;
    vec2 src = uB[i].xy + vec2(cos(phi), sin(phi)) * rho * outline(i, phi);
    vec2 uv = vec2(src.x * 0.5 + 0.5, 0.5 - src.y * 0.5);
    vec3 c = art(i, uv);
    crisp += g * peak(c);
    c = mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))), uB[i].z);
    light += g * c;
    msum += g;
    uvs[i] = uv;
    gs[i] = g;
  }
  light /= max(msum, 1e-6);
  light *= 1.0 + glow * pow(1.0 - min(rho, 1.0), 1.5);
#elif MIX == 1 || MIX == 2
  /* the relational mix: every feeling keeps its own outline, its own art and its own movement. The heaviest holds
     the others; they are veils in front of it, smaller, moved up when lighter and down when heavier. Where a veil
     agrees with what holds it, its rim melts into it; where they pull apart (pleasant against unpleasant), the
     veil keeps a clear edge and meets it at a seam of its own light. A livelier feeling inside a calmer one has its
     movement held in, and its light presses outward instead. A single feeling is drawn exactly as designed. */
  vec3 light = vec3(0.0);
  float msum = 0.0, crisp = 0.0, rho = 9.0;
  vec3 glass = vec3(0.0), inside = vec3(0.0);
  vec2 uvs[6];
  float gs[6];
  int env = 0;
  for (int j = 1; j < uN; j++)
    if (uA[j].y > uA[env].y) env = j;
  for (int r = 0; r < uN; r++) {
    // the r-th veil from the back: the r-th largest band
    int i = 0;
    for (int j = 0; j < uN; j++) {
      int rank = 0;
      for (int k2 = 0; k2 < uN; k2++)
        if (uA[k2].y > uA[j].y || (uA[k2].y == uA[j].y && k2 < j)) rank++;
      if (rank == r) i = j;
    }
    float inner = (uN == 1 || i == env) ? 0.0 : 1.0 - uA[i].y;
    float carry = i != env ? 0.5 : 0.0;
#if MIX == 2
    // how much of the glass this feeling is: one alone, or the heaviest of several. It eases with every change (its
    // weight and depth do), so a feeling slides from glass to light inside and back without a jump
    float solo = smoothstep(0.72, 0.97, uA[i].x);
    float isGlass = uN == 1 ? 1.0 : max(solo, smoothstep(0.6, 0.9, uA[i].y));
    inner = (1.0 - isGlass) * (1.0 - min(uA[i].y, 0.9));
    carry = 0.5 * (1.0 - isGlass);
#endif
    float sc = 1.0 - 0.46 * inner;
    float ten = uC[i].z, con = uC[i].w;
    float damp = 1.0 - 0.55 * con;
    vec4 m0 = uM0[i] * damp, m1 = uM1[i], m2 = uM2[i];
    m1.x *= damp;
    m1.y *= damp;
    m1.w *= damp;
    m2.y *= damp;
    // inside the envelope it is also carried by the envelope's breath and turn
    m0.xz += carry * uM0[env].xz;
    m1.x += carry * uM1[env].x;
    vec2 qi = (p - uC[i].xy) / sc;
    float r0 = length(qi) / outline(i, atan(qi.y, qi.x) - uA[i].z);
    float k = pow(1.0 - min(r0, 1.0), 2.0);
    float scale = m0.x + m0.y * k;
    float swirl = m0.z * k + m0.w * (1.0 - 2.0 * smoothstep(0.3, 0.75, r0));
    qi /= 1.0 + scale;
    float cs = cos(-swirl), sn = sin(-swirl);
    qi = vec2(cs * qi.x - sn * qi.y, sn * qi.x + cs * qi.y);
    qi.y -= m1.x * k;
    qi.x -= m1.y * sin(m1.z - 2.6 * qi.y) * smoothstep(-0.7, 0.8, qi.y);
    qi *= 1.0 + m1.w * sin(16.0 * r0 - m2.x);
    qi += m2.y * vec2(sin(m2.z + qi.y * 9.0), cos(1.3 * m2.z + qi.x * 9.0));
    float phi = atan(qi.y, qi.x) - uA[i].z;
    float ri = length(qi) / outline(i, phi);
    float rw = ri + inner * (0.035 * sin(3.0 * phi + uWobble + float(i)) + 0.02 * sin(5.0 * phi - uWobble));
    vec2 src = uB[i].xy + vec2(cos(phi), sin(phi)) * ri * outline(i, phi);
    vec2 uv = vec2(src.x * 0.5 + 0.5, 0.5 - src.y * 0.5);
    float fade = clamp(uA[i].x * 3.0, 0.0, 1.0);
    float soft = 1.0 - ten;
    float mask = inner > 0.0 ? smoothstep(1.06 + 0.32 * soft, 0.95 - 0.16 * soft, rw) : 1.0;
#if MIX == 2
    /* the lantern: the glass is the envelope's own painting, whole and in front; every other feeling is light
       inside it, its painting blurred to a glow (its form only hinted), which the glass lets through */
    // blurring a painting greys its colours; the light inside gets its colour back so it never reads as white
    vec3 glow = artLod(i, uv, 3.4) * 1.25;
    glow = max(mix(vec3(dot(glow, vec3(0.3, 0.45, 0.25))), glow, 1.7), 0.0);
    vec3 c = mix(glow, art(i, uv), isGlass) * fade;
#else
    vec3 c = art(i, uv) * mask * fade;
#endif
    float raw = peak(c);
#if MIX == 2
    // in daylight, white threads are where a painting's light peaks; the light inside has none
    raw = mix(peak(artLod(i, uv, 3.6)) * fade, raw, isGlass);
#endif
    c = mix(c, vec3(dot(c, vec3(0.3, 0.45, 0.25))), uB[i].z);
    c *= 1.0 + (m2.w + 0.14 * con) * pow(1.0 - min(ri, 1.0), 1.5);
    // the seam: its rim in its own colour, where it pulls against what holds it
    vec3 hue = artLod(i, vec2(0.5 + 0.5 * uB[i].x, 0.5 - 0.5 * uB[i].y), 6.0);
    hue /= max(peak(hue), 1e-3);
    c += ten * inner * fade * 0.5 * exp(-pow((rw - 0.95) / 0.04, 2.0)) * hue;
#if MIX == 2
    // lights inside never add up to white: the brighter one shows, each in its own colour
    inside = max(inside, c * (1.0 - isGlass));
    glass += c * isGlass * (1.0 - 0.3 * (1.0 - solo) * exp(-pow(ri / 0.5, 2.0)));
#else
    float cov = smoothstep(0.0, 0.55, peak(c)) * (0.62 + 0.3 * inner) * (0.6 + 0.4 * ten);
    light = light * (1.0 - cov) + c;
#endif
    float g = max(peak(c), 1e-4) + 1e-5;
    crisp += g * raw;
    msum += g;
    uvs[i] = uv;
    gs[i] = g;
    rho = min(rho, ri);
  }
#if MIX == 2
  light = glass + inside * (1.0 - 0.45 * smoothstep(0.0, 0.8, peak(glass)));
#endif
  // veils over veils add up: their brightest light is eased down instead of clipping to white, so each keeps its hue
  float L0 = peak(light);
  if (L0 > 0.8) light *= (0.8 + 0.2 * (1.0 - exp(-(L0 - 0.8) / 0.2))) / L0;
#endif

  /* 5. ground */
  float lum = max(max(light.r, light.g), light.b);
  if (uDark == 1) {
    outColor = vec4(min(light, vec3(1.0)), min(lum, 1.0));
  } else {
    /* the light ground: the same glass in daylight. Its colour is the hue of the light at full brightness, lifted
       wherever it would fall below a floor lightness (a deep blue would read as a dark fringe on a pale page);
       where the light peaks above its surroundings a thread stays white, like a highlight on glass; and a pale
       halo of its own colour, the light blurred wide, stands in for the glow it has on a dark ground. */
    vec3 haze = vec3(0.0); // the light blurred wide: the halo
    float soft = 0.0;      // the light blurred a little: what a thread stands out from
    for (int i = 0; i < uN; i++) {
      soft += gs[i] * peak(artLod(i, uvs[i], 3.6));
      vec3 h = artLod(i, uvs[i], 5.4);
      haze += gs[i] * mix(h, vec3(dot(h, vec3(0.3, 0.45, 0.25))), uB[i].z);
    }
    haze /= max(msum, 1e-6);
    float thread = (crisp - soft) / max(msum, 1e-6);
    vec3 col = dayColour(light / max(lum, 1e-4));
    float fil = smoothstep(0.03, 0.12, thread) * smoothstep(0.2, 0.55, lum);
    col = mix(col, vec3(1.0), 0.85 * fil);
    float a = pow(smoothstep(0.02, 0.42, lum), 0.8) * smoothstep(1.45, 1.05, rho);
    float hl = peak(haze);
    float ha = 0.42 * smoothstep(0.015, 0.3, hl) * smoothstep(1.9, 1.2, rho);
    vec3 hcol = dayColour(haze / max(hl, 1e-4));
    outColor = vec4(col * a + hcol * ha * (1.0 - a), a + ha * (1.0 - a));
  }
}`;
/** Today's mix; the app compiles this one. */
export const STONE_FS = stoneFS(0);
