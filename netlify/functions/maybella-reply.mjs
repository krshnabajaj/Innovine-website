// Emails the guest a copy of their Maybella booking request. Netlify runs this after a form entry passes its spam check.
// Needs SMTP_USER and SMTP_PASS in the site's environment (SMTP_HOST and SMTP_PORT too, unless the mailbox is Google's).
import nodemailer from 'nodemailer';
import { RULES, emailOk, phoneOk, rupees } from '../../maybella/app/booking.js';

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
  const title = 'We have your request.', note = 'Thank you for choosing Maybella. We will contact you on your mobile or by email to confirm the crossing. Your boat is not booked until we do.', help = 'To change anything, reply to this email.';
  const sans = "font-family:Figtree,Helvetica,Arial,sans-serif", serif = "font-family:'Cormorant Garamond',Georgia,serif";
  const line = ([k, v]) => `<tr><td style="padding:12px 12px 12px 0;border-bottom:1px solid #d5e0e9;color:#526c85">${esc(k)}</td><td align="right" style="padding:12px 0;border-bottom:1px solid #d5e0e9;font-weight:bold;word-break:break-word">${esc(v)}</td></tr>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title></head><body style="margin:0;background:#eaf0f5;color:#071c35;${sans}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff">
<tr><td style="background:#071c35;color:#ffffff;padding:28px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="${serif};font-size:26px;color:#ffffff">Maybella</td><td align="right" style="font-size:15px;font-weight:bold;color:#ffffff">Booking Query</td></tr></table><div style="${serif};font-size:38px;line-height:1.1;padding-top:26px">${esc(route)}</div><div style="font-size:15px;color:#c5d5e3;padding-top:8px">Private speedboat crossing</div></td></tr>
<tr><td style="padding:28px 32px"><h1 style="${serif};font-weight:normal;font-size:28px;line-height:1.15;margin:0 0 10px">${title}</h1><p style="font-size:16px;line-height:1.5;margin:0 0 20px">${note}</p><table width="100%" cellpadding="0" cellspacing="0" style="font-size:16px">${rest.map(line).join('')}</table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;background:#eaf0f5;font-weight:bold"><tr><td style="padding:18px 16px;font-size:16px">Fare for the whole boat</td><td align="right" style="padding:18px 16px;font-size:18px">${fare}</td></tr></table><p style="font-size:15px;line-height:1.5;color:#526c85;margin:20px 0 0">${help}</p></td></tr></table></td></tr></table></body></html>`;
  const text = [title, note, '', ...rows.map(([k, v]) => `${k}: ${v}`), `Fare for the whole boat: ${fare}`, '', help].join('\n');
  return { to, subject: `Your Maybella booking request: ${route}, ${d.Date}`, html, text };
}

export async function reply(data, send) { const m = compose(data); if (!m) return false; await send(m); return true; }

export default {
  async formSubmitted(event) {
    const d = event.data ?? {}, { SMTP_USER: user, SMTP_PASS: pass, SMTP_HOST: host = 'smtp.gmail.com', SMTP_PORT: port = '465' } = process.env;
    if (!('Route' in d)) return; // another form on this site
    if (!user || !pass) return console.warn('Maybella reply not sent: the mailbox is not set up');
    const mail = nodemailer.createTransport({ host, port: +port, secure: port === '465', requireTLS: true, auth: { user, pass }, connectionTimeout: 8000, socketTimeout: 12000 });
    try { console.log('Maybella reply', await reply(d, m => mail.sendMail({ from: { name: 'Maybella', address: user }, ...m })) ? 'sent' : 'skipped: not a genuine request'); }
    catch (e) { console.error('Maybella reply failed:', e.code || e.message); }
  },
};
