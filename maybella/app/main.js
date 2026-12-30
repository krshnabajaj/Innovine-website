// Maybella live 3D: the boat, the sea and a camera the visitor controls. Metres; the bow points to local +x, starboard is +z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Ocean, TIMES, makeSky, makeSpray, pass, blit } from './ocean.js';
import { makeMumbai, makeMandwa, LAMPS } from './coast.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
for (const k in TIMES) TIMES[k].sunV = V(...TIMES[k].sun).normalize();

// ---------- camera views ----------
// orbit views circle the boat (az 0 = off the bow, positive = starboard side); seat views ride on board (yaw 0 = looking forward)
export const VIEWS = {
  hero: { az: .60, el: .155, dist: 15.5, at: [3.5, 1.0, 0], fov: 32 },
  around: { az: .78, el: .30, dist: 16, at: [3.7, .9, 0], fov: 36 },
  chase: { az: 2.72, el: .24, dist: 14, at: [5, 1.2, 0], fov: 44 },
  water: { az: .50, el: .045, dist: 11.5, at: [4, 1.05, 0], fov: 40 },
  above: { az: 2.35, el: .98, dist: 27, at: [1.5, 0, 0], fov: 38 },
  helm: { seat: [2.80, 1.90, .62], yaw: -.02, pitch: -.13, fov: 66 },
  bow: { seat: [5.15, 2.0, 0], yaw: 0, pitch: -.27, fov: 62 },
  lounge: { seat: [3.45, 1.95, -.15], yaw: 3.02, pitch: -.30, fov: 66 },
};
// the film: moving shots, cut together. [seconds, from, to]
const FILM = [
  [8, { az: .95, el: .05, dist: 13, at: [4, 1.1, 0], fov: 34 }, { az: .35, el: .09, dist: 11, at: [4.4, 1, 0], fov: 34 }],
  [7, { az: 2.6, el: .75, dist: 34, at: [0, 0, 0], fov: 36 }, { az: 2.15, el: .42, dist: 20, at: [3, .5, 0], fov: 38 }],
  [6, { az: 1.62, el: .03, dist: 7.5, at: [1.2, .8, 0], fov: 44 }, { az: 1.45, el: .05, dist: 7.2, at: [5.6, 1, 0], fov: 44 }],
  [7, { seat: [1.7, 1.98, .1], yaw: -.05, pitch: -.13, fov: 64 }, { seat: [2.7, 1.96, 0], yaw: .02, pitch: -.12, fov: 60 }],
  [8, { az: -.55, el: .10, dist: 15, at: [4, 1, 0], fov: 32 }, { az: -1.05, el: .07, dist: 12.5, at: [3.6, 1, 0], fov: 32 }],
  [7, { az: 3.0, el: .16, dist: 11, at: [4, 1.3, 0], fov: 46 }, { az: 2.75, el: .34, dist: 19, at: [5, 1, 0], fov: 42 }],
];

// ---------- surface detail added on top of the baked model ----------
const N3 = `float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const HEIGHT = { // bump height in metres; q = position on the boat, fp = size of one pixel there
  gel: 'h=n3(q*7.)*.0007;', vinyl: 'h=n3(q*vec3(17.,9.,17.))*.0022+n3(q*380.)*.00022*smoothstep(.0022,.0005,fp);',
  deck: 'h=(n3(q*230.)+n3(q*470.))*.0015*smoothstep(.006,.001,fp);', canvas: 'h=(sin(q.x*1500.)+sin(q.z*1500.))*.00008*smoothstep(.003,.0006,fp)+n3(q*vec3(2.4,1.,3.1))*.006;', plain: 'h=0.;',
};
function detail(m, kind, U) {
  const shimmer = kind === 'gel' ? 1 : 0;
  m.customProgramCacheKey = () => 'live-' + kind + (m.userData.k || '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ; uniform mat4 invB; uniform float uT,uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vQ=(invB*modelMatrix*vec4(transformed,1.)).xyz;
      ${kind === 'canvas' ? 'float fm=max(0.,1.-pow(abs(vQ.z)/1.16,4.))*max(0.,sin(3.1416*clamp((vQ.x-.85)/4.15,0.,1.))); transformed.y+=(.011*sin(vQ.x*5.2+uT*13.+sin(vQ.z*3.+uT*4.))+.007*sin(vQ.x*9.1-vQ.z*5.+uT*21.))*fm*uWind/length(modelMatrix[1].xyz);' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vQ; uniform float uT; uniform sampler2D lace; uniform vec3 sunC; ${N3}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 q=vQ; float fp=length(fwidth(q));
        ${kind === 'deck' ? 'diffuseColor.rgb*=.72+.5*n3(q*190.)*smoothstep(.008,.001,fp)+.16*n3(q*5.);' : ''}${kind === 'canvas' ? 'diffuseColor.rgb*=.92+.14*n3(q*vec3(1.6,1.,2.2));' : ''}${kind === 'vinyl' ? 'diffuseColor.rgb*=.93+.12*n3(q*6.);' : ''}
        ${shimmer ? 'float wet=smoothstep(.36,.02,q.y+.12*n3(q*vec3(3.,2.,3.)))*smoothstep(-1.,-.3,q.y); diffuseColor.rgb*=1.-.22*wet;' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n ${shimmer ? 'roughnessFactor=mix(roughnessFactor*(.85+.3*n3(q*2.1)),.08,wet*.8);' : ''}${kind === 'vinyl' ? 'roughnessFactor*=.86+.28*n3(q*30.);' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { float h; ${HEIGHT[kind]} vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); vec3 g=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(dt)*normal-g); }`)
      .replace('#include <opaque_fragment>', `${shimmer ? `{ // sunlight bouncing up off the water
          vec3 wn=inverseTransformDirection(normal,viewMatrix); vec2 cu=vec2(q.x+q.z*.4,q.y*1.5+q.z*.3)*.20; float ca=min(texture2D(lace,cu+vec2(uT*.031,uT*.043)).r,texture2D(lace,cu*1.13-vec2(uT*.037,-uT*.026)).r);
          outgoingLight+=diffuseColor.rgb*sunC*(pow(ca,1.3)*.8+.05)*smoothstep(1.25,.1,q.y)*smoothstep(.45,-.35,wn.y); }` : ''}\n#include <opaque_fragment>`);
  };
}
const KIND = { gelcoat: 'gel', hull: 'gel', bottom: 'gel', liner: 'gel', engine: 'gel', vinyl_navy: 'vinyl', vinyl_seat: 'vinyl', deck: 'deck', canvas: 'canvas', canvas_in: 'canvas' };

export async function start({ canvas, onProgress, tier = 2, time = 'golden', calm = false }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  if (!r.extensions.get('EXT_color_buffer_float')) throw new Error('float targets unavailable');
  r.extensions.get('OES_texture_float_linear'); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .06, 16000), sun = V(), tl = new THREE.TextureLoader(), base = new URL('.', import.meta.url).href, pause = () => new Promise(q => setTimeout(q));
  onProgress(.08);
  const [gltf, logo, reg] = await Promise.all([import('./boat.js').then(async m => { const gz = Uint8Array.from(atob(m.default), c => c.charCodeAt(0)); return new GLTFLoader().parseAsync(await new Response(new Response(gz).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), base); }), tl.loadAsync('/maybella/logo.png'), tl.loadAsync('/maybella/reg.png')]);
  onProgress(.55); await pause();

  // ---------- light: each time of day is made once, then kept ----------
  const pm = new THREE.PMREMGenerator(r), made = {}, skyU = { value: null };
  const lightSet = k => made[k] ||= (() => { const sky = makeSky(r, TIMES[k]); return { sky: sky.texture, env: pm.fromEquirectangular(sky.texture).texture }; })();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { sky: skyU, sun: { value: sun }, disc: { value: V(1, 1, 1) } }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: 'varying vec3 d; uniform sampler2D sky; uniform vec3 sun,disc; void main(){ vec3 n=normalize(d); n.y=max(n.y,.004); n=normalize(n); vec3 c=textureLod(sky,vec2(atan(n.z,n.x)/6.2831853+.5,asin(n.y)/3.14159265+.5),0.).rgb; c+=disc*smoothstep(.99985,.99993,dot(normalize(d),sun)); gl_FragColor=vec4(c,1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // ---------- boat ----------
  const rig = new THREE.Group(), boat = new THREE.Group(); rig.add(boat); scene.add(rig); boat.add(gltf.scene); boat.position.x = -2.2;
  const U = { invB: { value: new THREE.Matrix4() }, uT: { value: 0 }, uWind: { value: 1 }, lace: { value: null }, sunC: { value: V(1, 1, 1) } }, lamps = [];
  for (const t of [logo, reg]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.flipY = false; t.needsUpdate = true; t.generateMipmaps = true; }
  const seen = new Set();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return; let m = o.material; const n = m.name; o.castShadow = !/glass|logo|reg|dial|nav/.test(n); o.receiveShadow = true;
    if (n === 'glass') { o.material = new THREE.MeshPhysicalMaterial({ color: '#7fc9bd', roughness: .02, transparent: true, opacity: .30, envMapIntensity: 1.7, side: THREE.DoubleSide, depthWrite: false }); o.renderOrder = 3; return; }
    if (n === 'logo' || n === 'reg') { o.material = new THREE.MeshStandardMaterial({ color: n === 'reg' ? '#05080d' : '#081a38', roughness: .3, alphaMap: n === 'logo' ? logo : reg, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide, depthWrite: false }); o.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a*=texture2D(alphaMap,vAlphaMapUv).a; if(diffuseColor.a<.02) discard;'); }; o.renderOrder = 2; return; }
    if (seen.has(m)) return; seen.add(m);
    if (/canvas|vinyl|deck/.test(n)) m.side = THREE.DoubleSide;
    if (n === 'canvas') m.color.set('#2450bd'); if (n === 'deck') m.color.set('#1f52a4'); if (n === 'canvas_in') { m.color.set('#2d52a6'); m.emissive = new THREE.Color('#25489c'); m.userData.glow = .5; }
    if (n === 'vinyl_navy') m.color.set('#2b3763'); if (n === 'vinyl_seat') m.color.set('#414d78');
    if (n === 'steel') { m.roughness = .13; m.color.set('#dfe2e4'); }
    if (/nav_|screen/.test(n)) { m.emissive = new THREE.Color(n === 'nav_red' ? '#ff1a14' : n === 'nav_green' ? '#12ff6a' : '#2f7fa8'); m.userData.lamp = n === 'screen' ? .35 : 7; }
    if (m.userData.glow || m.userData.lamp) lamps.push(m);
    if (tier < 2 && m.clearcoat) { m.clearcoat = 0; m.roughness *= .72; }
    detail(m, KIND[n] || 'plain', U);
  });
  const pivot = (name, at) => { const g = new THREE.Group(); g.position.set(...at); gltf.scene.add(g); boat.updateMatrixWorld(true); g.attach(gltf.scene.getObjectByName(name)); return g; };
  boat.updateMatrixWorld(true); const wheel = pivot('wheel', [3.95, 1.2865, .80]), wAxis = V(-.866, .5, 0).normalize(), engP = pivot('engP', [-.10, .4, -.40]), engS = pivot('engS', [-.10, .4, .40]);
  const light = new THREE.DirectionalLight('#fff', 4); light.castShadow = true; scene.add(light, light.target); const sc = light.shadow; sc.mapSize.setScalar(tier > 1 ? 2048 : 1024); Object.assign(sc.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 60 }); sc.bias = -.0004; sc.normalBias = tier > 1 ? .018 : .03; sc.radius = 2.2;
  const cabin = new THREE.PointLight('#ffc98a', 0, 7, 1.6); cabin.position.set(3, 1.95, 0); boat.add(cabin);

  // ---------- sea, spray, shores ----------
  const sea = new Ocean(r, { N: tier > 1 ? 256 : 128, sky: skyU, sun, tier }); scene.add(sea.mesh); U.lace.value = sea.lace; onProgress(.74); await pause();
  const spray = makeSpray(tier > 1 ? 9000 : 3600); scene.add(spray);
  const mumbai = makeMumbai(skyU, sea.u.haze), mandwa = makeMandwa(skyU, sea.u.haze, tier); scene.add(mumbai, mandwa); onProgress(.9); await pause();

  // ---------- frame buffers and film grade ----------
  let W = 1, H = 1, portrait = false; const hdr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier > 1 ? 4 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  sea.u.refl.value = refl.texture; sea.u.shMat.value = sc.matrix;
  const grade = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D map; uniform float t,asp,expo,dip; uniform vec3 dipC;
    vec3 b(float l,float k){ vec2 s=k/vec2(textureSize(map,int(l))); return (textureLod(map,vUv+s*vec2(1,1),l)+textureLod(map,vUv+s*vec2(-1,1),l)+textureLod(map,vUv+s*vec2(1,-1),l)+textureLod(map,vUv+s*vec2(-1,-1),l)).rgb*.25; }
    vec3 aces(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c=texture(map,vUv).rgb; vec3 g=b(3.,.8)*.35+b(4.,.9)*.3+b(5.,1.)*.2+b(6.,1.)*.15; c+=max(g-.85,0.)*.32+g*.035;
      c=aces(c*expo); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.14); c=mix(c,c*c*(3.-2.*c),.42); c+=vec3(-.006,.0,.010)*(1.-l);
      vec2 q=(vUv-.5)*vec2(min(asp,1.6),1.); c*=1.-.17*smoothstep(.4,1.1,length(q)); c+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.012; o=vec4(mix(c,dipC,dip),1.); }`, { map: { value: hdr.texture }, t: { value: 0 }, asp: { value: 1 }, expo: { value: 1.42 }, dip: { value: 0 }, dipC: { value: V(.03, .08, .14) } });
  let scale = tier > 1 ? 1 : .85;
  function resize() { // a pixel budget keeps large and very sharp screens affordable
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, budget = tier > 1 ? 2.6e6 : 1.05e6, pr = Math.min(devicePixelRatio || 1, tier > 1 ? 1.75 : 1.5, Math.sqrt(budget / (w * h))) * scale;
    W = Math.max(2, Math.round(w * pr)); H = Math.max(2, Math.round(h * pr)); r.setSize(W, H, false); hdr.setSize(W, H); refl.setSize(W >> 1, H >> 1); portrait = h > w * 1.05; cam.aspect = W / H; sea.u.res.value.set(W, H); grade.uniforms.asp.value = W / H;
  }
  let now = null;
  function setTime(k) {
    now = k; const P = TIMES[k], L = lightSet(k); sun.copy(P.sunV); skyU.value = L.sky; scene.environment = L.env; scene.environmentIntensity = P.env; dome.material.uniforms.disc.value.copy(P.spec).multiplyScalar(k === 'dusk' ? 10 : 26);
    light.color.set(P.light); light.intensity = P.power; light.position.copy(sun).multiplyScalar(30).add(V(1.5, 0, 0)); light.target.position.set(1.5, 0, 0); U.sunC.value.copy(P.sunC); grade.uniforms.expo.value = P.expo; LAMPS.value = P.lamps;
    const u = sea.u; u.bodyK.value = P.body; u.sunC.value.copy(P.sunC); u.amb.value.copy(P.amb); u.specC.value.copy(P.spec); spray.material.uniforms.lit.value.copy(P.sunC).multiplyScalar(1.05).add(P.amb.clone().multiplyScalar(.45)); spray.material.uniforms.shade.value.copy(P.amb).multiplyScalar(1.35);
    for (const m of lamps) m.emissiveIntensity = (m.userData.glow || 0) * (k === 'dusk' ? .25 : 1) + (m.userData.lamp || 0) * (P.lamps ? 1 : .12); cabin.intensity = P.lamps * 5;
  }

  // ---------- state ----------
  const S = { thr: calm ? 0 : .8, steer: 0, wheel: 0, spd: calm ? 0 : 12, yaw: 0, om: 0, lagYaw: 0, bend: 0, pitch: 0, acc: 0, view: 'hero', film: false, filmT: 0, filmI: 0, drift: 1, sx: 0, sy: 0, sxT: 0, syT: 0, idle: 0, sea: 1 };
  const copyView = v => ({ ...v, at: v.at && [...v.at], seat: v.seat && [...v.seat] }); let C = copyView(VIEWS.hero), goal = null, from = null, blend = 1, blendT = 1.8, T = 0;
  const pose = { p: V(), l: V(), f: 40 }, prev = { p: V(), l: V(), f: 40 }, a = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Up = V(0, 1, 0), E = new THREE.Euler(), hide = [sea.mesh, spray, mumbai, mandwa, dome];
  const h = (x, z) => sea.height(x + sea.u.off.value.x, z + sea.u.off.value.y), loc = (x, z, yaw, o) => (o.x = x * Math.cos(yaw) + z * Math.sin(yaw), o.z = -x * Math.sin(yaw) + z * Math.cos(yaw), o);

  function poseOf(c, out) { // where a view puts the camera, in the world
    if (c.seat) { a.set(...c.seat).applyMatrix4(M); out.p.copy(a); const cp = Math.cos(c.pitch); a.set(c.seat[0] + Math.cos(c.yaw) * cp * 6, c.seat[1] + Math.sin(c.pitch) * 6, c.seat[2] + Math.sin(c.yaw) * cp * 6).applyMatrix4(M); out.l.copy(a); out.f = c.fov + (portrait ? 14 : 0); out.on = 1; return out; }
    const far = portrait ? clamp(.92 / cam.aspect, 1, 2.05) : clamp(1.5 / cam.aspect, 1, 1.4), D = c.dist * far * (1 + .05 * S.spd / 12), ce = Math.cos(c.el), yaw = S.lagYaw;
    loc(c.at[0] - 0, c.at[2], S.yaw, out.l); out.l.y = c.at[1] + rig.position.y * .5; loc(Math.cos(c.az) * ce * D, Math.sin(c.az) * ce * D, yaw, a); out.p.set(out.l.x + a.x, out.l.y + Math.sin(c.el) * D, out.l.z + a.z); const k = calm ? 0 : 1;
    out.p.x += .07 * Math.sin(T * .53) * k; out.p.y += (.06 * Math.sin(T * .71 + 1)) * k; out.p.z += .07 * Math.sin(T * .43 + 2) * k; out.p.y = Math.max(out.p.y, h(out.p.x, out.p.z) + .42); out.f = c.fov + (portrait ? 6 : 0) + 3 * S.spd / 15; out.on = 0; return out;
  }
  function advance(dt) {
    T += dt; S.idle += dt; const v0 = S.spd, tgt = S.thr * 15.2; S.spd = damp(S.spd, tgt, tgt > S.spd ? .55 : .42, dt); S.acc = damp(S.acc, (S.spd - v0) / Math.max(dt, .001), 3, dt);
    S.wheel = damp(S.wheel, S.steer, 3.2, dt); const om = -S.wheel * .34 * ss(.3, 5, S.spd) * (1 - .22 * S.spd / 15); S.om = damp(S.om, om, 2, dt); const d = S.om * dt; S.yaw += d; S.lagYaw = damp(S.lagYaw, S.yaw, 1.7, dt); S.bend = damp(S.bend, S.om / Math.max(S.spd, 3), .9, dt);
    sea.amp = damp(sea.amp, S.sea, .8, dt); sea.bend = S.bend; sea.u.F.value.set(Math.cos(S.yaw), -Math.sin(S.yaw)); sea.update(dt, S.spd, d);
    if (S.film) { S.filmT += dt; if (S.filmT > FILM[S.filmI][0]) { S.filmT = 0; S.filmI = (S.filmI + 1) % FILM.length; } const [len, A, B] = FILM[S.filmI], t = S.filmT / len, e = t * .7 + .3 * t * t * (3 - 2 * t); C = { fov: mix(A.fov, B.fov, e) }; for (const k of ['az', 'el', 'dist', 'yaw', 'pitch']) if (k in A) C[k] = mix(A[k], B[k], e); for (const k of ['at', 'seat']) if (A[k]) C[k] = A[k].map((x, i) => mix(x, B[k][i], e)); }
    else if (goal) { for (const k of ['az', 'el', 'dist', 'yaw', 'pitch', 'fov']) if (k in goal) C[k] = damp(C[k], goal[k], 7, dt); }
    if (!S.film && !calm && !C.seat && goal && S.drift && S.idle > 1.5) goal.az += dt * (S.view === 'hero' ? .022 * Math.sin(T * .16) : .035 * ss(1.5, 5, S.idle));
    if (blend < 1) blend = Math.min(1, blend + dt / blendT); S.sx = damp(S.sx, S.sxT, 3, dt); S.sy = damp(S.sy, S.syT, 3, dt);
  }
  let stats = null, frame = 0, shadowFor = '';
  function draw() {
    const k = clamp(S.spd / 12.5), cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), hl = (x, z) => h(x * cy + z * sy, -x * sy + z * cy);
    const hs = [hl(-.5, 0), hl(2.5, 1.1), hl(2.5, -1.1), hl(5.5, 0), hl(8, 0)], y = (hs[0] + hs[1] + hs[2] + hs[3]) / 4, pi = Math.atan2(hs[3] * .6 + hs[4] * .4 - hs[0], 7.4), ro = Math.atan2(hs[2] - hs[1], 2.2), hump = Math.exp(-(((S.spd - 7) / 2.6) ** 2));
    S.pitch = pi * .62 + .045 * k * k + .045 * hump + clamp(S.acc, -3, 3) * .008 + .006 * Math.sin(T * 1.7) * k; const bank = -S.om * .62 * k;
    rig.position.set(2.2 * cy, y * .75 + .10 * k, -2.2 * sy); rig.quaternion.setFromEuler(E.set(ro * .55 + .010 * Math.sin(T * .9) - bank * -1, 0, S.pitch, 'ZXY')).premultiply(Q.setFromAxisAngle(Up, S.yaw)); wheel.quaternion.setFromAxisAngle(wAxis, -S.wheel * 2.4); engP.rotation.y = engS.rotation.y = S.wheel * .42;
    rig.updateMatrixWorld(true); M.copy(boat.matrixWorld); sea.u.inv.value.copy(M).invert(); U.invB.value.copy(sea.u.inv.value); U.uT.value = T; U.uWind.value = .25 + S.spd / 13;
    // camera: blend from the last view, swinging out over the stern quarter when stepping on or off the boat
    poseOf(C, pose); let on = pose.on; if (blend < 1 && from) { poseOf(from, prev); const e = blend * blend * blend * (blend * (6 * blend - 15) + 10), cross = prev.on !== pose.on; if (cross) { loc(-3.2, 2.4, S.yaw, a); a.y = 3.5; prev.p.multiplyScalar((1 - e) ** 2).addScaledVector(a, 2 * e * (1 - e)).addScaledVector(pose.p, e * e); pose.p.copy(prev.p); } else pose.p.lerpVectors(prev.p, pose.p, e); pose.l.lerpVectors(prev.l, pose.l, e); pose.f = mix(prev.f, pose.f, e); on = mix(prev.on, pose.on, e); }
    const sh = calm ? 0 : k * k * .004; cam.position.copy(pose.p); cam.up.set(0, 1, 0); if (on > .5) cam.up.applyQuaternion(rig.quaternion).lerp(Up, .45); cam.lookAt(pose.l); cam.rotateX(sh * Math.sin(T * 9.1) * Math.sin(T * 2.3)); cam.rotateZ(sh * .8 * Math.sin(T * 7.3 + 1)); cam.fov = pose.f; cam.clearViewOffset(); cam.setViewOffset(W, H, -S.sx * W, -S.sy * H, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const ox = sea.u.off.value.x, oz = sea.u.off.value.y; mandwa.position.set(560 - 330 * Math.tanh(ox / 3500), 0, 40 - 260 * Math.tanh(oz / 3500)); mumbai.position.set(-1750 - 500 * Math.tanh(ox / 5000), 0, -350 - 260 * Math.tanh(oz / 5000));
    spray.visible = k > .12; const su = spray.material.uniforms; su.t.value = T; su.spd.value = S.spd; su.turn.value = S.om; su.F.value.copy(sea.u.F.value); su.px.value = H / (2 * Math.tan(cam.fov * Math.PI / 360)); su.M.value.copy(M);
    light.updateMatrixWorld(true); light.target.updateMatrixWorld(true);
    if (!sc.map || shadowFor !== now) { r.shadowMap.needsUpdate = true; const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); r.setRenderTarget(hdr); r.clear(); r.render(scene, cam); hide.forEach((o, i) => o.visible = vis[i]); sea.u.shMap.value = sc.map.texture; shadowFor = now; }
    // the boat mirrored in the water
    const near = pose.p.length() < 60 && on < .95; sea.u.reflOn.value = near ? 1 : 0;
    if (near && (tier > 1 || frame % 2 === 0 || frame < 3)) { const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); scene.scale.y = -1; scene.updateMatrixWorld(true); const si = sc.intensity; sc.intensity = 0; r.setRenderTarget(refl); r.setClearColor(0, 0); r.clear(); r.clippingPlanes = [new THREE.Plane(V(0, -1, 0), .05)]; r.render(scene, cam); r.clippingPlanes = []; scene.scale.y = 1; scene.updateMatrixWorld(true); sc.intensity = si; hide.forEach((o, i) => o.visible = vis[i]); }
    r.info.reset(); r.shadowMap.needsUpdate = true; r.setRenderTarget(hdr); r.setClearColor(0, 1); r.clear(); r.render(scene, cam); stats = { ...r.info.render }; grade.uniforms.t.value = T; blit(r, grade, null); frame++;
  }
  // ---------- what the page can ask for ----------
  function setView(k, cut) {
    if (k === 'film') { S.film = true; S.filmT = 0; S.filmI = 0; S.view = k; blend = 1; return; }
    from = copyView(C); const v = copyView(VIEWS[k]); if (!v.seat && !from.seat) { while (from.az - v.az > Math.PI) from.az -= 2 * Math.PI; while (from.az - v.az < -Math.PI) from.az += 2 * Math.PI; C = from; from = null; goal = v; blend = 1; C.at = C.at.map((x, i) => x); tweenAt(v.at); } else { C = v; goal = copyView(v); blend = 0; blendT = from.seat && v.seat ? 1.3 : 2.4; }
    S.film = false; S.view = k; S.idle = 0; if (cut || calm) { C = copyView(VIEWS[k]); goal = copyView(C); blend = 1; }
  }
  let atGoal = null; const tweenAt = v => { atGoal = v; };
  const adv0 = advance; const step = dt => { adv0(dt); if (atGoal && C.at) C.at = C.at.map((x, i) => damp(x, atGoal[i], 5, dt)); };
  function look(dx, dy) { // drag, in fractions of the screen height
    if (S.film) { S.film = false; S.view = 'around'; if (C.seat) return setView('around'); goal = copyView(C); atGoal = null; } goal ||= copyView(C); S.idle = 0;
    if (goal.seat) { goal.yaw -= dx * 1.5; goal.pitch = clamp(goal.pitch + dy * 1.2, -.95, .55); } else { goal.az += dx * 2.6; goal.el = clamp(goal.el + dy * 1.9, .02, 1.35); }
  }
  function zoom(f) { goal ||= copyView(C); S.idle = 0; if (goal.seat) goal.fov = clamp(goal.fov * f, 34, 80); else goal.dist = clamp(goal.dist * f, 8, 46); }
  goal = copyView(C); setTime(time); resize(); S.sx = S.sxT; for (let i = 0; i < 100; i++) sea.stepFoam(.085, S.spd); step(.016); draw(); onProgress(1);
  return { S, advance: step, draw, resize, setView, setTime, look, zoom, frameText(x, y, cut) { S.sxT = x; S.syT = y; if (cut) { S.sx = x; S.sy = y; } }, dip(v) { grade.uniforms.dip.value = v; }, setScale(s) { scale = s; resize(); }, get scale() { return scale; }, get size() { return [W, H]; }, get portrait() { return portrait; }, sky: () => skyU.value, view: () => C, time: () => T, info: () => stats, renderer: r,
    tier, settle(dt) { // finish camera moves while the water is paused
      if (goal && !S.film) for (const k of ['az', 'el', 'dist', 'yaw', 'pitch', 'fov']) if (k in goal) C[k] = damp(C[k], goal[k], 7, dt); if (atGoal && C.at) C.at = C.at.map((x, i) => damp(x, atGoal[i], 5, dt)); S.sx = damp(S.sx, S.sxT, 3, dt); S.sy = damp(S.sy, S.syT, 3, dt); if (blend < 1) blend = Math.min(1, blend + dt / blendT); }, run(n, dt = .06) { for (let i = 0; i < n; i++) { const u = sea.u.off.value, d = S.om * dt; sea.t += dt; S.yaw += d; S.lagYaw += d; sea.u.F.value.set(Math.cos(S.yaw), -Math.sin(S.yaw)); u.addScaledVector(sea.u.F.value, S.spd * dt); sea.stepFoam(dt, S.spd, d); } }, jump(o) { Object.assign(S, o); if (o.view) setView(o.view, true); if (o.steer !== undefined) { S.wheel = o.steer; S.om = -o.steer * .34 * ss(.3, 5, S.spd) * (1 - .22 * S.spd / 15); S.bend = S.om / Math.max(S.spd, 3); } sea.amp = S.sea; } };
}
