// Relief: every game piece is drawn as a HEIGHT map, not a picture.
//
// 1. `die()` bakes each shape once into a sprite whose alpha channel is its
//    height: a soft rounded shoulder made by mixing three blurs of the
//    silhouette, with the detail lines pressed back down into it. This is the
//    same recipe the Christmas card uses for lettering and game pieces.
// 2. The games draw those sprites into one transparent canvas every frame,
//    so the whole board becomes a single height field.
// 3. `createSurface()` hands that canvas to a WebGL shader, which reads the
//    slope of the height at every pixel and lights it as pearl, cardstock or chrome.
//    Moving the light (your hand or the mouse) relights everything at once,
//    without re-baking a single sprite.

// Separable box blur, run twice per axis (close to a Gaussian).
function blur(src, w, h, r) {
  if (r < 1) return src;
  let a = src.slice(), b = new Float32Array(src.length);
  const pass = (from, to, horizontal) => {
    const n = horizontal ? w : h, lines = horizontal ? h : w;
    const step = horizontal ? 1 : w, lineStep = horizontal ? w : 1;
    const span = 2 * r + 1;
    for (let line = 0; line < lines; line++) {
      const o = line * lineStep;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += from[o + Math.min(n - 1, Math.max(0, k)) * step];
      for (let i = 0; i < n; i++) {
        to[o + i * step] = sum / span;
        const add = Math.min(n - 1, i + r + 1), drop = Math.max(0, i - r);
        sum += from[o + add * step] - from[o + drop * step];
      }
    }
  };
  for (let k = 0; k < 2; k++) {
    pass(a, b, true); [a, b] = [b, a];
    pass(a, b, false); [a, b] = [b, a];
  }
  return a;
}

function alphaOf(canvas) {
  const { width, height } = canvas;
  const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = data[4 * i + 3] / 255;
  return out;
}

function sheet(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// Turn a flat silhouette (and optional cut lines) into a rounded relief.
// `unit` is how many sprite pixels make one game unit, so shoulders keep the
// same physical width whatever resolution the sprite is baked at.
export function bake(w, h, drawShape, drawCuts, unit = 3) {
  const shape = sheet(w, h), cuts = sheet(w, h);
  drawShape(shape.getContext("2d"));
  if (drawCuts) drawCuts(cuts.getContext("2d"));
  const raw = alphaOf(shape);
  const s = unit / 3;
  const fine = blur(raw, w, h, Math.round(1 * s));
  const round = blur(raw, w, h, Math.round(2 * s));
  const roll = blur(raw, w, h, Math.round(6 * s));
  const cut = drawCuts ? blur(alphaOf(cuts), w, h, Math.max(1, Math.round(.7 * s))) : null;
  const out = sheet(w, h);
  const ctx = out.getContext("2d");
  const image = ctx.createImageData(w, h);
  for (let i = 0; i < raw.length; i++) {
    // Narrow crisp edge + rounded shoulder + broad roll, like letterpress.
    let z = (fine[i] * .18 + round[i] * .67 + roll[i] * .8) / 1.65;
    if (cut) z *= 1 - .55 * cut[i];
    image.data[4 * i] = image.data[4 * i + 1] = image.data[4 * i + 2] = 255;
    image.data[4 * i + 3] = Math.min(255, z * 255);
  }
  ctx.putImageData(image, 0, 0);
  return out;
}

// Same signature as the card's `die(path, detail, origin)`, so the card's
// game drawing code works unchanged. Sprite is 80×240 game units at 3×.
const dies = new Map();
export function die(path, detail = "", origin = 24) {
  const key = path + "|" + detail + "|" + origin;
  if (dies.has(key)) return dies.get(key);
  const frame = (c) => { c.scale(3, 3); c.translate(40, origin); };
  const shape = new Path2D(path);
  const sprite = bake(240, 720,
    (c) => { frame(c); c.fill(shape); },
    detail && ((c) => {
      frame(c);
      c.clip(shape);
      c.lineWidth = 1.6;
      c.lineCap = "round";
      c.stroke(new Path2D(detail));
    }));
  dies.set(key, sprite);
  return sprite;
}

// Pressed text (score, captions), cached per string.
const words = new Map();
export function pressedText(text, size = 20, weight = 600) {
  const key = text + size + weight;
  if (words.has(key)) return words.get(key);
  const font = `${weight} ${size * 3}px Georgia, "Times New Roman", serif`;
  const probe = sheet(1, 1).getContext("2d");
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width) + 60, h = size * 3 + 60;
  const sprite = bake(w, h, (c) => {
    c.font = font;
    c.textBaseline = "middle";
    c.fillText(text, 30, h / 2);
  });
  sprite.unitWidth = w / 3;
  sprite.unitHeight = h / 3;
  words.set(key, sprite);
  if (words.size > 60) words.delete(words.keys().next().value);
  return sprite;
}

const vertex = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const fragment = `
precision highp float;
uniform sampler2D uH;
uniform vec2 uRes;
uniform vec2 uLight;   // where the light comes from, in screen space (y down)
uniform float uMat;    // 0 = cardstock, 1 = pearl, 2 = chrome
uniform float uSign;   // +1 raised (embossed), -1 pressed in (debossed)
uniform float uCutout; // 1 = no stock sheet: pieces float over the camera
uniform float uScale;  // canvas pixels per game unit

float H(vec2 p) { return uSign * texture2D(uH, p / uRes).a; }

// Fixed value noise in canvas pixels: grain is part of the material,
// so it never swims or flickers while the game moves on top of it.
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; }
  return s;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float e = 0.75 * uScale;

  // Sobel filter: the slope of the height field = the surface normal.
  float ul = H(p + vec2(-e, -e)), u = H(p + vec2(0, -e)), ur = H(p + vec2(e, -e));
  float l  = H(p + vec2(-e, 0)),  here = H(p),             r  = H(p + vec2(e, 0));
  float dl = H(p + vec2(-e, e)),  d = H(p + vec2(0, e)),   dr = H(p + vec2(e, e));
  float dx = (ur + 2.0 * r + dr - ul - 2.0 * l - dl) / (8.0 * e);
  float dy = (dl + 2.0 * d + dr - ul - 2.0 * u - ur) / (8.0 * e);
  float steep = 3.4 * uScale;
  vec3 n = normalize(vec3(-dx * steep, -dy * steep, 1.0));

  vec3 L = normalize(vec3(uLight, 0.85));
  vec2 toward = normalize(uLight + 1e-4);

  // Soft cast shadow: is anything taller between me and the light?
  float shadow = 0.0;
  for (int i = 1; i <= 7; i++) {
    float t = float(i) * 0.9 * uScale;
    shadow = max(shadow, H(p + toward * t) - here - float(i) * 0.05);
  }
  shadow = clamp(shadow * 1.4, 0.0, 1.0);

  // Ambient occlusion: valleys at the foot of a ridge get less light.
  float ring = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398;
    ring += H(p + vec2(cos(a), sin(a)) * 3.0 * uScale);
  }
  float ao = clamp(ring / 8.0 - here, 0.0, 1.0);

  float facing = dot(n, L) - L.z;   // 0 on flat stock, + toward light
  vec3 col;

  if (uMat > 1.5) {
    // Chrome: a mirror, so its colour is whatever it reflects. We fake a
    // photo studio: bright softbox above, dark floor below, two strip lights.
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    vec2 lr = r.xy - uLight * 0.5;
    float sky = smoothstep(-0.1, 0.7, -lr.y);
    vec3 env = mix(vec3(0.30, 0.31, 0.33), vec3(0.93, 0.94, 0.96), sky);
    env += 0.55 * exp(-60.0 * pow(lr.y + 0.32, 2.0)) + 0.35 * exp(-80.0 * pow(lr.x - 0.45, 2.0));
    env -= 0.25 * exp(-30.0 * pow(lr.y - 0.25, 2.0));       // dark horizon line
    float brush = fbm(vec2(p.x * 0.02, p.y * 1.4)) - 0.5;  // brushed grain on the flat
    vec3 sheet = vec3(0.74, 0.75, 0.77) + brush * 0.05 + 0.06 * (uLight.x - uLight.y);
    float slope = clamp(length(n.xy) * 2.2, 0.0, 1.0);
    vec3 Hv = normalize(L + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(n, Hv), 0.0), 120.0);
    col = mix(sheet, env, slope) + vec3(1.0) * spec * 0.7;
    col *= 1.0 - 0.12 * shadow - 0.22 * ao;
  } else if (uMat < 0.5) {
    // Cardstock: matte, light scatters, fibres at three scales.
    float g = fbm(p * 0.55) * 0.55 + fbm(p * 0.09) * 0.3 + hash(p) * 0.15;
    vec3 stock = vec3(0.958, 0.956, 0.951) + (g - 0.5) * 0.05;
    col = stock * (1.0 + facing * (facing > 0.0 ? 0.32 : 0.62));
    col *= 1.0 - 0.10 * shadow - 0.22 * ao;
  } else {
    // Pearl: nacre layers + thin-film colour that shifts with the angle.
    vec2 q = p / uRes.y;
    float body = fbm(q * 2.6 + 7.0);
    float silk = fbm(vec2(q.x * 26.0 + q.y * 11.0, q.y * 34.0));
    vec3 base = vec3(0.928, 0.924, 0.934) + (body - 0.5) * 0.06 + (silk - 0.5) * 0.025;
    vec3 Hv = normalize(L + vec3(0.0, 0.0, 1.0));
    float nh = max(dot(n, Hv), 0.0);
    float spec = pow(nh, 80.0) * 0.5 + pow(nh, 9.0) * 0.08;
    float slope = length(n.xy);
    float phase = body * 9.0 + silk * 2.4 + dot(n.xy, vec2(6.0, -4.5)) + uLight.x * 3.0 - uLight.y * 2.0;
    vec3 film = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.1, 4.2));
    vec2 s = p / uRes - 0.5 + uLight * 0.38;
    float glow = 1.0 / (1.0 + 7.0 * dot(s, s));
    col = base * (0.93 + 0.36 * facing + 0.07 * glow)
        + (film - 0.5) * (0.014 + 0.24 * slope * slope + 0.025 * glow)
        + vec3(1.0, 0.985, 0.96) * spec;
    col *= 1.0 - 0.08 * shadow - 0.18 * ao;
  }
  // Cutout: keep only the pressed pieces and their soft shadows, so the
  // camera shows through wherever the sheet would have been flat.
  float piece = smoothstep(0.015, 0.1, abs(here));
  float dark = clamp(shadow * 0.35 + ao * 0.45, 0.0, 0.4);
  float alpha = mix(1.0, piece + dark * (1.0 - piece), uCutout);
  gl_FragColor = vec4(col * mix(1.0, piece / max(alpha, 1e-3), uCutout), alpha);
}`;

export function createSurface(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const at = (name) => gl.getUniformLocation(program, name);
  const u = { res: at("uRes"), light: at("uLight"), mat: at("uMat"), sign: at("uSign"), scale: at("uScale"), cutout: at("uCutout") };
  return function render(heights, { light, material, raised, scale, cutout }) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, heights);
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform2f(u.light, light[0], light[1]);
    gl.uniform1f(u.mat, { cardstock: 0, pearl: 1, metal: 2 }[material] ?? 1);
    gl.uniform1f(u.sign, raised ? 1 : -1);
    gl.uniform1f(u.scale, scale);
    gl.uniform1f(u.cutout, cutout ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
