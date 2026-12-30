// The booking request form. Netlify Forms receives it as "maybella-booking" and emails it to the office.
import { RULES, PORTS, other, times, guestsError, addDays, indiaNow, fmt, nice, rupees, many, phoneOk, emailOk } from './booking.js';
const $ = s => document.querySelector(s), book = $('#book'), form = $('#f'), date = $('#date');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const KINDS = [['adults', 'Adults'], ['children', 'Children'], ['pets', 'Pets'], ['luggage', 'Luggage pieces']];
const S = { from: 'MUM', date: '', time: null, adults: 2, children: 0, pets: 0, luggage: 0, tel: '', email: '' };

function draw() { // departure times for the chosen date
  const now = indiaNow(); date.min = now.date; date.max = addDays(now.date, RULES.horizon); if (!S.date || S.date < now.date) S.date = date.value = times(now.min).every(t => t.gone) ? addDays(now.date, 1) : now.date;
  const all = times(S.date === now.date ? now.min : null); if (!all.some(t => t.time === S.time && !t.gone)) S.time = null;
  $('#slots').replaceChildren(...all.filter(t => !t.gone).map(({ time }) => { const l = el('label', 'slot'), i = el('input'); i.type = 'radio'; i.name = 'time'; i.id = 't' + time; i.value = time; i.checked = time === S.time; i.addEventListener('change', () => { S.time = time; $('#timeerr').textContent = ''; sum(); }); l.append(i, el('span', '', fmt(time))); return l; }));
  $('#slotmsg').textContent = all.every(t => t.gone) ? 'No departures left today. Please choose another date.' : ''; sum();
}
function sum() {
  const g = S.adults + S.children, cap = { pets: RULES.maxPets, luggage: RULES.maxLuggage };
  $('#gerr').textContent = guestsError(S.adults, S.children);
  $('#sum').textContent = `${PORTS[S.from]} to ${PORTS[other(S.from)]}, ${S.time === null ? 'choose a time' : fmt(S.time)}, ${many(g, 'guest', 'guests')}. ${rupees(RULES.fare)} one way for the whole boat`;
  for (const [k] of KINDS) { $('#o-' + k).textContent = S[k]; $('#m-' + k).disabled = S[k] <= (k === 'adults' ? 1 : 0); $('#p-' + k).disabled = k in cap ? S[k] >= cap[k] : g >= RULES.maxGuests; }
}
for (const [k, name] of KINDS) {
  const r = el('div', 'cnt'), d = el('div'), m = el('button', '', '−'), o = el('output', '', '0'), p = el('button', '', '+'); m.type = p.type = 'button'; m.id = 'm-' + k; p.id = 'p-' + k; o.id = 'o-' + k; o.setAttribute('aria-live', 'polite');
  m.ariaLabel = `Fewer ${name.toLowerCase()}`; p.ariaLabel = `More ${name.toLowerCase()}`; m.onclick = () => { S[k]--; sum(); }; p.onclick = () => { S[k]++; sum(); }; d.append(m, o, p); r.append(el('span', '', name), d); $('#counts').append(r);
}
document.querySelectorAll('[name=from]').forEach(i => i.addEventListener('change', () => { S.from = i.value; sum(); }));
date.addEventListener('change', () => { const { date: today } = indiaNow(), last = addDays(today, RULES.horizon); S.date = date.value = !date.value || date.value < today ? today : date.value > last ? last : date.value; draw(); });
for (const k of ['tel', 'email']) { S[k] = $('#' + k).value.trim(); $('#' + k).addEventListener('input', e => { S[k] = e.target.value.trim(); $(k === 'tel' ? '#telerr' : '#mailerr').textContent = ''; }); }

// ---------- send ----------
let busy = false;
form.addEventListener('submit', async e => {
  e.preventDefault(); if (busy) return; draw();
  const tel = phoneOk(S.tel), mail = emailOk(S.email); $('#telerr').textContent = tel ? '' : 'Enter a mobile number with at least 10 digits.'; $('#mailerr').textContent = mail ? '' : 'Enter an email address like name@example.com.'; $('#timeerr').textContent = S.time === null ? 'Choose a departure time.' : '';
  if (S.time === null) return ($('#slots input') || date).focus(); if (!tel) return $('#tel').focus(); if (!mail) return $('#email').focus(); if (guestsError(S.adults, S.children)) return;
  const route = `${PORTS[S.from]} to ${PORTS[other(S.from)]}`, rows = { Route: route, Date: nice(S.date), Departure: fmt(S.time), Adults: S.adults, Children: S.children, Pets: S.pets, Luggage: many(S.luggage, 'piece', 'pieces'), Mobile: S.tel, email: S.email, Fare: `${rupees(RULES.fare)} one way, whole boat` };
  const send = $('#send'), say = $('#sendmsg'); busy = send.disabled = true; say.textContent = 'Sending your request';
  try {
    const r = await fetch('/maybella/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'maybella-booking', subject: `Maybella booking request: ${route}, ${rows.Date}, ${rows.Departure}`, company: $('#company').value, ...rows }), signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error('status ' + r.status);
    say.textContent = ''; $('#rv').replaceChildren(...Object.entries(rows).flatMap(([a, b]) => [el('dt', '', a === 'email' ? 'Email' : a), el('dd', '', b)])); show(true);
  } catch (x) { console.warn(x); const a = el('a', '', 'support@innovinetechnologies.com'); a.href = 'mailto:' + a.textContent; say.replaceChildren('Your request could not be sent. Please try again, or write to ', a, '.'); }
  finally { busy = send.disabled = false; }
});
function show(done) { form.hidden = done; $('.panel > .lede').hidden = $('#bh').hidden = done; $('#done').hidden = !done; if (done) $('#done').focus({ preventScroll: true }); book.scrollIntoView(); }
$('#again').onclick = () => { S.time = null; draw(); show(false); };

draw();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !form.hidden) draw(); });
