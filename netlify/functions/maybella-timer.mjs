// Every 15 minutes on the live site: catches missed payments, retries refunds and emails.
import { sweep } from '../lib/bookings.mjs';
import { sendDue } from '../lib/mail.mjs';
import { siteUrl } from '../lib/core.mjs';
export default async () => { await sweep(); await sendDue(siteUrl()); };
export const config = { schedule: '*/15 * * * *' };
