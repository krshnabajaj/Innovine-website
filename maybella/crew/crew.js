import { PORTS, other, fmt, nice, many, rupees, indiaNow, addDays } from '../app/booking.js';
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const mins = v => +v.slice(0, 2) * 60 + +v.slice(3, 5), hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, paise = v => Math.round(+v * 100);
let day = indiaNow().date, conf = null, picked = null;

async function api(path, data) {
  const r = await fetch('/api/maybella/' + path, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }), d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { signedOut(); throw new Error('Please sign in again.'); } if (!r.ok) throw new Error(d.error || (r.status === 429 ? 'Too many tries. Please wait a minute.' : 'Something went wrong. Please try again.')); return d;
}
const signedOut = () => { $('#login').hidden = false; $('#nav').hidden = $('#trips').hidden = $('#settings').hidden = true; };
function tab(t) { for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === t); $('#trips').hidden = t !== 'trips'; $('#settings').hidden = t !== 'settings'; }
const submit = (form, fn) => form.addEventListener('submit', async e => { e.preventDefault(); const b = form.querySelector('[type=submit]'), m = form.querySelector('[role=status],[role=alert]'); b.disabled = true; m.textContent = ''; try { m.textContent = await fn(form) || ''; m.classList.remove('err'); } catch (x) { m.textContent = x.message; m.classList.add('err'); } b.disabled = false; });

async function start() { try { conf = await api('crew/settings'); $('#login').hidden = true; $('#nav').hidden = false; fill(); tab(conf.live ? 'trips' : 'settings'); await refresh(); } catch (e) { if (!$('#login').hidden) return; signedOut(); $('#lmsg').textContent = e.message; } }
submit($('#login'), async () => { await api('login', { password: $('#pw').value }); $('#pw').value = ''; await start(); });
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => tab(b.dataset.tab);
$('#out').onclick = async () => { await api('crew/logout', {}).catch(() => {}); signedOut(); };

// ---------- trips ----------
const go = d => { day = d; refresh().catch(e => { $('#list').replaceChildren(el('p', 'err', e.message)); }); };
$('#prev').onclick = () => go(addDays(day, -1)); $('#next').onclick = () => go(addDays(day, 1)); $('#day').onchange = e => e.target.value && go(e.target.value);
async function refresh() {
  const at = day, [d, u] = await Promise.all([api('crew/day?date=' + day), api('crew/upcoming')]); if (at !== day) return; $('#day').value = day; $('#dtitle').textContent = day === indiaNow().date ? 'Today, ' + nice(day) : nice(day);
  $('#up').replaceChildren(...u.days.map(x => { const b = el('button', '', `${nice(x.date).replace(/ \d{4}$/, '')}: ${many(x.trips, 'trip', 'trips')}, ${many(x.guests, 'guest', 'guests')}`); b.type = 'button'; b.setAttribute('aria-pressed', x.date === day); b.onclick = () => go(x.date); return b; }));
  $('#warn').hidden = !u.attention.length; $('#warn').replaceChildren(...u.attention.map(x => el('p', '', `${x.ref}: ${x.refundState === 'due' ? `the ${rupees(x.refund)} refund has not gone through yet. It is retried every 15 minutes. If this stays, check the balance in Razorpay.` : 'the email has not been sent yet. It is retried every 15 minutes.'}`)));
  $('#list').replaceChildren(...(d.bookings.length ? d.bookings.map(trip) : [el('p', 'hint', 'No bookings on this day.')]));
  $('#blocks').replaceChildren(...d.blocks.map(b => { const li = el('li', '', ''), x = el('button', 'btn small', 'Open again'); li.append(el('span', '', `${fmt(b.start)} to ${b.end === 1440 ? 'midnight' : fmt(b.end)}${b.note ? `, ${b.note}` : ''}`), x); x.type = 'button'; x.onclick = async () => { x.disabled = true; try { await api('crew/unblock', { id: b.id }); await refresh(); } catch (e) { x.disabled = false; alertRow(li, e); } }; return li; }));
}
const alertRow = (at, e) => at.append(el('span', 'err', e.message));
function trip(b) {
  const live = b.status === 'confirmed', r = el('article', 'trip' + (live ? '' : ' off')), mid = el('div'), act = el('div', 'row'); r.append(el('time', '', fmt(b.time)), mid, act);
  const h = el('p'); h.append(el('b', '', `${PORTS[b.from]} to ${PORTS[other(b.from)]}`), live ? (b.boarded ? ', boarded' : '') : b.status === 'cancelled' ? ', cancelled' : ', paid too late'); mid.append(h);
  mid.append(el('p', '', [many(b.adults, 'adult', 'adults'), many(b.children, 'child', 'children'), many(b.pets, 'pet', 'pets'), many(b.luggage, 'bag', 'bags')].join(', ')));
  const c = el('p', 'sub'), tel = el('a', '', b.mobile); tel.href = 'tel:' + b.mobile.replace(/[\s-]/g, ''); c.append(`${b.ref}, `, tel, `, ${b.email}`); mid.append(c);
  mid.append(el('p', 'sub', [b.source === 'crew' ? 'Added by crew' : `Paid ${rupees(b.amount)}, ${b.payment}`, b.refund ? `refund ${rupees(b.refund)} ${b.refundState === 'done' ? 'sent' : 'waiting'}` : '', b.note].filter(Boolean).join(', ')));
  const btn = (t, fn) => { const x = el('button', 'btn small', t); x.type = 'button'; x.onclick = async () => { x.disabled = true; try { await fn(); } catch (e) { alertRow(mid, e); } x.disabled = false; }; act.append(x); };
  if (live) { btn(b.boarded ? 'Undo boarding' : 'Mark as boarded', async () => { await api('crew/board', { id: b.id, boarded: !b.boarded }); await refresh(); }); const p = el('a', 'btn small', 'Pass'); p.href = '/maybella/pass?t=' + b.token; p.target = '_blank'; p.rel = 'noopener'; act.append(p); if (!b.boarded) btn('Cancel', async () => { picked = b; $('#cxt').textContent = `${b.ref}, ${PORTS[b.from]} to ${PORTS[other(b.from)]}, ${nice(b.date)} at ${fmt(b.time)}.`; $('#cxl').hidden = !b.payment; $('#cxa').max = b.amount / 100; $('#cxa').value = b.payment ? b.amount / 100 : 0; $('#cxe').textContent = ''; $('#cx').showModal(); }); }
  return r;
}
$('#cxn').onclick = () => $('#cx').close();
$('#cxf').addEventListener('submit', async e => { e.preventDefault(); $('#cxy').disabled = true; try { await api('crew/cancel', { id: picked.id, refund: paise($('#cxa').value || 0) }); $('#cx').close(); await refresh(); } catch (x) { $('#cxe').textContent = x.message; } $('#cxy').disabled = false; });
submit($('#add'), async f => { const v = Object.fromEntries(new FormData(f)); const b = await api('crew/add', { from: v.from, date: day, time: mins(v.time), adults: +v.adults, children: +v.children, pets: +v.pets, luggage: +v.luggage, tel: v.tel, email: v.email, note: v.note }); f.reset(); await refresh(); return `Added ${b.ref}. The pass is being emailed.`; });
const block = async (start, end, note) => { await api('crew/block', { date: day, start, end, note }); $('#block').reset(); await refresh(); };
submit($('#block'), async f => { const v = Object.fromEntries(new FormData(f)); await block(mins(v.start), mins(v.end), v.note); return 'Those hours are closed.'; });
$('#allday').onclick = async () => { const m = $('#block [role=status]'); try { await block(0, 1440, $('#block [name=note]').value); m.textContent = 'The whole day is closed.'; } catch (e) { m.textContent = e.message; } };

// ---------- settings ----------
function fill() {
  const s = conf.settings, f = $('#settings').elements, r = conf.ready; f.accepting.checked = s.accepting; for (const p of ['MUM', 'MAN']) { f['f' + p].value = s.fare[p] / 100; f['w' + p].value = s.weekendFare[p] / 100; f['m' + p].value = s.meet[p]; }
  for (const k of ['open', 'close']) f[k].value = hhmm(s[k]); for (const k of ['step', 'turnaround', 'notice', 'horizon', 'maxPets', 'maxLuggage', 'phone', 'email', 'cancelText']) f[k].value = s[k];
  $('#ready').replaceChildren(...[[conf.live, 'Online booking is open.', 'Online booking is closed.'], [r.razorpay, r.test ? 'Razorpay is connected in test mode. No real money moves.' : 'Razorpay is connected with live payments.', 'Razorpay keys are missing.'], [r.webhook, 'Razorpay payment notices are set up.', 'The Razorpay webhook secret is missing.'], [r.mail, 'Email is set up.', 'Email is not set up, so passes are not being sent.']].map(([ok, a, b]) => el('li', ok ? '' : 'err', ok ? a : b)));
}
submit($('#settings'), async f => {
  const v = Object.fromEntries(new FormData(f)), n = k => Math.round(+v[k]);
  const d = await api('crew/settings', { accepting: f.elements.accepting.checked, fare: { MUM: paise(v.fMUM), MAN: paise(v.fMAN) }, weekendFare: { MUM: paise(v.wMUM), MAN: paise(v.wMAN) }, open: mins(v.open), close: mins(v.close), step: n('step'), turnaround: n('turnaround'), notice: n('notice'), horizon: n('horizon'), maxPets: n('maxPets'), maxLuggage: n('maxLuggage'), phone: v.phone, email: v.email, meet: { MUM: v.mMUM, MAN: v.mMAN }, cancelText: v.cancelText });
  conf = { ...conf, ...d }; fill(); return conf.live ? 'Saved. Online booking is open.' : 'Saved. Online booking is closed.';
});
start();
