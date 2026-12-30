import './form.js';
const $ = s => document.querySelector(s), clamp = x => Math.min(1, Math.max(0, x));
const stage = $('#stage'), story = $('#story'), book = $('#book'), head = $('header'), shots = [...document.querySelectorAll('.shot')], hint = $('#hint'), load = $('#load');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- scroll: progress runs 0 to 1 across the story, then the booking panel slides over the last shot ----------
const target = () => clamp(scrollY / (story.offsetHeight - innerHeight * .55));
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
let last = 0, acc = 0, n = 0, good = 0;
function tick(t) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (t - last) / 1000 || .016), raw = t - last; last = t; const to = target(); prog += (to - prog) * (calm ? 1 : 1 - Math.exp(-Math.min(.4, raw / 1000) * 5.5)); if (Math.abs(to - prog) < 1e-5) prog = to; words(prog);
  if (!film) return stills(prog); if (document.hidden || book.getBoundingClientRect().bottom < 0) return;
  film.advance(dt, prog); film.draw(prog);
  if (raw < 400) { acc += raw; n++; } if (n === 40) { const ms = acc / n; acc = n = 0; if (ms > 27 && film.scale > .45) { film.setScale(film.scale * .84); good = 0; } else if (ms < 17.5 && film.scale < .8 && ++good > 5) { film.setScale(film.scale * 1.08); good = 0; } } // keep it smooth
}
begin(); requestAnimationFrame(tick);
