import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Ocean, makeSky, makeSpray, pass, blit } from './ocean.js';
import { makeMumbai, makeMandwa } from './coast.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), $ = s => document.querySelector(s), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---------- the shot list: p = scroll progress, pos/look in metres (bow points to +x, starboard is +z) ----------
// fov in degrees, sx/sy slide the frame so the boat sits clear of the text, on = 1 when the camera rides with the boat
const wide = [
  { p: 0.00, pos: [19, 10.5, 13.5], look: [2.6, .6, 0], fov: 33, sx: .20, sy: .02 },
  { p: 0.10, pos: [17.5, 7.6, 12.5], look: [2.8, .7, 0], fov: 33, sx: .20, sy: .02 },
  { p: 0.24, pos: [15.2, 1.7, 8.2], look: [4.6, .9, 0], fov: 34, sx: .20, sy: .03 },
  { p: 0.34, pos: [9.8, 1.25, 8.6], look: [4.4, 1.05, 0], fov: 38, sx: .20, sy: .02 },
  { p: 0.43, pos: [-1.5, 2.3, 8.4], look: [3.2, 1.2, 0], fov: 40, sx: .10, sy: 0 },
  { p: 0.50, pos: [-4.6, 2.75, 2.6], look: [4, 1.5, 0], fov: 44, sx: .03, sy: 0, on: .8 },
  { p: 0.56, pos: [-.2, 2.05, .05], look: [6, 1.45, 0], fov: 56, sx: .02, sy: 0, on: 1 },
  { p: 0.61, pos: [1.45, 1.92, -.05], look: [7, 1.32, -.1], fov: 64, sx: 0, sy: .09, on: 1 },
  { p: 0.68, pos: [1.7, 1.90, -.10], look: [7.2, 1.34, -.15], fov: 62, sx: 0, sy: .09, on: 1 },
  { p: 0.75, pos: [-1.6, 2.12, -.1], look: [9, 1.7, 0], fov: 54, sx: .03, sy: 0, on: 1 },
  { p: 0.82, pos: [-10, 4.6, 5.5], look: [9, 1.6, -1], fov: 42, sx: .14, sy: .02 },
  { p: 0.90, pos: [-16, 7.4, 13], look: [16, 1.6, -7], fov: 38, sx: .14, sy: .02 },
  { p: 1.00, pos: [-12, 3.6, 16], look: [7, 1.7, -5], fov: 40, sx: -.21, sy: .02 },
];
const tall = [ // portrait phones: boat in the lower half, words above
  { p: 0.00, pos: [23, 15, 16], look: [3.2, .6, 0], fov: 40, sx: 0, sy: .15 },
  { p: 0.10, pos: [21, 11, 15], look: [3.2, .7, 0], fov: 40, sx: 0, sy: .15 },
  { p: 0.24, pos: [18.5, 2.3, 7.2], look: [5, 1, 0], fov: 42, sx: 0, sy: .13 },
  { p: 0.34, pos: [17, 1.8, 8.6], look: [4.6, 1.1, 0], fov: 44, sx: 0, sy: .13 },
  { p: 0.43, pos: [-1, 2.8, 14], look: [3.6, 1.2, 0], fov: 52, sx: 0, sy: .10 },
  { p: 0.50, pos: [-6, 3.2, 2.2], look: [4, 1.4, 0], fov: 54, sx: 0, sy: .06, on: .8 },
  { p: 0.56, pos: [-.2, 2.05, .05], look: [6, 1.4, 0], fov: 72, sx: 0, sy: .05, on: 1 },
  { p: 0.61, pos: [1.2, 1.95, 0], look: [7, 1.2, -.1], fov: 80, sx: -.11, sy: .08, on: 1 },
  { p: 0.68, pos: [1.4, 1.93, 0], look: [7, 1.2, -.1], fov: 78, sx: -.11, sy: .08, on: 1 },
  { p: 0.75, pos: [-1.6, 2.12, 0], look: [9, 1.6, 0], fov: 68, sx: 0, sy: .05, on: 1 },
  { p: 0.82, pos: [-13, 5.5, 5], look: [9, 1.4, -1], fov: 54, sx: 0, sy: .12 },
  { p: 0.90, pos: [-22, 9, 13], look: [12, 1.5, -6], fov: 52, sx: 0, sy: .12 },
  { p: 1.00, pos: [-18, 5, 16], look: [8, 1.8, -5], fov: 52, sx: 0, sy: .10 },
];
function track(K) { // monotone-ish Catmull-Rom through uneven keys
  const F = k => [...k.pos, ...k.look, k.fov, k.sx, k.sy, k.on || 0], v = K.map(F), n = K.length;
  const m = v.map((a, i) => a.map((_, c) => { if (!i || i === n - 1) return 0; const d0 = (v[i][c] - v[i - 1][c]) / (K[i].p - K[i - 1].p), d1 = (v[i + 1][c] - v[i][c]) / (K[i + 1].p - K[i].p); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); }));
  return p => { let i = 0; while (i < n - 2 && p > K[i + 1].p) i++; const h = K[i + 1].p - K[i].p, t = clamp((p - K[i].p) / h), t2 = t * t, t3 = t2 * t; return v[i].map((a, c) => (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * m[i][c] + (3 * t2 - 2 * t3) * v[i + 1][c] + (t3 - t2) * h * m[i + 1][c]); };
}
const paths = { wide: track(wide), tall: track(tall) };
const speedAt = p => 12.5 * (1 - ss(.76, .97, p) * .985);           // m/s, easing down for the jetty
const shoreAt = p => p < .5 ? 3200 : 158 + 2500 * (1 - ss(.46, .955, p)) ** 1.7; // distance to Mandwa ahead

// ---------- the captain: mesh data from captain.js, head on its own pivot so it can look around ----------
async function makeCaptain() {
  const gz = Uint8Array.from(atob((await import('./captain.js')).default), c => c.charCodeAt(0)), d = await new Response(new Response(gz).body.pipeThrough(new DecompressionStream('gzip'))).json();
  const buf = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), look = { cloth: { roughness: .82 }, skin: { roughness: .52 }, hair: { roughness: .7 }, gloss: { roughness: .12 }, gold: { roughness: .32, metalness: .85 } };
  const g = new THREE.Group(), head = new THREE.Group(); head.position.fromArray(d.piv); g.add(head); g.userData.head = head;
  for (const [k, [pos, nor, col, idx]] of Object.entries(d.m)) {
    const q = buf(pos, Int16Array), c = buf(col, Uint8Array), P = new Float32Array(q.length), C = new Float32Array(c.length), on = k.startsWith('head'), o = d.o;
    for (let i = 0; i < q.length; i++) { P[i] = q[i] * d.s + o[i % 3] - (on ? d.piv[i % 3] : 0); C[i] = (c[i] / 255) ** 2; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(buf(nor, Int8Array), 3, true)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(new THREE.BufferAttribute(buf(idx, Uint16Array), 1));
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...look[k.split('_')[1]] })); m.castShadow = m.receiveShadow = true; (on ? head : g).add(m);
  }
  return g;
}

export async function start({ canvas, onProgress, tier = 2, warm = 90 }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  if (!r.extensions.get('EXT_color_buffer_float')) throw new Error('float targets unavailable');
  r.extensions.get('OES_texture_float_linear'); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false;
  const sun = V(-.30, .335, .86).normalize(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .06, 16000);
  const L = new GLTFLoader(), tl = new THREE.TextureLoader(), base = new URL('.', import.meta.url).href;
  onProgress(.08);
  const [gltf, logo, reg, captain] = await Promise.all([import('./boat.js').then(async m => { const gz = Uint8Array.from(atob(m.default), c => c.charCodeAt(0)); return L.parseAsync(await new Response(new Response(gz).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), base); }), tl.loadAsync('/maybella/logo.png'), tl.loadAsync('/maybella/reg.png'), makeCaptain()]);
  onProgress(.6); await new Promise(q => setTimeout(q));
  const sky = makeSky(r, sun); const pm = new THREE.PMREMGenerator(r); const env = pm.fromEquirectangular(sky).texture; scene.environment = env; scene.environmentIntensity = 1.0;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { sky: { value: sky } }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: 'varying vec3 d; uniform sampler2D sky; void main(){ vec3 n=normalize(d); n.y=max(n.y,.004); n=normalize(n); gl_FragColor=vec4(textureLod(sky,vec2(atan(n.z,n.x)/6.2831853+.5,asin(n.y)/3.14159265+.5),0.).rgb,1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // ---------- boat ----------
  const rig = new THREE.Group(), boat = new THREE.Group(); rig.add(boat); scene.add(rig); boat.add(gltf.scene, captain);
  for (const t of [logo, reg]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.flipY = false; t.needsUpdate = true; t.generateMipmaps = true; }
  const fabric = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64, 64); for (let i = 0; i < 4096; i++) { const a = i % 64, b = i >> 6, h = ((a >> 1) + (b >> 1)) % 2 ? 150 + 50 * Math.sin(a * 3.1) : 95 + 40 * Math.sin(b * 3.1); d.data.set([h, h, h, 255], i * 4); } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return; const m = o.material, n = m.name; o.castShadow = !/glass|logo|reg/.test(n); o.receiveShadow = true; m.envMapIntensity = 1;
    if (n === 'glass') { o.material = new THREE.MeshPhysicalMaterial({ color: '#8fd2c6', roughness: .03, transparent: true, opacity: .34, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }); o.material.name = n; o.renderOrder = 3; }
    if (n === 'logo' || n === 'reg') { o.material = new THREE.MeshStandardMaterial({ color: '#081a38', roughness: .3, alphaMap: n === 'logo' ? logo : reg, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide, depthWrite: false }); o.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a*=texture2D(alphaMap,vAlphaMapUv).a; if(diffuseColor.a<.02) discard;'); }; o.renderOrder = 2; }
    if (/canvas|vinyl|deck/.test(n)) { // woven / grained surface from object position, no UVs needed
      const s0 = n === 'deck' ? 26 : n.startsWith('canvas') ? 34 : 9, amp = n === 'deck' ? .55 : n.startsWith('canvas') ? .22 : .10; m.side = THREE.DoubleSide;
      m.onBeforeCompile = s => { s.uniforms.fab = { value: fabric }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp; uniform sampler2D fab;').replace('#include <color_fragment>', `#include <color_fragment>\n float fb=texture2D(fab,vOp.xz*${s0}.).r; diffuseColor.rgb*=1.+${amp}*(fb-.5)*2.; `); }; m.customProgramCacheKey = () => 'fab' + s0 + amp;
    }
    if (n === 'canvas') m.color.set('#2f58b6'); if (n === 'deck') m.color.set('#24559c'); if (n === 'canvas_in') { m.color.set('#2d52a6'); m.emissive = new THREE.Color('#25489c'); m.emissiveIntensity = .34; }
    if (tier < 2 && m.isMeshPhysicalMaterial && m.clearcoat) { m.clearcoat = 0; m.roughness *= .8; }
  });
  const light = new THREE.DirectionalLight('#ffd6a3', 4.4); light.castShadow = true; light.position.copy(sun).multiplyScalar(30).add(V(4, 0, 0)); light.target.position.set(4, 0, 0); const sc = light.shadow; sc.mapSize.setScalar(tier > 1 ? 2048 : 1024); Object.assign(sc.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 60 }); sc.bias = -.0004; sc.normalBias = .018; sc.radius = 2.2; rig.add(light, light.target);

  // ---------- sea, shores ----------
  const sea = new Ocean(r, { N: tier > 1 ? 256 : 128, sky, sun, tier }); scene.add(sea.mesh); onProgress(.78); await new Promise(q => setTimeout(q));
  const spray = makeSpray(tier > 1 ? 5200 : 2200, sun); scene.add(spray);
  const hz = sea.u.haze; const mumbai = makeMumbai(sky, hz), mandwa = makeMandwa(sky, hz, tier); mumbai.position.set(-2600, 0, -350); scene.add(mumbai, mandwa); onProgress(.9); await new Promise(q => setTimeout(q));

  // ---------- frame buffers ----------
  const phone = Math.min(screen.width, screen.height) < 700; let W = 1, H = 1, portrait = false; const hdr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier > 1 || phone ? 4 : 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  sea.u.refl.value = refl.texture; sea.u.shMat.value = sc.matrix;
  const grade = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D map; uniform float t,asp,expo;
    vec3 b(float l,float k){ vec2 s=k/vec2(textureSize(map,int(l))); return (textureLod(map,vUv+s*vec2(1,1),l)+textureLod(map,vUv+s*vec2(-1,1),l)+textureLod(map,vUv+s*vec2(1,-1),l)+textureLod(map,vUv+s*vec2(-1,-1),l)).rgb*.25; }
    vec3 aces(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c=texture(map,vUv).rgb; vec3 g=b(3.,.8)*.35+b(4.,.9)*.3+b(5.,1.)*.2+b(6.,1.)*.15; c+=max(g-.85,0.)*.32+g*.035;
      c=aces(c*expo); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.14); c=mix(c,c*c*(3.-2.*c),.42); c+=vec3(-.006,.0,.010)*(1.-l);
      vec2 q=(vUv-.5)*vec2(min(asp,1.6),1.); c*=1.-.17*smoothstep(.4,1.1,length(q)); c+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.012; o=vec4(c,1.); }`, { map: { value: hdr.texture }, t: { value: 0 }, asp: { value: 1 }, expo: { value: 1.42 } });
  let scale = tier > 1 ? 1 : .8;
  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, pr = Math.min(devicePixelRatio || 1, tier > 1 ? 1.75 : phone ? 1.5 : 1.25) * scale, w1 = Math.max(2, Math.round(w * pr)), h1 = Math.max(2, Math.round(h * pr)); if (w1 === W && h1 === H) return; W = w1; H = h1; r.setSize(W, H, false); hdr.setSize(W, H); refl.setSize(W >> 1, H >> 1); portrait = h > w * 1.05; cam.aspect = W / H; sea.u.res.value.set(W, H); grade.uniforms.asp.value = W / H; }

  // ---------- one frame ----------
  const pose = { y: 0, p: 0, r: 0 }, tmp = V(0, 0, 0), look = V(0, 0, 0), a = V(0, 0, 0), M = new THREE.Matrix4(), hide = [sea.mesh, spray, mumbai, mandwa, dome]; let T = 0, shadowDone = false, spd = 12.5;
  function advance(dt, p) { spd = speedAt(p); T += dt; sea.update(dt, spd); }
  function draw(p) {
    const k = clamp(spd / 12.5), ox = sea.u.off.value.x, h = (x, z) => sea.height(x + ox, z); // the hull averages the sea under it
    const hs = [h(-.5, 0), h(2.5, 1.1), h(2.5, -1.1), h(5.5, 0), h(8, 0)], y = (hs[0] + hs[1] + hs[2] + hs[3]) / 4, pi = Math.atan2(hs[3] * .6 + hs[4] * .4 - hs[0], 7.4), ro = Math.atan2(hs[1] - hs[2], 2.2);
    pose.y = y * .75 + .10 * k; pose.p = pi * .62 + .058 * k * k + .006 * Math.sin(T * 1.7) * k; pose.r = ro * .55 + .010 * Math.sin(T * .9);
    { const e = captain.userData.head.rotation; e.y = .16 * Math.sin(T * .31) + .10 * Math.sin(T * .73 + 1); e.x = -pose.r * .7; e.z = -pose.p * .6 + .02 * Math.sin(T * .9); } // eyes on the water
    boat.position.set(0, 0, 0); rig.position.set(2.2, pose.y, 0); rig.rotation.set(pose.r, 0, pose.p, 'ZXY'); boat.position.x = -2.2; light.position.copy(sun).multiplyScalar(30).add(V(2, 0, 0)); light.target.position.set(2, 0, 0); rig.updateMatrixWorld(true); M.copy(boat.matrixWorld); sea.u.inv.value.copy(M).invert();
    const c = paths[portrait ? 'tall' : 'wide'](p), on = c[9]; tmp.set(c[0], c[1], c[2]); look.set(c[3], c[4], c[5]);
    if (on > 0) { a.copy(tmp).applyMatrix4(M); tmp.lerp(a, on); a.copy(look).applyMatrix4(M); look.lerp(a, on); }
    const dr = 1 - on * .8; tmp.x += (.10 * Math.sin(T * .53) + .04 * Math.sin(T * 1.31)) * dr; tmp.y += (.07 * Math.sin(T * .71 + 1)) * dr; tmp.z += .09 * Math.sin(T * .43 + 2) * dr;
    if (on < .5) tmp.y = Math.max(tmp.y, h(tmp.x, tmp.z) + .55);
    cam.near = on > 0 ? .06 : .4; cam.position.copy(tmp); cam.up.set(.006 * Math.sin(T * .6), 1, 0); cam.lookAt(look); cam.fov = c[6]; cam.clearViewOffset(); cam.setViewOffset(W, H, -c[7] * W, -c[8] * H, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const d = shoreAt(p); mandwa.position.set(d, 0, 0); mandwa.visible = d < 3100; mumbai.visible = p < .5;
    spray.visible = k > .12; const su = spray.material.uniforms; su.t.value = T; su.spd.value = spd; su.px.value = H / (2 * Math.tan(cam.fov * Math.PI / 360)); su.M.value.copy(M);
    if (!shadowDone) { r.shadowMap.needsUpdate = true; hide.forEach(o => o.userData.v = o.visible); hide.forEach(o => o.visible = false); r.setRenderTarget(hdr); r.clear(); r.render(scene, cam); hide.forEach(o => o.visible = o.userData.v); shadowDone = true; sea.u.shMap.value = sc.map.texture; }
    sc.camera.updateMatrixWorld(); light.updateMatrixWorld(true); sc.updateMatrices(light);
    // mirrored boat for the water to reflect
    const near = tmp.length() < 60 && on < .95; sea.u.reflOn.value = near ? 1 : 0;
    if (near) { const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); scene.scale.y = -1; scene.updateMatrixWorld(true); const si = sc.intensity; sc.intensity = 0; const ei = scene.environment; r.setRenderTarget(refl); r.setClearColor(0, 0); r.clear(); r.clippingPlanes = [new THREE.Plane(V(0, -1, 0), .05)]; r.render(scene, cam); r.clippingPlanes = []; scene.scale.y = 1; scene.updateMatrixWorld(true); sc.intensity = si; hide.forEach((o, i) => o.visible = vis[i]); }
    r.setRenderTarget(hdr); r.setClearColor(0, 1); r.clear(); r.render(scene, cam); grade.uniforms.t.value = T; blit(r, grade, null);
  }
  resize(); for (let i = 0; i < warm; i++) sea.stepFoam(.085, 12.5); advance(.016, 0); draw(0);
  for (const p of [.3, .58, .84, 1]) { spd = speedAt(p); draw(p); await new Promise(q => setTimeout(q)); } // meet every view once while loading, so none stutters on first sight
  spd = speedAt(0); draw(0); onProgress(1);
  return { advance, draw, resize, renderer: r, get size() { return [W, H]; }, setScale(s) { scale = s; resize(); }, get scale() { return scale; }, floor: .5, warm(n, p) { for (let i = 0; i < n; i++) { sea.t += .08; sea.u.off.value.x += speedAt(p) * .08; sea.stepFoam(.08, speedAt(p)); } T += n * .08; }, cam, sea, info: () => r.info.render };
}
