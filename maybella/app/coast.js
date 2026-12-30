// The two shores: a hazy Mumbai skyline with the Gateway of India, and Mandwa with its jetty, palms and hills.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R();
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const tint = (g, c, v = 0) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) { const q = 1 + v * (R() - .5); a[i * 3] = k.r * q; a[i * 3 + 1] = k.g * q; a[i * 3 + 2] = k.b * q; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const clean = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };

// aerial haze that matches the sky behind it
export function hazed(mat, sky, density, leaf = 0) {
  mat.customProgramCacheKey = () => 'hz' + leaf;
  mat.onBeforeCompile = s => {
    s.uniforms.skyT = { value: sky }; s.uniforms.hzD = density;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp; uniform sampler2D skyT; uniform float hzD;
      float fd(float w){ return smoothstep(.9,2.6,w); } // drop detail finer than a pixel, it would only shimmer
      float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q=vWp-vec3(cameraPosition.x*0.,0.,0.); float px=length(fwidth(q)); float k=mix(n3(q*.9),.5,fd(px*.9))*.5+mix(n3(q*vec3(3.1,1.3,3.1)),.5,fd(px*3.1))*.3+mix(n3(q*9.),.5,fd(px*9.))*.2; diffuseColor.rgb*=.62+.76*k; if(${leaf}>0) { float lf=mix(n3(q*1.7),.5,fd(px*1.7))*.45+mix(n3(q*4.3),.5,fd(px*4.3))*.55; diffuseColor.rgb*=mix(.22,1.75,smoothstep(.22,.80,lf)); diffuseColor.rgb*=mix(vec3(1.15,1.,.75),vec3(.82,1.,.95),n3(q*.12)); } if(vWp.y<1.1) diffuseColor.rgb*=mix(vec3(.42,.47,.38),vec3(1.),smoothstep(.2,1.1,vWp.y+k*.5)); }`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      vec3 hd=vWp-cameraPosition; float hl=length(hd); hd=normalize(vec3(hd.x,.012*hl,hd.z)); vec3 hc=textureLod(skyT,vec2(atan(hd.z,hd.x)/6.2831853+.5,asin(hd.y)/3.14159265+.5),4.).rgb; gl_FragColor.rgb=mix(gl_FragColor.rgb,hc,1.-exp(-pow(hl*hzD*exp(-max(vWp.y,0.)*.0016),1.15)));`);
  };
  return mat;
}

function gateway() { // basalt arch with four turrets
  const p = [], c = '#a98f6c';
  const s = new THREE.Shape(); s.moveTo(-23, 0); s.lineTo(23, 0); s.lineTo(23, 21); s.lineTo(-23, 21); s.closePath();
  const arch = (x, w, h) => { const q = new THREE.Path(); q.moveTo(x - w, 0); q.lineTo(x - w, h * .62); q.quadraticCurveTo(x - w, h * .88, x, h); q.quadraticCurveTo(x + w, h * .88, x + w, h * .62); q.lineTo(x + w, 0); q.closePath(); return q; };
  s.holes.push(arch(0, 5.2, 15), arch(-15.5, 2.9, 9), arch(15.5, 2.9, 9));
  p.push(new THREE.ExtrudeGeometry(s, { depth: 12, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -6)); p.push(box(19, 5, 13.5, 0, 21, 0), box(48, 1, 14, 0, 18.2, 0), box(21, .8, 14.6, 0, 23.6, 0));
  for (const x of [-9, 9]) for (const z of [-6, 6]) { p.push(new THREE.CylinderGeometry(1.7, 1.9, 27, 10).translate(x, 13.5, z), new THREE.CylinderGeometry(2.3, 2.1, .8, 10).translate(x, 24.6, z), new THREE.SphereGeometry(1.8, 12, 8, 0, 6.3, 0, 1.6).scale(1, 1.35, 1).translate(x, 27, z), new THREE.ConeGeometry(.3, 2, 6).translate(x, 30, z)); }
  p.push(box(70, 3, 40, 0, -1, 6));
  return mergeGeometries(p.map(g => clean(tint(g, c, .12))));
}

export function makeMumbai(sky, hz) {
  const G = new THREE.Group(), p = [];
  for (let i = 0; i < 520; i++) { // towers thicken toward the centre
    const z = (R() + R() + R() - 1.5) * 3000, tall = Math.exp(-((z + 500) ** 2) / 900000) * .8 + Math.exp(-((z - 900) ** 2) / 300000) * .7, h = rr(14, 42) + (R() < .22 ? rr(40, 210) * tall : 0), w = rr(16, 44) * (h > 90 ? .75 : 1), x = -rr(0, 900) - h * 1.2;
    const c = ['#b9b0a2', '#a7a7a8', '#c7bfb0', '#8f979f', '#b59f8c'][i % 5]; p.push(clean(tint(box(w, h, rr(16, 40), x, h / 2, z), c, .05)));
    if (h > 80) { p.push(clean(tint(box(w * .5, 9, 12, x, h + 4, z), c))); for (let f = 1; f < h / 14; f++) p.push(clean(tint(box(w + .8, 2.2, 1, x, f * 14, z + (z > 0 ? -20 : 20)), '#5e6a74'))); }
  }
  for (let i = 0; i < 260; i++) { const z = rr(-3400, 3400); p.push(clean(tint(new THREE.IcosahedronGeometry(rr(8, 17), 1).scale(1.3, .7, 1.3).translate(12 + rr(-20, 5), 5, z), '#3b4a34', .2))); }
  p.push(clean(tint(box(60, 7, 7400, 0, 1, 0), '#7b7468')));
  const m = new THREE.Mesh(mergeGeometries(p), hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), sky, hz)); G.add(m);
  const gw = new THREE.Mesh(gateway(), hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), sky, hz)); gw.scale.setScalar(2.1); gw.rotation.y = Math.PI / 2; gw.position.set(75, 3, 120); G.add(gw);
  return G;
}

// ---------- Mandwa ----------
const nz = (x, z) => Math.sin(x * .0131 + z * .0072) * .5 + Math.sin(x * .031 - z * .023 + 2) * .27 + Math.sin(x * .071 + z * .053 + 1) * .13 + Math.sin(x * .017 - z * .0041 + 4) * .4;
const landH = (x, z) => { const s = Math.max(0, x + 9 * Math.sin(z * .013) + 5 * Math.sin(z * .041)); const beach = Math.min(2.6, s * .075); const hill = Math.max(0, s - 170) * .34 * (.55 + .5 * nz(x, z)); return beach + Math.min(150, hill) * (.42 + .58 * Math.exp(-((z + 420) ** 2) / 420000) + .3 * Math.exp(-((z - 900) ** 2) / 200000)) - (s <= 0 ? 1.6 : 0); };
function palmGeo() {
  const p = [], c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.5, 3.2, 0), new THREE.Vector3(1.3, 6.4, 0), new THREE.Vector3(2.4, 9.6, 0)]);
  p.push(clean(tint(new THREE.TubeGeometry(c, 8, .17, 6), '#6d5c49', .2)));
  for (let i = 0; i < 17; i++) { const a = i / 17 * 6.283 + rr(-.15, .15), up = rr(-.1, .95), L = rr(3.0, 3.9), n = 7, v = [], f = [], col = [], k = new THREE.Color(up < .12 ? '#77713f' : '#3f6427').multiplyScalar(rr(.75, 1.2));
    for (let j = 0; j <= n; j++) { const t = j / n, r = L * t * (1 - .12 * t), y = up * L * t * .8 - L * .82 * t * t, w = .52 * Math.sin(Math.PI * Math.min(1, t * .9 + .1)) + .03; for (const s of [-1, 0, 1]) { v.push(2.4 + Math.cos(a) * r - Math.sin(a) * w * s, 9.6 + y - Math.abs(s) * w * .5, Math.sin(a) * r + Math.cos(a) * w * s); col.push(k.r, k.g, k.b); } }
    for (let j = 0; j < n; j++) for (let s = 0; s < 2; s++) { const q = j * 3 + s; f.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(f); g.computeVertexNormals(); p.push(clean(g)); }
  return mergeGeometries(p);
}
function treeGeo() { const p = []; for (let i = 0; i < 4; i++) { const g = mergeVertices(new THREE.IcosahedronGeometry(rr(1.9, 2.9), 1).deleteAttribute('normal').deleteAttribute('uv')), a = g.attributes.position, o = [rr(-1.8, 1.8), rr(3.2, 5.6), rr(-1.8, 1.8)]; for (let k = 0; k < a.count; k++) { const x = a.getX(k), y = a.getY(k), z = a.getZ(k), q = 1 + .22 * Math.sin(x * 5.1 + i) * Math.sin(y * 4.3) * Math.sin(z * 5.7 + 1) + .10 * Math.sin(x * 13 + z * 11) * Math.sin(y * 12); a.setXYZ(k, x * q + o[0], y * q * .85 + o[1], z * q + o[2]); } g.computeVertexNormals(); const h = tint(g, '#ffffff'), c = h.attributes.color; for (let k = 0; k < c.count; k++) { const s = .45 + .13 * a.getY(k) + .25 * R(); c.setXYZ(k, .062 * s, .098 * s, .034 * s); } p.push(clean(h)); } p.push(clean(tint(new THREE.CylinderGeometry(.18, .3, 4, 5).translate(0, 2, 0), '#4b3f33'))); return mergeGeometries(p); }

export function makeMandwa(sky, hz, tier) {
  const G = new THREE.Group(), M = o => hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, ...o }), sky, hz);
  const nx = 90, nn = 240, g = new THREE.PlaneGeometry(1, 1, nx, nn), a = g.attributes.position, col = new Float32Array(a.count * 3), sand = new THREE.Color('#b39a76'), wet = new THREE.Color('#7d6a51'), soil = new THREE.Color('#4a4a2a'), green = new THREE.Color('#26331a');
  for (let i = 0; i < a.count; i++) { const u = a.getX(i) + .5, v = a.getY(i), x = -30 + 1100 * u ** 1.9, z = Math.sign(v) * Math.abs(v * 2) ** 1.35 * 2400, h = landH(x, z); a.setXYZ(i, x, h, z); const c = h < .5 ? wet.clone() : h < 2.3 ? wet.clone().lerp(sand, Math.min(1, (h - .5) / .7)) : soil.clone().lerp(green, Math.min(1, (h - 2.3) / 6)); c.multiplyScalar(.85 + .3 * R()); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const land = new THREE.Mesh(g, M({ side: THREE.DoubleSide })); G.add(land);
  const inst = (geo, n, mat, place) => { // planted in strips along the shore, so strips outside the picture cost nothing; shared corners are drawn once
    const o = new THREE.Object3D(), strips = new Map(); geo = mergeVertices(geo);
    for (let i = 0; i < n; i++) { place(o, i); o.updateMatrix(); const k = Math.round(o.position.z / 130) + ':' + (o.position.x > 250); if (!strips.has(k)) strips.set(k, []); strips.get(k).push([o.matrix.clone(), new THREE.Color().setScalar(rr(.7, 1.25))]); }
    for (const list of strips.values()) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, c], i) => { m.setMatrixAt(i, x); m.setColorAt(i, c); }); m.computeBoundingSphere(); G.add(m); }
  };
  inst(treeGeo(), tier > 1 ? 7000 : 3600, hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), sky, hz, 1), (o, i) => { const z = (R() + R() - 1) * (i % 3 ? 1000 : 2300), x = i % 4 === 0 ? rr(48, 90) : 48 + 800 * R() ** 1.25; o.position.set(x, landH(x, z) - .8 - x / 110, z); o.rotation.y = rr(0, 6.3); o.scale.setScalar(rr(1.0, 1.9) * (1 + x / 330)); o.scale.y *= rr(.8, 1.2); });
  inst(palmGeo(), tier > 1 ? 420 : 170, M({ side: THREE.DoubleSide, roughness: .8 }), (o, i) => { const z = (R() + R() - 1) * 620, x = rr(36, 62) + (i % 5 === 0 ? 40 : 0); o.position.set(x, landH(x, z) - .2, z); o.rotation.y = rr(0, 6.3); o.scale.setScalar(rr(.95, 1.65)); });
  // jetty: concrete deck on piles, covered walkway, rails and lamp posts
  const J = [], deck = '#9a958a', dark = '#666b6e', L = 190, y = 3.1; const add = (b, c, v = .08) => J.push(clean(tint(b, c, v)));
  add(box(L, .55, 7, -L / 2 + 30, y, 0), deck); add(box(L, .5, .5, -L / 2 + 30, y - .5, 2.6), dark); add(box(L, .5, .5, -L / 2 + 30, y - .5, -2.6), dark); add(box(26, .55, 15, -L + 30, y, 2), deck);
  for (let x = -L + 20; x < 20; x += 7) for (const z of [-2.6, 2.6]) { add(new THREE.CylinderGeometry(.42, .46, 7, 10).translate(x, -.4, z), dark, .2); if (z > 0) add(box(.55, .6, 6.4, x, y - .55, 0), dark); }
  for (let x = -L + 19; x <= -L + 42; x += 5.5) add(new THREE.CylinderGeometry(.42, .46, 7, 10).translate(x, -.4, 8.6), dark, .2);
  for (let x = -L + 46; x < 26; x += 6) for (const z of [-1.9, 1.9]) add(box(.16, 3, .16, x, y + 1.7, z), '#d6d3cb');
  add(box(174, .16, 4.8, -58, y + 3.3, 0), '#e4e0d6'); add(box(174, .34, .1, -58, y + 3.2, 2.4), '#23395b'); add(box(174, .34, .1, -58, y + 3.2, -2.4), '#23395b');
  for (const z of [-3.3, 3.3]) { for (const h of [.75, 1.15]) add(box(L - 30, .06, .06, -L / 2 + 44, y + .2 + h, z), '#c9ccd0'); for (let x = -L + 44; x < 28; x += 2.4) add(box(.06, 1.1, .06, x, y + .75, z), '#c9ccd0'); }
  for (let x = -L + 22; x < 20; x += 24) { add(new THREE.CylinderGeometry(.06, .09, 7.5, 6).translate(x, y + 3.8, -3.2), '#8b9096'); add(box(1.3, .1, .22, x + .5, y + 7.5, -3.2), '#8b9096'); }
  const jt = new THREE.Mesh(mergeGeometries(J), M({ roughness: .9 })); jt.position.z = -27; G.add(jt);
  // a few low houses with clay roofs among the trees
  const H = []; for (let i = 0; i < 9; i++) { const z = rr(-420, 420), x = rr(52, 80), w = rr(8, 14), h0 = landH(x, z); H.push(clean(tint(box(7, 3.6, w, x, h0 + 1.8, z), '#d9d0bf', .05)), clean(tint(new THREE.CylinderGeometry(.2, 5.2, 2.2, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, w / 7.2).translate(x, h0 + 4.6, z), '#9a5a3f', .15))); }
  G.add(new THREE.Mesh(mergeGeometries(H), M({})));
  return G;
}
