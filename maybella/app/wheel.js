// A time scroller: an hour and a minute column that turn under the thumb and settle on the centre row.
import { fmt } from './booking.js';
const ROW = 44, el = (c, x) => { const e = document.createElement('div'); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const hourName = h => `${(h + 11) % 12 + 1} ${h < 12 ? 'AM' : 'PM'}`, two = n => String(n).padStart(2, '0');
export function timeWheel(box, name, step, changed) {
  const W = { lo: 0, hi: 0, value: 0 }, mins = Array.from({ length: 60 / step }, (_, i) => i * step); let hours = [];
  const col = (label, text) => { // one turning column
    const c = el('col'), k = { c, list: [], timer: 0 }; c.tabIndex = 0; c.setAttribute('role', 'spinbutton'); c.ariaLabel = `${name}, ${label}`;
    k.fill = list => { if (list.join() === k.list.join()) return; k.list = list; c.replaceChildren(...list.map((v, i) => { const e = el('', label === 'hour' ? (v + 11) % 12 + 1 : text(v)); e.onclick = () => k.go(i, true); return e; })); };
    k.at = () => Math.min(k.list.length - 1, Math.max(0, Math.round(c.scrollTop / ROW)));
    k.go = (i, smooth) => { i = Math.min(k.list.length - 1, Math.max(0, i)); c.scrollTo({ top: i * ROW, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant' }); };
    k.mark = i => { [...c.children].forEach((e, j) => e.classList.toggle('on', j === i)); if (label === 'hour') box.querySelector('.half').textContent = k.list[i] < 12 ? 'AM' : 'PM'; c.setAttribute('aria-valuenow', k.list[i]); c.setAttribute('aria-valuetext', text(k.list[i])); };
    c.addEventListener('scroll', () => { if (!c.offsetParent) return; k.mark(k.at()); clearTimeout(k.timer); k.timer = setTimeout(settle, 140); }, { passive: true });
    c.addEventListener('keydown', e => { const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3, Home: -99, End: 99 }[e.key]; if (d) { e.preventDefault(); k.go(k.at() + d); } });
    box.append(c); return k;
  };
  box.classList.add('wheel'); const H = col('hour', hourName), M = col('minutes', two), half = el('half'); half.ariaHidden = 'true'; box.append(half); // morning or afternoon follows from the hour
  function settle() { // read the columns; a time outside the open hours rolls back to the nearest one that is
    if (!box.offsetParent) return; const v = Math.min(W.hi, Math.max(W.lo, hours[H.at()] * 60 + mins[M.at()])), was = W.value; W.value = v; place(true); if (v !== was) changed(v);
  }
  // turns the columns to the chosen time, and never lets one rest between two rows
  function place(smooth) { const i = hours.indexOf(Math.floor(W.value / 60)), j = mins.indexOf(W.value % 60); for (const [k, n] of [[H, i], [M, j]]) if (k.at() !== n || !smooth) k.go(n, smooth); else if (Math.abs(k.c.scrollTop - n * ROW) > 1) k.go(n); H.mark(i); M.mark(j); box.dataset.time = fmt(W.value); }
  W.set = (lo, hi, value) => { const same = lo === W.lo && hi === W.hi && value === W.value; Object.assign(W, { lo, hi, value }); hours = []; for (let h = Math.floor(lo / 60); h <= Math.floor(hi / 60); h++) hours.push(h); H.fill(hours); M.fill(mins); if (box.offsetParent) place(same); };
  W.show = () => place(false);
  return W;
}
