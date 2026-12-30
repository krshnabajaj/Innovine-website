import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { PORTS, other, fmt, nice, rupees, many } from '../../maybella/app/booking.js';
import { q, settings, COLS } from './core.mjs';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const passUrl = (b, site) => `${site}/maybella/pass?t=${b.token}`;
export const qrPng = (b, site) => QRCode.toBuffer(passUrl(b, site), { width: 600, margin: 2, errorCorrectionLevel: 'M' });
export const mailConfigured = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);
let transport;
const smtp = () => (transport ??= nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port: +(process.env.SMTP_PORT || 465), secure: (process.env.SMTP_PORT || '465') === '465', auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 10000, socketTimeout: 15000, ...(process.env.SMTP_INSECURE_TEST === '1' && { ignoreTLS: true, auth: undefined }) }));

export function compose(b, s, site) {
  const route = `${PORTS[b.origin]} to ${PORTS[other(b.origin)]}`, when = `${nice(b.date)}, ${fmt(b.depart)}`;
  const rows = [['Booking', b.ref], ['Route', route], ['Departure', when], ['Guests', `${many(b.adults, 'adult', 'adults')}, ${many(b.children, 'child', 'children')}`], ['Pets', b.pets], ['Luggage', many(b.luggage, 'piece', 'pieces')], ...(b.source === 'web' ? [['Paid', rupees(b.amount)]] : [])];
  if (s.meet[b.origin]) rows.splice(3, 0, ['Boarding point', s.meet[b.origin]]);
  const refund = b.refund_amount ? `${rupees(b.refund_amount)} is being refunded to the way you paid. Banks usually take 5 to 7 working days.` : '';
  const T = {
    confirmed: [`Your Maybella crossing is booked, ${b.ref}`, 'Your crossing is booked.', 'Show this QR code when you board. One code covers your whole group.'],
    cancelled: [`Your Maybella booking ${b.ref} is cancelled`, 'Your booking is cancelled.', refund || 'No refund is due on this booking.'],
    late: [`Maybella could not confirm booking ${b.ref}`, 'We could not confirm your crossing.', `Your payment reached us after the time had been released to someone else. ${refund}`],
  }[b.mail];
  const contact = [s.phone, s.email].filter(Boolean).join(' or '), qr = b.mail === 'confirmed';
  const html = `<!doctype html><html><body style="margin:0;background:#eef2f7;font-family:Arial,sans-serif;color:#0a1c3a"><div style="max-width:560px;margin:0 auto;background:#fff"><div style="background:#0a1c3a;color:#fff;padding:22px 28px;font-size:24px;font-family:Georgia,serif">Maybella</div><div style="padding:28px"><h1 style="font-family:Georgia,serif;font-weight:500;font-size:28px;margin:0 0 12px">${esc(T[1])}</h1><p style="font-size:16px;line-height:1.5;margin:0 0 20px">${esc(T[2])}</p>${qr ? `<p style="margin:0 0 20px"><img src="cid:pass" width="240" height="240" alt="QR boarding pass for ${esc(b.ref)}"></p><p style="margin:0 0 24px"><a href="${esc(passUrl(b, site))}" style="color:#0a1c3a;font-weight:bold">Open your boarding pass</a></p>` : ''}<table style="border-collapse:collapse;width:100%;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:9px 12px 9px 0;border-top:1px solid #dbe2ec;color:#4a5a75;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;border-top:1px solid #dbe2ec">${esc(v)}</td></tr>`).join('')}</table>${qr && s.cancelText ? `<h2 style="font-size:16px;margin:24px 0 6px">Cancellation</h2><p style="font-size:14px;line-height:1.5;margin:0;white-space:pre-line">${esc(s.cancelText)}</p>` : ''}${contact ? `<p style="font-size:14px;margin:24px 0 0">Questions? Contact ${esc(contact)}.</p>` : ''}</div></div></body></html>`;
  const text = [T[1], T[2], '', ...rows.map(([k, v]) => `${k}: ${v}`), ...(qr ? ['', `Boarding pass: ${passUrl(b, site)}`, ...(s.cancelText ? ['', 'Cancellation', s.cancelText] : [])] : []), ...(contact ? ['', `Questions? Contact ${contact}.`] : [])].join('\n');
  return { subject: T[0], html, text };
}

// Sends whatever is due. Each message is claimed first, so two runs cannot send it twice.
export async function sendDue(site, id = null) {
  if (!mailConfigured()) return 0;
  const due = await q(`UPDATE maybella_bookings SET mail_state = 'sending', mail_at = now() WHERE id IN (SELECT id FROM maybella_bookings WHERE ($1::bigint IS NULL OR id = $1) AND (mail_state = 'due' OR (mail_state = 'sending' AND mail_at < now() - interval '10 minutes')) ORDER BY id LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING ${COLS}`, [id]);
  if (!due.length) return 0; const s = await settings(); let n = 0;
  for (const b of due) try {
    const m = compose(b, s, site), from = process.env.MAIL_FROM || `Maybella <${process.env.SMTP_USER}>`;
    await smtp().sendMail({ from, to: b.email, replyTo: s.email || undefined, ...m, attachments: b.mail === 'confirmed' ? [{ filename: `maybella-${b.ref}.png`, content: await qrPng(b, site), cid: 'pass' }] : [] });
    await q(`UPDATE maybella_bookings SET mail_state = 'sent' WHERE id = $1 AND mail = $2`, [b.id, b.mail]); n++;
    if (s.email && b.source === 'web') await smtp().sendMail({ from, to: s.email, subject: `[Crew] ${m.subject}`, text: `${m.text.split('\nBoarding pass')[0]}\n\nGuest mobile: ${b.mobile}\nGuest email: ${b.email}` }).catch(e => console.error('maybella crew mail', e.message));
  } catch (e) { console.error('maybella mail, will retry', b.ref, e.message); await q(`UPDATE maybella_bookings SET mail_state = 'due' WHERE id = $1 AND mail = $2`, [b.id, b.mail]); }
  return n;
}
