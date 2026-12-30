// Razorpay tells us about payments here, even if the guest closed the page.
import { handle, json, hmac, same, siteUrl, later } from '../lib/core.mjs';
import { settle } from '../lib/bookings.mjs';
import { sendDue } from '../lib/mail.mjs';

export default handle(async (req, ctx) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET, raw = await req.text();
  if (!secret || !same(hmac(secret, raw), req.headers.get('x-razorpay-signature') || '')) return json({ error: 'Bad signature' }, 400);
  const e = JSON.parse(raw), p = e.payload?.payment?.entity;
  if (['payment.authorized', 'payment.captured', 'order.paid'].includes(e.event) && p?.order_id && p?.id) { const b = await settle(p.order_id, p.id); if (b) await later(ctx, sendDue(siteUrl(req), b.id)); } // an error answers 500, and Razorpay tries again
  return json({ ok: true });
});
export const config = { path: '/api/maybella/webhook', method: 'POST' };
