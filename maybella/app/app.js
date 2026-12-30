import './form.js';
const $ = s => document.querySelector(s), body = document.body, stage = $('#stage'), sea = $('#sea'), book = $('#book'), load = $('#load'), tip = $('#tip'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const pressed = (box, k) => { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.k === k); };
let live = null, playing = !calm, dirty = 3, steerKey = 0, steerBtn = 0, tipT = 0, time = 'golden';
const say = (t, ms = 5200) => { tip.textContent = t; tip.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('on'), ms); };
const wake = (n = 3) => { dirty = Math.max(dirty, n); };

// ---------- modes: hero (words over a drifting shot) and explore (controls) ----------
const VIEWS = [['around', 'Around'], ['helm', 'Helm'], ['lounge', 'Aft lounge'], ['bow', 'Bow'], ['chase', 'Chase'], ['water', 'Waterline'], ['above', 'Above'], ['film', 'Film']];
function framing(cut) { // slide the picture so the boat stays clear of words and panels
  if (!live) return; const tall = innerHeight > innerWidth * 1.05, open = book.open && innerWidth > 900; if (body.dataset.mode === 'hero') live.frameText(tall ? 0 : .19, tall ? .15 : .03, cut); else live.frameText(open ? -.18 : 0, open ? 0 : tall ? -.03 : -.03, cut);
}
function mode(m, view) {
  body.dataset.mode = m; const ex = m === 'explore'; $('#dock').hidden = $('#drive').hidden = !ex; if (!live) return; if (view) show(view); framing();
}
function show(v) { live.setView(v); pressed($('#views'), v); if (v === 'film') { live.S.steer = 0; } if (!playing && v === 'film') play(true); $('#views').querySelector(`[data-k=${v}]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' }); wake(180); }
for (const [k, n] of VIEWS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = n; b.onclick = () => { show(k); if (k === 'film') say('A moving-camera film of the crossing. Drag at any time to take over.'); else if (k === 'helm' || k === 'lounge' || k === 'bow') say('Drag to look around on board.', 3200); }; $('#views').append(b); }
async function light(k) { // fade through navy while the new sky is made
  if (k === time || !live) return; time = k; pressed($('#times'), k); const go = async (a, b, ms) => { const t0 = performance.now(); for (; ;) { const e = Math.min(1, (performance.now() - t0) / ms); live.dip(a + (b - a) * e); wake(); if (e >= 1) return; await new Promise(requestAnimationFrame); } };
  if (calm) { live.setTime(k); return wake(); } await go(0, 1, 260); live.setTime(k); await new Promise(requestAnimationFrame); await go(1, 0, 520); if (time !== k) live.setTime(time);
}
for (const [k, n] of [['day', 'Day'], ['golden', 'Golden hour'], ['dusk', 'Dusk']]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = n; b.onclick = () => light(k); $('#times').append(b); }
for (const [k, n] of [['calm', 'Calm sea'], ['fresh', 'Fresh breeze']]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = n; b.onclick = () => { live.S.sea = k === 'calm' ? .75 : 1.45; pressed($('#seas'), k); if (!playing) play(true); }; $('#seas').append(b); }
pressed($('#times'), time); pressed($('#seas'), 'calm');
function play(on) { playing = on; $('#play').textContent = on ? 'Pause' : 'Play'; $('#play').setAttribute('aria-pressed', !on); wake(); } $('#play').onclick = () => play(!playing); play(playing);

// ---------- looking around: drag, pinch, wheel, arrow keys ----------
const pts = new Map(); let gap = 0;
sea.addEventListener('pointerdown', e => { if (!live) return; pts.set(e.pointerId, [e.clientX, e.clientY]); sea.setPointerCapture(e.pointerId); gap = 0; });
sea.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p || !live) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (pts.size === 1 && body.dataset.mode === 'hero') { if (Math.hypot(dx, dy) < 6) return; mode('explore', 'around'); } p[0] = e.clientX; p[1] = e.clientY;
  if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) live.zoom(gap / d); gap = d; } else { if (live.S.film) pressed($('#views'), 'around'); live.look(dx / innerHeight, dy / innerHeight); } wake(40);
});
for (const n of ['pointerup', 'pointercancel']) sea.addEventListener(n, e => { pts.delete(e.pointerId); gap = 0; });
sea.addEventListener('wheel', e => { if (!live || body.dataset.mode === 'hero') return; e.preventDefault(); live.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022)); wake(40); }, { passive: false });

// ---------- driving ----------
const steer = () => { if (live) { const s = steerKey || steerBtn; if (s && live.S.film) show('chase'); live.S.steer = s; if (s && !playing) play(true); if (s && live.S.thr < .15) { live.S.thr = .5; $('#throttle').value = 50; } } };
for (const [id, v] of [['left', -1], ['right', 1]]) { const b = $('#' + id), on = x => { steerBtn = x ? v : 0; b.classList.toggle('on', x); steer(); }; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); on(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => on(false)); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(true); } }); b.addEventListener('keyup', () => on(false)); b.addEventListener('blur', () => on(false)); }
$('#throttle').addEventListener('input', e => { if (live) live.S.thr = e.target.value / 100; if (!playing) play(true); });
const field = t => t.closest?.('dialog,input,button'); // keys belong to the form, the slider and the buttons first
addEventListener('keydown', e => {
  if (!live || body.dataset.mode === 'hero' || field(e.target) && !/^Key[AD]$/.test(e.code) || book.open) return; const k = e.code;
  if (k === 'ArrowLeft' || k === 'KeyA') steerKey = -1; else if (k === 'ArrowRight' || k === 'KeyD') steerKey = 1; else if (k === 'ArrowUp' || k === 'KeyW' || k === 'ArrowDown' || k === 'KeyS') { const v = Math.max(0, Math.min(1, live.S.thr + (/Up|W/.test(k) ? .06 : -.06))); live.S.thr = v; $('#throttle').value = v * 100; } else return; e.preventDefault(); steer(); wake(20);
});
addEventListener('keyup', e => { if (/^(ArrowLeft|ArrowRight|KeyA|KeyD)$/.test(e.code)) { steerKey = 0; steer(); } }); addEventListener('blur', () => { steerKey = steerBtn = 0; steer(); });
$('#helmgo').onclick = () => { mode('explore', 'chase'); sea.focus({ preventScroll: true }); say(matchMedia('(pointer:coarse)').matches ? 'Hold the arrows to steer. Drag to look around, pinch to zoom.' : 'Steer with the left and right arrow keys. Up and down set the throttle. Drag to look around.', 7000); if (!playing) play(true); };
$('#home').onclick = e => { e.preventDefault(); if (book.open) book.close(); mode('hero', 'hero'); if (live) { live.S.steer = 0; live.S.thr = .8; $('#throttle').value = 80; } };

// ---------- booking opens over the live sea ----------
for (const b of document.querySelectorAll('[data-book]')) b.onclick = () => { if (!book.open) { book.showModal(); book.scrollTop = 0; } framing(); };
$('#shut').onclick = () => book.close(); book.addEventListener('close', () => framing()); book.addEventListener('click', e => { if (e.target === book) { const r = book.getBoundingClientRect(); if (e.clientX < r.left) book.close(); } });

// ---------- start and keep it smooth ----------
function pickTier() { // lighter settings for phones and integrated graphics
  const c = document.createElement('canvas').getContext('webgl2'); if (!c) return 0; const x = c.getExtension('WEBGL_debug_renderer_info'), n = x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; c.getExtension('WEBGL_lose_context')?.loseContext();
  return /intel|mali|adreno|powervr|apple gpu|swiftshader|uhd|iris/i.test(n) && !/apple m\d/i.test(n) || Math.min(screen.width, screen.height) < 700 ? 1 : 2;
}
function fail(why) { live = null; load.hidden = true; body.classList.remove('live'); mode('hero'); $('#helmgo').hidden = true; console.info('Showing the still picture:', why); }
let last = 0, acc = 0, n = 0, good = 0, fps = null, was = null, settled = false;
function tick(t) {
  requestAnimationFrame(tick); const raw = t - last, dt = Math.min(.05, raw / 1000 || .016); last = t; if (!live || live.hold || document.hidden || book.open && innerWidth <= 640) return;
  if (playing) live.advance(dt); else if (dirty > 0) { dirty--; const s = live.S.spd; live.advance(.0001 + dt * .0); live.settle(dt); live.S.spd = s; } else return; live.draw();
  if (raw < 400) { acc += raw; n++; } if (n === 40) { const ms = acc / n; acc = n = 0; if (fps) fps.textContent = `${Math.round(1000 / ms)} frames a second at ${live.size.join(' by ')}, quality ${live.tier}, scale ${live.scale.toFixed(2)}`; if (was && ms > was.ms * .93) { live.setScale(was.scale); was = null; settled = true; } // a smaller picture did not help, so keep the sharper one
    else if (ms > 27 && live.scale > .42 && !settled) { was = { ms, scale: live.scale }; live.setScale(live.scale * .84); good = 0; } else { was = null; if (ms < 17.8 && live.scale < 1 && ++good > 5) { live.setScale(Math.min(1, live.scale * 1.08)); good = 0; } } }
}
async function begin() {
  const tier = pickTier(); if (!tier) return fail('no WebGL 2'); try {
    const { start } = await import('./main.js'); live = await start({ canvas: sea, tier, time, calm, onProgress: p => load.style.setProperty('--p', p * 100 + '%') }); live.S.sea = .75; if (calm) { live.S.thr = 0; $('#throttle').value = 0; }
    sea.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('graphics context lost'); }); addEventListener('resize', () => { live?.resize(); framing(true); wake(); }); framing(true); live.draw(); body.classList.add('live'); load.hidden = true; $('#helmgo').disabled = false;
    if (location.hash === '#fps') { fps = document.createElement('p'); fps.id = 'fps'; fps.style.cssText = 'position:fixed;z-index:9;left:16px;top:84px;margin:0;background:#fff;padding:4px 10px;font-size:14px'; body.append(fps); }
    window.maybella = live; requestAnimationFrame(tick);
  } catch (e) { fail(e.message); }
}
begin();
