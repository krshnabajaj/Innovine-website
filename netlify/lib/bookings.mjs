import { conflict, fareFor, guestsError, phoneOk, emailOk, isDate, addDays, indiaNow, PORTS } from '../../maybella/app/booking.js';
import { q, tx, lockDay, settings, dayState, COLS, Refusal, newRef, newToken } from './core.mjs';
import * as rzp from './razorpay.mjs';

export const HOLD_MINUTES = 12;
export const canBook = s => !!(s.accepting && s.fare.MUM > 0 && s.fare.MAN > 0 && s.phone && s.cancelText && rzp.configured());
const whole = (v, min, max, name) => { if (!Number.isInteger(v) || v < min || v > max) throw new Refusal(`${name} must be between ${min} and ${max}.`); return v; };

export function readTrip(d, s, { crew = false, now = indiaNow() } = {}) {
  if (!PORTS[d.from] || !Object.hasOwn(PORTS, d.from)) throw new Refusal('Choose a route.');
  if (!isDate(d.date)) throw new Refusal('Choose a date.');
  if (d.date < now.date || d.date > addDays(now.date, crew ? 730 : s.horizon)) throw new Refusal('That date is not open for booking.');
  if (!Number.isInteger(d.time) || d.time < 0 || d.time > 1439 || (!crew && (d.time < s.open || d.time > s.close || (d.time - s.open) % s.step))) throw new Refusal('Choose a departure time.');
  if (!crew && d.date === now.date && d.time < now.min + s.notice) throw new Refusal('That departure is too soon to book online.');
  const adults = whole(d.adults, 1, s.maxGuests, 'Adults'), children = whole(d.children ?? 0, 0, s.maxGuests, 'Children');
  const g = guestsError(adults, children, s); if (g) throw new Refusal(g);
  if (!phoneOk(d.tel)) throw new Refusal('Enter a mobile number with at least 10 digits.');
  if (!emailOk(d.email)) throw new Refusal('Enter an email address like name@example.com.');
  return { from: d.from, date: d.date, time: d.time, adults, children, pets: whole(d.pets ?? 0, 0, s.maxPets, 'Pets'), luggage: whole(d.luggage ?? 0, 0, s.maxLuggage, 'Luggage'), tel: d.tel.trim(), email: d.email.trim() };
}

export async function insert(c, t, extra) {
  const row = { ref: newRef(), token: newToken(), origin: t.from, trip_date: t.date, depart: t.time, adults: t.adults, children: t.children, pets: t.pets, luggage: t.luggage, mobile: t.tel, email: t.email, ...extra }, k = Object.keys(row);
  return (await q(`INSERT INTO maybella_bookings (${k.join(', ')}) VALUES (${k.map((_, i) => '$' + (i + 1)).join(', ')}) RETURNING ${COLS}`, Object.values(row), c))[0];
}

// Holds the slot, then opens a Razorpay order for it.
export async function hold(d) {
  const s = await settings(); if (!canBook(s)) throw new Refusal('Online booking is not open yet.', 503, 'closed');
  const t = readTrip(d, s), amount = fareFor(s, t.from, t.date);
  if (d.amount !== amount) throw new Refusal('The fare has changed. Please check it and try again.', 409, 'fare');
  const b = await tx(async c => {
    await lockDay(c, t.date);
    if (typeof d.release === 'string') await q(`UPDATE maybella_bookings SET status = 'expired' WHERE token = $1 AND status = 'held'`, [d.release], c); // their own earlier attempt
    const [{ n }] = await q(`SELECT count(*)::int AS n FROM maybella_bookings WHERE status = 'held' AND hold_until > now() AND (lower(email) = lower($1) OR mobile = $2)`, [t.email, t.tel], c);
    if (n >= 2) throw new Refusal(`You already have unpaid bookings waiting. They clear in ${HOLD_MINUTES} minutes.`, 429, 'holds');
    const { trips, blocks } = await dayState(t.date, c), why = conflict(trips, t.from, t.time, s, blocks);
    if (why) throw new Refusal('Someone has just taken that time. Please choose another.', 409, 'taken');
    return insert(c, t, { status: 'held', amount, hold_until: new Date(Date.now() + HOLD_MINUTES * 60000) });
  });
  try {
    const o = await rzp.createOrder(amount, b.ref, { booking: b.ref, trip: `${PORTS[t.from]} ${t.date} ${t.time}` });
    await q('UPDATE maybella_bookings SET order_id = $1 WHERE id = $2', [o.id, b.id]); return { ...b, order_id: o.id };
  } catch (e) {
    await q(`UPDATE maybella_bookings SET status = 'expired' WHERE id = $1 AND status = 'held'`, [b.id]);
    console.error('maybella order', e); throw new Refusal('Payment could not be started. Nothing has been charged. Please try again.', 502);
  }
}

// Turns a Razorpay payment into a confirmed booking. Safe to call any number of times, from the
// page, the webhook and the timer. A payment that arrives after its slot was resold is sent back.
export async function settle(orderId, paymentId) {
  const [b] = await q(`SELECT ${COLS} FROM maybella_bookings WHERE order_id = $1`, [orderId]); if (!b) return null;
  if (b.payment_id) return b; // already dealt with
  let p = await rzp.getPayment(paymentId);
  if (p.order_id !== orderId || p.amount !== b.amount || p.currency !== 'INR') throw new Error(`Payment ${paymentId} does not match booking ${b.ref}`);
  if (!['authorized', 'captured'].includes(p.status)) return b;
  if (p.status === 'authorized') {
    try { p = await rzp.capture(paymentId, b.amount); } catch (e) { p = await rzp.getPayment(paymentId); if (p.status !== 'captured') throw e; } // may have been captured at the same moment
  }
  const done = await tx(async c => {
    await lockDay(c, b.date);
    const [now] = await q(`SELECT ${COLS}, hold_until > now() AS live FROM maybella_bookings WHERE id = $1 FOR UPDATE`, [b.id], c); if (now.payment_id) return now;
    let ok = now.status === 'held' && now.live;
    if (!ok && ['held', 'expired'].includes(now.status)) { const s = await settings(c), { trips, blocks } = await dayState(b.date, c, b.id); ok = !conflict(trips, b.origin, b.depart, s, blocks) && !passed(b); }
    return (await q(ok
      ? `UPDATE maybella_bookings SET status = 'confirmed', payment_id = $2, mail = 'confirmed', mail_state = 'due' WHERE id = $1 RETURNING ${COLS}`
      : `UPDATE maybella_bookings SET status = 'late', payment_id = $2, refund_state = 'due', refund_amount = amount, mail = 'late', mail_state = 'due' WHERE id = $1 RETURNING ${COLS}`, [b.id, paymentId], c))[0];
  });
  return done.refund_state === 'due' ? payRefund(done) : done;
}
export const passed = b => { const n = indiaNow(); return b.date < n.date || (b.date === n.date && b.depart <= n.min); };

export async function payRefund(b) {
  try {
    const r = await rzp.refund(b.payment_id, b.refund_amount, `maybella-refund-${b.ref}`);
    return (await q(`UPDATE maybella_bookings SET refund_state = 'done', refund_id = $2 WHERE id = $1 RETURNING ${COLS}`, [b.id, r.id]))[0];
  } catch (e) { console.error('maybella refund, will retry', b.ref, e.message); return b; }
}

export async function cancel(id, refundAmount) {
  const b = await tx(async c => {
    const [x] = await q(`SELECT ${COLS} FROM maybella_bookings WHERE id = $1 FOR UPDATE`, [id], c);
    if (!x) throw new Refusal('Booking not found.', 404); if (x.status !== 'confirmed') throw new Refusal('This booking is already closed.', 409); if (x.boarded_at) throw new Refusal('These guests have already boarded.', 409);
    const max = x.payment_id ? x.amount : 0; if (!Number.isInteger(refundAmount) || refundAmount < 0 || refundAmount > max || (refundAmount > 0 && refundAmount < 100)) throw new Refusal(max ? 'The refund must be zero, or between ₹1 and the amount paid.' : 'Nothing was paid online, so there is nothing to refund here.');
    return (await q(`UPDATE maybella_bookings SET status = 'cancelled', refund_amount = $2, refund_state = $3, mail = 'cancelled', mail_state = 'due' WHERE id = $1 RETURNING ${COLS}`, [id, refundAmount, refundAmount ? 'due' : null], c))[0];
  });
  return b.refund_state === 'due' ? payRefund(b) : b;
}

// Runs on a timer: finds payments whose confirmation never reached us, and retries refunds.
export async function sweep() {
  if (rzp.configured()) {
    const open = await q(`SELECT id, order_id FROM maybella_bookings WHERE payment_id IS NULL AND order_id IS NOT NULL AND status IN ('held', 'expired') AND created_at > now() - interval '2 days' AND created_at < now() - interval '3 minutes' ORDER BY id DESC LIMIT 60`);
    for (const b of open) try { const p = (await rzp.orderPayments(b.order_id)).find(p => ['captured', 'authorized'].includes(p.status)); if (p) await settle(b.order_id, p.id); } catch (e) { console.error('maybella sweep', b.order_id, e.message); }
    for (const b of await q(`SELECT ${COLS} FROM maybella_bookings WHERE refund_state = 'due' LIMIT 20`)) await payRefund(b);
  }
  await q(`UPDATE maybella_bookings SET status = 'expired' WHERE status = 'held' AND hold_until < now()`);
}
