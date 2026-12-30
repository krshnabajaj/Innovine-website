import { PORTS, other, fmt, nice, many, rupees } from './booking.js';
const $ = s => document.querySelector(s), t = new URLSearchParams(location.search).get('t') || ''; let b;
const call = async (path, data) => { const r = await fetch('/api/maybella/' + path, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'The pass could not be loaded. Check your connection and refresh.'); return d; };
const clock = x => new Date(x).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
function draw() {
  const live = b.status === 'confirmed'; $('#h').textContent = `${PORTS[b.from]} to ${PORTS[other(b.from)]}`;
  $('#state').textContent = b.boarded ? `Boarded at ${clock(b.boarded)}` : live ? (b.passed ? 'This departure time has passed.' : `${nice(b.date)}, ${fmt(b.time)}`) : { cancelled: 'This booking is cancelled.', late: 'This crossing could not be confirmed. Your payment is being refunded.', held: 'Waiting for payment. This time is not booked yet.', expired: 'This booking was not paid for, so the time was released.' }[b.status];
  $('#state').className = 'state' + (live ? '' : ' err'); $('#qr').hidden = !live; if (live && !$('#qr').src) $('#qr').src = '/api/maybella/qr.png?t=' + t;
  const rows = [['Booking', b.ref], ['Date', nice(b.date)], ['Departure', fmt(b.time)], ...(b.meet ? [['Boarding point', b.meet]] : []), ['Guests', `${many(b.adults, 'adult', 'adults')}, ${many(b.children, 'child', 'children')}`], ['Pets', b.pets], ['Luggage', many(b.luggage, 'piece', 'pieces')], ...(b.source === 'web' && ['confirmed', 'cancelled', 'late'].includes(b.status) ? [['Paid', rupees(b.amount)]] : []), ...(b.refund ? [['Refund', rupees(b.refund)]] : [])];
  $('#rows').replaceChildren(...rows.flatMap(([k, v]) => { const a = document.createElement('dt'), c = document.createElement('dd'); a.textContent = k; c.textContent = v; return [a, c]; }));
  $('#terms').hidden = !(live && b.cancelText); $('#terms').textContent = 'Cancellation: ' + b.cancelText; const c = [b.phone, b.email].filter(Boolean).join(' or '); $('#help').hidden = !c; $('#help').textContent = `Questions? Contact ${c}.`;
  $('#crew').hidden = !(b.crew && live); if (b.crew) { $('#who').textContent = [`Crew: ${b.crew.mobile}`, b.crew.note].filter(Boolean).join('. '); $('#board').hidden = !!b.boarded; $('#undo').hidden = !b.boarded; }
}
async function board(on) { for (const x of ['#board', '#undo']) $(x).disabled = true; try { b.boarded = (await call('crew/board', { id: b.crew.id, boarded: on })).boarded; $('#cmsg').textContent = ''; draw(); } catch (e) { $('#cmsg').textContent = e.message; } for (const x of ['#board', '#undo']) $(x).disabled = false; }
$('#board').onclick = () => board(true); $('#undo').onclick = () => board(false);
call('pass?t=' + encodeURIComponent(t)).then(d => { b = d; draw(); }).catch(e => { $('#state').textContent = e.message; $('#state').className = 'state err'; });
