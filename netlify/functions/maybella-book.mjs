// Holds a slot, checks the payment, and emails a guest their passes again.
import { handle, json, body, q, hmac, same, Refusal, siteUrl, later } from '../lib/core.mjs';
import { hold, settle } from '../lib/bookings.mjs';
import { sendDue } from '../lib/mail.mjs';
import { emailOk } from '../../maybella/app/booking.js';

export default handle(async (req, ctx) => {
  const what = new URL(req.url).pathname.split('/').pop(), d = await body(req);
  if (what === 'book') { const b = await hold(d); return json({ ref: b.ref, token: b.token, order: b.order_id, amount: b.amount, key: process.env.RAZORPAY_KEY_ID, until: b.hold_until }, 201); }
  if (what === 'confirm') {
    const { order, payment, signature } = d;
    if (![order, payment, signature].every(x => typeof x === 'string' && x.length < 200) || !process.env.RAZORPAY_KEY_SECRET || !same(hmac(process.env.RAZORPAY_KEY_SECRET, `${order}|${payment}`), signature)) throw new Refusal('This payment could not be verified.', 400, 'signature');
    let b; try { b = await settle(order, payment); } catch (e) { console.error('maybella confirm', e); return json({ status: 'checking' }, 202); } // the webhook or the timer finishes it
    if (!b) throw new Refusal('Booking not found.', 404); await later(ctx, sendDue(siteUrl(req), b.id));
    return json({ status: b.payment_id ? b.status : 'checking', ref: b.ref });
  }
  // "resend": the answer is the same whether or not the address has bookings.
  if (!emailOk(d.email)) throw new Refusal('Enter an email address like name@example.com.');
  await q(`UPDATE maybella_bookings SET mail_state = 'due' WHERE id IN (SELECT id FROM maybella_bookings WHERE lower(email) = lower($1) AND status = 'confirmed' AND trip_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date AND mail_state = 'sent' AND mail_at < now() - interval '5 minutes' ORDER BY id DESC LIMIT 10)`, [d.email.trim()]);
  await later(ctx, sendDue(siteUrl(req))); return json({ ok: true });
});
export const config = { path: ['/api/maybella/book', '/api/maybella/confirm', '/api/maybella/resend'], method: 'POST', rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
