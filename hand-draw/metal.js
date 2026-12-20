// Metal pen renderer: what you write becomes soft, inflated liquid metal
// sitting on top of your camera picture.
//
// Technique: metaballs from a blurred drawing
// --------------------------------------------
// 1. Every stroke is drawn as thin capsules (a segment with round ends) into a
//    "core" texture: 1 inside the line, 0 outside. Slow movement draws a
//    thicker core, fast movement a thinner one, like ink.
// 2. That texture is blurred (a Gaussian, done as two passes: across, then
//    down). Blurring spreads each line into a soft field that's strongest at
//    its centre.
// 3. The metal's outline is where the field crosses a threshold. Because the
//    fields of nearby lines add up in the blur, lines that come close melt
//    into each other with smooth webbing, ends swell into drops, and thick
//    slow spots become blobs. This is how "metaballs" work, and it gives the
//    puffy, poured look rather than a wire of even thickness.
// 4. The field's strength above the threshold becomes the height of a soft
//    inflated surface. Its slopes give a surface normal per pixel.
//
// Shading: metal is a mirror, so its colour is what it reflects. Facing you,
// it reflects your room (the camera picture, slightly blurred, since polished
// metal is never a perfect mirror). Turned upwards it catches a bright
// ceiling; turned downwards a warm floor, which gives the warm rims. A light
// adds small sharp sparkles, and a soft shadow falls on the picture behind.
//
// The core texture keeps the drawing until it's cleared. Clearing raises the
// threshold, so the metal shrinks into droplets and evaporates.

const QUAD = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

// Draws only the bounding box of one capsule, in field pixels.
const STAMP_VERT = `#version 300 es
in vec2 aPos;
uniform vec4 uSeg;      // a.xy, b.xy (y up)
uniform vec2 uRad;      // radius at a, radius at b
uniform vec2 uSize;
out vec2 vPx;
void main() {
  float r = max(uRad.x, uRad.y) + 2.;
  vec2 lo = min(uSeg.xy, uSeg.zw) - r, hi = max(uSeg.xy, uSeg.zw) + r;
  vPx = mix(lo, hi, aPos * .5 + .5);
  gl_Position = vec4(vPx / uSize * 2. - 1., 0., 1.);
}`;

const STAMP = `#version 300 es
precision highp float;
in vec2 vPx;
out vec4 outColor;
uniform vec4 uSeg;
uniform vec2 uRad;
void main() {
  vec2 a = uSeg.xy, b = uSeg.zw, pa = vPx - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.);
  float d = length(pa - ba * h);
  float r = mix(uRad.x, uRad.y, h);
  outColor = vec4(smoothstep(r + .7, r - .7, d));   // MAX blended: the union of all lines
}`;

// One direction of a Gaussian blur. Run twice (across, then down).
const BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSrc;
uniform vec2 uDir;       // one texel in the blur direction
uniform float uSigma;    // in texels
void main() {
  float sum = 0., wsum = 0.;
  for (int i = -48; i <= 48; i++) {
    float x = float(i);
    if (abs(x) > uSigma * 3. + 1.) continue;
    float w = exp(-x * x / (2. * uSigma * uSigma));
    sum += texture(uSrc, vUv + uDir * x).r * w;
    wsum += w;
  }
  outColor = vec4(sum / wsum);
}`;

// Surface normals, worked out at the field's own resolution (one texel
// apart) and stored. Taking slopes of the field after it has been stretched
// to the screen would show its texels as flat facets; stored normals blend
// smoothly when stretched.
const NORMAL = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uField;
uniform vec2 uTexel;
uniform float uIso, uLift;   // uLift in field texels
float height(vec2 uv) {
  float t = clamp((texture(uField, uv).r - uIso) / (1. - uIso), 0., 1.);
  // Steep at the outline, then still gently rising towards the middle, so
  // the body stays rounded (with highlights running along it) instead of
  // going flat on top.
  return uLift * (.65 * sqrt(t) + .6 * t);
}
void main() {
  float dx = (height(vUv + vec2(uTexel.x, 0.)) - height(vUv - vec2(uTexel.x, 0.))) * .5;
  float dy = (height(vUv + vec2(0., uTexel.y)) - height(vUv - vec2(0., uTexel.y))) * .5;
  outColor = vec4(normalize(vec3(-dx, -dy, 1.)), texture(uField, vUv).r);
}`;

const SHOW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uField, uCam;   // uField: rgb = surface normal, a = field strength
uniform vec2 uSize, uCover, uLight;
uniform vec3 uRamp[3];   // the metal's tones: deep, mid, pale
uniform vec4 uCursor;    // xy pixels, z ring radius in pixels (0 = hidden), w = pen down
uniform float uTime, uShiver, uIso, uLift;

vec3 camLod(vec2 uv, float lod) {
  uv = abs(uv); uv = 1. - abs(1. - uv);                // fold back at the frame edges
  vec2 v = .5 + (uv - .5) * uCover;
  return textureLod(uCam, vec2(1. - v.x, v.y), lod).rgb; // mirrored, like a mirror
}
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float field(vec2 px) {
  float f = texture(uField, px / uSize).a;
  // A held open palm makes the surface shiver before it clears.
  return f + uShiver * .02 * sin(px.x * .05 + uTime * 21.) * sin(px.y * .045 - uTime * 17.);
}
void main() {
  vec2 px = vUv * uSize;
  vec3 pic = camLod(vUv, 0.);
  float f = field(px);
  float fw = max(fwidth(f), 1e-4);
  float under = smoothstep(uIso - fw, uIso + fw, f);    // exact antialiased outline

  // ---- soft shadow on the picture, cast away from the light
  vec2 L2 = normalize(uLight + 1e-4);
  float sh = smoothstep(uIso * .6, uIso * 1.4, field(px + L2 * uLift * 1.3));
  vec3 bg = pic * (1. - .2 * sh * (1. - under));

  vec3 n = normalize(texture(uField, vUv).xyz);
  n.xy += uShiver * .25 * vec2(sin(px.y * .05 + uTime * 21.), sin(px.x * .045 - uTime * 17.));
  n = normalize(n);

  // ---- reflection
  // Polished metal is seen entirely through what it reflects, so the look
  // comes from the surroundings we give it. Like a photo studio or a 3D
  // render's sky: a bright, cool sky above, a warm floor below, and a darker
  // steel band at the horizon between them (that band is what reads as
  // "chrome"). Your room, from the camera, is blended in softly so the metal
  // feels like it's in your space.
  vec3 R = reflect(vec3(0., 0., -1.), n);
  float graze = 1. - n.z;                               // 0 facing you, 1 at the outline
  vec3 sky = vec3(.9, .94, 1.), steel = vec3(.32, .36, .44), warm = vec3(.98, .8, .66);
  vec3 env = R.y > 0. ? mix(steel, sky, smoothstep(.02, .6, R.y))
                      : mix(steel, warm, smoothstep(-.3, -.75, R.y));
  env *= 1. - .55 * exp(-30. * (R.y + .28) * (R.y + .28));        // the dark horizon line
  env += .35 * exp(-60. * (R.y - .32) * (R.y - .32));          // a bright softbox reflection
  vec3 room = camLod(mix(vUv, vec2(.5), .4) + R.xy * .5, 4.);   // softened: polished, not a perfect mirror
  env = mix(env, env * (.45 + room * 1.1), .35);
  // Silver through its tone ramp (deep → mid → pale), keeping some of the
  // reflection's own colour so the warm floor shows on the lower rims.
  float g = clamp(lum(env), 0., 1.);
  vec3 tone = g < .5 ? mix(uRamp[0], uRamp[1], g * 2.) : mix(uRamp[1], uRamp[2], g * 2. - 1.);
  vec3 metal = mix(tone, env, .55);
  // The very outline reflects what's beside it, mostly shadow: a thin dark
  // edge, then the warm rim inside it.
  metal *= mix(1., .6, smoothstep(.8, .99, graze));
  // Light: sharp sparkles and a soft sheen.
  vec3 L = normalize(vec3(uLight, .8));
  float rl = max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.);
  metal += pow(rl, 160.) * 1.2 + pow(rl, 18.) * .14;

  vec3 col = mix(bg, clamp(metal, 0., 1.), under);

  // ---- the pen tip: a thin bright ring around your pinch, closing as your
  // fingers do. It is the only thing on screen that isn't metal.
  if (uCursor.z > 0.) {
    float d = abs(length(px - uCursor.xy) - uCursor.z);
    float ring = 1. - smoothstep(.6, 1.8, d);
    col = mix(col, vec3(1.), ring * (.55 + .3 * uCursor.w));
    col = mix(col, col * .7, (1. - smoothstep(1.8, 3.5, d)) * (1. - ring) * .35);
  }
  outColor = vec4(col, 1.);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

// The field runs at half the screen's resolution: it's blurred anyway, and
// that keeps the blur cheap on laptops and phones.
const FIELD_SCALE = 0.5;

export function createMetal(canvas, video) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL2 is not available in this browser.");
  if (!gl.getExtension("EXT_color_buffer_float"))
    throw new Error("This browser can't render to float textures, which the metal needs.");
  const stamp = program(gl, STAMP_VERT, STAMP), blur = program(gl, QUAD, BLUR), normal = program(gl, QUAD, NORMAL), show = program(gl, QUAD, SHOW);

  // A big triangle covering the screen (full passes) and a unit square (capsule boxes).
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3, -1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function tex(float, w = 1, h = 1) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function target(w, h) {
    const t = tex(true, w, h), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, fb };
  }
  const camTex = tex(false);
  let W = 0, H = 0, FW = 0, FH = 0, dpr = 1, core, tmp, field, norms, lastIso = -1, dirty = true;

  function pass(prog, src, dst, w, h) {
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst);
    gl.viewport(0, 0, w, h);
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); // full Retina costs frames the hand tracker needs
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (w === W && h === H) return;
    W = canvas.width = w;
    H = canvas.height = h;
    FW = Math.round(W * FIELD_SCALE);
    FH = Math.round(H * FIELD_SCALE);
    // A resize clears the drawing: the field's pixels no longer line up.
    for (const x of [core, tmp, field, norms]) if (x) (gl.deleteTexture(x.t), gl.deleteFramebuffer(x.fb));
    norms = target(FW, FH);
    core = target(FW, FH);
    tmp = target(FW, FH);
    field = target(FW, FH);
    dirty = true;
  }
  resize();
  const k = () => dpr * FIELD_SCALE; // CSS pixels → field pixels

  return {
    clear() {
      for (const x of [core, tmp, field, norms]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    },
    // segs: [{a:[x,y], b:[x,y], ra, rb}] in CSS pixels, y down from the top.
    stamp(segs) {
      if (!segs.length) return;
      resize();
      gl.useProgram(stamp.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, core.fb);
      gl.viewport(0, 0, FW, FH);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      gl.uniform2f(stamp.u.uSize, FW, FH);
      const s = k();
      for (const g of segs) {
        gl.uniform4f(stamp.u.uSeg, g.a[0] * s, FH - g.a[1] * s, g.b[0] * s, FH - g.b[1] * s);
        gl.uniform2f(stamp.u.uRad, g.ra * s, g.rb * s);
        gl.drawArrays(gl.TRIANGLE_STRIP, 3, 4);
      }
      gl.disable(gl.BLEND);
      dirty = true;
    },
    // blur: how far each line's field spreads (CSS px). melt: 0–1 while clearing.
    frame({ ramp, light, cursor, blur: sigma, shiver = 0, melt = 0, time }) {
      resize();
      if (dirty) {
        // Blur the core into the field: across, then down.
        pass(blur, core.t, tmp.fb, FW, FH);
        gl.uniform1i(blur.u.uSrc, 0);
        gl.uniform2f(blur.u.uDir, 1 / FW, 0);
        gl.uniform1f(blur.u.uSigma, Math.min(15, sigma * k()));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        pass(blur, tmp.t, field.fb, FW, FH);
        gl.uniform2f(blur.u.uDir, 0, 1 / FH);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // Outline threshold: rises while melting, so the metal shrinks into drops.
      const iso = 0.3 + 0.68 * melt * melt, lift = sigma * 1.6;
      if (dirty || iso !== lastIso) {
        pass(normal, field.t, norms.fb, FW, FH);
        gl.uniform1i(normal.u.uField, 0);
        gl.uniform2f(normal.u.uTexel, 1 / FW, 1 / FH);
        gl.uniform1f(normal.u.uIso, iso);
        gl.uniform1f(normal.u.uLift, lift * k());
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        lastIso = iso;
        dirty = false;
      }

      gl.useProgram(show.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, norms.t);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, camTex);
      if (video.readyState >= 2) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        gl.generateMipmap(gl.TEXTURE_2D); // blurred copies, for the metal's slightly soft reflections
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      const a = W / H, va = (video.videoWidth || 4) / (video.videoHeight || 3);
      gl.uniform1i(show.u.uField, 0);
      gl.uniform1i(show.u.uCam, 1);
      gl.uniform2f(show.u.uSize, W, H);
      gl.uniform2f(show.u.uCover, ...(a > va ? [1, va / a] : [a / va, 1]));
      gl.uniform2fv(show.u.uLight, light);
      gl.uniform3fv(show.u["uRamp[0]"], ramp.flat());
      gl.uniform4f(show.u.uCursor, ...(cursor
        ? [cursor.x * dpr, H - cursor.y * dpr, cursor.r * dpr, cursor.down ? 1 : 0]
        : [0, 0, 0, 0]));
      gl.uniform1f(show.u.uTime, time);
      gl.uniform1f(show.u.uShiver, shiver);
      gl.uniform1f(show.u.uIso, iso);
      gl.uniform1f(show.u.uLift, lift * dpr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
