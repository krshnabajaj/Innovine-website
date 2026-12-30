import test from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto';
import { start } from './server.mjs';
import { addDays, indiaNow, isWeekend, slots, guestsError, DEFAULTS } from '../maybella/app/booking.js';

const dbUrl = process.env.TEST_DATABASE_URL; if (!dbUrl) throw new Error('Set TEST_DATABASE_URL to an empty Postgres database. It is wiped.');
const s = await start({ dbUrl }), { rz, mails, db, pay } = s; test.after(() => s.close());
let D = addDays(indiaNow().date, 3); while (isWeekend(D)) D = addDays(D, 1); const SAT = (() => { let d = D; while (new Date(d).getUTCDay() !== 6) d = addDays(d, 1); return d; })();
let cookie = '';
const call = async (path, data, headers = {}) => { const r = await fetch(s.base + '/api/maybella/' + path, { method: data ? 'POST' : 'GET', headers: { ...(data && { 'content-type': 'application/json' }), cookie, ...headers }, body: data && (typeof data === 'string' ? data : JSON.stringify(data)) }); return { s: r.status, h: r.headers, d: await r.json().catch(() => null) }; };
let n = 0; const trip = (x = {}) => ({ from: 'MUM', date: D, time: 600, adults: 2, children: 1, pets: 0, luggage: 2, tel: '98765' + String(10000 + ++n), email: `guest${n}@example.com`, amount: 1000000, ...x });
const hook = (event, p) => { const raw = JSON.stringify({ event, payload: { payment: { entity: rz.payments.get(p.payment) } } }); return call('webhook', raw, { 'x-razorpay-signature': crypto.createHmac('sha256', 'hook').update(raw).digest('hex') }); };
const wait = async f => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 50)); } assert.fail('timed out'); };
const wipe = () => db.query('DELETE FROM maybella_bookings; DELETE FROM maybella_blocks'); const get = async token => (await db.query('SELECT * FROM maybella_bookings WHERE token = $1', [token])).rows[0];
const conf = { accepting: true, fare: { MUM: 1000000, MAN: 900000 }, weekendFare: { MUM: 1500000, MAN: 0 }, open: 420, close: 1110, step: 30, turnaround: 0, notice: 60, horizon: 90, maxPets: 2, maxLuggage: 10, phone: '+91 98200 00000', email: 'crew@example.com', meet: { MUM: 'Gateway', MAN: 'Mandwa jetty' }, cancelText: 'Terms here.' };

test('booking is closed until the crew sets fares and terms', async () => {
  const t = await call('times?date=' + D); assert.equal(t.s, 200); assert.equal(t.d.open, false); assert.equal((await call('book', trip())).d.code, 'closed');
  for (const p of ['crew/settings', 'crew/upcoming', 'crew/day?date=' + D]) assert.equal((await call(p)).s, 401); assert.equal((await call('crew/settings', conf)).s, 401);
  assert.equal((await call('login', { password: 'wrong' })).s, 401); const l = await call('login', { password: 'local-test-password' }); assert.equal(l.s, 200); cookie = l.h.get('set-cookie').split(';')[0]; assert.match(l.h.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal((await call('crew/settings', { ...conf, cancelText: '' })).s, 400); const r = await call('crew/settings', conf); assert.equal(r.d.live, true); assert.equal((await call('times?date=' + D)).d.open, true);
  const good = cookie; cookie = `maybella_crew=${Date.now() + 1e9}.${'0'.repeat(64)}`; assert.equal((await call('crew/upcoming')).s, 401); cookie = good;
});
test('a paid booking is confirmed once and emailed once', async () => {
  const h = await call('book', trip()); assert.equal(h.s, 201); assert.equal(rz.orders.get(h.d.order).amount, 1000000); assert.equal((await call('pass?t=' + h.d.token)).d.status, 'held');
  const p = pay(h.d.order, 'authorized'); assert.equal((await call('confirm', { ...p, signature: 'x' })).d.code, 'signature'); const all = await Promise.all([call('confirm', p), hook('payment.captured', p), hook('order.paid', p), call('confirm', p)]); assert.ok(all.every(x => x.s < 300), JSON.stringify(all.map(x => [x.s, x.d])));
  const b = await get(h.d.token); assert.equal(b.status, 'confirmed'); assert.equal(rz.payments.get(p.payment).status, 'captured'); await wait(() => mails.length >= 2); await new Promise(r => setTimeout(r, 200)); assert.equal(mails.filter(m => /^To: guest/m.test(m)).length, 1); assert.equal(mails.filter(m => /^To: crew@/m.test(m)).length, 1);
  assert.match(mails.find(m => /^To: guest/m.test(m)), /image\/png/); const qr = await fetch(s.base + '/api/maybella/qr.png?t=' + h.d.token); assert.equal(qr.headers.get('content-type'), 'image/png');
  const pub = (await fetch(s.base + '/api/maybella/pass?t=' + h.d.token).then(r => r.json())); assert.equal(pub.crew, null); assert.ok(!JSON.stringify(pub).includes('guest')); assert.ok((await call('pass?t=' + h.d.token)).d.crew.mobile);
  const t = await call('times?date=' + D); assert.deepEqual(t.d.trips, [{ from: 'MUM', time: 600 }]); assert.equal((await call('confirm', p)).d.status, 'confirmed');
});
test("the timetable rule holds on the server", async () => {
  await wipe(); const h = await call('book', trip()); await call('confirm', pay(h.d.order));
  for (const [from, time, ok] of [['MUM', 600, 0], ['MUM', 630, 0], ['MUM', 660, 0], ['MUM', 690, 1], ['MAN', 600, 0], ['MAN', 630, 1], ['MAN', 570, 1], ['MUM', 540, 0], ['MUM', 510, 1]]) { const r = await call('book', trip({ from, time, amount: from === 'MUM' ? 1000000 : 900000 })); assert.equal(r.s, ok ? 201 : 409, `${from} ${time}`); if (ok) await db.query(`UPDATE maybella_bookings SET status = 'expired' WHERE token = $1`, [r.d.token]); }
});
test('ten people racing for one slot: one gets it', async () => { await wipe(); const r = await Promise.all(Array.from({ length: 10 }, () => call('book', trip()))); assert.equal(r.filter(x => x.s === 201).length, 1); assert.equal(r.filter(x => x.s === 409).length, 9); });
test('bad requests are refused', async () => {
  await wipe(); for (const x of [{ adults: 0 }, { adults: 11 }, { adults: 8, children: 3 }, { adults: 1.5 }, { children: -1 }, { pets: 3 }, { luggage: 11 }, { from: 'XX' }, { from: 'constructor' }, { date: '2020-01-01' }, { date: addDays(indiaNow().date, 91) }, { date: '2027-02-30' }, { time: 610 }, { time: 1140 }, { time: '600' }, { tel: '123' }, { email: 'a@b' }, { email: 'a@b.com, c@d.com' }]) assert.equal((await call('book', trip(x))).s, 400, JSON.stringify(x));
  assert.equal((await call('book', trip({ amount: 100 }))).d.code, 'fare'); assert.equal((await call('book', trip({ date: SAT }))).d.code, 'fare'); assert.equal((await call('book', trip({ date: SAT, amount: 1500000 }))).s, 201); assert.equal((await call('book', trip({ date: SAT, from: 'MAN', time: 900, amount: 900000 }))).s, 201);
  assert.equal((await call('webhook', '{}', { 'x-razorpay-signature': 'no' })).s, 400);
});
test('a late payment is honoured if the slot is free, and refunded once if it was resold', async () => {
  await wipe(); const a = await call('book', trip()), age = t => db.query(`UPDATE maybella_bookings SET hold_until = now() - interval '1 minute' WHERE token = $1`, [t]); await age(a.d.token); await hook('payment.captured', pay(a.d.order)); assert.equal((await get(a.d.token)).status, 'confirmed');
  await wipe(); const b = await call('book', trip()); await age(b.d.token); const c = await call('book', trip()); assert.equal(c.s, 201); await call('confirm', pay(c.d.order)); const p = pay(b.d.order), before = rz.refunds.size; rz.refundDown = true; assert.equal((await call('confirm', p)).d.status, 'late'); assert.equal((await get(b.d.token)).refund_state, 'due'); rz.refundDown = false;
  const { default: timer } = await import('../netlify/functions/maybella-timer.mjs'); await timer(); await timer(); assert.equal((await get(b.d.token)).refund_state, 'done'); assert.equal(rz.refunds.size, before + 1);
});
test('changing details releases the first hold', async () => { await wipe(); const t = trip(), a = await call('book', t); assert.equal((await call('book', { ...t, adults: 5 })).s, 409); assert.equal((await call('book', { ...t, adults: 5, release: a.d.token })).s, 201); });
test('the timer finds a payment nobody told us about', async () => { await wipe(); const a = await call('book', trip()); pay(a.d.order); await db.query(`UPDATE maybella_bookings SET created_at = now() - interval '5 minutes'`); const { default: timer } = await import('../netlify/functions/maybella-timer.mjs'); await timer(); assert.equal((await get(a.d.token)).status, 'confirmed'); });
test('Razorpay being down frees the slot, and a payment check can wait', async () => { await wipe(); rz.down = true; assert.equal((await call('book', trip())).s, 502); rz.down = false; const a = await call('book', trip()); assert.equal(a.s, 201); const p = pay(a.d.order); rz.down = true; assert.equal((await call('confirm', p)).d.status, 'checking'); assert.equal((await hook('payment.captured', p)).s, 500); rz.down = false; await hook('payment.captured', p); assert.equal((await get(a.d.token)).status, 'confirmed'); });
test('a payment of the wrong amount never confirms', async () => { await wipe(); const a = await call('book', trip()); assert.equal((await call('confirm', pay(a.d.order, 'captured', 100))).d.status, 'checking'); assert.equal((await get(a.d.token)).status, 'held'); });
test('crew can add, close hours, board and cancel with a part refund', async () => {
  await wipe(); assert.equal((await call('crew/block', { date: D, start: 600, end: 660, note: 'Service' })).s, 201); assert.equal((await call('book', trip())).s, 409); assert.equal((await call('book', trip({ time: 570 }))).s, 201);
  const add = await call('crew/add', trip({ time: 900, note: 'Cash' })); assert.equal(add.s, 201); assert.equal((await call('crew/add', trip({ time: 900 }))).s, 409); assert.equal((await call('crew/cancel', { id: add.d.id, refund: 100 })).s, 400); assert.ok((await call('crew/board', { id: add.d.id })).d.boarded); assert.equal((await call('crew/cancel', { id: add.d.id, refund: 0 })).s, 409); assert.equal((await call('crew/board', { id: add.d.id, boarded: false })).d.boarded, null);
  const h = await call('book', trip({ time: 780 })); await call('confirm', pay(h.d.order)); const id = (await get(h.d.token)).id; assert.equal((await call('crew/cancel', { id, refund: 1000001 })).s, 400); const c = await call('crew/cancel', { id, refund: 500000 }); assert.equal(c.d.refundState, 'done'); assert.equal((await call('crew/cancel', { id, refund: 500000 })).s, 409); assert.equal([...rz.refunds.values()].at(-1).amount, 500000);
  assert.equal((await fetch(s.base + '/api/maybella/qr.png?t=' + h.d.token)).status, 404); const day = await call('crew/day?date=' + D); assert.equal(day.d.bookings.length, 2); await call('crew/unblock', { id: day.d.blocks[0].id }); assert.equal((await call('crew/day?date=' + D)).d.blocks.length, 0);
});
test('notice and departed times', () => { const l = slots([], 'MUM', { now: 600, rules: { ...DEFAULTS, notice: 60 } }); assert.equal(l.find(x => x.time === 600).reason, 'Departed'); assert.equal(l.find(x => x.time === 630).reason, 'Too soon to book'); assert.equal(l.find(x => x.time === 660).reason, null); });
test('the fare is 12,000 rupees each way for up to 10 guests', () => { assert.deepEqual(DEFAULTS.fare, { MUM: 1200000, MAN: 1200000 }); assert.equal(guestsError(8, 2), null); assert.ok(guestsError(8, 3)); });
