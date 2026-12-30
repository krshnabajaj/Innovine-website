// Sea surface: a wind-wave spectrum turned into moving water on the GPU (FFT), plus wake, foam and spray.
import * as THREE from 'three';

const quadVS = `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad);
export function blit(r, mat, target) { quad.material = mat; r.setRenderTarget(target); r.render(qs, cam); }
export const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader, uniforms, defines, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false });

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.1)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }`;

// ---------- sky ----------
// Three times of day. hor/horS: horizon away from / toward the sun; mid, zen: upper sky; glow: light around the sun.
const c3 = (...a) => new THREE.Vector3(...a);
export const TIMES = {
  day: { sun: [-.42, .78, .62], hor: c3(.74, .86, .98), horS: c3(.95, .96, .98), mid: c3(.32, .56, .88), midS: c3(.46, .66, .92), zen: c3(.055, .19, .50), glow: c3(1, .94, .82), glowK: .55, dark: c3(.62, .69, .80), lit: c3(1.25, 1.25, 1.24), cloud: .80, light: '#fff1da', power: 5.0, env: 1, expo: 1.12, body: 1.15, sunC: c3(1.0, .96, .88), amb: c3(.44, .54, .66), spec: c3(1, .95, .86), lamps: 0 },
  golden: { sun: [-.30, .26, .90], hor: c3(.78, .72, .72), horS: c3(1.40, .84, .44), mid: c3(.30, .43, .66), midS: c3(.60, .54, .56), zen: c3(.075, .18, .42), glow: c3(1, .62, .28), glowK: 1, dark: c3(.47, .47, .56), lit: c3(1.25, .92, .66), cloud: .78, light: '#ffc585', power: 4.6, env: 1, expo: 1.40, body: .95, sunC: c3(1.05, .82, .58), amb: c3(.36, .42, .54), spec: c3(1, .72, .42), lamps: 0 },
  dusk: { sun: [-.34, .055, .94], hor: c3(.24, .25, .34), horS: c3(1.05, .42, .20), mid: c3(.10, .155, .29), midS: c3(.34, .23, .29), zen: c3(.020, .040, .125), glow: c3(1, .36, .14), glowK: .55, dark: c3(.10, .10, .18), lit: c3(.75, .33, .30), cloud: .75, light: '#ff9e6c', power: .8, env: 1.1, expo: 2.0, body: .34, sunC: c3(.26, .19, .17), amb: c3(.15, .17, .27), spec: c3(1, .42, .20), lamps: 1 },
};
export function makeSky(r, P) {
  const sun = P.sunV;
  const rt = new THREE.WebGLRenderTarget(3072, 1536, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  rt.texture.mapping = THREE.EquirectangularReflectionMapping;
  const m = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform vec3 sun,hor0,horS,mid0,midS,zen,glow,dark,lit0; uniform float glowK,cloud; ${NOISE}
    void main(){
      float ph=(vUv.x-.5)*6.2831853, th=(vUv.y-.5)*3.14159265; vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));
      float y=max(d.y,0.), mu=max(dot(d,sun),0.), muh=max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(sun.x,0.,sun.z))),0.);
      vec3 hor=mix(hor0,horS,pow(muh,2.5));
      vec3 c=mix(hor,mix(mid0,midS,pow(muh,3.)*.7),1.-exp(-y*5.5));
      c=mix(c,zen,1.-exp(-y*1.9));
      c+=glow*glowK*(.22*pow(mu,6.)+.55*pow(mu,40.)+2.5*pow(mu,420.));
      // cloud sheet, thinning into the haze
      vec2 q=d.xz/(d.y+.13)*.95+11.; vec2 w=vec2(fbm(q*.7),fbm(q*.7+9.)); float n=fbm(q*vec2(.8,1.5)+w*1.4);
      float dn=smoothstep(.50,.86,n); float lit=fbm(q*vec2(.8,1.5)+w*1.4+sun.xz*.22);
      float edge=clamp((n-lit)*3.+.55,0.,1.);
      vec3 cl=mix(dark,lit0,edge)+glow*glowK*pow(mu,10.)*.8;
      c=mix(c,cl,dn*cloud*smoothstep(.03,.30,d.y));
      // below the horizon: average sea colour, used for image-based light only
      if(d.y<0.) c=mix(hor*.55,mid0*vec3(.10,.17,.18),smoothstep(0.,-.12,d.y));
      o=vec4(c,1.); }`, { sun: { value: sun }, hor0: { value: P.hor }, horS: { value: P.horS }, mid0: { value: P.mid }, midS: { value: P.midS }, zen: { value: P.zen }, glow: { value: P.glow }, dark: { value: P.dark }, lit0: { value: P.lit }, glowK: { value: P.glowK }, cloud: { value: P.cloud } });
  blit(r, m, rt); r.setRenderTarget(null); m.dispose(); return rt;
}

// ---------- wave spectrum ----------
const G = 9.81;
function rng(s) { return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function cascade(N, L, k0, k1, wind, dir, seed) {
  const R = rng(seed), gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.28318 * R()), dk = 2 * Math.PI / L, a = new Float32Array(N * N * 2); let v = 0;
  const wp = 0.86 * G / wind;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const kx = (i < N / 2 ? i : i - N) * dk, kz = (j < N / 2 ? j : j - N) * dk, k = Math.hypot(kx, kz), q = (j * N + i) * 2, g1 = gauss(), g2 = gauss();
    if (k < k0 || k >= k1 || k === 0) continue;
    const w = Math.sqrt(G * k), sg = w <= wp ? .07 : .09, r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp));
    const S = 0.0081 * G * G / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** r, c = Math.cos(Math.atan2(kz, kx) - dir);
    const D = (c > 0 ? c * c : 0) * .55 + .09, amp = Math.sqrt(2 * S * D * (.5 * Math.sqrt(G / k)) / k * dk * dk) * .7071;
    a[q] = g1 * amp * .7071; a[q + 1] = g2 * amp * .7071; v += a[q] ** 2 + a[q + 1] ** 2;
  }
  return { N, L, a, v };
}

export class Ocean {
  constructor(r, { N = 256, sky, sun, tier }) {
    this.r = r; this.N = N; this.t = 0; this.tier = tier; this.amp = 1; this.bend = 0; this.frame = 0;
    const wind = 6.2, dir = 2.5, Ls = [170, 39, 8.7], cut = [0, .62, 2.9, 1e9];
    this.cas = Ls.map((L, i) => cascade(N, L, cut[i], cut[i + 1], wind, dir, 7 + i * 31)); this.Ls = Ls;
    const Hs = 4 * Math.sqrt(2 * this.cas.reduce((s, c) => s + c.v, 0)), k = .50 / Hs; this.cas.forEach(c => { for (let i = 0; i < c.a.length; i++) c.a[i] *= k; });
    const fl = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, count: 2 };
    this.ping = new THREE.WebGLRenderTarget(N, N, fl); this.pong = new THREE.WebGLRenderTarget(N, N, fl);
    for (const c of this.cas) {
      const d = new Float32Array(N * N * 4);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * N + i, m = ((N - j) % N) * N + (N - i) % N; d[p * 4] = c.a[p * 2]; d[p * 4 + 1] = c.a[p * 2 + 1]; d[p * 4 + 2] = c.a[m * 2]; d[p * 4 + 3] = -c.a[m * 2 + 1]; }
      c.h0 = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.FloatType); c.h0.needsUpdate = true;
      c.out = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, count: 2, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
      c.out.textures.forEach(t => { t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; });
    }
    this.mSpec = pass(`precision highp float; layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D h0; uniform float t,L,amp; uniform int N;
      vec2 cm(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }  vec2 im(vec2 a){ return vec2(-a.y,a.x); }
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 n=vec2(p.x<N/2?p.x:p.x-N,p.y<N/2?p.y:p.y-N); vec2 k=n*6.2831853/L; float l=max(length(k),1e-5);
        vec4 h=texelFetch(h0,p,0); float w=sqrt(9.81*l)*t; vec2 e=vec2(cos(w),sin(w)); vec2 H=(cm(h.xy,vec2(e.x,-e.y))+cm(h.zw,e))*amp;
        vec2 u=k/l, iH=im(H); vec2 Dx=-iH*u.x*-1., Dz=-iH*u.y*-1.;
        vec2 Jxx=-H*u.x*k.x, Jzz=-H*u.y*k.y, Jxz=-H*u.x*k.y;
        A=vec4(Dx+im(Dz),H+im(Jxz)); B=vec4(iH*k.x+im(iH*k.y),Jxx+im(Jzz)); }`, { h0: { value: null }, amp: { value: 1 }, t: { value: 0 }, L: { value: 1 }, N: { value: N } });
    this.mFFT = pass(`precision highp float; layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D a,b; uniform int N,S,V;
      vec4 cm(vec2 w,vec4 z){ return vec4(w.x*z.x-w.y*z.y,w.x*z.y+w.y*z.x,w.x*z.z-w.y*z.w,w.x*z.w+w.y*z.z); }
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int i=V==1?p.y:p.x; int h=S/2; int e=(i/S)*h+i%h; ivec2 pe=V==1?ivec2(p.x,e):ivec2(e,p.y), po=V==1?ivec2(p.x,e+N/2):ivec2(e+N/2,p.y);
        float th=6.2831853*float(i%S)/float(S); vec2 w=vec2(cos(th),sin(th));
        A=texelFetch(a,pe,0)+cm(w,texelFetch(a,po,0)); B=texelFetch(b,pe,0)+cm(w,texelFetch(b,po,0)); }`, { a: { value: null }, b: { value: null }, N: { value: N }, S: { value: 2 }, V: { value: 0 } });
    this.mCopy = pass(`precision highp float; layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D a,b; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); A=texelFetch(a,p,0); B=texelFetch(b,p,0); }`, { a: { value: null }, b: { value: null } });
    this.pickCpu(); this.makeFoam(); this.makeMesh(sky, sun);
  }
  pickCpu() { // the largest swells, evaluated on the CPU so the boat rides the same sea
    const c = this.cas[0], N = c.N, dk = 2 * Math.PI / c.L, P = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = (j * N + i) * 2, x = c.a[p], y = c.a[p + 1], A = Math.hypot(x, y); if (A > 0) { const kx = (i < N / 2 ? i : i - N) * dk, kz = (j < N / 2 ? j : j - N) * dk; P.push([A * 2, kx, kz, Math.atan2(y, x), Math.sqrt(G * Math.hypot(kx, kz))]); } }
    this.big = P.sort((a, b) => b[0] - a[0]).slice(0, 70);
  }
  height(x, z) { let s = 0; for (const [A, kx, kz, f, w] of this.big) s += A * Math.cos(kx * x + kz * z + f - w * this.t); return s * this.amp; }
  makeFoam() {
    const lace = new THREE.WebGLRenderTarget(1024, 1024, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    lace.texture.anisotropy = 8;
    blit(this.r, pass(`precision highp float; in vec2 vUv; out vec4 o; 
      vec2 h2(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
      vec2 wor(vec2 p,float n){ p*=n; vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),r=g+h2(i+g,n)-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(vec2(a,b)); }
      float pn(vec2 p,float n){ p*=n; vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i,n).x,h2(i+vec2(1,0),n).x,f.x),mix(h2(i+vec2(0,1),n).x,h2(i+vec2(1,1),n).x,f.x),f.y); }
      void main(){ vec2 u=vUv; vec2 w=vec2(pn(u,8.)+.5*pn(u,16.)+.25*pn(u,32.),pn(u+.37,8.)+.5*pn(u+.37,16.)+.25*pn(u+.37,32.)); vec2 q=u+w*.075;
        float s=0.,a=.5,n=7.; float web=0.; for(int k=0;k<4;k++){ vec2 W=wor(q+float(k)*.31,n); web+=a*(1.-smoothstep(0.,.34,W.y-W.x)); a*=.62; n*=2.15; n=floor(n); }
        vec2 b=wor(u,96.); float bub=1.-smoothstep(.1,.6,b.x); float cl=pn(u,5.)*.5+pn(u,11.)*.3+pn(u,23.)*.2;
        o=vec4(clamp(web*.78+bub*.10,0.,1.),cl,bub,1.); }`, {}), lace);
    this.lace = lace.texture;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }; this.fa = new THREE.WebGLRenderTarget(1536, 512, o); this.fb = this.fa.clone();
    this.mFoam = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D prev; uniform float dt,spd,t; uniform vec2 off,F,turn; ${NOISE}
      float hull(float x){ return x<0.||x>8.2?0.:1.30*pow(max(0.,1.-pow(max(0.,(x-2.4)/5.6),2.4)),.75); }
      void main(){ vec2 p=vec2(vUv.x*92.-84.,(vUv.y-.5)*44.); float f=clamp(spd/12.,0.,1.2);
        vec2 oc=off+F*p.x+vec2(-F.y,F.x)*p.y; vec2 cu=vec2(vn(oc*.8+t*.3)-.5,vn(oc*.8+31.-t*.3)-.5)+.6*vec2(vn(oc*2.1-t*.5)-.5,vn(oc*2.1+11.)-.5);
        vec2 cb=vec2(dot(cu,F),dot(cu,vec2(-F.y,F.x))); vec2 q=p.x*vec2(turn.x,-turn.y)+p.y*vec2(turn.y,turn.x)+vec2(spd*dt,0.)+cb*dt*1.5; vec2 uq=vec2((q.x+84.)/92.,q.y/44.+.5); vec4 c=uq.x>1.?vec4(0.):texture(prev,uq);
        float az=abs(p.y), h=hull(p.x), n=vn(oc*vec2(1.3,2.)+t), n2=vn(vec2(oc.x*3.,oc.y*4.)-t*2.);
        float inj=0.; if(p.x>-.4&&p.x<5.4) inj=max(inj,smoothstep(.55,.05,abs(az-h-.12-.22*(5.4-p.x)*.35))*smoothstep(5.4,4.2,p.x)*(.55+.6*n));
        if(p.x<.2&&p.x>-3.4) inj=max(inj,smoothstep(1.55,.9,az+.25*n)*(.75+.5*n2));
        float d=max(-p.x,0.); float rid=1.35+.235*(d+3.2); if(p.x<1.) inj=max(inj,smoothstep(.75+.02*d,.0,abs(az-rid))*exp(-d/15.)*(.25+.9*n)*smoothstep(.35,.7,n2+.2));
        c.r=max(c.r*exp(-dt/(3.4+4.*vn(oc*.5))),inj*f*f); c.g=max(c.g*exp(-dt/9.),smoothstep(.1,1.,inj)*f*.9);
        c.g=mix(c.g,(texture(prev,uq+vec2(0.,.004)).g+texture(prev,uq-vec2(0.,.004)).g)*.5,.25*step(uq.x,1.)); o=c; }`, { prev: { value: null }, dt: { value: 0 }, spd: { value: 12 }, t: { value: 0 }, off: { value: new THREE.Vector2() }, F: { value: new THREE.Vector2(1, 0) }, turn: { value: new THREE.Vector2(1, 0) } });
    blit(this.r, pass('precision highp float; out vec4 o; void main(){o=vec4(0.);}', {}), this.fa); blit(this.r, quad.material, this.fb);
  }
  makeMesh(sky, sun) {
    const nr = this.tier > 1 ? 300 : 210, na = this.tier > 1 ? 420 : 300, pos = new Float32Array((nr + 1) * na * 3), idx = [];
    for (let i = 0; i <= nr; i++) { const t = i / nr, R = .25 + 90 * t ** 1.9 + 14000 * t ** 11; for (let j = 0; j < na; j++) { const a = (j + (i % 2) * .5) / na * Math.PI * 2, p = (i * na + j) * 3; pos[p] = Math.cos(a) * R; pos[p + 2] = Math.sin(a) * R; } }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na, c = a + na, d = b + na; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const U = this.u = { sky, sun: { value: sun }, F: { value: new THREE.Vector2(1, 0) }, bend: { value: 0 }, bodyK: { value: 1 }, sunC: { value: c3(1, .86, .7) }, amb: { value: c3(.36, .45, .56) }, specC: { value: c3(1, .8, .56) }, hullUp: { value: 0 }, off: { value: new THREE.Vector2() }, foam: { value: null }, lace: { value: this.lace }, spd: { value: 12 }, t: { value: 0 }, refl: { value: null }, res: { value: new THREE.Vector2(1, 1) }, inv: { value: new THREE.Matrix4() },
      shMap: { value: null }, shMat: { value: new THREE.Matrix4() }, haze: { value: 1 / 2100 }, Lk: { value: new THREE.Vector3(...this.Ls) }, reflOn: { value: 1 } };
    this.cas.forEach((c, i) => { U['a' + i] = { value: c.out.textures[0] }; U['b' + i] = { value: c.out.textures[1] }; });
    const common = `uniform float spd,t,bend; uniform vec2 F; vec2 toB(vec2 p){ return vec2(dot(p,F),dot(p,vec2(-F.y,F.x))); } vec2 toW(vec2 b){ return F*b.x+vec2(-F.y,F.x)*b.y; }
      float wake(vec2 p){ float f=clamp(spd/12.,0.,1.2); f*=f; float bd=min(max(-p.x,0.),45.); p.y+=bend*bd*bd*.5; float az=abs(p.y), d=max(-p.x,0.), h=0.;
        float rid=1.35+.235*(d+3.2), s=az-rid, w=.55+.035*d; if(p.x<4.) { float ph=s/w; h+=.30*exp(-d/26.)*exp(-ph*ph*.9)*smoothstep(4.,-1.,p.x); h-=.13*exp(-d/26.)*exp(-(ph+1.7)*(ph+1.7)*.8)*smoothstep(3.,-3.,p.x); h+=.10*exp(-d/34.)*cos(ph*1.9)*exp(-ph*ph*.09)*smoothstep(0.,-8.,p.x); }
        float c=exp(-az*az/1.5); h+=c*(-.20*exp(-pow((d-.6)/1.5,2.))+.30*exp(-pow((d-4.2)/2.2,2.))-.10*exp(-pow((d-9.)/3.,2.)))*step(p.x,.6)*smoothstep(.6,-.2,p.x);
        return h*f; }`;
    const mat = new THREE.ShaderMaterial({ uniforms: U, glslVersion: THREE.GLSL3,
      vertexShader: `precision highp float; uniform sampler2D a0,a1,a2; uniform vec2 off; uniform vec3 Lk; ${common} out vec2 vO; out vec2 vB; out vec3 vW; out float vH;
        void main(){ vec2 p=position.xz+cameraPosition.xz; float d=length(position.xz); vec2 o=p+off, q=toB(p); 
          vec4 A=textureLod(a0,o/Lk.x,0.)*smoothstep(2600.,500.,d)+textureLod(a1,o/Lk.y,0.)*smoothstep(420.,90.,d)+textureLod(a2,o/Lk.z,0.)*smoothstep(60.,14.,d);
          float cl=smoothstep(3.2,.9,abs(q.y))*smoothstep(-1.6,-.4,q.x)*smoothstep(8.6,7.4,q.x); 
          vec3 w=vec3(p.x+A.x*.9,A.z*(1.-.55*cl)+(abs(q.x)<110.?wake(q):0.),p.y+A.y*.9); vO=o; vB=q; vW=w; vH=A.z; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `precision highp float; precision highp sampler2D; out vec4 outc; in vec2 vO,vB; in vec3 vW; in float vH; uniform sampler2D a0,a1,a2,b0,b1,b2,sky,foam,lace,refl,shMap; uniform vec3 sun,Lk; uniform vec2 res; uniform mat4 inv,shMat; uniform float haze,reflOn,bodyK; uniform vec3 sunC,amb,specC; ${common}
        #include <packing>
        vec3 skyT(vec3 d,float l){ return textureLod(sky,vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5),l).rgb; }
        float hw(float x){ return x<-.05||x>7.9?0.:1.32*pow(max(0.,1.-pow(max(0.,(x-2.6)/5.4),2.6)),.62); }
        float shadow(vec3 w){ vec4 s=shMat*vec4(w,1.); s.xyz/=s.w; if(any(lessThan(s.xy,vec2(0.)))||any(greaterThan(s.xy,vec2(1.)))) return 1.; float r=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) r+=step(s.z-.003,unpackRGBAToDepth(texture(shMap,s.xy+vec2(i,j)*.0022))); return r/9.; }
        void main(){
          vec3 lp=(inv*vec4(vW,1.)).xyz; float hs=lp.x/7.1; if(hs>0.&&hs<1.&&lp.y<1.){ float kz=-.50+.46*pow(max(0.,(hs-.62)/.38),2.2), cz=-.12+.50*pow(max(0.,(hs-.35)/.65),2.); if(lp.y>kz+.10&&lp.x<6.4&&abs(lp.z)<1.17*pow(max(0.,1.-pow(max(0.,(hs-.24)/.76),2.3)),.8)*clamp((lp.y-kz)/(cz-kz),0.,1.)-.03) discard; }
          vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
          vec4 B=texture(b0,vO/Lk.x)+texture(b1,vO/Lk.y)+texture(b2,vO/Lk.z)*.9; float jxz=texture(a0,vO/Lk.x).w+texture(a1,vO/Lk.y).w;
          vec2 sl=B.xy/(1.+.9*vec2(max(B.z,-.7),max(B.w,-.7)));
          vec2 fc=vec2((vB.x+84.)/92.,vB.y/44.+.5); vec4 fo=vec4(0.); float near=0.;
          if(fc.x>0.&&fc.x<1.&&fc.y>0.&&fc.y<1.){ fo=texture(foam,fc); float ed=smoothstep(0.,.12,fc.x)*smoothstep(0.,.05,fc.y)*smoothstep(1.,.95,fc.y); fo*=ed; near=ed;
            float e=.12,h=wake(vB); sl+=toW(vec2(wake(vB+vec2(e,0.))-h,wake(vB+vec2(0.,e))-h)/e*ed); }
          float cap=smoothstep(26.,3.,dist); if(cap>0.){ mat2 rt=mat2(.8,.6,-.6,.8); sl+=(rt*texture(b2,rt*vO/(Lk.z*.27)).xy*.26+texture(b2,vO.yx/(Lk.z*.105)+t*.006).xy*.10)*cap*(1.-.6*fo.g); } // capillary ripples up close
          vec4 l1=texture(lace,vO*.115), l2=texture(lace,vO*.41+vec2(.3,t*.01)), l3=texture(lace,vO*.031);
          float turb=fo.g; sl+=(vec2(l2.r-texture(lace,vO*.41+vec2(.312,t*.01)).r,l2.r-texture(lace,vO*.41+vec2(.3,t*.01+.012)).r)*3.2)*turb*.55;
          vec3 N=normalize(vec3(-sl.x,1.,-sl.y)); float nv=max(dot(N,V),.02);
          float far=smoothstep(30.,2500.,dist); float rough=mix(.085,.30,pow(far,.6))+.12*turb; rough+=min(.10,length(fwidth(sl))*.35);
          float F=.02+.98*pow(1.-nv,5.)/(1.+2.4*rough); 
          vec3 R=reflect(-V,N); R.y=abs(R.y)+.02+.10*far; R=normalize(R);
          float sh=dist<60.?shadow(vW):1.;
          vec3 rc=skyT(R,3.6+rough*7.);
          if(reflOn>.5&&dist<70.){ vec2 su=gl_FragCoord.xy/res; vec4 rb=vec4(0.); for(int i=0;i<4;i++){ float k=float(i)*.33; rb+=texture(refl,su+vec2(N.x*.35+N.z*.35*sign(V.x),-abs(N.x+N.z)*.25)*(.35+k)*.35*min(1.,9./dist)+vec2(0.,-k*.012)); } rb*=.25; rc=mix(rc,rb.rgb/max(rb.a,.001),clamp(rb.a,0.,1.)*.95); }
          // light scattered back out of the water
          vec3 deep=vec3(.004,.028,.044), mid=vec3(.014,.105,.120); float crest=clamp(vH*1.6+.35,0.,1.3);
          float ss=pow(clamp(dot(V,-normalize(sun+N*.55)),0.,1.),2.5);
          vec3 body=deep*1.5+mid*(.35+.55*crest)*(.35+.65*sh)*max(0.,.35+.65*dot(N,sun))+vec3(.03,.20,.17)*crest*ss*2.1*sh;
          body+=vec3(.05,.27,.29)*turb*(.25+.75*sh)*.8; float depthK=exp(-max(0.,abs(vB.y)-1.1)*1.4)*smoothstep(-1.5,.5,vB.x)*smoothstep(9.,6.5,vB.x); body=mix(body,body*vec3(.55,.78,.82),depthK*.55); body*=bodyK*mix(vec3(1.),sunC/max(sunC.x,.001),.35);
          // sun glitter
          vec3 H=normalize(V+sun); float nh=max(dot(N,H),0.),a=rough*rough*.75,a2=a*a+.00004; float D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)); float spec=min(D*.25*(.02+.98*pow(1.-max(dot(V,H),0.),5.))/max(.12,max(dot(N,sun),.05)*nv*4.)*max(dot(N,sun),0.)*4.,60.);
          vec3 col=mix(body,rc,F)+specC*spec*5.*sh*bodyK;
          // foam: whitecaps + wake
          float J=(1.+.95*B.z)*(1.+.95*B.w)-.9*jxz*jxz; float wc=smoothstep(.42,.02,J)*smoothstep(260.,20.,dist)*.8;
          float cov=clamp(max(fo.r,wc),0.,1.); float tx=l1.r*.60+l2.r*.40; tx=mix(tx,l1.g,.25);
          float fm=smoothstep(1.-cov-.30,1.-cov+.22,tx+.12*cov)*smoothstep(.02,.25,cov); fm=max(fm,smoothstep(.72,1.05,cov)*.92);
          float old=clamp(fo.g-.15,0.,1.); fm=max(fm,smoothstep(.62,.95,l1.r+.25*l3.r)*old*.45);
          vec3 fcCol=(sunC*1.05*sh*max(.25,dot(N,sun)+.35)+amb)*(.72+.35*l2.r)*(.78+.22*l1.b);
          col=mix(col,fcCol,clamp(fm,0.,1.)*.95);
          vec3 hz=skyT(normalize(vec3(-V.x,.012,-V.z)),4.); col=mix(col,hz,1.-exp(-pow(dist*haze,1.15)));
          outc=vec4(col,1.); }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
  fft() {
    const { r, N } = this, F = this.mFFT.uniforms, st = Math.log2(N);
    for (const [ci, c] of this.cas.entries()) {
      if (this.tier < 2 && this.frame > 2 && ci < 2 && (this.frame + ci) % 2) continue;
      const s = this.mSpec.uniforms; s.h0.value = c.h0; s.amp.value = this.amp; s.t.value = this.t; s.L.value = c.L; blit(r, this.mSpec, this.ping); let a = this.ping, b = this.pong;
      for (let v = 0; v < 2; v++) for (let i = 1; i <= st; i++) { F.a.value = a.textures[0]; F.b.value = a.textures[1]; F.S.value = 1 << i; F.V.value = v; blit(r, this.mFFT, b); [a, b] = [b, a]; }
      this.mCopy.uniforms.a.value = a.textures[0]; this.mCopy.uniforms.b.value = a.textures[1]; blit(r, this.mCopy, c.out);
    }
  }
  stepFoam(dt, spd, dth = 0) {
    const f = this.mFoam.uniforms; f.prev.value = this.fa.texture; f.dt.value = dt; f.spd.value = spd; f.t.value = this.t; f.off.value.copy(this.u.off.value); f.F.value.copy(this.u.F.value); f.turn.value.set(Math.cos(dth), Math.sin(dth)); blit(this.r, this.mFoam, this.fb);[this.fa, this.fb] = [this.fb, this.fa]; this.u.foam.value = this.fa.texture;
  }
  update(dt, spd, dth = 0) { this.t += dt; this.u.t.value = this.t; this.u.spd.value = spd; this.u.off.value.addScaledVector(this.u.F.value, spd * dt); this.u.bend.value = this.bend; this.fft(); this.stepFoam(dt, spd, dth); this.frame++; this.r.setRenderTarget(null); }
}

// ---------- spray: thrown droplets drawn as streaks, plus thin mist ----------
export function makeSpray(count) {
  const N = 128, c = document.createElement('canvas'); c.width = N * 2; c.height = N; const x = c.getContext('2d'), R = rng(5);
  for (let i = 0; i < 90; i++) { const a = R() * 6.28, d = R() ** .8 * 50, s = .8 + R() ** 4 * 4.2, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, s); g.addColorStop(0, `rgba(255,255,255,${.5 + .5 * R()})`); g.addColorStop(.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N); }
  for (let i = 0; i < 42; i++) { const a = R() * 6.28, d = R() ** .6 * 34, s = 9 + R() * 18, X = 192 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, s); g.addColorStop(0, 'rgba(255,255,255,.085)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(N, 0, N, N); }
  const g = new THREE.BufferGeometry(), s = new Float32Array(count * 4), p = new Float32Array(count * 3); for (let i = 0; i < count * 4; i++) s[i] = R();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: new THREE.CanvasTexture(c) }, t: { value: 0 }, spd: { value: 12 }, px: { value: 900 }, turn: { value: 0 }, F: { value: new THREE.Vector2(1, 0) }, M: { value: new THREE.Matrix4() }, lit: { value: new THREE.Vector3(1, 1, 1) }, shade: { value: new THREE.Vector3(.8, .86, .93) } },
    vertexShader: `attribute vec4 s; uniform float t,spd,px,turn; uniform vec2 F; uniform mat4 M; varying float vA,vL,vK; varying vec2 vR;
      float h(float n){ return fract(sin(n)*43758.5453); }
      void main(){ float f=clamp(spd/12.,0.,1.2), side=s.x<.5?-1.:1., life=mix(.40,1.05,s.y), ph=t/life+s.z*7., cyc=floor(ph), a=fract(ph)*life; float r1=h(s.w*91.+cyc),r2=h(s.x*77.+cyc*1.3),r3=h(s.y*51.+cyc*2.1),r4=h(s.z*33.+cyc*.7);
        bool stern=s.w>.84; float x0=stern?-.35-r1*.6:mix(.6,5.2,pow(r1,.7)); float hw=1.28*pow(max(0.,1.-pow(max(0.,(x0-2.4)/5.6),2.4)),.75);
        vec3 p=vec3(x0,-.02,side*(stern?r2*1.1:hw+.03)); p=(M*vec4(p,1.)).xyz; p.y=max(p.y-.15,.0)*.4;
        float burst=.45+.55*pow(.5+.5*sin(t*2.3+x0*1.7+side),2.); float lean=1.+clamp(-turn*side*1.5,-.6,.8);
        vec3 v=stern?vec3(-spd*.45-r3*2.,1.0+2.4*r4*r4,side*(r3-.3)*1.6):vec3(-spd*(.25+.30*r3),(.35+2.5*r4*r4*r4)*burst*lean,side*(1.5+2.6*r2)*mix(1.,lean,.4));
        v.yz*=f; v=vec3(F.x*v.x-F.y*v.z,v.y,F.y*v.x+F.x*v.z); p+=v*a+vec3(0.,-4.9*a*a,0.); p.y+=.04; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float k=a/life;
        float mist=step(.80,r2); vK=mist; gl_PointSize=clamp(px*mix(mix(.05,.20,k),mix(.30,.95,k),mist)*(.5+.9*r4)/-mv.z,1.,px*.30); vA=(1.-k*k)*smoothstep(0.,.06,k)*mix(.85,.24,mist)*f*f*smoothstep(-.12,.05,p.y)*smoothstep(.5,1.8,-mv.z);
        vec4 q=projectionMatrix*viewMatrix*vec4(p+(v+vec3(0.,-9.8*a,0.))*.03,1.); vec2 dv=q.xy/q.w-gl_Position.xy/gl_Position.w; float an=mist>.5?r3*6.28:atan(dv.y,dv.x); vR=vec2(cos(an),sin(an)); vL=clamp(p.y*1.3,0.,1.); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 lit,shade; varying float vA,vL,vK; varying vec2 vR; void main(){ vec2 q=vec2(gl_PointCoord.x-.5,.5-gl_PointCoord.y); q=vec2(vR.x*q.x+vR.y*q.y,-vR.y*q.x+vR.x*q.y); if(vK<.5) q.y*=1.7; q+=.5; if(any(lessThan(q,vec2(.01)))||any(greaterThan(q,vec2(.99)))) discard; float a=texture2D(map,vec2(q.x*.5+.5*vK,q.y)).a*vA; if(a<.004) discard; gl_FragColor=vec4(mix(shade,lit,.4+.6*vL),a); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; return pts;
}
