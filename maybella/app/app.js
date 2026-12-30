import './form.js';
const $ = s => document.querySelector(s), clamp = x => Math.min(1, Math.max(0, x));
const stage = $('#stage'), story = $('#story'), book = $('#book'), head = $('header'), shots = [...document.querySelectorAll('.shot')], hint = $('#hint'), load = $('#load'), panel = $('.panel');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- scroll: progress runs 0 to 1 across the story, then the booking panel slides over the last shot ----------
const target = () => clamp(scrollY / (story.offsetHeight - stage.offsetHeight * .55)); // the stage keeps its height when a phone's address bar slides away
let prog = target(), film = null, still = 1;
function words(p) {
  const top = book.getBoundingClientRect().top, gone = clamp(top / innerHeight * 3 - 1.2);
  for (const s of shots) { const a = +s.dataset.a, b = +s.dataset.b, o = clamp((p - a) / .035) * clamp((b - p) / .035) * gone; s.style.opacity = o; s.style.visibility = o > .01 ? 'visible' : 'hidden'; if (!calm) s.style.transform = `translateY(${(p - Math.max(0, (a + b) / 2)) * -160}px)`; }
  hint.style.opacity = film && p < .02 ? 1 : 0;  head.classList.toggle('solid', top < 60); $('#veil').style.opacity = .28 * clamp(1 - top / innerHeight);
}
function stills(p) { // used while loading, with reduced motion, and where 3D is unavailable
  const n = p < .17 ? 1 : p < .48 ? 2 : p < .77 ? 3 : p < .985 ? 4 : 5; if (n === still) return; still = n; const t = innerHeight > innerWidth * 1.05 ? '-tall' : '', a = $('#p2 img'), im = new Image(); im.onload = () => { if (still === n) { a.src = im.src; a.style.opacity = 1; } }; im.src = `/maybella/still-${n}${t}.jpg`;
}
// hash links into the story land on the matching shot, not the section top
document.addEventListener('click', e => { const a = e.target.closest('a[href="#experience"]'); if (a) { e.preventDefault(); scrollTo({ top: .30 * (story.offsetHeight - innerHeight * .55), behavior: calm ? 'auto' : 'smooth' }); } });

// ---------- start the film ----------
function pickTier() { // light settings for phones and integrated graphics
  const c = document.createElement('canvas').getContext('webgl2'); if (!c) return 0; const x = c.getExtension('WEBGL_debug_renderer_info'), n = x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; c.getExtension('WEBGL_lose_context')?.loseContext();
  return /intel|mali|adreno|powervr|apple gpu|swiftshader|uhd|iris/i.test(n) && !/apple m\d/i.test(n) || Math.min(screen.width, screen.height) < 700 ? 1 : 2;
}
function fallback(why) { film = null; load.hidden = true; stage.classList.remove('on'); console.info('Showing stills:', why); }
async function begin() {
  const tier = pickTier(); if (calm || !tier) return fallback(calm ? 'reduced motion' : 'no WebGL 2');
  try { const { start } = await import('./main.js'), canvas = $('#sea'); film = await start({ canvas, tier, onProgress: p => load.style.setProperty('--p', p * 100 + '%') }); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback('graphics context lost'); }); film.draw(prog); stage.classList.add('on'); load.hidden = true; addEventListener('resize', () => film?.resize()); }
  catch (e) { fallback(e.message); }
}
// Changing the picture size clears the canvas, so it only ever happens just before a draw. One step down at a time, and
// back up for good if the phone simply caps itself at 30 frames a second, as it does in low power mode.
let last = 0, acc = 0, n = 0, before = null, settled = false, motion = 1, held = false;
function tune(raw) {
  if (settled || raw > 400) return; if (++n <= 12) return; acc += raw; if (n < 60) return; const ms = acc / 48; acc = n = 0;
  if (before && before.ms > 32 && before.ms < 35 && ms > 32 && ms < 35) { film.setScale(before.scale); settled = true; return; }
  if (ms > 23 && film.scale > film.floor) { before = { ms, scale: film.scale }; film.setScale(Math.max(film.floor, film.scale * .86)); } else before = null;
}
const wake = () => { held = false; }; document.addEventListener('visibilitychange', wake); addEventListener('pageshow', wake); addEventListener('resize', wake);
function tick(t) {
  requestAnimationFrame(tick); const raw = t - last, dt = Math.min(.05, raw / 1000 || .016); last = t; const to = target(); prog += (to - prog) * (calm ? 1 : 1 - Math.exp(-Math.min(.4, raw / 1000) * 5.5)); if (Math.abs(to - prog) < 1e-4) prog = to; words(prog);
  if (!film) return stills(prog); const box = book.getBoundingClientRect(); if (document.hidden || box.bottom < 0) return;
  // where the form fills the screen (phones), the sea glides to rest behind it and the last frame stays up
  const covered = box.top < innerHeight * .3 && panel.offsetWidth > innerWidth * .8; motion += ((covered ? 0 : 1) - motion) * (1 - Math.exp(-dt * 2.6)); if (covered && motion < .01) motion = 0; if (!covered) held = false;
  if (held && prog === to) return; if (box.top > innerHeight) tune(raw); else acc = n = 0;
  film.advance(dt * motion, prog); film.draw(prog); held = covered && !motion && prog === to;
}
begin(); requestAnimationFrame(tick);
