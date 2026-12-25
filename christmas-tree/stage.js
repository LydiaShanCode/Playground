// The stage: everything between the 3D models and your eye.
// Lights, the painted room the ornaments reflect, the glow, and a film finish.
// The playground and the app both use it, so they always look the same.

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { rng } from "./tree.js";

// The brand light, from the "soft diffuse glow" board: lilac-grey mist with a
// peach light blooming through coral and pink. Used on walls and as the backdrop.
export function mistTexture(cx = 0.5, cy = 0.5, spread = 1) {
  const w = 1024, h = 640, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.fillStyle = "#c9c3d6"; x.fillRect(0, 0, w, h);
  const blob = (X, Y, R, stops) => { const g = x.createRadialGradient(X * w, Y * h, 0, X * w, Y * h, R * h * spread); stops.forEach(([s, col]) => g.addColorStop(s, col)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  blob(0.1, 0.1, 0.9, [[0, "rgba(214,196,238,.9)"], [1, "rgba(214,196,238,0)"]]);
  blob(0.95, 0.9, 0.9, [[0, "rgba(178,190,214,.8)"], [1, "rgba(178,190,214,0)"]]);
  blob(cx, cy, 0.98, [[0, "rgba(255,150,170,.95)"], [0.45, "rgba(246,170,200,.72)"], [1, "rgba(226,186,226,0)"]]);
  blob(cx, cy + 0.05, 0.62, [[0, "rgba(255,196,150,1)"], [0.4, "rgba(255,166,140,.8)"], [1, "rgba(255,150,160,0)"]]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const makeFilm = () => new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uTint: { value: new THREE.Color() }, uShadow: { value: new THREE.Color() }, uGrain: { value: 0 }, uSat: { value: 1 }, uExposure: { value: 1 }, uVig: { value: 0 }, uMist: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2() } },
  vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uFade,uGrain,uSat,uExposure,uVig,uMist,uTime; uniform vec3 uTint,uShadow; uniform vec2 uRes;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    vec3 shoulder(vec3 x){ return 1.-exp(-x*1.18); }
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb*uExposure;
      float peak=max(c.r,max(c.g,c.b));
      vec3 t=mix(shoulder(c), c/max(peak,1e-4)*(1.-exp(-peak*1.18)), .45);   // roll highlights off gently, keep their colour
      t=pow(t,vec3(1./2.2));
      float l=dot(t,vec3(.299,.587,.114));
      t=mix(vec3(l),t,uSat);
      t=mix(t, t*t*(3.-2.*t), .35);
      t=mix(pow(uShadow,vec3(1./2.2)), pow(uTint,vec3(1./2.2)), t)*uFade*3. + t*(1.-uFade*3.);   // faded blacks, creamy whites
      vec2 q=vUv-.5; t*=1.-uVig*dot(q,q)*1.6;
      vec3 mist=mix(vec3(.80,.77,.88), vec3(1.,.74,.76), smoothstep(-.4,.5,q.y+.35*sin(q.x*3.+1.)));   // haze gathers at the edges
      t=mix(t,mist,uMist*smoothstep(.22,.78,length(q*vec2(1.,1.12))));
      vec2 g=floor(vUv*uRes/1.5); t+=(h(g+uTime)+h(g*1.7-uTime)-1.)*uGrain*(1.1-l);
      gl_FragColor=vec4(t,1.); }`,
});

export function createStage(canvas, { shot = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: shot });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;   // the film pass does it at the end
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.05, 40), film = makeFilm();
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.7, 0.8);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(film);

  const key = new THREE.DirectionalLight(); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.006;
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.9, bottom: -1.6, near: 0.5, far: 14 });
  key.target.position.set(0, 1.2, 0);
  const hemi = new THREE.HemisphereLight(), glow = new THREE.PointLight("#ffc58c", 0, 4, 1.6); glow.position.set(0, 1.0, -0.35);
  scene.add(key, key.target, hemi, glow);
  const pmrem = new THREE.PMREMGenerator(renderer);
  function room(e) { // what the ornaments reflect: a painted room with bright soft boxes
    const s = new THREE.Scene(), mat = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
    s.add(new THREE.Mesh(new THREE.BoxGeometry(14, 9, 14), [mat(e.base, .9), mat(e.base, .75), mat(e.base, 1.15), mat(e.floor, .55), mat(e.base, .5), mat(e.base, .8)]));
    for (const [x, y, z, size, c, k] of e.boxes) { const b = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 1.35), mat(c, k)); b.position.set(x, y, z); b.lookAt(0, 0, 0); s.add(b); }
    const r = rng(2); for (let i = 0; i < 26; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.07), mat("#ffd9a0", 9)); b.position.set(r() * 10 - 5, r() * 5 - 3, r() * 10 - 5); if (b.position.length() > 2.5) s.add(b); }
    const t = pmrem.fromScene(s, 0.008, 0.1, 40).texture; return t;
  }
  
  return {
    renderer, scene, camera, film, bloom, key, hemi, glow, composer,
    apply(L) {
      key.color.set(L.key.color); key.intensity = L.key.power; key.position.set(...L.key.pos); key.shadow.radius = L.key.soft;
      hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
      scene.environment?.dispose(); scene.environment = room(L.env);
      const u = film.uniforms; u.uFade.value = L.film.fade; u.uTint.value.set(L.film.tint); u.uShadow.value.set(L.film.shadow); u.uGrain.value = L.film.grain; u.uSat.value = L.film.sat; u.uExposure.value = L.film.exposure; u.uVig.value = L.film.vig; u.uMist.value = L.film.mist ?? 0;
      [bloom.strength, bloom.radius, bloom.threshold] = L.bloom;
    },
    resize(ratio) {
      const w = innerWidth, h = innerHeight;
      renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix(); film.uniforms.uRes.value.set(w, h).multiplyScalar(ratio);
    },
  };
}
