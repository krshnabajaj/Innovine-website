// Booking rules, shared by the page and the server.
export const PORTS = { MUM: 'Mumbai', MAN: 'Mandwa' };
export const other = p => (p === 'MUM' ? 'MAN' : 'MUM');
export const DEFAULTS = {
  maxGuests: 10,          // adults + children
  crossing: 30,           // minutes
  sameDirectionGap: 90,   // minutes between two departures from the same port
  // The rest can be changed on the crew page.
  turnaround: 0,          // extra minutes at the jetty between trips
  open: 7 * 60, close: 18 * 60 + 30, step: 30, // first departure, last departure, interval
  notice: 60,             // online booking closes this many minutes before departure
  horizon: 90,            // days ahead that can be booked
  maxPets: 4, maxLuggage: 20,
  fare: { MUM: 1200000, MAN: 1200000 }, weekendFare: { MUM: 0, MAN: 0 }, // paise for the whole boat; a weekend fare of 0 means the normal fare
  accepting: false,
  phone: '', email: '', meet: { MUM: '', MAN: '' }, cancelText: '',
};
export const withDefaults = s => ({ ...DEFAULTS, ...s, fare: { ...DEFAULTS.fare, ...s?.fare }, weekendFare: { ...DEFAULTS.weekendFare, ...s?.weekendFare }, meet: { ...DEFAULTS.meet, ...s?.meet } });

// Minutes that must separate a departure from `a` followed by one from `b`.
export const gapNeeded = (a, b, r = DEFAULTS) => (a === b ? Math.max(r.sameDirectionGap, 2 * (r.crossing + r.turnaround)) : r.crossing + r.turnaround);

// trips: [{from, time}], blocks: [{start, end}] for one date. Returns null when free, or a short reason.
export function conflict(trips, from, time, r = DEFAULTS, blocks = []) {
  for (const b of blocks) if (time < b.end && time + r.crossing > b.start) return 'Not available';
  for (const b of trips) {
    if (b.time === time) return b.from === from ? 'Booked' : `Boat is leaving ${PORTS[b.from]}`;
    const [first, second] = b.time < time ? [b, { from, time }] : [{ from, time }, b];
    if (second.time - first.time < gapNeeded(first.from, second.from, r)) return b.time < time ? 'Boat not back yet' : 'Too close to the next trip';
  }
  return null;
}
export function slots(trips, from, { now = null, rules = DEFAULTS, blocks = [] } = {}) {
  const out = [];
  for (let t = rules.open; t <= rules.close; t += rules.step) out.push({ time: t, reason: now !== null && t < now + rules.notice ? (t <= now ? 'Departed' : 'Too soon to book') : conflict(trips, from, t, rules, blocks) });
  return out;
}
export function guestsError(adults, children, r = DEFAULTS) {
  return adults < 1 ? 'At least one adult is needed.' : adults + children > r.maxGuests ? `Maybella carries up to ${r.maxGuests} guests.` : null;
}
export const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const isWeekend = d => [0, 6].includes(new Date(d).getUTCDay());
export const fareFor = (r, from, date) => (isWeekend(date) && r.weekendFare[from]) || r.fare[from];
export const indiaNow = (ms = Date.now()) => { const s = new Date(ms + 330 * 60000).toISOString(); return { date: s.slice(0, 10), min: +s.slice(11, 13) * 60 + +s.slice(14, 16) }; };
export const fmt = t => `${(Math.floor(t / 60) + 11) % 12 + 1}:${String(t % 60).padStart(2, '0')} ${t % 1440 < 720 ? 'AM' : 'PM'}`;
export const nice = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const rupees = p => '₹' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0 });
export const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const phoneOk = t => typeof t === 'string' && /^\+?[\d\s-]{10,17}$/.test(t) && t.replace(/\D/g, '').length >= 10 && t.replace(/\D/g, '').length <= 15;
export const emailOk = t => typeof t === 'string' && t.length <= 200 && /^[^\s@<>"',;:()\\]+@[^\s@<>"',;:()\\]+\.[^\s@<>"',;:()\\]{2,}$/.test(t);
