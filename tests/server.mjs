// Runs the site and its functions locally, with a stand-in for Razorpay and a mail catcher. For tests only.
import http from 'node:http'; import net from 'node:net'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import pg from 'pg';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const listen = (s, port = 0) => new Promise(r => s.listen(port, '127.0.0.1', () => r(s.address().port)));
const read = req => new Promise(r => { const c = []; req.on('data', x => c.push(x)).on('end', () => r(Buffer.concat(c))); });

export async function start({ port = 0, dbUrl }) {
  const rz = { orders: new Map(), payments: new Map(), refunds: new Map(), down: false, refundDown: false, calls: [] }, id = p => p + '_' + crypto.randomBytes(7).toString('hex');
  const api = http.createServer(async (req, res) => {
    const out = (s, d) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); }, b = await read(req), d = b.length ? JSON.parse(b) : {}, u = req.url; rz.calls.push(req.method + ' ' + u);
    if (rz.down) return out(502, { error: { description: 'down' } }); if (req.headers.authorization !== 'Basic ' + Buffer.from('rzp_test_x:secret').toString('base64')) return out(401, {});
    let m; if (u === '/v1/orders') { const o = { id: id('order'), ...d }; rz.orders.set(o.id, o); return out(200, o); }
    if ((m = /^\/v1\/orders\/(\w+)\/payments$/.exec(u))) return out(200, { items: [...rz.payments.values()].filter(p => p.order_id === m[1]) });
    if ((m = /^\/v1\/payments\/(\w+)$/.exec(u))) return rz.payments.has(m[1]) ? out(200, rz.payments.get(m[1])) : out(400, {});
    if ((m = /^\/v1\/payments\/(\w+)\/capture$/.exec(u))) { const p = rz.payments.get(m[1]); if (p.status !== 'authorized') return out(400, {}); p.status = 'captured'; return out(200, p); }
    if ((m = /^\/v1\/payments\/(\w+)\/refund$/.exec(u))) { if (rz.refundDown) return out(400, { error: { description: 'low balance' } }); const k = req.headers['x-refund-idempotency']; if (!rz.refunds.has(k)) rz.refunds.set(k, { id: id('rfnd'), payment: m[1], amount: d.amount }); return out(200, rz.refunds.get(k)); }
    out(404, {});
  });
  const mails = [], smtp = net.createServer(s => { let data = '', body = false; s.on('error', () => {}); s.write('220 test\r\n'); s.on('data', x => { data += x; for (;;) { if (body) { const i = data.indexOf('\r\n.\r\n'); if (i < 0) return; mails.push(data.slice(0, i)); data = data.slice(i + 5); body = false; s.write('250 ok\r\n'); continue; } const i = data.indexOf('\r\n'); if (i < 0) return; const l = data.slice(0, i).toUpperCase(); data = data.slice(i + 2); if (l === 'DATA') { body = true; s.write('354 go\r\n'); } else if (l === 'QUIT') s.end('221 bye\r\n'); else s.write('250 ok\r\n'); } }); });
  const db = new pg.Pool({ connectionString: dbUrl }); await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public'); for (const f of fs.readdirSync(root + '/netlify/database/migrations').sort()) await db.query(fs.readFileSync(`${root}/netlify/database/migrations/${f}`, 'utf8'));
  Object.assign(process.env, { DATABASE_URL: dbUrl, RAZORPAY_API_BASE: 'http://127.0.0.1:' + await listen(api), RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'hook', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(await listen(smtp)), SMTP_USER: 'boat@example.com', SMTP_PASS: 'x', SMTP_INSECURE_TEST: '1', MAYBELLA_CREW_PASSWORD: 'local-test-password' });
  const routes = []; for (const f of fs.readdirSync(root + '/netlify/functions')) { const m = await import(`${root}/netlify/functions/${f}`); for (const p of [m.config.path || []].flat()) routes.push([new RegExp('^' + p.replace(/\./g, '\\.').replace('*', '.*') + '$'), m.config.method, m.default]); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const site = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + req.headers.host), r = routes.find(([re, m]) => re.test(url.pathname) && (!m || m === req.method));
    if (r) { const b = await read(req), a = await r[2](new Request(url, { method: req.method, headers: req.headers, body: b.length ? b : undefined }), {}); res.writeHead(a.status, Object.fromEntries(a.headers)); return res.end(Buffer.from(await a.arrayBuffer())); }
    if (url.pathname === '/__pay') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(pay(url.searchParams.get('o')))); } // stands in for the Razorpay window
    let f = path.join(root, path.normalize(url.pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f += '/index.html'; if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  const base = 'http://127.0.0.1:' + await listen(site, port);
  const pay = (order, status = 'captured', amount) => { const p = { id: id('pay'), order_id: order, amount: amount ?? rz.orders.get(order).amount, currency: 'INR', status }; rz.payments.set(p.id, p); return { order, payment: p.id, signature: crypto.createHmac('sha256', 'secret').update(order + '|' + p.id).digest('hex') }; };
  return { base, rz, mails, db, pay, close: async () => { const { pool } = await import('../netlify/lib/core.mjs'); await pool().end(); await db.end(); for (const s of [site, api, smtp]) { s.closeAllConnections?.(); s.close(); } } };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await start({ port: +process.argv[2] || 8899, dbUrl: process.env.TEST_DATABASE_URL }); console.log(s.base); }
