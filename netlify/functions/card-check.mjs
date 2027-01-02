// Temporary: proves the card draws on the preview server. Sample data only.
import { compose, drawCard } from './maybella-reply.mjs';
export default async () => new Response(await drawCard(compose({ Route: 'Mumbai to Mandwa', Trip: 'One way', Date: 'Mon, 4 January 2027', Departure: '10:30 AM', Adults: '2', Children: '0', Pets: '0', Luggage: '1 piece', Mobile: '9876543210', email: 'guest@example.com' })).catch(e => e.stack), { headers: { 'content-type': 'image/png' } });
export const config = { path: '/card-check' };
