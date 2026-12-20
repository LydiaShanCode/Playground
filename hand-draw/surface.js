// WebGL renderer: turns a black-and-white "ink" canvas into a pressed sheet of
// metal, pearl or cardstock.
//
// The idea is the same one the Christmas card uses for its dies:
//   1. Strokes are drawn as plain white lines on black. That is a height map:
//      white = raised (or sunk, for a deboss), black = the flat sheet.
//   2. The hard lines are blurred twice: a narrow blur gives the crisp
//      shoulder of the die, a wide blur gives the rounded crown.
//   3. For every pixel the slope of that height map becomes a surface normal,
//      and each material has its own way of turning normal + light into colour.
// Only the light moves while you draw; grain and nacre are fixed to the sheet
// so they never flicker.

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * .5 + .5;
  gl_Position = vec4(aPos, 0., 1.);
}`;

// Pass 1 and 2: separable Gaussian blur at two radii at once.
// Red = narrow blur (die shoulder), green = wide blur (crown).
const BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSrc;
uniform vec2 uStep;      // one texel along the blur axis
uniform vec2 uRadius;    // narrow, wide radius in texels
uniform bool uFirst;     // first pass reads the ink's red channel for both
const float W[5] = float[](.2270270, .1945946, .1216216, .0540541, .0162162);
void main() {
  vec2 a = vec2(0.);
  for (int i = -4; i <= 4; i++) {
    float w = W[abs(i)];
    vec4 n = texture(uSrc, vUv + uStep * float(i) * uRadius.x * .25);
    vec4 b = texture(uSrc, vUv + uStep * float(i) * uRadius.y * .25);
    a += w * vec2(n.r, uFirst ? b.r : b.g);
  }
  outColor = vec4(a, 0., 1.);
}`;

// Pass 3: light the sheet.
const SHADE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uHeight;
uniform vec2 uRes;        // drawing buffer size in pixels
uniform float uDpr;
uniform int uMaterial;    // 0 metal, 1 pearl, 2 cardstock
uniform vec3 uTint;
uniform float uSign;      // +1 emboss, -1 deboss
uniform float uDepth;     // relief height in CSS pixels
uniform vec3 uLight;      // direction towards the lamp

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), u.x), u.y);
}
float bell(float x) { return exp(-x * x); }

// Height of the relief in CSS pixels (signed: negative for a deboss).
float height(vec2 uv) {
  vec2 t = texture(uHeight, uv).rg;
  return uSign * uDepth * (.5 * smoothstep(0., 1., t.r) + .5 * t.g);
}

// A photographer's studio for the metal to reflect: soft strip lights across
// the middle, dark flags further out. A ridge's slope reflects a different part
// of this picture, which is what draws the bright lip and the dark return.
float studio(vec2 s) {
  float axis = s.x + .26 * s.y;
  float v = .76 - .05 * s.y
    + .10 * bell((axis + .32) * 3.4)
    - .08 * bell((axis - .08) * 3.5)
    + .13 * bell((axis - .51) * 3.8);
  float a = s.x * .72 + s.y * .69, b = s.y * .72 - s.x * .69;
  float outside = .62 + .14 * tanh(a * 2.)
    + .32 * bell((a - 1.07) * 3.35)
    + .12 * bell((b + .96) * 4.)
    + .2 * bell((a + 1.9) * 4.)
    - .26 * bell((a + 1.31) * 3.7)
    - .16 * bell((b - 1.03) * 4.)
    - .1 * bell((b + .62) * 6.);
  return mix(v, outside, smoothstep(.63, 1.06, length(s)));
}

void main() {
  vec2 px = 1. / uRes;
  vec2 p = vUv * uRes / uDpr;          // CSS pixels: grain stays put on resize
  float h = height(vUv);

  // Slope of the height map → surface normal. Sampling two texels apart keeps
  // the 8-bit fallback from terracing.
  float dx = (height(vUv + vec2(px.x * 2., 0.)) - height(vUv - vec2(px.x * 2., 0.))) / (4. / uDpr);
  float dy = (height(vUv + vec2(0., px.y * 2.)) - height(vUv - vec2(0., px.y * 2.))) / (4. / uDpr);
  vec3 n = normalize(vec3(-dx, -dy, 1.));
  vec3 L = normalize(uLight);
  vec3 V = vec3(0., 0., 1.);
  // For highlights, treat the lamp as a point hovering over the sheet rather
  // than a distant sun: each pixel sees it from a slightly different angle, so
  // the glint is a spot that follows the lamp instead of washing the whole sheet.
  vec3 Lp = normalize(vec3(uLight.xy - (vUv - .5) * 2., uLight.z * 1.2));

  // Cast shadow: march from this pixel towards the lamp. If the relief rises
  // above the ray, part of the light is blocked. Kept faint and grainy.
  vec2 dir = normalize(L.xy + 1e-4);
  float rise = L.z / max(.15, length(L.xy));
  float block = 0.;
  for (int i = 1; i <= 8; i++) {
    float d = float(i) * 1.5;                          // CSS px
    float hs = height(vUv + dir * d * uDpr * px);
    block = max(block, clamp((hs - (h + d * rise)) / 2., 0., 1.) * (1. - float(i) / 10.));
  }
  float grain = .75 + .5 * hash(floor(p * 1.3));
  float slope = 1. - n.z;
  vec3 col;

  if (uMaterial == 0) {
    // Brushed metal. Brush marks run left to right, so they tilt the normal
    // up and down (in y) and stretch the highlight across them.
    float tooth = (noise(vec2(p.x * .012, p.y * 1.1)) - .5) * .12
      + (noise(vec2(p.x * .05, p.y * .35)) - .5) * .06
      + (hash(floor(p * vec2(.2, 1.))) - .5) * .05;
    n = normalize(n + vec3(0., tooth * .35, 0.));
    vec3 r = reflect(-V, n);
    // Position on the sheet shifts the reflection too, so a flat sheet shows a
    // soft gradient, and moving the lamp sweeps the whole studio across it.
    vec2 s = r.xy * 1.9 + (vUv - .5) * vec2(.7, .5) - L.xy * .6;
    float env = studio(s);
    vec3 H = normalize(Lp + V);
    float hn = max(.2, dot(H, n));
    float spec = exp(-(pow(H.x / .07, 2.) + pow(H.y / .32, 2.)) / (hn * hn));
    col = uTint * (env * 1.18 + tooth) + spec * .3 * (.55 + .45 * uTint);
    col *= 1. - .08 * block * grain;
  } else if (uMaterial == 1) {
    // Pearl. Nacre is stacked layers thinner than a wavelength of light, so
    // colours come from thin-film interference: the hue depends on the layer
    // thickness (fixed noise) and the angle you see it at (the normal and lamp).
    float body = noise(p * .004 + 9.), drift = noise(p * .006 + body);
    float silk = noise(vec2(p.x * .02 + p.y * .009, p.y * .03)) + .5 * noise(p * .09);
    vec3 H = normalize(Lp + V);
    float nh = max(0., dot(n, H));
    vec3 r = reflect(-V, n);
    vec2 q = r.xy - L.xy * .6;
    float sky = 1. / (1. + 3. * pow(q.x + .23, 2.) + 4. * pow(q.y - .36, 2.));
    float flash = 1. / (1. + 15. * pow(q.x + .08, 2.) + 26. * pow(q.y + .18, 2.));
    float sheen = smoothstep(.45, .8, noise(p * .003 + 4.));
    float phase = 6.2 * (body * .8 + drift * .6 + silk * .25) + 5. * slope + 2.4 * dot(L.xy, vec2(1., -.8));
    vec3 film = cos(phase + vec3(0., 2.1, 4.2));
    float diffuse = 1. + (dot(n, L) - L.z) * .55;
    col = uTint * (.86 + .14 * sky + .03 * silk) * diffuse
      + film * (.008 + .025 * flash * sheen + .16 * slope)
      + vec3(pow(nh, 60.) * .22 + pow(nh, 8.) * .06)
      + vec3(.03, .02, .01) * flash;
    // An engraved cut catches light on the far bevel and settles into its floor.
    col *= 1. - .05 * smoothstep(0., -uDepth, h) - .07 * block * grain;
  } else {
    // Cardstock. Paper scatters light in every direction (Lambert), so only
    // the slope facing the lamp matters. Pulp clouds and fibre tooth are noise
    // fixed to the sheet.
    float pulp = (noise(p * .05) - .5) * .5 + (noise(p * .22) - .5) * .35 + (noise(p * .9) - .5) * .3;
    vec2 tooth = vec2(noise(p * .8 + 3.), noise(p * .8 + 7.)) - .5;
    n = normalize(n + vec3(tooth * .09, 0.));
    float shade = 1. + (dot(n, L) - L.z) * .9 - .06 * slope * slope;
    col = uTint * shade * (1. + pulp * .045);
    col *= 1. - .11 * block * grain;
  }
  outColor = vec4(clamp(col, 0., 1.), 1.);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(gl, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

export function createSurface(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) throw new Error("WebGL2 is not available in this browser.");
  // Half-float targets keep the blurred heights smooth. Without them, 8-bit
  // heights would show contour lines on gentle slopes.
  const half = !!gl.getExtension("EXT_color_buffer_float");
  const blur = program(gl, BLUR);
  const shade = program(gl, SHADE);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function texture(w, h, float) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return t;
  }
  function target(w, h) {
    const tex = texture(w, h, half);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb };
  }

  let w = 0, h = 0, dpr = 1, ink, a, b, dirty = true;

  return {
    half,
    resize(width, height, ratio) {
      w = canvas.width = width;
      h = canvas.height = height;
      dpr = ratio;
      for (const o of [ink, a?.tex, b?.tex]) if (o) gl.deleteTexture(o);
      for (const o of [a?.fb, b?.fb]) if (o) gl.deleteFramebuffer(o);
      ink = texture(w, h, false);
      a = target(w, h);
      b = target(w, h);
      dirty = true;
    },
    // Upload the 2D ink canvas and rebuild the blurred height map.
    setInk(source) {
      gl.bindTexture(gl.TEXTURE_2D, ink);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
      dirty = true;
    },
    render({ material, tint, sign, depth, light }) {
      gl.viewport(0, 0, w, h);
      if (dirty) {
        // Narrow blur ~1.2 CSS px for the die's shoulder, wide ~4.5 px for the crown.
        const radius = [1.2 * dpr, 4.5 * dpr];
        gl.useProgram(blur.p);
        gl.uniform2fv(blur.u.uRadius, radius);
        gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb);
        gl.bindTexture(gl.TEXTURE_2D, ink);
        gl.uniform1i(blur.u.uFirst, 1);
        gl.uniform2f(blur.u.uStep, 1 / w, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb);
        gl.bindTexture(gl.TEXTURE_2D, a.tex);
        gl.uniform1i(blur.u.uFirst, 0);
        gl.uniform2f(blur.u.uStep, 0, 1 / h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        dirty = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(shade.p);
      gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform2f(shade.u.uRes, w, h);
      gl.uniform1f(shade.u.uDpr, dpr);
      gl.uniform1i(shade.u.uMaterial, material);
      gl.uniform3fv(shade.u.uTint, tint);
      gl.uniform1f(shade.u.uSign, sign);
      gl.uniform1f(shade.u.uDepth, depth);
      gl.uniform3fv(shade.u.uLight, light);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
