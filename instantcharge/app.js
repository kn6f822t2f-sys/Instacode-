/* instantcharge – Demo. Alles läuft im Browser mit Spielgeld auf einem simulierten Markt.
   Aufbau: Markt-Simulation → Modell (Online-Lernen) → Bot (handelt nur die Bot-Wallet) → Oberfläche. */
"use strict";

const COINS = [
  { id: "BTC", name: "Bitcoin", start: 92000, vol: 0.0016, color: "#F7931A" },
  { id: "ETH", name: "Ethereum", start: 3300, vol: 0.0020, color: "#8C9EFF" },
  { id: "SOL", name: "Solana", start: 190, vol: 0.0028, color: "#14F195" },
  { id: "XRP", name: "XRP", start: 2.1, vol: 0.0026, color: "#9AA4B2" },
  { id: "ADA", name: "Cardano", start: 0.85, vol: 0.0027, color: "#4C8DFF" },
  { id: "DOGE", name: "Dogecoin", start: 0.31, vol: 0.0032, color: "#E1B303" },
];
const COIN = Object.fromEntries(COINS.map(c => [c.id, c]));

// Gebühren sind Beispielwerte für die Demo.
const PAYS = [
  { id: "bal", name: "EUR-Guthaben", fee: 0, note: "sofort" },
  { id: "card", name: "Kredit- oder Debitkarte", fee: 0.018, note: "sofort", logos: ["visa", "mastercard"] },
  { id: "apple", name: "Apple Pay", fee: 0.018, note: "sofort", logos: ["apple-pay"] },
  { id: "google", name: "Google Pay", fee: 0.018, note: "sofort", logos: ["google-pay"] },
  { id: "paypal", name: "PayPal", fee: 0.025, note: "sofort", logos: ["paypal"] },
  { id: "sepa", name: "SEPA-Überweisung", fee: 0, note: "1 Werktag", logos: ["sepa"] },
  { id: "klarna", name: "Klarna", fee: 0.015, note: "sofort", logos: ["klarna"] },
  { id: "revolut", name: "Revolut Pay", fee: 0.01, note: "sofort", logos: ["revolut"] },
  { id: "amazon", name: "Amazon Pay", fee: 0.02, note: "sofort", logos: ["amazon-pay"] },
  { id: "amex", name: "American Express", fee: 0.025, note: "sofort", logos: ["amex"] },
];
const PAY = Object.fromEntries(PAYS.map(p => [p.id, p]));
const PAYOUT = ["sepa", "paypal", "card"];
const TRADE_FEE = 0.005;   // Kauf/Verkauf über die Seite
const BOT_FEE = 0.002;     // je Bot-Trade

const PROFILES = {
  low:  { name: "Vorsichtig", entry: 0.62, exit: 0.48, size: 0.15, sl: 0.015, tp: 0.03, dd: 0.05 },
  mid:  { name: "Ausgewogen", entry: 0.58, exit: 0.47, size: 0.25, sl: 0.025, tp: 0.05, dd: 0.10 },
  high: { name: "Offensiv",   entry: 0.55, exit: 0.45, size: 0.40, sl: 0.04,  tp: 0.08, dd: 0.20 },
};

/* ---------- Helfer ---------- */
const $ = id => document.getElementById(id);
const fmtEur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const eur = n => fmtEur.format(Math.abs(n) < 0.005 ? 0 : n);
const signed = n => (n > 0.005 ? "+" : "") + eur(n);
const num = (n, d = 2) => n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const price = p => p >= 100 ? eur(p) : num(p, p >= 1 ? 3 : 4) + " €";
const qty = q => num(q, q >= 100 ? 2 : q >= 1 ? 4 : 6);
const pct = x => (x > 0 ? "+" : "") + num(x * 100, 2) + " %";
const cls = x => x > 0 ? "up" : x < 0 ? "down" : "";
const parseAmt = s => { const v = parseFloat(String(s).replace(/\s/g, "").replace(/\./g, "").replace(",", ".")); return isFinite(v) ? v : NaN; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const time = t => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

let toastT;
function toast(msg) {
  const el = $("toast"); el.textContent = msg; el.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 3200);
}

/* ---------- Zustand ---------- */
const KEY = "instantcharge-demo-v2";
const fresh = () => ({
  main: { eur: 0, coins: {} },
  bot: { eur: 0, pos: {}, trades: [], pnlHist: [], net: 0, peak: 0, running: false, profile: "mid",
         enabled: Object.fromEntries(COINS.map(c => [c.id, true])), notice: "" },
  txs: [], prices: {},
});
let S = fresh();
try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && raw.main && raw.bot) S = Object.assign(fresh(), raw); } catch { /* neu starten */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* voll oder gesperrt */ } };

/* ---------- Markt-Simulation ---------- */
const HIST = 300, DRIFT = 0.15; // schwache Trends: der Markt bleibt überwiegend Zufall
const M = {}; // id -> { h: Schlusskurse je Takt, last: aktueller Kurs, open: Kurs vor 24 h }
let LIVE = false, lastUpdate = 0; // LIVE: echte Kurse, ein Takt = 1 Minute. Sonst Simulation, ein Takt = 1 Sekunde.
function step(c) {
  const m = M[c.id];
  if (--m.left <= 0) { m.mu = [-DRIFT, 0, 0, DRIFT][Math.floor(Math.random() * 4)] * c.vol; m.left = 60 + Math.floor(Math.random() * 180); }
  const p = m.h[m.h.length - 1] * Math.exp(m.mu + c.vol * gauss());
  bar(c.id, p); m.open = m.h[Math.max(0, m.h.length - 121)];
}
function bar(id, p) { const m = M[id]; m.h.push(p); if (m.h.length > HIST) m.h.shift(); m.last = p; }
const P = id => M[id].last;

/* ---------- Echte Kurse (öffentliche Marktdaten von Binance, EUR-Paare) ---------- */
const API = "https://data-api.binance.vision/api/v3/";
const SYM = id => id + "EUR";
async function getJson(path) {
  const r = await fetch(API + path, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
async function pollPrices() {
  const rows = await getJson("ticker/24hr?type=MINI&symbols=" + encodeURIComponent(JSON.stringify(COINS.map(c => SYM(c.id)))));
  for (const r of rows) { const m = M[r.symbol.slice(0, -3)], p = +r.lastPrice; if (m && p > 0) { m.last = p; m.open = +r.openPrice || p; } }
  lastUpdate = Date.now();
}
async function loadLive() {
  const all = await Promise.all(COINS.map(c => getJson(`klines?symbol=${SYM(c.id)}&interval=1m&limit=1000`)));
  const closes = all.map(k => k.slice(0, -1).map(r => +r[4])), n = Math.min(...closes.map(a => a.length));
  if (n < 200) throw new Error("zu wenig Verlauf");
  COINS.forEach(c => M[c.id] = { h: [], last: 0, open: 0 });
  for (let i = 0; i < n; i++) { T++; COINS.forEach((c, k) => { bar(c.id, closes[k][closes[k].length - n + i]); learn(c.id, T); }); }
  await pollPrices();
}

/* ---------- Modell: logistische Regression, lernt laufend ---------- */
let HORIZON = 6; const LR = 0.004, DECAY = 0.9999;
const model = { w: [0, 0, 0, 0, 0, 0], hits: [], pending: {}, p: {} };
COINS.forEach(c => { model.pending[c.id] = []; model.p[c.id] = 0.5; });
const sigmoid = z => 1 / (1 + Math.exp(-z));
const clamp = (x, a = -3, b = 3) => Math.max(a, Math.min(b, x));

function features(h) {
  const n = h.length; if (n < 32) return null;
  const ret = k => Math.log(h[n - 1] / h[n - 1 - k]);
  let s = 0, s2 = 0, up = 0, dn = 0;
  for (let i = n - 30; i < n; i++) { const r = Math.log(h[i] / h[i - 1]); s += r; s2 += r * r; if (i >= n - 14) r > 0 ? up += r : dn -= r; }
  const sd = Math.sqrt(Math.max(s2 / 30 - (s / 30) ** 2, 1e-12));
  let e8 = h[n - 30], e21 = h[n - 30];
  for (let i = n - 29; i < n; i++) { e8 += (h[i] - e8) * (2 / 9); e21 += (h[i] - e21) * (2 / 22); }
  const rsi = up + dn > 0 ? up / (up + dn) : 0.5;
  return [1, clamp(ret(3) / (sd * 1.73)), clamp(ret(10) / (sd * 3.16)), clamp(ret(30) / (sd * 5.48)), (rsi - 0.5) * 2, clamp((e8 - e21) / h[n - 1] / sd)];
}
function learn(id, t) {
  const h = M[id].h, q = model.pending[id], now = h[h.length - 1];
  while (q.length && q[0].t + HORIZON <= t) {
    const s = q.shift(), y = now > s.price ? 1 : 0;
    for (let i = 0; i < model.w.length; i++) model.w[i] = model.w[i] * DECAY + LR * (y - s.p) * s.x[i];
    if (Math.abs(s.p - 0.5) > 0.03) { model.hits.push((s.p > 0.5) === (y === 1) ? 1 : 0); if (model.hits.length > 300) model.hits.shift(); }
  }
  const x = features(h); if (!x) return;
  const p = sigmoid(x.reduce((a, v, i) => a + v * model.w[i], 0));
  model.p[id] = p; q.push({ t, x, p, price: now });
}

/* ---------- Bot ---------- */
const botPosValue = () => Object.entries(S.bot.pos).reduce((a, [id, p]) => a + p.qty * P(id), 0);
const botEquity = () => S.bot.eur + botPosValue();
const botPnl = () => botEquity() - S.bot.net;

let MIN_HOLD = 30, COOLDOWN = 60; const cool = {}; // gegen Hin-und-her-Handeln, das nur Gebühren kostet
function botTrade(id, side, reason) {
  const b = S.bot, p = P(id);
  if (side === "buy") {
    const stake = Math.min(b.eur, botEquity() * PROFILES[b.profile].size);
    if (stake < 10) return;
    const q = stake * (1 - BOT_FEE) / p;
    b.eur -= stake; b.pos[id] = { qty: q, entry: p, cost: stake, t: T };
    b.trades.unshift({ t: Date.now(), id, side, eur: stake, price: p, reason });
  } else {
    const pos = b.pos[id]; if (!pos) return;
    const out = pos.qty * p * (1 - BOT_FEE);
    b.eur += out; delete b.pos[id]; cool[id] = T + COOLDOWN;
    b.trades.unshift({ t: Date.now(), id, side, eur: out, price: p, reason, pnl: out - pos.cost });
  }
  if (b.trades.length > 200) b.trades.length = 200;
  dirty.trades = true;
}
function botCloseAll(reason) { Object.keys(S.bot.pos).forEach(id => botTrade(id, "sell", reason)); }
function botStop(notice) { S.bot.running = false; S.bot.notice = notice || ""; }

// Signale: einmal je Takt, wenn ein neuer Schlusskurs da ist.
function botSignals() {
  const b = S.bot; if (!b.running) return;
  const pr = PROFILES[b.profile];
  for (const c of COINS) {
    const pos = b.pos[c.id], p = model.p[c.id];
    if (pos) { if (p < pr.exit && T - (pos.t || 0) >= MIN_HOLD) botTrade(c.id, "sell", "Signal gedreht"); }
    else if (b.enabled[c.id] && p > pr.entry && T >= (cool[c.id] || 0)) botTrade(c.id, "buy", "Signal " + num(p * 100, 0) + " %");
  }
}
// Grenzen: bei jedem neuen Kurs.
function botRisk() {
  const b = S.bot; if (!b.running) return;
  const pr = PROFILES[b.profile];
  for (const c of COINS) {
    const pos = b.pos[c.id]; if (!pos) continue;
    const g = P(c.id) / pos.entry - 1;
    if (g <= -pr.sl) botTrade(c.id, "sell", "Stop-Loss");
    else if (g >= pr.tp) botTrade(c.id, "sell", "Gewinnziel erreicht");
    else if (!b.enabled[c.id]) botTrade(c.id, "sell", "Coin abgeschaltet");
  }
  const pnl = botPnl(); b.peak = Math.max(b.peak, pnl);
  if (b.net > 0 && (b.peak - pnl) / b.net >= pr.dd) {
    botCloseAll("Notbremse");
    botStop("Notbremse ausgelöst: Die Bot-Wallet ist um mehr als " + num(pr.dd * 100, 0) + " % gefallen. Alle Positionen sind geschlossen, der Bot ist aus.");
    toast("Notbremse ausgelöst. Der Bot ist aus.");
  }
}

/* ---------- Zeit ---------- */
let T = 0;
const dirty = { trades: true, txs: true, holdings: true };
function track(every) {
  const b = S.bot;
  if (T2 % every === 0 && (b.net > 0 || b.pnlHist.length)) { b.pnlHist.push(+botPnl().toFixed(2)); if (b.pnlHist.length > 720) b.pnlHist.shift(); }
  if (T2 % 5 === 0) save();
}
let T2 = 0, curMin = 0;
// Simulation: jede Sekunde ein Takt.
function tick(live) {
  T++;
  for (const c of COINS) { step(c); learn(c.id, T); }
  if (!live) return;
  T2++; botRisk(); botSignals();
  COINS.forEach(c => S.prices[c.id] = P(c.id));
  track(1); render();
}
// Echte Kurse: jede Sekunde Grenzen prüfen, jede volle Minute ein Takt mit neuen Signalen.
const stale = () => LIVE && Date.now() - lastUpdate > 20000;
function liveTick() {
  T2++;
  if (T2 % 3 === 0) pollPrices().catch(() => {});
  if (!stale()) {
    botRisk();
    const min = Math.floor(Date.now() / 60000);
    if (min !== curMin) { curMin = min; T++; for (const c of COINS) { bar(c.id, P(c.id)); learn(c.id, T); } botSignals(); }
    track(10);
  }
  render();
}

/* ---------- Diagramme ---------- */
function chart(cv, data, color, opts = {}) {
  const w = cv.clientWidth, h = cv.clientHeight || +cv.getAttribute("height"); if (!w) return;
  const d = window.devicePixelRatio || 1;
  if (cv.width !== w * d || cv.height !== h * d) { cv.width = w * d; cv.height = h * d; }
  const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  if (data.length < 2) {
    if (opts.empty) { g.fillStyle = "#7D8592"; g.font = "14px Geist, sans-serif"; g.textAlign = "center"; g.fillText(opts.empty, w / 2, h / 2); }
    return;
  }
  let lo = Math.min(...data), hi = Math.max(...data);
  if (opts.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const pad = opts.pad ?? 6, X = i => i / (data.length - 1) * w, Y = v => pad + (1 - (v - lo) / (hi - lo)) * (h - 2 * pad);
  if (opts.zero) { g.strokeStyle = "rgba(255,255,255,.18)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); g.setLineDash([]); }
  g.beginPath(); data.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
  g.strokeStyle = color; g.lineWidth = opts.lw || 2; g.lineJoin = "round"; g.stroke();
  if (opts.fill) {
    g.lineTo(w, h); g.lineTo(0, h); g.closePath();
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, color + "40"); gr.addColorStop(1, color + "00");
    g.fillStyle = gr; g.fill();
  }
}

/* ---------- Oberfläche: einmal aufbauen ---------- */
const UI = { side: "buy", coin: "BTC", pay: "card" };

function payHtml(list, name, selected) {
  return list.map(id => {
    const p = PAY[id];
    const lg = p.logos ? `<span class="lg"><img src="pay/${p.logos[0]}.svg" alt=""></span>` : `<span class="lg eur">€</span>`;
    const fee = p.fee ? num(p.fee * 100, 1) + " % Gebühr" : "keine Gebühr";
    return `<label class="pay"><input type="radio" name="${name}" value="${id}"${id === selected ? " checked" : ""}>${lg}<span>${p.name}<small>${fee}, ${p.note}</small></span></label>`;
  }).join("");
}

function build() {
  $("ticker").innerHTML = [0, 1].map(() => COINS.map(c => `<span><b>${c.id}</b><span class="mono" data-tp="${c.id}"></span><span class="mono" data-tc="${c.id}"></span></span>`).join("")).join("");
  $("coinChips").innerHTML = COINS.map(c => `<button type="button" class="chip" data-coin="${c.id}"><span class="dot" style="background:${c.color}"></span>${c.id}</button>`).join("");
  $("quick").innerHTML = [50, 100, 250, 1000].map(v => `<button type="button" data-q="${v}">${v} €</button>`).join("");
  $("pays").innerHTML = payHtml(PAYS.map(p => p.id), "pay", UI.pay);
  $("market").innerHTML = COINS.map(c => `<tr>
    <td><div class="coin"><span class="dot" style="background:${c.color}"></span><span>${c.name} <small>${c.id}</small></span></div></td>
    <td class="r" data-mp="${c.id}"></td><td class="r" data-mc="${c.id}"></td>
    <td class="hide-s"><canvas data-ms="${c.id}" height="32"></canvas></td>
    <td class="r"><button class="btn btn-sm" data-buy="${c.id}">Kaufen</button></td></tr>`).join("");
  $("signals").innerHTML = COINS.map(c => `<div class="sig">
    <span class="dot" style="background:${c.color}"></span>
    <span><b>${c.id}</b> <span class="muted small" data-ss="${c.id}"></span></span>
    <label class="switch"><input type="checkbox" data-en="${c.id}" aria-label="${c.name} vom Bot handeln lassen"${S.bot.enabled[c.id] ? " checked" : ""}><i></i></label>
    <div class="bar"><i data-sb="${c.id}"></i></div></div>`).join("");
  $("profiles").innerHTML = Object.entries(PROFILES).map(([k, p]) => `<button type="button" role="radio" data-prof="${k}">${p.name}</button>`).join("");
}

/* ---------- Oberfläche: laufend aktualisieren ---------- */
const all = sel => document.querySelectorAll(sel);
const set = (el, text, c) => { if (el.textContent !== text) el.textContent = text; if (c !== undefined) el.className = c; };

function render() {
  const b = S.bot;
  for (const c of COINS) {
    const h = M[c.id].h, p = P(c.id), ch = p / M[c.id].open - 1;
    all(`[data-tp="${c.id}"]`).forEach(e => set(e, price(p)));
    all(`[data-tc="${c.id}"]`).forEach(e => set(e, pct(ch), "mono " + cls(ch)));
    set(document.querySelector(`[data-mp="${c.id}"]`), price(p));
    set(document.querySelector(`[data-mc="${c.id}"]`), pct(ch), "r " + cls(ch));
    chart(document.querySelector(`[data-ms="${c.id}"]`), h.slice(-120).concat(p), p >= h[Math.max(0, h.length - 120)] ? "#3DDC97" : "#FF6B81", { lw: 1.5, pad: 3 });
    const s = model.p[c.id], pos = b.pos[c.id], bar = document.querySelector(`[data-sb="${c.id}"]`);
    bar.style.width = (s * 100).toFixed(0) + "%";
    bar.style.background = s > 0.55 ? "#3DDC97" : s < 0.45 ? "#FF6B81" : "#7D8592";
    set(document.querySelector(`[data-ss="${c.id}"]`),
      pos ? "Position offen, " + pct(P(c.id) / pos.entry - 1) : num(s * 100, 0) + " % für steigend");
  }
  set($("demoBar"), !LIVE ? "Demo mit Spielgeld. Die Kurse sind simuliert, weil gerade keine echten Kurse erreichbar sind. Es fließt kein echtes Geld."
    : stale() ? "Keine Verbindung zu den Kursen. Der Bot wartet, bis wieder Kurse kommen."
    : "Echte Kurse von Binance, Stand " + time(lastUpdate) + ". Gehandelt wird mit Spielgeld, es fließt kein echtes Geld.");
  // Hero
  set($("heroPrice"), price(P("BTC")));
  chart($("heroChart"), M.BTC.h.slice(-180).concat(P("BTC")), "#C8FF3E", { fill: true });
  const hp = model.p.BTC;
  $("heroBar").style.left = (hp * 100).toFixed(0) + "%";
  set($("heroConf"), num(hp * 100, 0) + " % für steigend");
  set($("heroStatus"), b.running ? "Bot läuft" : "Bot aus", "pill" + (b.running ? " on" : ""));
  // Bot
  const eq = botEquity(), pnl = botPnl();
  set($("botEquity"), eur(eq));
  set($("botPnl"), signed(pnl), "mono " + cls(Math.round(pnl * 100)));
  set($("heroPnl"), signed(pnl), "mono " + cls(Math.round(pnl * 100)));
  set($("botPnlPct"), b.net > 0 ? "(" + pct(pnl / b.net) + ")" : "");
  set($("botFree"), eur(b.eur)); set($("botInPos"), eur(botPosValue()));
  const sells = b.trades.filter(t => t.side === "sell");
  set($("botCount"), String(b.trades.length));
  set($("botWin"), sells.length ? num(sells.filter(t => t.pnl > 0).length / sells.length * 100, 0) + " %" : "–");
  set($("botAcc"), model.hits.length > 30 ? num(model.hits.reduce((a, v) => a + v, 0) / model.hits.length * 100, 0) + " %" : "–");
  const tg = $("botToggle"); set(tg, b.running ? "Bot pausieren" : "Bot starten", "btn btn-acc" + (b.running ? " is-on" : ""));
  tg.setAttribute("aria-pressed", b.running);
  $("botNotice").hidden = !b.notice; set($("botNotice"), b.notice);
  chart($("botChart"), b.pnlHist, pnl >= 0 ? "#3DDC97" : "#FF6B81", { fill: true, zero: true, empty: "Hier erscheint das Ergebnis der Bot-Wallet, sobald Geld darin liegt." });
  all("[data-prof]").forEach(e => { const on = e.dataset.prof === b.profile; e.classList.toggle("on", on); e.setAttribute("aria-checked", on); });
  const pr = PROFILES[b.profile];
  const info = `<div><dt>Einsatz je Position</dt><dd>${num(pr.size * 100, 0)} % der Bot-Wallet</dd></div>
    <div><dt>Stop-Loss je Position</dt><dd>${num(pr.sl * 100, 1)} %</dd></div>
    <div><dt>Gewinnziel je Position</dt><dd>${num(pr.tp * 100, 1)} %</dd></div>
    <div><dt>Kauft ab Signal</dt><dd>${num(pr.entry * 100, 0)} %</dd></div>
    <div><dt>Notbremse bei Rückgang</dt><dd>${num(pr.dd * 100, 0)} %</dd></div>`;
  if ($("profileInfo").dataset.k !== b.profile) { $("profileInfo").innerHTML = info; $("profileInfo").dataset.k = b.profile; }
  if (dirty.trades) {
    dirty.trades = false;
    $("botTrades").innerHTML = b.trades.length ? b.trades.slice(0, 40).map(t => `<tr><td class="mono">${time(t.t)}</td><td>${t.id}</td>
      <td><span class="tag ${t.side}">${t.side === "buy" ? "Kauf" : "Verkauf"}</span></td><td class="r">${eur(t.eur)}</td><td class="r">${price(t.price)}</td>
      <td class="r ${t.pnl == null ? "" : cls(t.pnl)}">${t.pnl == null ? "" : signed(t.pnl)}</td><td class="muted">${t.reason}</td></tr>`).join("")
      : `<tr><td colspan="7" class="muted">Noch keine Trades. Lade die Bot-Wallet auf und starte den Bot.</td></tr>`;
  }
  // Wallet
  set($("topEur"), eur(S.main.eur));
  const held = COINS.filter(c => S.main.coins[c.id] > 1e-9);
  set($("walTotal"), eur(S.main.eur + held.reduce((a, c) => a + S.main.coins[c.id] * P(c.id), 0)));
  const hk = held.map(c => c.id).join();
  if (dirty.holdings || $("holdings").dataset.k !== hk) {
    dirty.holdings = false; $("holdings").dataset.k = hk;
    $("holdings").innerHTML = `<tr><td>Euro-Guthaben</td><td class="r"></td><td class="r" data-hv="EUR"></td></tr>` +
      held.map(c => `<tr><td><div class="coin"><span class="dot" style="background:${c.color}"></span>${c.name}</div></td><td class="r" data-hq="${c.id}"></td><td class="r" data-hv="${c.id}"></td></tr>`).join("");
  }
  set(document.querySelector('[data-hv="EUR"]'), eur(S.main.eur));
  held.forEach(c => { set(document.querySelector(`[data-hq="${c.id}"]`), qty(S.main.coins[c.id]) + " " + c.id); set(document.querySelector(`[data-hv="${c.id}"]`), eur(S.main.coins[c.id] * P(c.id))); });
  if (dirty.txs) {
    dirty.txs = false;
    $("txs").innerHTML = S.txs.length ? S.txs.slice(0, 60).map(t => `<li><span>${t.text}<small>${new Date(t.t).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}${t.sub ? " · " + t.sub : ""}</small></span><b class="mono ${cls(t.eur)}">${signed(t.eur)}</b></li>`).join("")
      : `<li class="muted">Noch keine Buchungen.</li>`;
  }
  renderQuote();
}

/* ---------- Kaufen / Verkaufen ---------- */
function quote() {
  const amt = parseAmt($("amt").value), p = P(UI.coin), buy = UI.side === "buy";
  const payFee = buy ? PAY[UI.pay].fee : 0;
  const fee = amt > 0 ? amt * (TRADE_FEE + payFee) : 0;
  let err = "";
  if (!(amt > 0)) err = "Gib einen Betrag ein, zum Beispiel 100.";
  else if (amt < 10) err = "Der kleinste Betrag ist 10 €.";
  else if (buy && amt > 50000) err = "Pro Kauf sind höchstens 50.000 € möglich.";
  else if (buy && UI.pay === "bal" && amt > S.main.eur + 0.005) err = "Dein Guthaben reicht nicht (" + eur(S.main.eur) + "). Zahl ein oder nimm eine andere Zahlungsart.";
  else if (!buy && amt > (S.main.coins[UI.coin] || 0) * p + 0.005) err = "So viel " + UI.coin + " hast du nicht. Du kannst höchstens " + eur((S.main.coins[UI.coin] || 0) * p) + " verkaufen.";
  return { amt, p, buy, fee, payFee, err, q: buy ? (amt - fee) / p : amt / p, out: amt - fee };
}
function renderQuote() {
  const q = quote(), ok = q.amt > 0;
  $("quote").innerHTML = `<div><dt>Kurs ${UI.coin}</dt><dd>${price(q.p)}</dd></div>
    <div><dt>Gebühr (${num((TRADE_FEE + q.payFee) * 100, 1)} %)</dt><dd>${ok ? eur(q.fee) : "–"}</dd></div>
    <div class="total"><dt>${q.buy ? "Du bekommst etwa" : "Gutschrift auf dein Guthaben"}</dt><dd>${ok ? (q.buy ? qty(q.q) + " " + UI.coin : eur(q.out)) : "–"}</dd></div>`;
}
function renderTradeForm() {
  const buy = UI.side === "buy";
  all("[data-side]").forEach(e => { e.classList.toggle("on", e.dataset.side === UI.side); e.setAttribute("aria-selected", e.dataset.side === UI.side); });
  all("[data-coin]").forEach(e => e.classList.toggle("on", e.dataset.coin === UI.coin));
  $("payBlock").hidden = !buy; $("amtMax").hidden = buy; $("quick").hidden = !buy;
  $("amtLabel").textContent = buy ? "Betrag in Euro" : "Verkaufswert in Euro";
  $("tradeBtn").textContent = (buy ? "Kaufen: " : "Verkaufen: ") + COIN[UI.coin].name;
  $("tradeErr").textContent = ""; renderQuote();
}
function addTx(text, eurDelta, sub) { S.txs.unshift({ t: Date.now(), text, eur: eurDelta, sub }); if (S.txs.length > 200) S.txs.length = 200; dirty.txs = true; }

function submitTrade(e) {
  e.preventDefault();
  const q = quote();
  if (q.err) { $("tradeErr").textContent = q.err; $("amt").focus(); return; }
  const c = S.main.coins;
  if (q.buy) {
    if (UI.pay === "bal") S.main.eur -= q.amt;
    c[UI.coin] = (c[UI.coin] || 0) + q.q;
    addTx(`${qty(q.q)} ${UI.coin} gekauft`, UI.pay === "bal" ? -q.amt : 0, `${eur(q.amt)} per ${PAY[UI.pay].name}`);
    toast(`${qty(q.q)} ${UI.coin} liegen jetzt in deiner Wallet.`);
  } else {
    const sellQ = Math.min(q.q, c[UI.coin]);
    c[UI.coin] -= sellQ; if (c[UI.coin] < 1e-9) delete c[UI.coin];
    S.main.eur += q.out;
    addTx(`${qty(sellQ)} ${UI.coin} verkauft`, q.out, `Gebühr ${eur(q.fee)}`);
    toast(`${eur(q.out)} sind deinem Guthaben gutgeschrieben.`);
  }
  dirty.holdings = true; $("tradeErr").textContent = ""; save(); render();
}

/* ---------- Dialog: Einzahlen, Auszahlen, Bot-Wallet ---------- */
const DLG = {
  deposit:  { title: "Guthaben einzahlen", hint: "Das Geld landet in deinem Euro-Guthaben.", pays: () => PAYS.filter(p => p.id !== "bal").map(p => p.id), label: "Zahlungsart", ok: "Einzahlen", max: null },
  withdraw: { title: "Guthaben auszahlen", hint: "Auszahlung aus deinem Euro-Guthaben.", pays: () => PAYOUT, label: "Auszahlen auf", ok: "Auszahlen", max: () => S.main.eur },
  botIn:    { title: "Bot-Wallet aufladen", hint: "Nur dieses Geld darf der Bot handeln. Nimm einen Betrag, dessen Verlust du verkraften kannst.", pays: () => PAYS.map(p => p.id), label: "Woher kommt das Geld?", ok: "Aufladen", max: null },
  botOut:   { title: "Aus der Bot-Wallet auszahlen", hint: "Ausgezahlt wird auf dein Euro-Guthaben. Verfügbar ist nur, was nicht in offenen Positionen steckt.", pays: null, ok: "Auszahlen", max: () => S.bot.eur },
};
let dlgMode;
function openDlg(mode) {
  dlgMode = mode; const d = DLG[mode];
  $("dlgTitle").textContent = d.title; $("dlgHint").textContent = d.hint + (d.max ? " Verfügbar: " + eur(d.max()) + "." : "");
  $("dlgOk").textContent = d.ok; $("dlgErr").textContent = ""; $("dlgAmt").value = mode === "botIn" ? "500" : mode === "deposit" ? "1000" : "";
  $("dlgMax").hidden = !d.max; $("dlgPayBlock").hidden = !d.pays;
  if (d.pays) {
    const list = d.pays(), sel = mode === "botIn" && S.main.eur >= 10 ? "bal" : list.find(id => id !== "bal");
    $("dlgPayLabel").textContent = d.label; $("dlgPays").innerHTML = payHtml(list, "dlgPay", sel);
  }
  $("dlg").showModal(); $("dlgAmt").focus(); $("dlgAmt").select();
}
function submitDlg(e) {
  e.preventDefault();
  const d = DLG[dlgMode], amt = parseAmt($("dlgAmt").value);
  const pay = d.pays ? (document.querySelector('[name="dlgPay"]:checked') || {}).value : null;
  const fail = m => { $("dlgErr").textContent = m; $("dlgAmt").focus(); };
  if (!(amt > 0)) return fail("Gib einen Betrag ein, zum Beispiel 100.");
  if (amt < 10) return fail("Der kleinste Betrag ist 10 €.");
  if (amt > 100000) return fail("Höchstens 100.000 € pro Buchung.");
  if (d.max && amt > d.max() + 0.005) return fail("Verfügbar sind " + eur(d.max()) + ".");
  if (pay === "bal" && amt > S.main.eur + 0.005) return fail("Dein Guthaben reicht nicht (" + eur(S.main.eur) + "). Nimm eine andere Quelle.");
  const fee = pay && pay !== "bal" && dlgMode !== "withdraw" ? amt * PAY[pay].fee : 0, net = amt - fee;
  const sub = pay ? "per " + PAY[pay].name + (fee ? ", Gebühr " + eur(fee) : "") : "";
  if (dlgMode === "deposit") { S.main.eur += net; addTx("Einzahlung", net, sub); toast(eur(net) + " eingezahlt."); }
  if (dlgMode === "withdraw") { S.main.eur -= amt; addTx("Auszahlung", -amt, "auf " + PAY[pay].name); toast(eur(amt) + " sind unterwegs."); }
  if (dlgMode === "botIn") {
    if (pay === "bal") S.main.eur -= amt;
    S.bot.eur += net; S.bot.net += net; S.bot.notice = "";
    addTx("Bot-Wallet aufgeladen", pay === "bal" ? -amt : 0, sub);
    toast(eur(net) + " liegen in der Bot-Wallet." + (S.bot.running ? "" : " Starte jetzt den Bot."));
  }
  if (dlgMode === "botOut") {
    S.bot.eur -= amt; S.bot.net -= amt; S.main.eur += amt;
    if (botEquity() < 0.01) { S.bot.net = 0; S.bot.peak = 0; S.bot.pnlHist = []; }
    addTx("Auszahlung aus der Bot-Wallet", amt); toast(eur(amt) + " sind zurück in deinem Guthaben.");
  }
  $("dlg").close(); save(); render();
}

/* ---------- Ereignisse ---------- */
function wire() {
  document.addEventListener("click", e => {
    const t = e.target.closest("button, a"); if (!t) return;
    if (t.dataset.dlg) openDlg(t.dataset.dlg);
    if (t.dataset.side) { UI.side = t.dataset.side; renderTradeForm(); }
    if (t.dataset.coin) { UI.coin = t.dataset.coin; renderTradeForm(); }
    if (t.dataset.q) { $("amt").value = t.dataset.q; $("tradeErr").textContent = ""; renderQuote(); }
    if (t.dataset.buy) { UI.coin = t.dataset.buy; UI.side = "buy"; renderTradeForm(); $("handel").scrollIntoView(); $("amt").focus({ preventScroll: true }); }
    if (t.dataset.prof) { S.bot.profile = t.dataset.prof; save(); render(); }
  });
  $("pays").addEventListener("change", e => { UI.pay = e.target.value; $("tradeErr").textContent = ""; renderQuote(); });
  $("amt").addEventListener("input", () => { $("tradeErr").textContent = ""; renderQuote(); });
  $("amtMax").addEventListener("click", () => { $("amt").value = num(Math.floor((S.main.coins[UI.coin] || 0) * P(UI.coin) * 100) / 100, 2).replace(/\./g, ""); renderQuote(); });
  $("tradeForm").addEventListener("submit", submitTrade);
  $("dlgForm").addEventListener("submit", submitDlg);
  $("dlgCancel").addEventListener("click", () => $("dlg").close());
  $("dlgMax").addEventListener("click", () => { $("dlgAmt").value = num(Math.floor(DLG[dlgMode].max() * 100) / 100, 2).replace(/\./g, ""); });
  $("signals").addEventListener("change", e => { if (e.target.dataset.en) { S.bot.enabled[e.target.dataset.en] = e.target.checked; save(); } });
  $("botToggle").addEventListener("click", () => {
    const b = S.bot;
    if (b.running) { botStop(); toast("Bot pausiert. Offene Positionen bleiben bestehen."); }
    else if (botEquity() < 10) { openDlg("botIn"); return; }
    else { b.running = true; b.notice = ""; b.peak = botPnl(); toast("Der Bot läuft und handelt die Bot-Wallet."); }
    save(); render();
  });
  $("botPanic").addEventListener("click", () => {
    const n = Object.keys(S.bot.pos).length;
    botCloseAll("Von dir geschlossen"); botStop();
    toast(n ? `${n} ${n === 1 ? "Position" : "Positionen"} geschlossen. Der Bot ist aus.` : "Der Bot ist aus. Es waren keine Positionen offen.");
    save(); render();
  });
  $("resetBtn").addEventListener("click", () => {
    if (!confirm("Demo zurücksetzen? Guthaben, Coins und Bot-Verlauf werden gelöscht.")) return;
    localStorage.removeItem(KEY); location.reload();
  });
  window.addEventListener("resize", render);
}

/* ---------- Start ---------- */
function initSim() {
  for (const c of COINS) M[c.id] = { h: [c.start], last: c.start, open: c.start, mu: 0, left: 0 };
  for (let i = 0; i < 600; i++) tick(false);            // Vorlauf: Verlauf erzeugen, Modell anlernen
  for (const c of COINS) {                              // an gespeicherten Kursen anknüpfen
    const last = S.prices[c.id]; if (!(last > 0)) continue;
    const f = last / P(c.id), m = M[c.id]; m.h = m.h.map(v => v * f); m.last *= f; m.open *= f;
    model.pending[c.id].forEach(s => s.price *= f);
  }
}
(async function init() {
  const sim = new URLSearchParams(location.search).has("sim");
  try { if (sim) throw 0; HORIZON = 10; MIN_HOLD = 10; COOLDOWN = 15; await loadLive(); LIVE = true; curMin = Math.floor(Date.now() / 60000); S.prices = {}; }
  catch { HORIZON = 6; MIN_HOLD = 30; COOLDOWN = 60; T = 0; model.w.fill(0); model.hits = []; COINS.forEach(c => { model.pending[c.id] = []; model.p[c.id] = 0.5; }); initSim(); }
  build(); wire(); renderTradeForm(); render();
  setInterval(LIVE ? liveTick : () => tick(true), 1000);
})();
