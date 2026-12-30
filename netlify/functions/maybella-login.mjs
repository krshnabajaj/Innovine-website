import { handle, json, body } from '../lib/core.mjs';
import { login, cookie } from '../lib/crew.mjs';
export default handle(async req => { const [v, age] = login((await body(req)).password); return json({ ok: true }, 200, { 'set-cookie': cookie(v, age, new URL(req.url).protocol === 'https:') }); });
export const config = { path: '/api/maybella/login', method: 'POST', rateLimit: { windowLimit: 8, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
