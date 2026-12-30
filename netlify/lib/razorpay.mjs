const BASE = () => process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com';
export const configured = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export class RazorpayError extends Error { constructor(m, status) { super(m); this.status = status; } }

async function call(method, path, data, headers = {}) {
  const res = await fetch(BASE() + '/v1' + path, {
    method, signal: AbortSignal.timeout(12000), body: data ? JSON.stringify(data) : undefined,
    headers: { authorization: 'Basic ' + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64'), ...(data && { 'content-type': 'application/json' }), ...headers },
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new RazorpayError(`Razorpay ${method} ${path}: ${res.status} ${out?.error?.description || ''}`, res.status);
  return out;
}
const id = x => encodeURIComponent(x);
export const createOrder = (amount, receipt, notes) => call('POST', '/orders', { amount, currency: 'INR', receipt, notes });
export const orderPayments = async o => (await call('GET', `/orders/${id(o)}/payments`)).items || [];
export const getPayment = p => call('GET', `/payments/${id(p)}`);
export const capture = (p, amount) => call('POST', `/payments/${id(p)}/capture`, { amount, currency: 'INR' });
export const refund = (p, amount, key) => call('POST', `/payments/${id(p)}/refund`, { amount, speed: 'normal' }, { 'X-Refund-Idempotency': key });
