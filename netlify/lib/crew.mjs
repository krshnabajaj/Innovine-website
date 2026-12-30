import { hmac, same, Refusal } from './core.mjs';
const DAYS = 14, secret = () => process.env.MAYBELLA_CREW_PASSWORD || '';
export const crewReady = () => secret().length >= 12;
export const cookie = (value, age, secure) => `maybella_crew=${value}; Path=/api/maybella; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
export function login(password) {
  if (!crewReady()) throw new Refusal('The crew password has not been set up yet.', 503);
  if (typeof password !== 'string' || !same(password, secret())) throw new Refusal('That password is not right.', 401);
  const exp = Date.now() + DAYS * 864e5; return [`${exp}.${hmac('maybella-crew:' + secret(), String(exp))}`, DAYS * 86400];
}
export function isCrew(req) {
  if (!crewReady()) return false; const v = /(?:^|;\s*)maybella_crew=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') || '');
  return !!v && +v[1] > Date.now() && same(v[2], hmac('maybella-crew:' + secret(), v[1]));
}
