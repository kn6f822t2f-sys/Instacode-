// KI-Handelsbot: handelt ausschließlich ein festes Bot-Budget des Betreibers.
// Simulation (Standard) oder live über das eigene Kraken-Konto (KRAKEN_API_KEY / KRAKEN_API_SECRET).
import * as kraken from './kraken.js';
import * as market from './market.js';
import { BY_SYM } from './coins.js';
import { db, getSetting, setSetting, log } from './db.js';
import { features, label, train, predict, WARMUP, NAMES } from './model.js';

const INTERVAL = 15; // Minuten je Kerze
const HORIZON = 16; // 4 Stunden voraus
const MIN_ORDER = 10; // €

export const DEFAULT_CONFIG = {
  symbols: ['BTC', 'ETH', 'SOL', 'XRP'],
  budget: 1000,
  maxPositions: 3,
  positionPct: 30,
  entryProb: 0.6,
  exitProb: 0.4,
  stopLossPct: 2.5,
  takeProfitPct: 4,
  maxHoldHours: 24,
  dailyLossPct: 5,
  maxDrawdownPct: 15,
  feePct: 0.4,
};

const LIMITS = {
  budget: [20, 1e7], maxPositions: [1, 6], positionPct: [5, 100], entryProb: [0.2, 0.95], exitProb: [0.02, 0.6],
  stopLossPct: [0.5, 20], takeProfitPct: [0.5, 50], maxHoldHours: [1, 240], dailyLossPct: [1, 50], maxDrawdownPct: [2, 80], feePct: [0, 2],
};

const mem = { candles: {}, pairs: {}, model: null, busy: false, timers: [] };
let S = null;

function fresh(cfg) {
  return { cash: cfg.budget, positions: {}, peak: cfg.budget, day: null, start: cfg.budget, startedAt: Date.now() };
}

function load() {
  const saved = getSetting('bot', null);
  const config = { ...DEFAULT_CONFIG, ...(saved?.config || {}) };
  S = {
    config,
    running: false,
    mode: 'paper',
    paper: fresh(config),
    live: null,
    halted: null,
    signals: {},
    lastDecision: null,
    lastError: null,
    backtest: null,
    modelInfo: null,
    ...(saved || {}),
  };
  S.config = config;
  if (S.mode === 'live' && !kraken.hasKeys()) { S.running = false; S.halted = 'Kraken-Schlüssel fehlen. Bot angehalten.'; }
}

const save = () => setSetting('bot', S);
const ledger = () => (S.mode === 'live' ? S.live : S.paper);
const cfg = () => S.config;
const lastPrice = (sym) => market.price(sym) ?? mem.candles[sym]?.at(-1)?.c;

export function equity(l = ledger()) {
  if (!l) return 0;
  let e = l.cash;
  for (const [sym, p] of Object.entries(l.positions)) e += p.qty * (lastPrice(sym) ?? p.entry);
  return e;
}

// ---------- Daten und Modell ----------

async function loadCandles(sym) {
  const c = BY_SYM[sym];
  const all = await kraken.ohlc(c.kraken, INTERVAL);
  mem.candles[sym] = all.slice(0, -1); // letzte Kerze ist noch nicht abgeschlossen
}

async function updateCandles(sym) {
  const list = mem.candles[sym];
  if (!list?.length) return loadCandles(sym);
  const since = list.at(-1).t;
  const more = (await kraken.ohlc(BY_SYM[sym].kraken, INTERVAL, since)).slice(0, -1);
  let added = 0;
  for (const k of more) if (k.t > list.at(-1).t) { list.push(k); added++; }
  if (list.length > 900) list.splice(0, list.length - 900);
  return added;
}

function dataset(symbols, from = 0, to = 1) {
  const X = [], y = [];
  const thr = (2 * cfg().feePct) / 100 + 0.002;
  for (const sym of symbols) {
    const c = mem.candles[sym];
    if (!c || c.length < WARMUP + HORIZON + 10) continue;
    const f = features(c);
    const a = Math.max(WARMUP, Math.floor(c.length * from)), b = Math.floor(c.length * to);
    for (let i = a; i < b; i++) {
      const l = label(c, i, HORIZON, thr);
      if (l === null || !f[i]) continue;
      X.push(f[i]); y.push(l);
    }
  }
  return { X, y };
}

function retrain() {
  const { X, y } = dataset(cfg().symbols);
  if (X.length < 200) return;
  mem.model = train(X, y);
  S.modelInfo = {
    trainedAt: Date.now(), samples: X.length, base: mem.model.base,
    weights: NAMES.map((n, i) => [n, +mem.model.w[i].toFixed(3)]),
  };
}

// ---------- Regeln (gemeinsam für Rücktest, Simulation und Live) ----------

function exitFor(pos, bar, p, now, c) {
  const sl = pos.entry * (1 - c.stopLossPct / 100);
  const tp = pos.entry * (1 + c.takeProfitPct / 100);
  if (bar.l <= sl) return { reason: 'Stop-Loss', price: Math.min(sl, bar.c) };
  if (bar.h >= tp) return { reason: 'Gewinnziel', price: Math.max(tp, Math.min(bar.c, tp)) };
  if (now - pos.ts >= c.maxHoldHours * 3600e3) return { reason: 'Haltedauer', price: bar.c };
  if (p != null && p < c.exitProb) return { reason: 'Signal schwach', price: bar.c };
  return null;
}

function entriesFor(l, probs, c, eq) {
  const open = Object.keys(l.positions).length;
  const free = c.maxPositions - open;
  if (free <= 0) return [];
  return Object.entries(probs)
    .filter(([sym, p]) => p != null && p >= c.entryProb && !l.positions[sym])
    .sort((a, b) => b[1] - a[1])
    .slice(0, free)
    .map(([sym, p]) => ({ sym, p, eur: Math.min(l.cash, (eq * c.positionPct) / 100) }))
    .filter((e) => e.eur >= MIN_ORDER);
}

function simBuy(l, sym, price, eur, c, ts) {
  const qty = (eur * (1 - c.feePct / 100)) / price;
  l.cash -= eur;
  l.positions[sym] = { qty, entry: price, cost: eur, ts };
  return { qty, cost: eur, fee: (eur * c.feePct) / 100 };
}

function simSell(l, sym, price, c) {
  const pos = l.positions[sym];
  const gross = pos.qty * price;
  const fee = (gross * c.feePct) / 100;
  const proceeds = gross - fee;
  l.cash += proceeds;
  delete l.positions[sym];
  return { qty: pos.qty, cost: proceeds, fee, pnl: proceeds - pos.cost };
}

// Rücktest: Modell nur auf den ersten 60 % trainiert, Handel auf den letzten 40 %
export function runBacktest() {
  const c = cfg();
  const syms = c.symbols.filter((s) => mem.candles[s]?.length > 300);
  if (!syms.length) return null;
  const { X, y } = dataset(syms, 0, 0.6);
  if (X.length < 200) return null;
  const model = train(X, y);
  const bars = {};
  for (const sym of syms) {
    const k = mem.candles[sym], f = features(k);
    for (let i = Math.floor(k.length * 0.6); i < k.length; i++) {
      (bars[k[i].t] ||= {})[sym] = { bar: k[i], p: predict(model, f[i]) };
    }
  }
  const times = Object.keys(bars).map(Number).sort((a, b) => a - b);
  const l = fresh(c);
  let trades = 0, wins = 0, peak = l.cash, maxDd = 0;
  const firstPx = {}, lastPx = {};
  for (const t of times) {
    const now = t * 1000, row = bars[t];
    for (const [sym, r] of Object.entries(row)) { firstPx[sym] ??= r.bar.c; lastPx[sym] = r.bar.c; }
    for (const sym of Object.keys(l.positions)) {
      const r = row[sym];
      if (!r) continue;
      const ex = exitFor(l.positions[sym], r.bar, r.p, now, c);
      if (ex) { const s = simSell(l, sym, ex.price, c); trades++; if (s.pnl > 0) wins++; }
    }
    let eq = l.cash;
    for (const [sym, p] of Object.entries(l.positions)) eq += p.qty * (lastPx[sym] ?? p.entry);
    const probs = Object.fromEntries(Object.entries(row).map(([s, r]) => [s, r.p]));
    for (const e of entriesFor(l, probs, c, eq)) simBuy(l, e.sym, row[e.sym].bar.c, e.eur, c, now);
    peak = Math.max(peak, eq);
    maxDd = Math.max(maxDd, (peak - eq) / peak);
  }
  let end = l.cash;
  for (const [sym, p] of Object.entries(l.positions)) end += p.qty * lastPx[sym];
  const hold = syms.reduce((a, s) => a + (lastPx[s] / firstPx[s] - 1), 0) / syms.length;
  return {
    at: Date.now(), from: times[0] * 1000, to: times.at(-1) * 1000, symbols: syms,
    returnPct: (end / c.budget - 1) * 100, holdPct: hold * 100, trades, winRate: trades ? (wins / trades) * 100 : null, maxDrawdownPct: maxDd * 100,
  };
}

// ---------- Ausführung ----------

async function pairInfo(sym) {
  if (mem.pairs[sym]) return mem.pairs[sym];
  const r = await kraken.assetPairs([BY_SYM[sym].kraken]);
  const p = Object.values(r)[0];
  mem.pairs[sym] = { altname: p.altname, ordermin: +p.ordermin, costmin: +(p.costmin || 0), lot: p.lot_decimals, base: p.base };
  return mem.pairs[sym];
}

const floorTo = (x, d) => Math.floor(x * 10 ** d) / 10 ** d;

async function waitOrder(txid) {
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const r = await kraken.privateCall('QueryOrders', { txid });
    const o = r[txid];
    if (o && (o.status === 'closed' || o.status === 'canceled' || o.status === 'expired')) return o;
  }
  throw new Error('Auftrag ' + txid + ' nicht rechtzeitig ausgeführt');
}

async function liveBuy(sym, eur) {
  const info = await pairInfo(sym);
  const px = lastPrice(sym);
  const bal = await kraken.privateCall('Balance');
  const eurBal = +(bal.ZEUR || bal.EUR || 0);
  if (eurBal < eur) throw new Error(`Zu wenig Euro auf Kraken (${eurBal.toFixed(2)} € statt ${eur.toFixed(2)} €)`);
  const volume = floorTo((eur * (1 - cfg().feePct / 100)) / px, info.lot);
  if (volume < info.ordermin || volume * px < info.costmin) throw new Error('Unter der Mindestmenge von Kraken');
  const r = await kraken.privateCall('AddOrder', { pair: info.altname, type: 'buy', ordertype: 'market', volume: String(volume), oflags: 'fciq' });
  const txid = r.txid[0];
  const o = await waitOrder(txid);
  const qty = +o.vol_exec, cost = +o.cost, fee = +o.fee;
  if (!(qty > 0)) throw new Error('Kauf nicht ausgeführt');
  return { qty, price: cost / qty, cost: cost + fee, fee, txid };
}

async function liveSell(sym, qtyWanted) {
  const info = await pairInfo(sym);
  const bal = await kraken.privateCall('Balance');
  const have = +(bal[info.base] || 0);
  const volume = floorTo(Math.min(qtyWanted, have), info.lot);
  if (volume < info.ordermin) throw new Error('Bestand auf Kraken zu klein zum Verkaufen');
  const r = await kraken.privateCall('AddOrder', { pair: info.altname, type: 'sell', ordertype: 'market', volume: String(volume), oflags: 'fciq' });
  const txid = r.txid[0];
  const o = await waitOrder(txid);
  const qty = +o.vol_exec, cost = +o.cost, fee = +o.fee;
  return { qty, price: cost / qty, proceeds: cost - fee, fee, txid };
}

function record(side, sym, t) {
  db.prepare('INSERT INTO bot_trades (ts, mode, symbol, side, qty, price, cost, fee, pnl, reason, txid) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(Date.now(), S.mode, sym, side, t.qty, t.price, t.cost, t.fee, t.pnl ?? null, t.reason, t.txid ?? null);
}

async function openPosition(sym, eur, reason) {
  const l = ledger(), c = cfg();
  if (S.mode === 'live') {
    const f = await liveBuy(sym, eur);
    l.cash -= f.cost;
    l.positions[sym] = { qty: f.qty, entry: f.price, cost: f.cost, ts: Date.now() };
    record('Kauf', sym, { ...f, cost: f.cost, reason });
  } else {
    const px = lastPrice(sym);
    const r = simBuy(l, sym, px, eur, c, Date.now());
    record('Kauf', sym, { qty: r.qty, price: px, cost: r.cost, fee: r.fee, reason });
  }
  log('bot', `${S.mode === 'live' ? 'LIVE' : 'Simulation'}: Kauf ${sym} für ${eur.toFixed(2)} € (${reason})`);
}

async function closePosition(sym, reason, priceHint) {
  const l = ledger(), c = cfg();
  const pos = l.positions[sym];
  if (!pos) return;
  if (S.mode === 'live') {
    const f = await liveSell(sym, pos.qty);
    l.cash += f.proceeds;
    delete l.positions[sym];
    record('Verkauf', sym, { qty: f.qty, price: f.price, cost: f.proceeds, fee: f.fee, pnl: f.proceeds - pos.cost, reason, txid: f.txid });
  } else {
    const px = priceHint ?? lastPrice(sym);
    const r = simSell(l, sym, px, c);
    record('Verkauf', sym, { qty: r.qty, price: px, cost: r.cost, fee: r.fee, pnl: r.pnl, reason });
  }
  log('bot', `${S.mode === 'live' ? 'LIVE' : 'Simulation'}: Verkauf ${sym} (${reason})`);
}

function guard() {
  const l = ledger(), c = cfg();
  const eq = equity(l);
  const today = new Date().toISOString().slice(0, 10);
  if (!l.day || l.day.date !== today) l.day = { date: today, start: eq };
  l.peak = Math.max(l.peak || eq, eq);
  if (eq < l.peak * (1 - c.maxDrawdownPct / 100)) {
    S.running = false;
    S.halted = `Notbremse: ${c.maxDrawdownPct} % unter dem Höchststand. Bot gestoppt.`;
    log('bot', S.halted);
    return false;
  }
  if (eq < l.day.start * (1 - c.dailyLossPct / 100)) {
    S.halted = `Tagesverlust über ${c.dailyLossPct} %. Keine neuen Käufe bis morgen.`;
    return 'no-entries';
  }
  if (S.halted?.startsWith('Tagesverlust')) S.halted = null;
  return true;
}

async function checkStops() {
  if (!S.running || mem.busy) return;
  const l = ledger();
  if (!l || !Object.keys(l.positions).length) return;
  mem.busy = true;
  try {
    for (const [sym, pos] of Object.entries(l.positions)) {
      const px = market.price(sym);
      if (!px) continue;
      const ex = exitFor(pos, { c: px, h: px, l: px }, null, Date.now(), cfg());
      if (ex && ex.reason !== 'Signal schwach') await closePosition(sym, ex.reason, px);
    }
    guard();
  } catch (e) {
    S.lastError = `${new Date().toISOString()} ${e.message}`;
    log('bot-fehler', e.message);
  } finally {
    mem.busy = false;
    save();
  }
}

async function decide() {
  const c = cfg();
  const probs = {};
  for (const sym of c.symbols) {
    const k = mem.candles[sym];
    if (!k?.length) continue;
    const f = features(k);
    probs[sym] = predict(mem.model, f.at(-1));
    S.signals[sym] = { p: probs[sym], price: k.at(-1).c, at: k.at(-1).t * 1000 };
  }
  S.lastDecision = Date.now();
  if (!S.running || mem.busy) return;
  mem.busy = true;
  try {
    const l = ledger();
    for (const sym of Object.keys(l.positions)) {
      const px = lastPrice(sym);
      const ex = exitFor(l.positions[sym], { c: px, h: px, l: px }, probs[sym], Date.now(), c);
      if (ex) await closePosition(sym, ex.reason);
    }
    const ok = guard();
    if (ok === true) {
      for (const e of entriesFor(l, probs, c, equity(l))) {
        await openPosition(e.sym, e.eur, `Signal ${(e.p * 100).toFixed(0)} %`);
      }
    }
  } catch (e) {
    S.lastError = `${new Date().toISOString()} ${e.message}`;
    log('bot-fehler', e.message);
  } finally {
    mem.busy = false;
    snapshot();
    save();
  }
}

function snapshot() {
  const ts = Math.floor(Date.now() / (INTERVAL * 60e3)) * INTERVAL * 60e3;
  db.prepare('INSERT OR REPLACE INTO bot_equity (ts, mode, equity) VALUES (?, ?, ?)').run(ts, S.mode, equity());
}

async function tick() {
  let added = 0;
  for (const sym of cfg().symbols) {
    try { added += (await updateCandles(sym)) || 0; } catch (e) { S.lastError = `${new Date().toISOString()} Kurse ${sym}: ${e.message}`; }
    await new Promise((r) => setTimeout(r, 300));
  }
  if (added) await decide();
}

// ---------- Steuerung ----------

export async function init() {
  load();
  for (const sym of cfg().symbols) {
    try { await loadCandles(sym); } catch (e) { log('bot-fehler', `Kurse ${sym}: ${e.message}`); }
    await new Promise((r) => setTimeout(r, 400));
  }
  retrain();
  S.backtest = runBacktest();
  await decide();
  save();
  mem.timers.push(setInterval(tick, 60e3), setInterval(checkStops, 15e3), setInterval(() => { retrain(); save(); }, 60 * 60e3), setInterval(() => { S.backtest = runBacktest(); save(); }, 6 * 60 * 60e3));
  mem.timers.forEach((t) => t.unref());
}

export function status() {
  const l = ledger();
  const eq = equity(l);
  return {
    running: S.running, mode: S.mode, halted: S.halted, lastError: S.lastError, lastDecision: S.lastDecision,
    keys: kraken.hasKeys(), config: S.config, limits: LIMITS,
    ledger: l && {
      cash: l.cash, equity: eq, start: l.start, startedAt: l.startedAt, peak: l.peak, day: l.day,
      positions: Object.entries(l.positions).map(([sym, p]) => ({ sym, ...p, price: lastPrice(sym), value: p.qty * (lastPrice(sym) ?? p.entry) })),
    },
    signals: S.signals, model: S.modelInfo, backtest: S.backtest,
    trades: db.prepare('SELECT * FROM bot_trades WHERE mode = ? ORDER BY id DESC LIMIT 60').all(S.mode),
    equity: db.prepare('SELECT ts, equity FROM bot_equity WHERE mode = ? ORDER BY ts DESC LIMIT 700').all(S.mode).reverse(),
    stats: db.prepare("SELECT COUNT(*) AS sells, SUM(CASE WHEN pnl > 0 THEN 1 ELSE 0 END) AS wins, SUM(pnl) AS pnl, SUM(fee) AS fees FROM bot_trades WHERE mode = ? AND side = 'Verkauf'").get(S.mode),
  };
}

export function setConfig(input) {
  if (S.running) throw new Error('Bitte den Bot zuerst anhalten.');
  const next = { ...S.config };
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    if (input[k] === undefined) continue;
    const v = Number(input[k]);
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`Wert für ${k} muss zwischen ${lo} und ${hi} liegen.`);
    next[k] = v;
  }
  if (Array.isArray(input.symbols)) {
    const syms = input.symbols.filter((s) => BY_SYM[s]);
    if (!syms.length) throw new Error('Mindestens eine Kryptowährung wählen.');
    next.symbols = [...new Set(syms)];
  }
  if (next.exitProb >= next.entryProb) throw new Error('Die Verkaufsschwelle muss unter der Kaufschwelle liegen.');
  const budgetChanged = next.budget !== S.config.budget;
  S.config = next;
  const l = ledger();
  if (budgetChanged && l && !Object.keys(l.positions).length) {
    const diff = next.budget - (l.start ?? next.budget);
    l.cash += diff; l.start = next.budget; l.peak = Math.max(l.cash, 0); l.day = null;
  }
  save();
  return status();
}

export async function setRunning(on) {
  if (on && S.mode === 'live' && !kraken.hasKeys()) throw new Error('Für den Live-Handel fehlen KRAKEN_API_KEY und KRAKEN_API_SECRET in Railway.');
  S.running = Boolean(on);
  if (on) { S.halted = null; ledger().peak = equity(); ledger().day = null; }
  log('bot', on ? `Bot gestartet (${S.mode === 'live' ? 'LIVE' : 'Simulation'})` : 'Bot angehalten');
  save();
  if (on) await decide();
  return status();
}

export function setMode(mode) {
  if (S.running) throw new Error('Bitte den Bot zuerst anhalten.');
  if (mode === 'live') {
    if (!kraken.hasKeys()) throw new Error('Für den Live-Handel fehlen KRAKEN_API_KEY und KRAKEN_API_SECRET in Railway.');
    if (!S.live) S.live = fresh(S.config);
  } else if (mode !== 'paper') throw new Error('Unbekannter Modus');
  S.mode = mode;
  log('bot', `Modus: ${mode === 'live' ? 'LIVE mit echtem Geld' : 'Simulation'}`);
  save();
  return status();
}

export function resetLedger() {
  if (S.running) throw new Error('Bitte den Bot zuerst anhalten.');
  const l = ledger();
  if (S.mode === 'live' && l && Object.keys(l.positions).length) throw new Error('Im Live-Modus gibt es noch offene Positionen. Erst schließen.');
  if (S.mode === 'live') S.live = fresh(S.config); else S.paper = fresh(S.config);
  db.prepare('DELETE FROM bot_equity WHERE mode = ?').run(S.mode);
  if (S.mode === 'paper') db.prepare('DELETE FROM bot_trades WHERE mode = ?').run('paper');
  S.halted = null;
  save();
  return status();
}

export async function closeAll() {
  if (mem.busy) throw new Error('Der Bot arbeitet gerade. Bitte gleich noch einmal.');
  mem.busy = true;
  try {
    for (const sym of Object.keys(ledger().positions)) await closePosition(sym, 'Von Hand geschlossen');
  } finally { mem.busy = false; snapshot(); save(); }
  return status();
}

// Prüft die Kraken-Schlüssel, ohne zu handeln (validate=true)
export async function testConnection() {
  if (!kraken.hasKeys()) return { ok: false, text: 'KRAKEN_API_KEY und KRAKEN_API_SECRET sind in Railway nicht gesetzt.' };
  try {
    const bal = await kraken.privateCall('Balance');
    const info = await pairInfo('BTC');
    await kraken.privateCall('AddOrder', { pair: info.altname, type: 'buy', ordertype: 'market', volume: String(info.ordermin), validate: 'true' });
    const eur = +(bal.ZEUR || bal.EUR || 0);
    return { ok: true, text: `Verbindung steht. Guthaben auf Kraken: ${eur.toFixed(2)} €. Testauftrag geprüft, nichts gekauft.`, eur };
  } catch (e) {
    return { ok: false, text: 'Kraken meldet: ' + e.message };
  }
}

export function stopTimers() { mem.timers.forEach(clearInterval); }
export const _test = { mem, load: () => load(), state: () => S, exitFor, entriesFor };
