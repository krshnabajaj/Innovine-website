// The booking request form. Netlify Forms receives it as "maybella-booking" and emails it to the office.
import { RULES, PORTS, other, times, guestsError, addDays, indiaNow, fmt, nice, rupees, many, phoneOk, emailOk } from './booking.js';
import { makeCard } from './card.js';
const $ = s => document.querySelector(s), book = $('#book'), form = $('#f'), date = $('#date');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const KINDS = [['adults', 'Adults'], ['children', 'Children'], ['pets', 'Pets'], ['luggage', 'Luggage pieces']];
const S = { from: 'MUM', trip: 'one', date: '', time: null, backDate: '', back: null, adults: 2, children: 0, pets: 0, luggage: 0, tel: '', email: '' };
const isReturn = () => S.trip === 'return';

function draw() { // dates and departure times still open to choose
  const now = indiaNow(), last = addDays(now.date, RULES.horizon), first = times(now.min + RULES.notice).length ? now.date : addDays(now.date, 1), hold = (v, a) => !v || v < a ? a : v > last ? last : v;
  date.min = first; date.max = $('#backdate').max = last; S.date = date.value = hold(S.date, first); $('#backdate').min = S.date; S.backDate = $('#backdate').value = hold(S.backDate, S.date);
  slots('#slots', 'time', times(S.date === now.date ? now.min + RULES.notice : 0));
  $('#backbox').hidden = !isReturn(); const open = times(S.backDate === S.date ? (S.time ?? RULES.open) + RULES.crossing : 0); slots('#backslots', 'back', open); $('#backmsg').textContent = open.length ? '' : 'No return times left that day. Please choose a later return date.'; sum();
}
function slots(box, key, all) {
  if (!all.includes(S[key])) S[key] = null;
  $(box).replaceChildren(...all.map(t => { const l = el('label', 'slot'), i = el('input'); i.type = 'radio'; i.name = key; i.id = (key === 'back' ? 'b' : 't') + t; i.value = t; i.checked = t === S[key]; i.addEventListener('change', () => { S[key] = t; $(`#${key}err`).textContent = ''; if (key === 'time') { const top = $(box).scrollTop; draw(); $(box).scrollTop = top; $('#t' + t).focus({ preventScroll: true }); } else sum(); }); l.append(i, el('span', '', fmt(t))); return l; }));
}
const fare = () => RULES.fare[S.trip];
function sum() {
  const g = S.adults + S.children, cap = { pets: RULES.maxPets, luggage: RULES.maxLuggage };
  $('#gerr').textContent = guestsError(S.adults, S.children);
  $('#sum').textContent = `${PORTS[S.from]} to ${PORTS[other(S.from)]}, ${S.time === null ? 'choose a time' : fmt(S.time)}${isReturn() ? `, return ${S.back === null ? 'choose a time' : fmt(S.back)}` : ''}, ${many(g, 'guest', 'guests')}. ${rupees(fare())} ${isReturn() ? 'return' : 'one way'} for the whole boat`;
  for (const [k] of KINDS) { $('#o-' + k).textContent = S[k]; $('#m-' + k).disabled = S[k] <= (k === 'adults' ? 1 : 0); $('#p-' + k).disabled = k in cap ? S[k] >= cap[k] : g >= RULES.maxGuests; }
}
for (const [k, name] of KINDS) {
  const r = el('div', 'cnt'), d = el('div'), m = el('button', '', '−'), o = el('output', '', '0'), p = el('button', '', '+'); m.type = p.type = 'button'; m.id = 'm-' + k; p.id = 'p-' + k; o.id = 'o-' + k; o.setAttribute('aria-live', 'polite');
  m.ariaLabel = `Fewer ${name.toLowerCase()}`; p.ariaLabel = `More ${name.toLowerCase()}`; m.onclick = () => { S[k]--; sum(); }; p.onclick = () => { S[k]++; sum(); }; d.append(m, o, p); r.append(el('span', '', name), d); $('#counts').append(r);
}
document.querySelectorAll('[name=from]').forEach(i => i.addEventListener('change', () => { S.from = i.value; sum(); }));
document.querySelectorAll('[name=trip]').forEach(i => i.addEventListener('change', () => { S.trip = i.value; draw(); }));
date.addEventListener('change', () => { if (S.backDate === S.date) S.backDate = date.value; S.date = date.value; draw(); }); $('#backdate').addEventListener('change', e => { S.backDate = e.target.value; draw(); });
for (const k of ['tel', 'email']) { S[k] = $('#' + k).value.trim(); $('#' + k).addEventListener('input', e => { S[k] = e.target.value.trim(); $(k === 'tel' ? '#telerr' : '#mailerr').textContent = ''; }); }

// ---------- send ----------
let busy = false, cardUrl = '';
form.addEventListener('submit', async e => {
  e.preventDefault(); if (busy) return; draw();
  const tel = phoneOk(S.tel), mail = emailOk(S.email); $('#telerr').textContent = tel ? '' : 'Enter a mobile number with at least 10 digits.'; $('#mailerr').textContent = mail ? '' : 'Enter an email address like name@example.com.'; $('#timeerr').textContent = S.time === null ? 'Choose a departure time.' : ''; const noBack = isReturn() && S.back === null; $('#backerr').textContent = noBack ? 'Choose a return time.' : '';
  if (S.time === null) return ($('#slots input') || date).focus(); if (noBack) return ($('#backslots input') || $('#backdate')).focus(); if (!tel) return $('#tel').focus(); if (!mail) return $('#email').focus(); if (guestsError(S.adults, S.children)) return;
  const route = `${PORTS[S.from]} to ${PORTS[other(S.from)]}`, rows = { Route: route, Trip: isReturn() ? 'Return' : 'One way', Date: nice(S.date), Departure: fmt(S.time), ...(isReturn() ? { 'Return date': nice(S.backDate), 'Return time': fmt(S.back) } : {}), Adults: S.adults, Children: S.children, Pets: S.pets, Luggage: many(S.luggage, 'piece', 'pieces'), Mobile: S.tel, email: S.email, Fare: `${rupees(fare())} for the whole boat` };
  const send = $('#send'), say = $('#sendmsg'); busy = send.disabled = true; say.textContent = 'Sending your request';
  const card = await makeCard(rows, new Date().toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })).catch(x => { console.warn(x); return null; });
  try {
    const body = new FormData(); for (const [k, v] of Object.entries({ 'form-name': 'maybella-booking', subject: `Maybella booking request: ${route}, ${rows.Trip.toLowerCase()}, ${rows.Date}, ${rows.Departure}`, company: $('#company').value, ...rows })) body.append(k, v);
    const file = `Maybella booking query ${S.date} ${fmt(S.time).replace(':', '.')}.png`; if (card) body.append('Booking Query Card', card, file);
    const r = await fetch('/maybella/', { method: 'POST', body, signal: AbortSignal.timeout(45000) });
    if (!r.ok) throw new Error('status ' + r.status);
    say.textContent = ''; $('#rv').replaceChildren(...Object.entries(rows).flatMap(([a, b]) => [el('dt', '', a === 'email' ? 'Email' : a), el('dd', '', b)])); URL.revokeObjectURL(cardUrl); cardUrl = card ? URL.createObjectURL(card) : ''; $('#card').hidden = $('#cardrow').hidden = !card; $('#rv').hidden = !!card; $('#card').alt = 'Booking Query Card. ' + Object.entries(rows).map(([a, b]) => `${a}: ${b}`).join(', '); if (card) { $('#card').src = $('#getcard').href = cardUrl; $('#getcard').download = file; }
    show(true);
  } catch (x) { console.warn(x); const a = el('a', '', 'support@innovinetechnologies.com'); a.href = 'mailto:' + a.textContent; say.replaceChildren('Your request could not be sent. Please try again, or write to ', a, '.'); }
  finally { busy = send.disabled = false; }
});
function show(done) { form.hidden = done; $('.panel > .lede').hidden = $('#bh').hidden = done; $('#done').hidden = !done; if (done) $('#done').focus({ preventScroll: true }); book.scrollIntoView(); }
$('#again').onclick = () => { S.time = S.back = null; draw(); show(false); };

draw();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !form.hidden) draw(); });
