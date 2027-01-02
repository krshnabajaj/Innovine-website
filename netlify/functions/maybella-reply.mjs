// Emails each Maybella booking request to the guest and the office, with the Booking Query Card as an image. Netlify runs this after a form entry passes its spam check.
// Needs SMTP_USER and SMTP_PASS in the site's environment (SMTP_HOST and SMTP_PORT too, unless the mailbox is Google's).
import { readFile } from 'node:fs/promises';
import nodemailer from 'nodemailer';
import { RULES, emailOk, phoneOk, rupees } from '../../maybella/app/booking.js';
import { paint } from '../../maybella/app/card.js';
import logo from '../lib/logo.mjs';

const OFFICE = 'support@innovinetechnologies.com';

const DAY = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{1,2} [A-Z][a-z]{2,8},? \d{4}$/, TIME = /^\d{1,2}:\d{2} [AP]M$/, COUNT = /^\d{1,2}$/;
// Only values the form itself can produce are let through, so nobody can use it to mail their own text to a stranger.
const FIELDS = { Route: /^(Mumbai to Mandwa|Mandwa to Mumbai)$/, Trip: /^(One way|Return, same day|Return, another day)$/, Date: DAY, Departure: TIME, 'Return date': DAY, 'Return time': TIME, Adults: COUNT, Children: COUNT, Pets: COUNT, Luggage: /^\d{1,2} pieces?$/ };
const FARE = { 'One way': RULES.fare.one, 'Return, same day': RULES.fare.sameDay, 'Return, another day': RULES.fare.otherDay };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function compose(d) { // null when the entry is not a genuine booking request
  const to = String(d.email ?? '').trim(), mobile = String(d.Mobile ?? '').trim(), rows = [];
  if (!emailOk(to) || !phoneOk(mobile)) return null;
  for (const [k, ok] of Object.entries(FIELDS)) { const v = String(d[k] ?? '').trim(); if (!v && k.startsWith('Return') && d.Trip === 'One way') continue; if (!ok.test(v)) return null; rows.push([k, v]); }
  rows.push(['Mobile', mobile], ['Email', to]); const [[, route], ...rest] = rows, fare = rupees(FARE[d.Trip]);
  return { to, mobile, rows, fare, subject: `${route}, ${d.Trip.toLowerCase()}, ${d.Date}, ${d.Departure}` };
}

// Two emails per request: one to the guest, one to the office. Both show the Booking Query Card as an image.
export function letters(q, png) {
  const title = 'We have your request.', note = 'Thank you for choosing Maybella. We will contact you on your mobile or by email to confirm the crossing. Your boat is not booked until we do.';
  const file = `Maybella booking query ${q.rows[2][1]}.png`.replace(/,/g, ''), attachments = png ? [{ filename: file, content: png, contentType: 'image/png', cid: 'query-card@maybella' }] : [];
  const mail = (title, note, foot) => ({ html: page(q, title, note, foot, png), text: [title, note, '', ...q.rows.map(([k, v]) => `${k}: ${v}`), `Fare for the whole boat: ${q.fare}`, '', foot].join('\n'), attachments });
  return [
    { to: q.to, replyTo: OFFICE, subject: `Your Maybella booking request: ${q.subject}`, ...mail(title, note, 'To change anything, reply to this email.') },
    { to: OFFICE, replyTo: q.to, subject: `Maybella booking request: ${q.subject}`, ...mail('New booking request.', `Call ${q.mobile} or reply to this email to reach the guest.`, 'Save the image to keep the card.') },
  ];
}

function page(q, title, note, foot, png) {
  const sans = 'font-family:Figtree,Helvetica,Arial,sans-serif', serif = "font-family:'Cormorant Garamond',Georgia,serif", all = [...q.rows, ['Fare for the whole boat', q.fare]];
  const line = ([k, v]) => `<tr><td style="padding:12px 12px 12px 0;border-bottom:1px solid #d5e0e9;color:#526c85">${esc(k)}</td><td align="right" style="padding:12px 0;border-bottom:1px solid #d5e0e9;font-weight:bold;word-break:break-word">${esc(v)}</td></tr>`;
  const card = png ? `<img src="cid:query-card@maybella" width="560" alt="${esc('Booking Query Card. ' + all.map(r => r.join(': ')).join('. '))}" style="display:block;width:100%;height:auto;border:0;font-size:16px;line-height:1.5">` : `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:16px">${all.map(line).join('')}</table>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title></head><body style="margin:0;background:#eaf0f5;color:#071c35;${sans}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eaf0f5"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="color:#071c35"><h1 style="${serif};font-weight:normal;font-size:32px;line-height:1.15;margin:0 0 10px">${title}</h1><p style="font-size:16px;line-height:1.5;margin:0 0 24px">${esc(note)}</p>${card}<p style="font-size:15px;line-height:1.5;color:#526c85;margin:20px 0 0">${foot}</p></td></tr></table></td></tr></table></body></html>`;
}

export async function drawCard(q, when = new Date()) {
  const { createCanvas, GlobalFonts, Path2D } = await import('@napi-rs/canvas');
  for (const [f, name] of [['Figtree-400', 'Figtree'], ['Figtree-600', 'Figtree'], ['CormorantGaramond-500', 'Cormorant Garamond']]) GlobalFonts.register(await readFile(new URL(`../fonts/${f}.ttf`, import.meta.url)), name);
  const sent = when.toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return paint({ ...Object.fromEntries(q.rows), Fare: `${q.fare} for the whole boat` }, sent, logo.map(d => new Path2D(d)), createCanvas).encode('png');
}

export default {
  async formSubmitted(event) {
    const d = event.data ?? {}, { SMTP_USER: user, SMTP_PASS: pass, SMTP_HOST: host = 'smtp.gmail.com', SMTP_PORT: port = '465', MAIL_FROM: from = user } = process.env;
    if (!('Route' in d)) return; // another form on this site
    if (!user || !pass) return console.warn('Maybella emails not sent: the mailbox is not set up');
    const q = compose(d); if (!q) return console.warn('Maybella emails skipped: not a genuine request');
    const png = await drawCard(q).catch(e => { console.error('Maybella card not drawn, details sent as text:', e.message); return null; });
    const mail = nodemailer.createTransport({ host, port: +port, secure: port === '465', requireTLS: true, auth: { user, pass }, connectionTimeout: 8000, socketTimeout: 12000 });
    const post = letters(q, png).filter(m => m.to === OFFICE || !/@resend\.dev$/i.test(from)); // Resend's shared address may only write to the account's own mailbox
    const sent = await Promise.allSettled(post.map(m => mail.sendMail({ from: { name: 'Maybella', address: from }, ...m })));
    sent.forEach((r, i) => console.log(`Maybella email to the ${post[i].to === OFFICE ? 'office' : 'guest'}:`, r.status === 'fulfilled' ? 'sent' : `failed, ${r.reason.code || r.reason.message}`));
  },
};
