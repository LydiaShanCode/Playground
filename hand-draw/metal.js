// Metal pen renderer: what you write becomes solid, polished liquid metal
// sitting on top of your camera picture.
//
// Technique
// ---------
// Every stroke is drawn into a float texture at screen resolution. Each texel holds
//   r  height of the metal here, in pixels
//   g  how far inside the nearest stroke's edge this texel is, in pixels
//      (a signed distance: negative outside, so the edge can be antialiased exactly)
//   b  freshness: 1 when just poured, fading to 0 as the metal settles
//
// A stroke is a chain of short capsules (a segment with round ends). For a
// capsule of radius r, a texel at distance d from its centre line gets
//   height = sqrt(r² − d²)
// which is the cross-section of a round tube: the line is a bead of metal, not
// a flat stripe. The capsules are drawn with MAX blending, so where lines
// cross or overlap, the taller tube wins and they merge into one solid piece.
//
// Nothing fades: the texture keeps your writing until you clear it.
//
// To shade it, the slopes of the height (its derivatives across x and y) give
// a surface normal per pixel. Chrome is a mirror, so its colour is whatever it
// reflects: a studio (bright sky, dark floor, a soft horizon band) blended with
// a bent copy of your camera picture. A point light adds the hard highlight,
// a pale thin-film colour sits on the steep rims, and a soft translucent shadow
// is cast onto the picture behind.

const QUAD = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

// Draws only the bounding box of one capsule, in pixels.
const STAMP_VERT = `#version 300 es
in vec2 aPos;
uniform vec4 uSeg;      // a.xy, b.xy in pixels (y up)
uniform vec2 uRad;      // radius at a, radius at b
uniform vec2 uSize;     // texture size in pixels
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
  float r = mix(uRad.x, uRad.y, h);          // the width tapers along the segment
  float height = sqrt(max(r * r - d * d, 0.));
  outColor = vec4(height, r - d, 1., 0.);    // MAX blended into what's there
}`;

// Ages the metal: freshness fades, and while clearing, the edges eat inwards
// (an erosion of the distance field), so thin lines vanish first and thick
// strokes shrink, like metal evaporating.
const AGE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uInk;
uniform float uFade, uErode;
void main() {
  vec4 s = texture(uInk, vUv);
  s.b *= uFade;
  if (uErode > 0.) {
    s.g -= uErode;
    s.r = min(s.r, max(s.g, 0.) * 1.6);
  }
  outColor = s;
}`;

const SHOW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uInk, uCam;
uniform vec2 uSize, uCover, uLight;
uniform vec3 uRamp[3];   // the metal's colour: deep, mid and pale tones
uniform vec4 uCursor;    // xy pixels, z ring radius in pixels (0 = hidden), w = pen down
uniform float uTime, uShiver;

vec3 cam(vec2 uv) {
  vec2 v = .5 + (clamp(uv, 0., 1.) - .5) * uCover;
  return texture(uCam, vec2(1. - v.x, v.y)).rgb;   // mirrored, like a mirror
}
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec4 ink(vec2 px) { return texture(uInk, px / uSize); }
float height(vec2 px) {
  vec4 s = ink(px);
  // Fresh metal wobbles as it settles; a held open palm makes it all shiver.
  float wob = .22 * s.b * sin((1. - s.b) * 16.) + uShiver * .12 * sin(px.x * .09 + uTime * 23.) * sin(px.y * .07 - uTime * 19.);
  return s.r * (1. + wob);
}

void main() {
  vec2 px = vUv * uSize;
  vec3 pic = cam(vUv);
  vec4 s = ink(px);

  // Normal from the height's slopes (central differences, 1.5 px apart so a
  // touch of smoothing rounds the joins where strokes meet, like a meniscus).
  float e = 1.5;
  float dx = (height(px + vec2(e, 0.)) - height(px - vec2(e, 0.))) / (2. * e);
  float dy = (height(px + vec2(0., e)) - height(px - vec2(0., e))) / (2. * e);
  vec3 n = normalize(vec3(-dx, -dy, 1.));

  // ---- shadow on the picture: the metal stands off the screen a little,
  // so its shadow falls away from the light, soft and translucent.
  vec2 L2 = normalize(uLight + 1e-4);
  float sh = 0.;
  for (int i = 1; i <= 4; i++) {
    vec2 o = -L2 * float(i) * 2.2 + vec2(float(i) - 2.5, 2.5 - float(i)) * 1.3;
    sh += clamp(ink(px + o).g / 3. + .5, 0., 1.);
  }
  float under = clamp(s.g + .5, 0., 1.);
  vec3 bg = pic * (1. - .14 * (sh / 4.) * (1. - under));

  // ---- chrome
  vec3 V = vec3(0., 0., 1.);
  vec3 R = reflect(-V, n);
  // Studio: bright softbox overhead, darker floor, a bright horizon line.
  // The dark band just under the horizon is what makes chrome read as chrome:
  // without strong darks, a mirror on a pale wall just looks grey.
  float sky = smoothstep(-.35, .55, R.y);
  vec3 studio = mix(vec3(.03), vec3(1.), sky) + .55 * exp(-50. * (R.y + .05) * (R.y + .05))
              - .25 * exp(-30. * (R.y + .45) * (R.y + .45));
  // Your camera, bent by the surface: the metal reflects the room you are in.
  vec3 refl = cam(vUv + R.xy * .22);
  float r = lum(refl);
  vec3 room = vec3(smoothstep(.08, .92, r));
  float facing = n.z;                                 // 1 on the crest, 0 on the rims
  vec3 chrome = mix(studio, room, .25 + .25 * facing);
  // Colour the metal through a ramp, by brightness: what's dark in the
  // reflection takes the metal's deep tone, what's bright its pale tone.
  // A plain multiply would make gold muddy; a ramp keeps it warm and rich.
  float g = clamp(lum(chrome), 0., 1.);
  chrome = g < .5 ? mix(uRamp[0], uRamp[1], g * 2.) : mix(uRamp[1], uRamp[2], g * 2. - 1.);
  // Hard highlight from the light.
  vec3 L = normalize(vec3(uLight, .75));
  float spec = pow(max(dot(reflect(-L, n), V), 0.), 90.);
  chrome += (spec * 1.1 + pow(max(dot(reflect(-L, n), V), 0.), 12.) * .12) * mix(uRamp[2], vec3(1.), .5);
  // Pale thin-film colour on the steep rims (like the card's pearl), mixed
  // towards white so it reads as a sheen, not a rainbow.
  float slope = 1. - facing;
  float phase = 9. * slope + .02 * (px.x - px.y) + uTime * .3;
  vec3 film = mix(vec3(1.), .5 + .5 * cos(phase + vec3(0., 2.1, 4.2)), .3);
  chrome = mix(chrome, chrome * film * 1.08, smoothstep(.35, .85, slope) * .7);
  // A dark line right at the contact edge grounds the bead on the picture.
  chrome *= .78 + .22 * smoothstep(0., 2.5, s.g);

  vec3 col = mix(bg, clamp(chrome, 0., 1.), under);

  // ---- the pen tip: a thin bright ring around your pinch, shrinking as your
  // fingers close. It is the only thing on screen that isn't metal.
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

export function createMetal(canvas, video) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL2 is not available in this browser.");
  if (!gl.getExtension("EXT_color_buffer_float"))
    throw new Error("This browser can't render to float textures, which the metal needs.");
  const stamp = program(gl, STAMP_VERT, STAMP), age = program(gl, QUAD, AGE), show = program(gl, QUAD, SHOW);

  // One buffer: a big triangle covering the screen (for full passes) and a
  // unit square (for the capsule boxes).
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
  const camTex = tex(false);
  let W = 0, H = 0, ink = null, dpr = 1;

  function wipe(fb) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.clearColor(0, -64, 0, 0); // no metal, far outside any edge
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (w === W && h === H) return;
    // Keep the drawing across a resize by copying the old texture into the new one.
    const old = ink;
    W = canvas.width = w;
    H = canvas.height = h;
    ink = [0, 1].map(() => {
      const t = tex(true, W, H), fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      wipe(fb);
      return { t, fb };
    });
    if (old) {
      gl.useProgram(age.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, old[0].t);
      gl.uniform1i(age.u.uInk, 0);
      gl.uniform1f(age.u.uFade, 1);
      gl.uniform1f(age.u.uErode, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ink[0].fb);
      gl.viewport(0, 0, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      old.forEach(({ t, fb }) => (gl.deleteTexture(t), gl.deleteFramebuffer(fb)));
    }
  }
  resize();

  return {
    get dpr() { return dpr; },
    clear() { ink.forEach(({ fb }) => wipe(fb)); },
    // segs: [{a:[x,y], b:[x,y], ra, rb}] in CSS pixels, y down from the top.
    stamp(segs) {
      if (!segs.length) return;
      resize();
      gl.useProgram(stamp.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ink[0].fb);
      gl.viewport(0, 0, W, H);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      gl.uniform2f(stamp.u.uSize, W, H);
      for (const s of segs) {
        gl.uniform4f(stamp.u.uSeg, s.a[0] * dpr, H - s.a[1] * dpr, s.b[0] * dpr, H - s.b[1] * dpr);
        gl.uniform2f(stamp.u.uRad, s.ra * dpr, s.rb * dpr);
        gl.drawArrays(gl.TRIANGLE_STRIP, 3, 4);
      }
      gl.disable(gl.BLEND);
    },
    // erode: CSS pixels of edge to eat this frame (while clearing), else 0.
    frame({ dt, ramp, light, cursor, shiver = 0, erode = 0, time }) {
      resize();
      // Age: ink[0] → ink[1], then swap.
      gl.useProgram(age.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ink[0].t);
      gl.uniform1i(age.u.uInk, 0);
      gl.uniform1f(age.u.uFade, Math.pow(0.004, dt)); // fresh metal settles in about half a second
      gl.uniform1f(age.u.uErode, erode * dpr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ink[1].fb);
      gl.viewport(0, 0, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ink.reverse();

      gl.useProgram(show.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ink[0].t);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, camTex);
      if (video.readyState >= 2) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      }
      const a = W / H, va = (video.videoWidth || 4) / (video.videoHeight || 3);
      gl.uniform1i(show.u.uInk, 0);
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
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
