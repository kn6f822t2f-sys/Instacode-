// Rechenwerk für Warenkorb und Kasse. Ohne DOM und ohne Netz, damit dieselben Funktionen im Browser, auf dem Server
// (src/routes/kasse.js, src/views/checkout.js) und unter node:test laufen. Gerechnet wird in Cent und genau so wie im
// bisherigen Shop und auf dem Shop-Server: erst der Rabatt je Stück, dann die Servicegebühr auf den Warenwert danach.

export const MAX_Q = 10;      // höchste Anzahl je Zeile
export const MAX_LINES = 20;  // der Shop-Server nimmt höchstens 20 Zeilen je Bestellung an
export const clampQ = q => Math.max(1, Math.min(MAX_Q, parseInt(q, 10) || 1));

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const CODE_RE = /^[A-Z0-9][A-Z0-9-]{3,39}$/;
export const normCode = v => String(v ?? "").trim().toUpperCase();
export const normEmail = v => String(v ?? "").trim().toLowerCase();

// ---- Übergabe-Link ----
// /warenkorb?add=steam:25:1,psn:50:2 (bisheriges Format, höchstens 20 Einträge, Anzahl 1 bis 10) und zusätzlich
// /warenkorb?add=steam&a=25&q=1: das Formular der Produktseite, falls deren Skript noch nicht geladen war.
// Liefert nur Kandidaten. Ob es Marke und Betrag gibt, entscheidet danach der Katalog (pickAddable).
export function parseAdd(params) {
  const raw = params && params.get ? params.get("add") : null;
  if (!raw) return [];
  const tokens = String(raw).split(",").slice(0, MAX_LINES), out = [];
  for (const tok of tokens) {
    let [id, a, q] = String(tok).split(":");
    if (a === undefined && tokens.length === 1 && params.get("a") != null) { a = params.get("a"); q = params.get("q"); }
    const amt = a === undefined || a === "" ? NaN : +a;
    if (!id || !Number.isFinite(amt) || amt <= 0) continue;
    out.push({ id, a: amt, q: clampQ(q) });
  }
  return out;
}

// Schlüssel einer Zeile für die Auskunft des Servers: Marke und Betrag.
export const infoKey = (id, a) => `${id}:${+a}`;

// Aus den Kandidaten bleiben nur Marken und Beträge aus dem Sortiment: nichts Ausverkauftes, kein Handy-Aufladen
// (das braucht eine Rufnummer). info = Antwort von /_/kasse/korb als Map infoKey → Eintrag.
export function pickAddable(candidates, info) {
  const out = [];
  for (const c of candidates) {
    const x = info.get(infoKey(c.id, c.a));
    if (x && x.ok && !x.topup && !x.sold) out.push({ id: x.id, a: x.a, q: c.q });
  }
  return out;
}

// Anfrage an /_/kasse/korb: jede Marke-Betrag-Paarung einmal. Rufnummern und Geschenk-Adressen gehören nicht in die Adresse.
export function infoQuery(items) {
  const seen = new Set();
  for (const i of items) if (i && i.id != null && /^[\w.-]{1,80}$/.test(String(i.id)) && Number.isFinite(+i.a)) seen.add(infoKey(i.id, i.a));
  return [...seen].slice(0, 40).join(",");
}
export function parseInfoQuery(str) {
  const out = [], seen = new Set();
  for (const tok of String(str || "").split(",").slice(0, 40)) {
    const [id, a] = tok.split(":"), amt = a === undefined || a === "" ? NaN : +a;
    if (!id || !/^[\w.-]{1,80}$/.test(id) || !Number.isFinite(amt)) continue;
    const k = infoKey(id, amt);
    if (!seen.has(k)) { seen.add(k); out.push({ id, a: amt }); }
  }
  return out;
}

// ---- Servicegebühr ----
// cfg.feeT = { t: [[bis Warenwert in Cent, Gebühr in Cent], …], pct }. Ohne Staffel gilt überall die feste Gebühr cfg.fee.
export function feeFor(cfg, itemsCents) {
  const fee = +(cfg && cfg.fee) || 0;
  if (!fee) return 0;
  const T = cfg.feeT;
  if (!T || !T.t || !T.t.length) return fee;
  for (const [upTo, cents] of T.t) if (itemsCents <= upTo) return cents;
  return T.pct ? Math.round(itemsCents * T.pct / 100) : T.t[T.t.length - 1][1];
}

// ---- Aktionscode und Gutschein ----
// Im gespeicherten Zustand wie bisher: promo (0 oder 0.05 = Startgeschenk START5) oder vc = { code, amt (Cent), brand }.
export const START_CODE = "START5", START_RATE = 0.05;
// Ein gemerkter Gutschein zählt nur mit gültigem Code und einem Betrag über 0 (alte oder beschädigte Zustände ergäben
// sonst NaN in der Summe und eine Bestellung ohne erwarteten Betrag).
export const voucherOf = s => (s && s.vc && typeof s.vc.code === "string" && CODE_RE.test(s.vc.code) && Number.isFinite(+s.vc.amt) && +s.vc.amt > 0 ? s.vc : null);
export const promoCode = s => (voucherOf(s) ? voucherOf(s).code : s && s.promo ? START_CODE : "");
// Anteil, um den jedes Stück günstiger wird. Ein Gutschein mit festem Betrag lässt mindestens 0,50 € Warenwert übrig.
export function promoRate(s, grossCents) {
  const vc = voucherOf(s);
  if (vc) return grossCents > 50 ? Math.min(+vc.amt, grossCents - 50) / grossCents : 0;
  return s && s.promo ? START_RATE : 0;
}

// ---- Summen ----
// lines = [{ unit (Cent je Stück), q }], state = gespeicherter Zustand (promo, vc), cfg = { fee, feeT, vat }.
export function totals(lines, state, cfg) {
  const list = (lines || []).filter(l => l && l.unit > 0 && l.q > 0);
  const sub = list.reduce((s, l) => s + l.unit * l.q, 0);
  const rate = promoRate(state, sub);
  const items = list.reduce((s, l) => s + Math.round(l.unit * (1 - rate)) * l.q, 0);
  const fee = list.length ? feeFor(cfg, items) : 0;
  const total = list.length ? items + fee : 0;
  return { sub, discount: sub - items, items, fee, total, vat: vatOf(cfg, total) };
}
// Enthaltene Mehrwertsteuer in Cent (0, wenn der Shop keine ausweist).
export function vatOf(cfg, totalCents) {
  const v = +(cfg && cfg.vat) || 0;
  return v ? Math.round(totalCents - totalCents * 100 / (100 + v)) : 0;
}

const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Die eigene Rechnung mit der Auskunft des Shop-Servers (POST /api/quote) zusammenführen. Der Server hat das letzte Wort
// bei Preisen und Gebühr. Einen Code prüft er endgültig erst beim Bestellen (dann kennt er die E-Mail-Adresse): Nennt
// seine Auskunft keinen Nachlass, bleibt der hier gerechnete Nachlass stehen und gilt als „wird beim Bestellen geprüft“.
// forced = Betrag, den der Server bei einer abgelehnten Bestellung als richtig genannt hat (409).
export function settle(local, quote, { hasCode = false, cfg = null, forced = null } = {}) {
  let out;
  const qTotal = quote ? num(quote.total) : null;
  if (qTotal == null) out = { ...local, src: "local", pending: hasCode && local.discount > 0, changed: false };
  else {
    const feeLine = Array.isArray(quote.lines) && quote.lines.length > 1 ? quote.lines[quote.lines.length - 1] : null;
    const qFee = num(quote.fee) ?? (feeLine && /geb(ü|ue)hr/i.test(feeLine.label || "") ? num(feeLine.amount) : null) ?? local.fee;
    const qDisc = Math.max(0, num(quote.discount) ?? 0), qItems = qTotal - qFee, qSub = qItems + qDisc;
    if (hasCode && qDisc === 0 && local.discount > 0 && qSub === local.sub) out = { ...local, src: "local", pending: true, changed: false };
    else out = { sub: qSub, discount: qDisc, items: qItems, fee: qFee, total: qTotal, vat: num(quote.vat) ?? vatOf(cfg, qTotal), src: "quote", pending: hasCode && qDisc === 0, changed: qSub !== local.sub };
  }
  const f = num(forced);
  if (f != null && f > 0 && f !== out.total) {
    // Der Server hat für genau diese Bestellung einen anderen Betrag genannt: der gilt. Der Nachlass ist, was übrig bleibt.
    const discount = Math.max(0, out.sub + out.fee - f);
    out = { ...out, discount, items: out.sub - discount, total: f, vat: vatOf(cfg, f), src: "server", pending: false, changed: discount + f !== out.sub + out.fee };
  }
  return out;
}

// ---- Zahlungsarten ----
export const PM = { apple_pay: "Apple Pay", google_pay: "Google Pay", paypal: "PayPal", revolut_pay: "Revolut Pay", amazon_pay: "Amazon Pay", link: "Link", eps: "EPS", bancontact: "Bancontact", wero: "Wero", ideal: "iDEAL | Wero", p24: "Przelewy24", mb_way: "MB WAY" };
export const CARD_BRANDS = [["visa", "Visa"], ["mastercard", "Mastercard"], ["amex", "Amex"]];
// Bank-Zahlungsarten: Freigabe in der eigenen Bank, danach zurück in den Shop.
export const BANK_PM = ["eps", "bancontact", "wero", "ideal", "p24", "mb_way"];
export const pmName = k => ({ card: "Karte", klarna: "Klarna", eps: "EPS", bancontact: "Bancontact" })[k] || PM[k] || k;
export const pmKeys = cfg => (cfg && Array.isArray(cfg.methods) && cfg.methods.length ? cfg.methods : ["apple_pay", "google_pay", "card", "link"]);

// Zeilen der Auswahl in der Kasse, in der Reihenfolge des bisherigen Shops: Karte (schließt Apple Pay und Google Pay ein,
// sie erscheinen im Zahlungsfeld, wenn das Gerät sie kann), Klarna (nur wenn alle Artikel dafür freigegeben sind), dann die
// Anbieter. Jede Zeile: { k, name, sub, marks: [Zeichen], warn }. sub und warn sind deutsche Sätze für t().
const ROW_ORDER = [["amazon_pay", ""], ["revolut_pay", ""], ["paypal", ""], ["wero", "Direkt über deine Bank in Deutschland, Frankreich und Belgien"], ["eps", "Österreich"], ["bancontact", "Belgien"], ["ideal", "Niederlande"], ["p24", "Polen"], ["mb_way", "Portugal"]];
export const KLARNA_WARN = "Achtung! Kreditaufnahme kostet Geld.";
export function pmRows(cfg, { klarna = !!(cfg && cfg.klarna) } = {}) {
  const m = pmKeys(cfg), wallets = ["apple_pay", "google_pay"].filter(k => m.includes(k));
  const rows = [{ k: "card", name: ["Karte", ...wallets.map(k => PM[k])].join(", "), sub: m.includes("card") ? CARD_BRANDS.map(b => b[1]).join(", ") : "", marks: wallets }];
  if (klarna) rows.push({ k: "klarna", name: "Klarna", sub: "Rechnung, Raten oder Sofort", marks: ["klarna"], warn: KLARNA_WARN });
  for (const [k, sub] of ROW_ORDER) if (m.includes(k)) rows.push({ k, name: PM[k], sub, marks: [k] });
  return rows;
}
// Klarna gibt es nur, wenn jede Kategorie im Warenkorb dafür freigegeben ist.
export const klarnaOk = (cfg, cats) => !!(cfg && Array.isArray(cfg.klarna) && cfg.klarna.length) && cats.length > 0 && cats.every(c => cfg.klarna.includes(c));

// Satz unter dem Bestellknopf: sagt, was nach dem Tipp passiert. Liefert [deutscher Satz, Platzhalter…] für t().
export function pmFine(cfg, pm) {
  if (!cfg || !cfg.sheet) return ["Danach geht es zur sicheren Zahlungsseite. Deine Zahlungsdaten landen nie bei uns."];
  if ((cfg.direct || []).includes(pm)) return ["Danach bestätigst du die Zahlung bei {0} und kommst automatisch zurück in den Shop.", pmName(pm)];
  if (pm === "card") return ["Die Zahlung öffnet sich hier im Shop. Deine Kartendaten gehen verschlüsselt an den Zahlungsdienst Stripe – wir sehen sie nie."];
  return ["Die Zahlung mit {0} öffnet sich hier im Shop.", pmName(pm)];
}

// Zeilen der Bestellung, wie sie an den Shop-Server gehen (ohne den Schlüssel k, der nur im Browser gilt).
export const orderItems = cart => cart.map(i => ({ id: i.id, a: i.a, q: i.q, phone: i.phone, gift: i.gift }));
