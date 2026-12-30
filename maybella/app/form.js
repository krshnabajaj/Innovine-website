import { DEFAULTS, PORTS, other, slots, guestsError, fmt, nice, rupees, many, fareFor, indiaNow, addDays, phoneOk, emailOk } from './booking.js';
const $ = s => document.querySelector(s), book = $('#book');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const KINDS = [['adults', 'Adults'], ['children', 'Children'], ['pets', 'Pets'], ['luggage', 'Luggage pieces']];
let now = indiaNow(), rules = DEFAULTS, day = null, asked = 0, held = null, moved = false;
const S = { from: 'MUM', date: now.date, time: null, adults: 2, children: 0, pets: 0, luggage: 0, tel: '', email: '' };

export async function api(path, data) {
  const r = await fetch('/api/maybella/' + path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {});
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || (r.status === 429 ? 'Too many tries. Please wait a minute.' : 'Something went wrong. Please try again.')), { code: d.code, status: r.status }); return d;
}
const store = { get: () => { try { return sessionStorage.getItem('maybella-pending'); } catch { return null; } }, set: v => { try { v ? sessionStorage.setItem('maybella-pending', v) : sessionStorage.removeItem('maybella-pending'); } catch { /* private mode */ } } };

// ---------- times for the chosen date ----------
async function load() {
  const n = ++asked; $('#slotmsg').textContent = day?.date === S.date ? '' : 'Checking times'; if (day?.date !== S.date) { day = null; draw(); }
  try {
    const d = await api('times?date=' + S.date); if (n !== asked) return; day = d; rules = d.rules; now = d.now; $('#date').min = now.date; $('#date').max = addDays(now.date, rules.horizon); $('#slotmsg').textContent = '';
    if (!moved && S.date === now.date && ['MUM', 'MAN'].every(p => list(p).every(s => s.reason))) { moved = true; S.date = $('#date').value = addDays(now.date, 1); return load(); } // too late today, start with tomorrow
    draw();
  } catch (e) { if (n !== asked) return; day = null; draw(); const b = el('button', '', 'Try again'); b.type = 'button'; b.onclick = load; $('#slotmsg').replaceChildren((e.status === 400 ? e.message : 'The times could not be loaded.') + ' ', b); }
}
const list = from => day ? slots(day.trips, from, { now: S.date === now.date ? now.min : null, rules, blocks: day.blocks }) : [];
function draw() {
  const box = $('#slots'), all = list(S.from); if (day && !all.some(s => s.time === S.time && !s.reason)) S.time = null; box.replaceChildren();
  for (const s of all) { const l = el('label', 'slot'), i = el('input'), b = el('span', '', fmt(s.time)); i.type = 'radio'; i.name = 'time'; i.id = 't' + s.time; i.value = s.time; i.disabled = !!s.reason; i.checked = s.time === S.time; if (s.reason) b.append(el('small', '', s.reason)); i.addEventListener('change', () => { S.time = s.time; sum(); }); l.append(i, b); box.append(l); }
  const shut = day && !day.open; $('#closed').hidden = !shut; if (shut) $('#closed').textContent = 'Online booking opens soon.' + (rules.phone ? ` To book now, call ${rules.phone}.` : ''); $('#f .sum button').disabled = !!shut || !day;
  const c = [rules.phone, rules.email].filter(Boolean); $('#contact').hidden = !c.length; if (c.length) { const p = $('#contact p'); p.replaceChildren(); c.forEach((x, i) => { const a = el('a', '', x); a.href = (x.includes('@') ? 'mailto:' : 'tel:') + x.replace(/\s/g, ''); p.append(i ? ', ' : '', a); }); }
  sum();
}
const fare = () => fareFor(rules, S.from, S.date);
function sum() {
  $('#gerr').textContent = guestsError(S.adults, S.children, rules) || ''; const g = S.adults + S.children;
  $('#sum').textContent = `${PORTS[S.from]} to ${PORTS[other(S.from)]}, ${S.time === null ? 'choose a time' : fmt(S.time)}, ${many(g, 'guest', 'guests')}${fare() ? `. ${rupees(fare())} for the whole boat` : ''}`;
  const cap = { pets: rules.maxPets, luggage: rules.maxLuggage };
  for (const [k] of KINDS) { $('#o-' + k).textContent = S[k]; $('#m-' + k).disabled = S[k] <= (k === 'adults' ? 1 : 0); $('#p-' + k).disabled = k in cap ? S[k] >= cap[k] : g >= rules.maxGuests; }
}
for (const [k, name] of KINDS) { const r = el('div', 'cnt'), d = el('div'), m = el('button', '', '−'), o = el('output', '', '0'), p = el('button', '', '+'); m.type = p.type = 'button'; m.id = 'm-' + k; p.id = 'p-' + k; o.id = 'o-' + k; m.ariaLabel = `Fewer ${name.toLowerCase()}`; p.ariaLabel = `More ${name.toLowerCase()}`; o.setAttribute('aria-live', 'polite'); m.onclick = () => { S[k]--; sum(); }; p.onclick = () => { S[k]++; sum(); }; d.append(m, o, p); r.append(el('span', '', name), d); $('#counts').append(r); }
document.querySelectorAll('[name=from]').forEach(i => i.addEventListener('change', () => { S.from = i.value; draw(); }));
const date = $('#date'); date.addEventListener('change', () => { if (!date.value || date.value < now.date) date.value = now.date; S.date = date.value; moved = true; load(); });
for (const k of ['tel', 'email']) $('#' + k).addEventListener('input', e => { S[k] = e.target.value.trim(); $(k === 'tel' ? '#telerr' : '#mailerr').textContent = ''; });

// ---------- review ----------
const panes = ['#f', '#review', '#done'];
function pane(id) { for (const p of panes) $(p).hidden = p !== id; $('.panel > .lede').hidden = $('#bh').hidden = id === '#done'; $('#more').hidden = id === '#review'; if (id !== '#f') $(id).focus({ preventScroll: true }); book.scrollTop = 0; }
$('#f').addEventListener('submit', e => {
  e.preventDefault(); const tel = phoneOk(S.tel), mail = emailOk(S.email); $('#telerr').textContent = tel ? '' : 'Enter a mobile number with at least 10 digits.'; $('#mailerr').textContent = mail ? '' : 'Enter an email address like name@example.com.';
  if (S.time === null) { $('#sum').textContent = 'Choose a departure time to continue.'; $('#slots input:not(:disabled)')?.focus(); return; } if (!tel) return $('#tel').focus(); if (!mail) return $('#email').focus(); if (guestsError(S.adults, S.children, rules) || !day?.open) return;
  const rows = [['Route', `${PORTS[S.from]} to ${PORTS[other(S.from)]}`], ...(rules.meet[S.from] ? [['Boarding point', rules.meet[S.from]]] : []), ['Date', nice(S.date)], ['Departure', fmt(S.time)], ['Arrival', `About ${fmt(S.time + rules.crossing)}`], ['Guests', `${many(S.adults, 'adult', 'adults')}, ${many(S.children, 'child', 'children')}`], ['Pets', S.pets], ['Luggage', many(S.luggage, 'piece', 'pieces')], ['Mobile', S.tel], ['Email', S.email], ['Fare, whole boat', rupees(fare())]];
  $('#rv').replaceChildren(...rows.flatMap(([a, b]) => [el('dt', '', a), el('dd', '', b)])); $('#terms').replaceChildren(el('h4', '', 'Cancellation'), el('p', '', rules.cancelText)); $('#pay').textContent = ''; $('#go').textContent = `Pay ${rupees(fare())}`; pane('#review');
});
$('#back').onclick = () => { pane('#f'); load(); };

// ---------- payment ----------
const checkout = () => window.Razorpay ? Promise.resolve() : new Promise((ok, no) => { const s = el('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('The payment window could not be loaded. Check your connection and try again.')); }; document.head.append(s); });
const key = () => JSON.stringify([S.from, S.date, S.time, S.adults, S.children, S.pets, S.luggage, S.tel, S.email]);
const show = () => { if (!book.open) $('[data-book]').click(); };
let busy = false;
$('#go').onclick = async () => {
  if (busy) return; busy = true; const go = $('#go'), say = t => { $('#pay').textContent = t; }; go.disabled = $('#back').disabled = true; say('Holding your time');
  try {
    await checkout();
    if (!(held && held.key === key() && Date.parse(held.until) - Date.now() > 90000)) { const { tel, ...t } = S, h = await api('book', { ...t, tel, amount: fare(), release: held?.token }); held = { ...h, rzp: h.key, key: key() }; store.set(h.token); }
    const h = held, till = new Date(h.until).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }); say('');
    await new Promise(end => {
      let paid = false; const over = t => { show(); pane('#review'); say(t); end(); };
      const r = new window.Razorpay({
        key: h.rzp, order_id: h.order, amount: h.amount, currency: 'INR', name: 'Maybella', description: `${PORTS[S.from]} to ${PORTS[other(S.from)]}, ${nice(S.date)}, ${fmt(S.time)}`, prefill: { contact: S.tel.replace(/[\s-]/g, ''), email: S.email }, theme: { color: '#071c35' },
        timeout: Math.max(60, Math.floor((Date.parse(h.until) - Date.now()) / 1000) - 45),
        handler: async p => { paid = true; show(); await finish(h, p); end(); },
        modal: { ondismiss: () => { if (!paid) over(Date.now() < Date.parse(h.until) - 90000 ? `Payment was not completed. Your time is held until ${till}.` : 'Payment was not completed and your time has been released.'); } },
      });
      book.close(); r.open(); // the payment window cannot sit above an open dialog
    });
  } catch (e) { say(e.message); if (e.code === 'taken' || e.code === 'fare' || e.code === 'closed') { pane('#f'); await load(); $('#slotmsg').textContent = e.message; } }
  finally { busy = false; go.disabled = $('#back').disabled = false; }
};
async function finish(h, p) {
  result('Checking your payment', 'This takes a few seconds. Please keep this page open.'); let st = 'checking';
  try { st = (await api('confirm', { order: p.razorpay_order_id, payment: p.razorpay_payment_id, signature: p.razorpay_signature })).status; } catch (e) { console.warn(e); }
  await settled(h.token, st);
}
async function settled(token, st) {
  for (let i = 0; !['confirmed', 'late', 'cancelled'].includes(st) && i < 12; i++) { await new Promise(r => setTimeout(r, 3000)); try { st = (await api('pass?t=' + token)).status; } catch { /* keep trying */ } }
  held = null; if (st === 'confirmed') { store.set(null); result('Your crossing is booked.', 'Show this QR code when you board. One code covers your whole group. We are also emailing it to you.', token); }
  else if (st === 'late') { store.set(null); result('We could not confirm your crossing.', 'Your payment reached us after the time had been released to someone else. The full amount is being refunded to the way you paid. Banks usually take 5 to 7 working days.'); }
  else result('Your payment is still being checked.', 'We will email your boarding pass as soon as it clears. If the payment did not go through, you will not be charged. Please do not pay again.');
}
function result(h, p, token) { $('#dh').textContent = h; $('#dp').textContent = p; $('#dq').hidden = $('#dl').hidden = !token; if (token) { $('#qr').src = '/api/maybella/qr.png?t=' + token; $('#dl').href = '/maybella/pass?t=' + token; } $('#again').hidden = h.startsWith('Checking'); pane('#done'); }
$('#again').onclick = () => { store.set(null); S.time = null; pane('#f'); load(); };

// ---------- passes again ----------
$('#again-f').addEventListener('submit', async e => { e.preventDefault(); const v = $('#remail').value.trim(), m = $('#rmsg'); if (!emailOk(v)) { m.textContent = 'Enter an email address like name@example.com.'; return $('#remail').focus(); } m.textContent = 'Sending'; try { await api('resend', { email: v }); m.textContent = 'If that email has upcoming bookings, the passes are on their way.'; } catch (x) { m.textContent = x.message; } });

date.value = S.date; draw(); load();
for (const b of document.querySelectorAll('[data-book]')) b.addEventListener('click', () => { if (!$('#f').hidden) load(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && book.open && !$('#f').hidden) load(); });
// Coming back after a payment app reloaded the page.
const pending = store.get(); if (pending) api('pass?t=' + pending).then(p => { if (p.status === 'confirmed' && p.source === 'web') { show(); settled(pending, 'confirmed'); } else if (p.status !== 'held') store.set(null); }).catch(() => store.set(null));
