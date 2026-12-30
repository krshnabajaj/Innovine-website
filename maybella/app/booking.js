// Settings and small helpers for the booking request form.
export const RULES = {
  maxGuests: 12, maxPets: 4, maxLuggage: 20,
  crossing: 30,                                   // minutes
  open: 8 * 60 + 30, close: 18 * 60 + 30, step: 5, // first departure, last departure, steps of the time scroller, in minutes
  notice: 60,                                     // earliest departure offered today, in minutes from now
  horizon: 90,                                    // days ahead
  fare: { one: 12000, return: 18000 },            // rupees, whole boat; return means back on the same day
};
export const PORTS = { MUM: 'Mumbai', MAN: 'Mandwa' };
export const other = p => (p === 'MUM' ? 'MAN' : 'MUM');
export const earliest = (from = 0) => { const t = Math.max(RULES.open, Math.ceil(from / RULES.step) * RULES.step); return t <= RULES.close ? t : null; }; // first departure at or after `from`, in minutes, or null
export const guestsError = (adults, children) => adults < 1 ? 'At least one adult is needed.' : adults + children > RULES.maxGuests ? `Maybella carries up to ${RULES.maxGuests} guests.` : '';
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const indiaNow = (ms = Date.now()) => { const s = new Date(ms + 330 * 60000).toISOString(); return { date: s.slice(0, 10), min: +s.slice(11, 13) * 60 + +s.slice(14, 16) }; };
export const fmt = t => `${(Math.floor(t / 60) + 11) % 12 + 1}:${String(t % 60).padStart(2, '0')} ${t % 1440 < 720 ? 'AM' : 'PM'}`;
export const nice = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const rupees = n => '₹' + n.toLocaleString('en-IN');
export const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const phoneOk = t => /^\+?[\d\s-]{10,17}$/.test(t) && t.replace(/\D/g, '').length >= 10 && t.replace(/\D/g, '').length <= 15;
export const emailOk = t => t.length <= 200 && /^[^\s@<>"',;:()\\]+@[^\s@<>"',;:()\\]+\.[^\s@<>"',;:()\\]{2,}$/.test(t);
