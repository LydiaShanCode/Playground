// Liquid metal: the camera picture behaves like a pool of mercury.
// Wave your hand through it and the picture under your hand is dragged along,
// turning to chrome where it's disturbed and settling back to plain video.
// Pinch to pour a line of liquid metal that stays (and can be smeared too).
//
// Technique: two small float textures on the GPU, one texel per patch of screen:
//   velocity  which way and how fast the liquid is flowing here
//   state     r, g = how far the picture here has been dragged (an offset),
//             b = how much poured metal sits here
// A shader can't read and write the same texture, so each frame renders the new
// state into a second texture and the two swap roles ("ping-pong").
//
// Each frame:
//   1. Velocity: the hand adds a soft blob of velocity along its motion. The
//      velocity is carried along by itself (semi-Lagrangian advection: look
//      backwards along the flow and copy what was there), blurred a little
//      (viscosity) and slowed down (friction).
//   2. State: carried along by that velocity the same way. The offset grows by
//      how far the liquid moved, so the picture travels with it; then the offset
//      relaxes back to zero, which is the liquid settling.
//   3. Display: sample the camera at (pixel − offset). The size of the offset
//      and the poured metal form a height map; its slopes become normals, lit
//      as polished chrome reflecting a warped copy of the camera.

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

const SPLATS = 12;

const VELOCITY = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uVel;
uniform vec2 uTexel;
uniform float uAspect, uDt, uFriction;
uniform int uCount;
uniform vec4 uSplat[${SPLATS}];   // xy position (screen uv), zw velocity (uv per second)
uniform vec2 uFrom[${SPLATS}];    // where that point was last frame: the splat is a capsule between them
uniform float uRadius[${SPLATS}];
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = (p - a) * vec2(uAspect, 1.), ba = (b - a) * vec2(uAspect, 1.);
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0., 1.);
  return length(pa - ba * h);
}
void main() {
  vec2 v = texture(uVel, vUv).xy;
  vec2 back = vUv - v * uDt;
  vec2 a = texture(uVel, back).xy;
  vec2 blur = .25 * (texture(uVel, back + vec2(uTexel.x, 0.)).xy + texture(uVel, back - vec2(uTexel.x, 0.)).xy
                   + texture(uVel, back + vec2(0., uTexel.y)).xy + texture(uVel, back - vec2(0., uTexel.y)).xy);
  v = mix(a, blur, .35) * uFriction;
  for (int i = 0; i < ${SPLATS}; i++) {
    if (i >= uCount) break;
    // A capsule from the last position to this one, so a fast finger leaves a
    // continuous streak instead of a row of dots between tracker frames.
    float d = segment(vUv, uFrom[i], uSplat[i].xy);
    float w = exp(-d * d / (uRadius[i] * uRadius[i]));
    v = mix(v, uSplat[i].zw, w);         // the hand sets the liquid's speed under it
  }
  outColor = vec4(v, 0., 1.);
}`;

const STATE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uState, uVel;
uniform vec2 uTexel;
uniform float uAspect, uDt, uSettle;
uniform int uPour;
uniform vec4 uSeg;                    // poured segment from xy to zw (screen uv)
uniform float uPourRadius;
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = (p - a) * vec2(uAspect, 1.), ba = (b - a) * vec2(uAspect, 1.);
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0., 1.);
  return length(pa - ba * h);
}
void main() {
  vec2 v = texture(uVel, vUv).xy;
  vec2 back = vUv - v * uDt;
  vec4 s = texture(uState, back);
  s.xy += v * uDt;                      // the picture travels with the liquid
  s.xy *= uSettle;                      // ...and slowly flows back home
  if (uPour == 1) {
    float d = segment(vUv, uSeg.xy, uSeg.zw);
    s.z = max(s.z, smoothstep(uPourRadius, uPourRadius * .35, d));
  }
  // Poured metal spreads a touch, like a bead of mercury finding its level.
  float n = .25 * (texture(uState, back + vec2(uTexel.x, 0.)).z + texture(uState, back - vec2(uTexel.x, 0.)).z
                 + texture(uState, back + vec2(0., uTexel.y)).z + texture(uState, back - vec2(0., uTexel.y)).z);
  s.z = mix(s.z, n, .04);
  // A touch of diffusion on the offset too, so sheared regions stay smooth
  // instead of breaking into stair-stepped seams.
  vec2 o = .25 * (texture(uState, back + vec2(uTexel.x, 0.)).xy + texture(uState, back - vec2(uTexel.x, 0.)).xy
                + texture(uState, back + vec2(0., uTexel.y)).xy + texture(uState, back - vec2(0., uTexel.y)).xy);
  s.xy = mix(s.xy, o + v * uDt, .12);
  outColor = s;
}`;

const SHOW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uState, uCam;
uniform vec2 uCover;          // share of the video visible on screen (object-fit: cover)
uniform vec2 uSimTexel;
uniform vec3 uTint;
uniform vec2 uLight;
uniform float uAll;           // 1 = the whole picture is chrome
uniform float uTime;

vec3 cam(vec2 uv) {
  vec2 v = .5 + (clamp(uv, 0., 1.) - .5) * uCover;
  return texture(uCam, vec2(1. - v.x, v.y)).rgb;   // mirrored, like a mirror
}
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float metal(vec2 uv) {
  vec4 s = texture(uState, uv);
  return clamp(length(s.xy) * 7. + s.z, 0., 1.);
}
float height(vec2 uv) {
  float m = metal(uv);
  // Rounded bead profile, plus a little of the picture's own shading so even
  // calm chrome shows the shapes it reflects.
  return smoothstep(0., 1., m) + uAll * lum(cam(uv - texture(uState, uv).xy)) * .25;
}
void main() {
  vec4 s = texture(uState, vUv);
  vec3 c = cam(vUv - s.xy);
  vec2 e = uSimTexel * 1.5;
  float dx = height(vUv + vec2(e.x, 0.)) - height(vUv - vec2(e.x, 0.));
  float dy = height(vUv + vec2(0., e.y)) - height(vUv - vec2(0., e.y));
  vec3 n = normalize(vec3(-dx * 3.2, -dy * 3.2, 1.));
  float m = max(metal(vUv), uAll);

  // Chrome reflects its surroundings. Keep the dragged picture's own detail
  // (so a smear still reads as "my face, stretched") and blend in a reflection
  // bent by the surface normal. Metal is barely coloured, so work in brightness
  // with a firm contrast curve.
  vec3 r = cam(vUv - s.xy + n.xy * .12);
  float g = mix(lum(c), lum(r), .55);
  vec3 chrome = vec3(smoothstep(.12, .88, g)) * .9 + .08;   // liquid metal reads through strong darks and lights
  // A studio overhead: bright above, dark floor below, a soft horizon band.
  vec3 R = reflect(vec3(0., 0., -1.), n);
  float sky = smoothstep(-.6, .7, R.y);
  float slope = clamp(length(n.xy) * 1.6, 0., .85);
  chrome = mix(chrome, mix(vec3(.06), vec3(1.), sky) + .3 * exp(-30. * (R.y + .2) * (R.y + .2)), slope * .75);
  vec3 L = normalize(vec3(uLight, .7));
  float spec = pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 80.);
  chrome = chrome * uTint + spec * .8 + (dot(n, L) - L.z) * .14;
  // Pearl-like colour on the rims: a film thinner than a wavelength of light
  // (thin-film interference, like the card's pearl). The hue follows the
  // film's thickness (height and flow) and the viewing angle (slope). Mixed
  // towards white so it reads as nacre, not a neon rainbow.
  float phase = 8. * smoothstep(0., 1., m) + 5. * slope + 3. * dot(s.xy, vec2(7., -5.)) + uTime * .25;
  vec3 film = mix(vec3(1.), .5 + .5 * cos(phase + vec3(0., 2.1, 4.2)), .36);
  float rim = smoothstep(.3, .75, slope);
  chrome = mix(chrome, chrome * film * 1.12, rim * .8);
  // Blend into the picture over a short distance, with a thin bright lip
  // where the liquid meets it instead of a grey halo.
  float edge = smoothstep(.05, .32, m);
  vec3 col = mix(c, chrome, edge);
  col += .1 * smoothstep(.06, .14, m) * (1. - smoothstep(.14, .3, m));
  outColor = vec4(clamp(col, 0., 1.), 1.);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(gl, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name.replace("[0]", "")] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

export function createLiquid(canvas, video) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false });
  if (!gl) throw new Error("WebGL2 is not available in this browser.");
  if (!gl.getExtension("EXT_color_buffer_float"))
    throw new Error("This browser can't render to float textures, which the liquid needs.");
  const vel = program(gl, VELOCITY), state = program(gl, STATE), show = program(gl, SHOW);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function tex(w, h, float) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function pair(w, h) {
    return [0, 1].map(() => {
      const t = tex(w, h, true), fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, fb };
    });
  }
  const camTex = tex(1, 1, false);
  let SW = 0, SH = 0, V, S, aspect = 1;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (canvas.width === w && canvas.height === h && V) return;
    canvas.width = w;
    canvas.height = h;
    aspect = w / h;
    // The liquid itself runs on a coarse grid: ~a third of the screen resolution, at most 480 texels across, is plenty
    // for something this soft, and keeps it fast on laptops and phones.
    SW = Math.max(240, Math.min(480, Math.round(w / 3)));
    SH = Math.max(1, Math.round(SW / aspect));
    for (const p of [V, S]) p?.forEach(({ t, fb }) => (gl.deleteTexture(t), gl.deleteFramebuffer(fb)));
    V = pair(SW, SH);
    S = pair(SW, SH);
  }
  function quad(target, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    clear() {
      for (const p of [V, S]) for (const { fb } of p) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    },
    // splats: [{x, y, vx, vy, r}] in screen uv (y up) and uv per second.
    // pour: {from:[x,y], to:[x,y], r} or null.
    frame({ dt, splats, pour, tint, light, all, time }) {
      resize();
      dt = Math.min(dt, 1 / 20);

      gl.useProgram(vel.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, V[0].t);
      gl.uniform1i(vel.u.uVel, 0);
      gl.uniform2f(vel.u.uTexel, 1 / SW, 1 / SH);
      gl.uniform1f(vel.u.uAspect, aspect);
      gl.uniform1f(vel.u.uDt, dt);
      gl.uniform1f(vel.u.uFriction, Math.pow(0.04, dt));    // ~4% of the speed left after a second
      const list = splats.slice(0, SPLATS);
      const sp = new Float32Array(SPLATS * 4), from = new Float32Array(SPLATS * 2), rad = new Float32Array(SPLATS);
      list.forEach((s, i) => {
        sp.set([s.x, s.y, s.vx, s.vy], i * 4);
        from.set(s.from || [s.x, s.y], i * 2);
        rad[i] = s.r;
      });
      gl.uniform2fv(vel.u.uFrom, from);
      gl.uniform1i(vel.u.uCount, list.length);
      gl.uniform4fv(vel.u.uSplat, sp);
      gl.uniform1fv(vel.u.uRadius, rad);
      quad(V[1].fb, SW, SH);
      V.reverse();

      gl.useProgram(state.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, S[0].t);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, V[0].t);
      gl.uniform1i(state.u.uState, 0);
      gl.uniform1i(state.u.uVel, 1);
      gl.uniform2f(state.u.uTexel, 1 / SW, 1 / SH);
      gl.uniform1f(state.u.uAspect, aspect);
      gl.uniform1f(state.u.uDt, dt);
      gl.uniform1f(state.u.uSettle, Math.pow(0.5, dt));    // a smear halves each second: trails linger, then the picture heals
      gl.uniform1i(state.u.uPour, pour ? 1 : 0);
      if (pour) {
        gl.uniform4f(state.u.uSeg, ...pour.from, ...pour.to);
        gl.uniform1f(state.u.uPourRadius, pour.r);
      }
      quad(S[1].fb, SW, SH);
      S.reverse();

      gl.useProgram(show.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, S[0].t);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, camTex);
      if (video.readyState >= 2) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      }
      const va = (video.videoWidth || 4) / (video.videoHeight || 3);
      gl.uniform2f(show.u.uCover, ...(aspect > va ? [1, va / aspect] : [aspect / va, 1]));
      gl.uniform1i(show.u.uState, 0);
      gl.uniform1i(show.u.uCam, 1);
      gl.uniform2f(show.u.uSimTexel, 1 / SW, 1 / SH);
      gl.uniform3fv(show.u.uTint, tint);
      gl.uniform2fv(show.u.uLight, light);
      gl.uniform1f(show.u.uAll, all ? 1 : 0);
      gl.uniform1f(show.u.uTime, time);
      quad(null, canvas.width, canvas.height);
    },
  };
}
