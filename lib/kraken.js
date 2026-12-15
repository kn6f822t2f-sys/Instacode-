// Kraken: öffentliche Kurse und privater Handel (nur für den Bot, mit den Schlüsseln des Betreibers)
import crypto from 'node:crypto';

const BASE = 'https://api.kraken.com';

async function getJSON(url, opts = {}) {
  const ctrl = AbortSignal.timeout(opts.timeout || 12000);
  const res = await fetch(url, { ...opts, signal: ctrl, headers: { 'User-Agent': 'instantcharge/1.0', ...(opts.headers || {}) } });
  if (!res.ok) throw new Error('kraken http ' + res.status);
  const data = await res.json();
  if (data.error && data.error.length) throw new Error('kraken ' + data.error.join(','));
  return data.result;
}

export async function ticker(pairs) {
  return getJSON(`${BASE}/0/public/Ticker?pair=${pairs.join(',')}`);
}

// Kerzen: [time, open, high, low, close, vwap, volume, count]
export async function ohlc(pair, interval, since) {
  const q = new URLSearchParams({ pair, interval: String(interval) });
  if (since) q.set('since', String(since));
  const r = await getJSON(`${BASE}/0/public/OHLC?${q}`);
  const key = Object.keys(r).find((k) => k !== 'last');
  return (r[key] || []).map((c) => ({ t: c[0], o: +c[1], h: +c[2], l: +c[3], c: +c[4], v: +c[6] }));
}

export async function assetPairs(pairs) {
  return getJSON(`${BASE}/0/public/AssetPairs?pair=${pairs.join(',')}`);
}

// Signatur nach Kraken-Dokumentation: HMAC-SHA512(path + SHA256(nonce + body), base64-decoded secret)
export function sign(path, nonce, body, secret) {
  const hash = crypto.createHash('sha256').update(String(nonce) + body).digest();
  return crypto.createHmac('sha512', Buffer.from(secret, 'base64')).update(Buffer.concat([Buffer.from(path), hash])).digest('base64');
}

let lastNonce = 0;
function nonce() {
  const n = Date.now() * 1000;
  lastNonce = n > lastNonce ? n : lastNonce + 1;
  return lastNonce;
}

export function hasKeys() {
  return Boolean(process.env.KRAKEN_API_KEY && process.env.KRAKEN_API_SECRET);
}

export async function privateCall(method, params = {}) {
  if (!hasKeys()) throw new Error('keine Kraken-Schlüssel');
  const path = `/0/private/${method}`;
  const n = nonce();
  const body = new URLSearchParams({ nonce: String(n), ...params }).toString();
  return getJSON(BASE + path, {
    method: 'POST',
    timeout: 20000,
    headers: {
      'API-Key': process.env.KRAKEN_API_KEY,
      'API-Sign': sign(path, n, body, process.env.KRAKEN_API_SECRET),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
}
