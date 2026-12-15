// Kursdaten (Kraken) und echte Angebote (DFX) mit kurzem Zwischenspeicher
import * as kraken from './kraken.js';
import { COINS, BY_SYM, DFX_EUR } from './coins.js';

const state = { prices: {}, spark: {}, updated: 0, sparkUpdated: 0, error: null };
const chartCache = new Map();
const quoteCache = new Map();

export async function refreshTicker() {
  try {
    const r = await kraken.ticker(COINS.map((c) => c.kraken));
    for (const c of COINS) {
      const t = r[c.kraken];
      if (!t) continue;
      state.prices[c.sym] = { price: +t.c[0], bid: +t.b[0], ask: +t.a[0], high: +t.h[1], low: +t.l[1], vol: +t.v[1] * +t.p[1], open: +t.o };
    }
    state.updated = Date.now();
    state.error = null;
  } catch (e) {
    state.error = String(e.message || e);
  }
}

export async function refreshSpark() {
  for (const c of COINS) {
    try {
      const candles = await kraken.ohlc(c.kraken, 60);
      state.spark[c.sym] = candles.slice(-25).map((k) => k.c);
    } catch { /* nächster Versuch beim nächsten Lauf */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  state.sparkUpdated = Date.now();
}

export function start() {
  refreshTicker().then(refreshSpark);
  setInterval(refreshTicker, 15000).unref();
  setInterval(refreshSpark, 5 * 60000).unref();
}

export function price(sym) {
  return state.prices[sym]?.price;
}

export function list() {
  return COINS.map((c) => {
    const p = state.prices[c.sym];
    const s = state.spark[c.sym] || [];
    const ref = s.length > 24 ? s[0] : p?.open;
    return {
      sym: c.sym, name: c.name, color: c.color,
      buy: Boolean(c.dfx?.buy), sell: Boolean(c.dfx?.sell),
      price: p?.price ?? null, high: p?.high ?? null, low: p?.low ?? null, vol: p?.vol ?? null,
      change: p && ref ? (p.price / ref - 1) * 100 : null,
      spark: s,
    };
  });
}

export function status() {
  return { updated: state.updated, error: state.error };
}

const PERIODS = { day: { interval: 5, n: 288, ttl: 60e3 }, week: { interval: 60, n: 168, ttl: 5 * 60e3 }, month: { interval: 240, n: 180, ttl: 15 * 60e3 }, year: { interval: 1440, n: 365, ttl: 60 * 60e3 } };

export async function chart(sym, period) {
  const c = BY_SYM[sym];
  const p = PERIODS[period];
  if (!c || !p) return null;
  const key = sym + ':' + period;
  const hit = chartCache.get(key);
  if (hit && Date.now() - hit.at < p.ttl) return hit.data;
  const candles = await kraken.ohlc(c.kraken, p.interval);
  const data = { symbol: sym, period, points: candles.slice(-p.n).map((k) => [k.t, k.c]) };
  chartCache.set(key, { at: Date.now(), data });
  return data;
}

// Echtes Angebot von DFX inklusive aller Gebühren
export async function quote({ sym, buy, amount }) {
  const c = BY_SYM[sym];
  if (!c?.dfx || (buy ? !c.dfx.buy : !c.dfx.sell)) return { status: 'unavailable' };
  if (!(amount > 0) || amount > 1e9) return { status: 'invalid' };
  const key = `${sym}:${buy}:${amount}`;
  const hit = quoteCache.get(key);
  if (hit && Date.now() - hit.at < 8000) return hit.data;
  const body = buy
    ? { currency: { id: DFX_EUR }, asset: { id: c.dfx.id }, amount, paymentMethod: 'Bank' }
    : { currency: { id: DFX_EUR }, asset: { id: c.dfx.id }, amount };
  const res = await fetch(`https://api.dfx.swiss/v1/${buy ? 'buy' : 'sell'}/quote`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'User-Agent': 'instantcharge/1.0' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error('dfx ' + res.status);
  const q = await res.json();
  const data = {
    status: q.isValid ? 'ok' : 'limit',
    errors: q.errors || [],
    sym, buy, amount,
    receive: q.estimatedAmount,
    fee: buy ? q.feeAmount : q.feesTarget?.total,
    feeRate: q.fees?.rate,
    rate: buy ? q.rate : (q.estimatedAmount && amount ? q.estimatedAmount / amount : null),
    min: q.minVolume, max: q.maxVolume,
    quotedAt: Date.now(),
  };
  quoteCache.set(key, { at: Date.now(), data });
  if (quoteCache.size > 500) quoteCache.clear();
  return data;
}

export function checkoutUrl({ sym, buy, amount, ref }) {
  const c = BY_SYM[sym];
  const q = new URLSearchParams({ lang: 'de', assets: c.dfx.unique });
  if (buy) { q.set('asset-in', 'EUR'); q.set('asset-out', c.dfx.unique); q.set('amount-in', String(amount)); q.set('payment-method', 'bank'); }
  else { q.set('asset-in', c.dfx.unique); q.set('asset-out', 'EUR'); q.set('amount-in', String(amount)); }
  if (ref) q.set('refcode', ref);
  return `https://app.dfx.swiss/${buy ? 'buy' : 'sell'}?${q}`;
}
