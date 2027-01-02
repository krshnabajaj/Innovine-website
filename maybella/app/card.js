// The Booking Query Card: every detail of a request drawn as one PNG image. The website's mailer draws the same card with paint().
const NAVY = '#071c35', MARINE = '#526c85', LINE = '#d5e0e9', MIST = '#eaf0f5', SERIF = '"Cormorant Garamond", Georgia, serif', SANS = 'Figtree, system-ui, sans-serif';
export function paint(rows, sent, logo, makeCanvas) {
  const { Route, Fare, ...rest } = rows, list = Object.entries(rest).map(([k, v]) => [k === 'email' ? 'Email' : k, String(v)]), W = 1080, P = 72, HEAD = 400, ROW = 74, H = HEAD + 28 + list.length * ROW + 300;
  const c = makeCanvas(W, H), x = c.getContext('2d'); x.textBaseline = 'alphabetic';
  const text = (t, px, py, font, color, align = 'left', max = W - 2 * P) => { x.font = font; let s = +/(\d+)px/.exec(font)[1]; while (x.measureText(t).width > max && s > 14) x.font = font.replace(/\d+px/, --s + 'px'); x.fillStyle = color; x.textAlign = align; x.fillText(t, px, py); };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = NAVY; x.fillRect(0, 0, W, HEAD);
  x.save(); x.translate(P, 62); x.scale(.105, .105); x.fillStyle = '#fff'; for (const p of logo) x.fill(p, 'evenodd'); x.restore();
  text('Booking Query', W - P, 116, `600 32px ${SANS}`, '#fff', 'right'); text(Route, P, 268, `500 92px ${SERIF}`, '#fff'); text('Private speedboat crossing', P, 330, `400 30px ${SANS}`, '#c5d5e3');
  let y = HEAD + 28; for (const [k, v] of list) { text(k, P, y + 47, `400 30px ${SANS}`, MARINE); text(v, W - P, y + 47, `600 30px ${SANS}`, NAVY, 'right', W - 2 * P - 260); y += ROW; x.fillStyle = LINE; x.fillRect(P, y, W - 2 * P, 1.5); }
  y += 36; x.fillStyle = MIST; x.fillRect(P, y, W - 2 * P, 112); text('Fare', P + 32, y + 68, `600 32px ${SANS}`, NAVY); text(Fare, W - P - 32, y + 70, `600 38px ${SANS}`, NAVY, 'right', 640);
  text('This is a request. The boat is booked only once Maybella confirms it.', P, y + 168, `400 26px ${SANS}`, MARINE); text(`Sent ${sent}, India time`, P, y + 208, `400 26px ${SANS}`, MARINE);
  return c;
}
export async function makeCard(rows, sent) {
  await Promise.race([Promise.all([`500 60px ${SERIF}`, `400 28px ${SANS}`, `500 28px ${SANS}`, `600 28px ${SANS}`].map(f => document.fonts.load(f, 'Aa0₹'))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  const logo = [...document.querySelectorAll('.logo svg path')].map(p => new Path2D(p.getAttribute('d')));
  const c = paint(rows, sent, logo, (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}
