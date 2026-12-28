// Second login step for the admin pages: after the access code, a 6-digit code is
// emailed to the admin and must be typed in before the pages unlock.
//
// Vercel serverless function (POST /api/otp), stateless:
//   { action: 'send', code }        → checks the access code, emails a one-time code,
//                                      returns { token } (a signed, expiring envelope;
//                                      it does not contain the code itself)
//   { action: 'verify', token, otp } → { ok: true } when the code matches and is fresh
//
// Email goes through Brevo's transactional API (free plan, 300 emails a day).
// Environment variables (Vercel → Settings → Environment Variables):
//   BREVO_API_KEY   API key from Brevo (SMTP & API → API keys)
//   OTP_FROM_EMAIL  sender address; must be a verified sender in that Brevo account
//   ADMIN_EMAIL     where the code is sent
//   OTP_SECRET      any long random string; signs the tokens
//   OTP_FROM_NAME   optional sender name (default "Akshargnan")
import crypto from 'node:crypto';

// SHA-256 of the admin access code (same value as CODE_HASH in src/components/Admin.jsx)
const CODE_HASH = '460d7b810b0ab8e55d8519736ed6d40e651a3392e0a0dc1cc798a332facdcc34';
const TTL_MS = 5 * 60 * 1000;

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const sign = (secret, payload, otp) => crypto.createHmac('sha256', secret).update(`${payload}.${otp}`).digest('base64url');

function sameString(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendMail({ key, from, to, otp }) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: from,
      to: [{ email: to }],
      subject: `Akshargnan admin login code: ${otp}`,
      textContent: `Your Akshargnan admin login code is ${otp}. It expires in 5 minutes.\n\nIf you did not try to log in, someone knows the access code: change it.`,
      htmlContent: `<p>Your Akshargnan admin login code is</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${otp}</p><p>It expires in 5 minutes.</p><p style="color:#888">If you did not try to log in, someone knows the access code: change it.</p>`,
    }),
  });
  if (!r.ok) {
    // Brevo's reason (e.g. unknown key, unrecognised IP) helps the admin fix the setup
    const j = await r.json().catch(() => ({}));
    throw new Error(`Brevo ${r.status}${j.message ? `: ${j.message}` : ''}`.slice(0, 300));
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  // Trim: values pasted into Vercel's box can carry a trailing space or line break,
  // which makes the API key an invalid header
  const env = (name) => (process.env[name] || '').trim();
  const [key, secret, to, fromEmail] = ['BREVO_API_KEY', 'OTP_SECRET', 'ADMIN_EMAIL', 'OTP_FROM_EMAIL'].map(env);
  if (!key || !secret || !to || !fromEmail) return res.status(503).json({ error: 'not-configured' });
  const from = { email: fromEmail, name: env('OTP_FROM_NAME') || 'Akshargnan' };

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};

  if (body.action === 'send') {
    if (typeof body.code !== 'string' || !sameString(sha256(body.code), CODE_HASH)) {
      await wait(500);
      return res.status(401).json({ error: 'code' });
    }
    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const payload = b64url(JSON.stringify({ exp: Date.now() + TTL_MS, n: b64url(crypto.randomBytes(12)) }));
    try {
      await sendMail({ key, from, to, otp });
    } catch (e) {
      console.error('otp mail failed:', e.message);
      return res.status(502).json({ error: 'mail', detail: e.message });
    }
    return res.status(200).json({ token: `${payload}.${sign(secret, payload, otp)}` });
  }

  if (body.action === 'verify') {
    // A small delay on every check slows down guessing
    await wait(400);
    const [payload, mac] = String(body.token || '').split('.');
    const otp = String(body.otp || '').trim();
    if (!payload || !mac || !/^\d{6}$/.test(otp)) return res.status(401).json({ error: 'otp' });
    let exp = 0;
    try {
      ({ exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()));
    } catch {
      return res.status(401).json({ error: 'otp' });
    }
    if (!(exp > Date.now())) return res.status(401).json({ error: 'expired' });
    if (!sameString(sign(secret, payload, otp), mac)) return res.status(401).json({ error: 'otp' });
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: 'action' });
}
