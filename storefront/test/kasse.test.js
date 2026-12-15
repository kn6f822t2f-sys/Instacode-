// Rechenwerk von Warenkorb und Kasse (public/js/pay-rechnen.js): Übergabe-Link, Servicegebühr, Nachlass, Summen,
// Zusammenführen mit der Auskunft des Shop-Servers, Zahlungsarten. Dazu die Auskunft je Warenkorb-Zeile (lineInfo).
import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_LINES, clampQ, parseAdd, pickAddable, infoKey, infoQuery, parseInfoQuery, feeFor, promoCode, promoRate, totals, vatOf, settle,
  pmRows, pmKeys, klarnaOk, pmFine, orderItems, normCode, normEmail, CODE_RE, EMAIL_RE, START_RATE, voucherOf,
} from "../public/js/pay-rechnen.js";

const q = s => new URLSearchParams(s);
// Staffel wie im Shop: bis 20 € 1,49 €, bis 50 € 2,49 €, bis 100 € 4,49 €, bis 200 € 7,99 €, darüber 4 %.
const LIVE = { fee: 149, feeT: { t: [[2000, 149], [5000, 249], [10000, 449], [20000, 799]], pct: 4 }, vat: 0 };
const FLAT = { fee: 499, feeT: null, vat: 0 };

test("parseAdd: bisheriges Format id:betrag:anzahl, mehrere Einträge", () => {
  assert.deepEqual(parseAdd(q("add=steam:25:1,psn:50:2")), [{ id: "steam", a: 25, q: 1 }, { id: "psn", a: 50, q: 2 }]);
  assert.deepEqual(parseAdd(q("add=fc26-ps5:69.99")), [{ id: "fc26-ps5", a: 69.99, q: 1 }]);
});

test("parseAdd: Anzahl bleibt zwischen 1 und 10, Unsinn wird 1", () => {
  assert.deepEqual(parseAdd(q("add=steam:20:99,psn:50:0,xbox:10:abc,roblox:10:-3")).map(i => i.q), [10, 1, 1, 1]);
  assert.equal(clampQ("7"), 7);
  assert.equal(clampQ(undefined), 1);
});

test("parseAdd: höchstens 20 Einträge, kaputte Einträge fallen weg", () => {
  const many = Array.from({ length: 30 }, (_, i) => `m${i}:10:1`).join(",");
  assert.equal(parseAdd(q("add=" + many)).length, MAX_LINES);
  assert.deepEqual(parseAdd(q("add=,steam,:20:1,psn:abc:1,xbox:-5:1,ok:15:2")), [{ id: "ok", a: 15, q: 2 }]);
  assert.deepEqual(parseAdd(q("")), []);
  assert.deepEqual(parseAdd(q("add=")), []);
  assert.deepEqual(parseAdd(null), []);
});

test("parseAdd: Formular der Produktseite (add=id&a=…&q=…)", () => {
  assert.deepEqual(parseAdd(q("add=steam&a=20&q=3&go=kasse")), [{ id: "steam", a: 20, q: 3 }]);
  assert.deepEqual(parseAdd(q("add=steam&a=20")), [{ id: "steam", a: 20, q: 1 }]);
  // a und q gelten nur für einen einzelnen Eintrag ohne eigenen Betrag
  assert.deepEqual(parseAdd(q("add=steam,psn&a=20")), []);
  assert.deepEqual(parseAdd(q("add=steam:50:1&a=20&q=9")), [{ id: "steam", a: 50, q: 1 }]);
});

test("pickAddable: nur was es gibt, nichts Ausverkauftes, kein Handy-Aufladen", () => {
  const info = new Map([
    [infoKey("steam", 20), { id: "steam", a: 20, ok: true, sold: false, topup: false }],
    [infoKey("psn", 50), { id: "psn", a: 50, ok: true, sold: true, topup: false }],
    [infoKey("lyca", 10), { id: "lyca", a: 10, ok: true, sold: false, topup: true }],
    [infoKey("weg", 5), { id: "weg", a: 5, ok: false }],
  ]);
  const got = pickAddable([{ id: "steam", a: 20, q: 2 }, { id: "psn", a: 50, q: 1 }, { id: "lyca", a: 10, q: 1 }, { id: "weg", a: 5, q: 1 }, { id: "fremd", a: 1, q: 1 }], info);
  assert.deepEqual(got, [{ id: "steam", a: 20, q: 2 }]);
});

test("infoQuery und parseInfoQuery: jede Paarung einmal, keine Rufnummern, nur saubere Kennungen", () => {
  const s = infoQuery([{ id: "steam", a: 20, phone: "+49151" }, { id: "steam", a: 20 }, { id: "fc26-ps5", a: 69.99 }, { id: "bö se", a: 1 }, { id: "x", a: "abc" }, null]);
  assert.equal(s, "steam:20,fc26-ps5:69.99");
  assert.deepEqual(parseInfoQuery(s), [{ id: "steam", a: 20 }, { id: "fc26-ps5", a: 69.99 }]);
  assert.deepEqual(parseInfoQuery("steam:20,steam:20,<script>:1,ohne,leer:,a/b:3"), [{ id: "steam", a: 20 }]);
  assert.deepEqual(parseInfoQuery(undefined), []);
  assert.equal(parseInfoQuery(Array.from({ length: 80 }, (_, i) => `m${i}:1`).join(",")).length, 40);
});

test("feeFor: Staffel nach Warenwert, darüber Prozent", () => {
  assert.equal(feeFor(LIVE, 500), 149);
  assert.equal(feeFor(LIVE, 2000), 149);
  assert.equal(feeFor(LIVE, 2001), 249);
  assert.equal(feeFor(LIVE, 5000), 249);
  assert.equal(feeFor(LIVE, 10000), 449);
  assert.equal(feeFor(LIVE, 20000), 799);
  assert.equal(feeFor(LIVE, 20001), 800);
  assert.equal(feeFor(LIVE, 50000), 2000);
});

test("feeFor: feste Gebühr ohne Staffel, keine Gebühr ohne Einstellung, letzte Stufe ohne Prozent", () => {
  assert.equal(feeFor(FLAT, 123456), 499);
  assert.equal(feeFor({ fee: 0, feeT: LIVE.feeT }, 5000), 0);
  assert.equal(feeFor(null, 5000), 0);
  assert.equal(feeFor({ fee: 149, feeT: { t: [[2000, 149], [5000, 249]] } }, 99999), 249);
});

test("totals: ohne Code", () => {
  assert.deepEqual(totals([{ unit: 2000, q: 1 }, { unit: 5000, q: 2 }], {}, LIVE), { sub: 12000, discount: 0, items: 12000, fee: 799, total: 12799, vat: 0 });
  assert.deepEqual(totals([{ unit: 2000, q: 2 }], {}, FLAT), { sub: 4000, discount: 0, items: 4000, fee: 499, total: 4499, vat: 0 });
  assert.deepEqual(totals([], {}, LIVE), { sub: 0, discount: 0, items: 0, fee: 0, total: 0, vat: 0 });
});

test("totals: START5 rundet je Stück, die Gebühr richtet sich nach dem Warenwert nach dem Rabatt", () => {
  const s = { promo: START_RATE };
  // 3 × 6,99 €: je Stück 664 Cent (6,6405 gerundet), nicht 3 × 699 × 0,95 = 1992,15
  assert.deepEqual(totals([{ unit: 699, q: 3 }], s, LIVE), { sub: 2097, discount: 105, items: 1992, fee: 149, total: 2141, vat: 0 });
  // 21 € fallen mit Rabatt (19,95 €) in die erste Gebührenstufe
  assert.equal(totals([{ unit: 2100, q: 1 }], s, LIVE).fee, 149);
  assert.equal(totals([{ unit: 2100, q: 1 }], {}, LIVE).fee, 249);
});

test("totals: Gutschein mit festem Betrag, mindestens 0,50 € Warenwert bleiben", () => {
  const vc = amt => ({ vc: { code: "TEST10", amt } });
  assert.deepEqual(totals([{ unit: 5000, q: 1 }], vc(1000), LIVE), { sub: 5000, discount: 1000, items: 4000, fee: 249, total: 4249, vat: 0 });
  // Gutschein größer als der Warenwert: 50 Cent bleiben
  const t1 = totals([{ unit: 500, q: 1 }], vc(1000), LIVE);
  assert.equal(t1.items, 50);
  assert.equal(t1.discount, 450);
  // Warenwert bis 50 Cent: kein Nachlass
  assert.equal(promoRate(vc(1000), 50), 0);
  // Gutschein hat Vorrang vor dem Startgeschenk
  assert.equal(promoCode({ promo: 0.05, vc: { code: "TEST10", amt: 1000 } }), "TEST10");
  assert.equal(promoCode({ promo: 0.05 }), "START5");
  assert.equal(promoCode({}), "");
});

test("Gutschein aus einem beschädigten Zustand zählt nicht (keine NaN-Summe, kein fremder Code an den Server)", () => {
  for (const vc of [{ code: "TEST10", amt: "x" }, { code: "TEST10", amt: 0 }, { code: "TEST10", amt: -500 }, { code: "<b>", amt: 1000 }, { code: 7, amt: 1000 }, { amt: 1000 }, null, "TEST10"]) {
    assert.equal(voucherOf({ vc }), null, JSON.stringify(vc));
    assert.equal(promoCode({ vc }), "");
    assert.deepEqual(totals([{ unit: 5000, q: 1 }], { vc }, LIVE), { sub: 5000, discount: 0, items: 5000, fee: 249, total: 5249, vat: 0 });
  }
  // mit Startgeschenk daneben gilt das Startgeschenk
  assert.equal(promoCode({ promo: 0.05, vc: { code: "TEST10", amt: "x" } }), "START5");
  assert.equal(voucherOf({ vc: { code: "TEST10", amt: 1000 } }).code, "TEST10");
});

test("vatOf: enthaltene Mehrwertsteuer", () => {
  assert.equal(vatOf({ vat: 19 }, 11900), 1900);
  assert.equal(vatOf({ vat: 0 }, 11900), 0);
  assert.equal(totals([{ unit: 10000, q: 1 }], {}, { fee: 0, vat: 19 }).vat, 1597);
});

test("settle: ohne Auskunft gilt die eigene Rechnung", () => {
  const local = totals([{ unit: 2000, q: 1 }], {}, LIVE);
  assert.deepEqual(settle(local, null), { ...local, src: "local", pending: false, changed: false });
  assert.equal(settle(totals([{ unit: 2000, q: 1 }], { promo: 0.05 }, LIVE), null, { hasCode: true }).pending, true);
});

test("settle: die Auskunft des Shop-Servers hat das letzte Wort bei Preis und Gebühr", () => {
  const local = totals([{ unit: 2000, q: 2 }], {}, LIVE);   // 40 € + 2,49 €
  const same = settle(local, { total: 4249, discount: 0, fee: 249, vat: 0 }, { cfg: LIVE });
  assert.equal(same.src, "quote");
  assert.equal(same.changed, false);
  assert.equal(same.total, 4249);
  // Der Server rechnet teurer (Preis geändert) und mit anderer Gebühr
  const other = settle(local, { total: 4699, discount: 0, fee: 499, vat: 0 }, { cfg: LIVE });
  assert.deepEqual({ sub: other.sub, fee: other.fee, total: other.total, changed: other.changed }, { sub: 4200, fee: 499, total: 4699, changed: true });
});

test("settle: Gebühr aus der letzten Zeile, wenn die Auskunft kein eigenes Feld hat", () => {
  const local = totals([{ unit: 2000, q: 2 }], {}, LIVE);
  const s = settle(local, { total: 4499, lines: [{ label: "Steam · 20 € × 2", amount: 4000 }, { label: "Servicegebühr", amount: 499 }] }, { cfg: LIVE });
  assert.equal(s.fee, 499);
  assert.equal(s.sub, 4000);
  assert.equal(s.changed, false);
});

test("settle: Code eingetragen, Auskunft nennt keinen Nachlass → eigener Nachlass bleibt, gilt als ungeprüft", () => {
  const state = { promo: 0.05 }, local = totals([{ unit: 2000, q: 1 }], state, LIVE);
  const s = settle(local, { total: 2149, discount: 0, fee: 149 }, { hasCode: true, cfg: LIVE });
  assert.equal(s.src, "local");
  assert.equal(s.pending, true);
  assert.equal(s.total, local.total);
  // Nennt die Auskunft den Nachlass, gilt sie
  const ok = settle(local, { total: 2049, discount: 100, fee: 149 }, { hasCode: true, cfg: LIVE });
  assert.deepEqual({ src: ok.src, pending: ok.pending, discount: ok.discount, total: ok.total }, { src: "quote", pending: false, discount: 100, total: 2049 });
});

test("settle: Betrag aus einer abgelehnten Bestellung (409) gilt vor allem anderen", () => {
  const state = { promo: 0.05 }, local = totals([{ unit: 2000, q: 1 }], state, LIVE);   // 19,00 + 1,49
  // Der Server sagt: kein Rabatt für diese Adresse, es sind 21,49 €
  const s = settle(local, null, { hasCode: true, cfg: LIVE, forced: 2149 });
  assert.deepEqual({ total: s.total, discount: s.discount, src: s.src, pending: s.pending }, { total: 2149, discount: 0, src: "server", pending: false });
  // Stimmt der Betrag ohnehin, ändert sich nichts
  assert.equal(settle(local, null, { cfg: LIVE, forced: local.total }).src, "local");
  // Unsinn wird übergangen
  assert.equal(settle(local, null, { cfg: LIVE, forced: "abc" }).total, local.total);
  assert.equal(settle(local, null, { cfg: LIVE, forced: 0 }).total, local.total);
});

test("settle: unbrauchbare Auskunft wird übergangen", () => {
  const local = totals([{ unit: 2000, q: 1 }], {}, LIVE);
  for (const bad of [{}, { total: "2149" }, { total: NaN }, { error: "x" }]) assert.equal(settle(local, bad, { cfg: LIVE }).src, "local");
});

test("pmRows: Reihenfolge und Inhalte wie im bisherigen Shop", () => {
  const cfg = { methods: ["apple_pay", "google_pay", "paypal", "revolut_pay", "amazon_pay", "link", "card", "eps", "bancontact"], klarna: ["gaming"] };
  const rows = pmRows(cfg);
  assert.deepEqual(rows.map(r => r.k), ["card", "klarna", "amazon_pay", "revolut_pay", "paypal", "eps", "bancontact"]);
  assert.deepEqual(rows[0], { k: "card", name: "Karte, Apple Pay, Google Pay", sub: "Visa, Mastercard, Amex", marks: ["apple_pay", "google_pay"] });
  assert.equal(rows[1].warn, "Achtung! Kreditaufnahme kostet Geld.");
  assert.equal(rows.find(r => r.k === "eps").sub, "Österreich");
  // Link ist nie eine eigene Zeile, Klarna nur mit Freigabe
  assert.ok(!rows.some(r => r.k === "link"));
  assert.deepEqual(pmRows({ methods: ["card"] }).map(r => r.k), ["card"]);
  assert.deepEqual(pmRows({ methods: ["card"] })[0].name, "Karte");
  // ohne Einstellung: Karte mit Apple Pay und Google Pay
  assert.deepEqual(pmKeys({}), ["apple_pay", "google_pay", "card", "link"]);
  assert.deepEqual(pmRows(null).map(r => r.k), ["card"]);
});

test("klarnaOk: nur wenn jede Kategorie im Warenkorb freigegeben ist", () => {
  const cfg = { klarna: ["gaming", "keys"] };
  assert.equal(klarnaOk(cfg, ["gaming", "keys", "gaming"]), true);
  assert.equal(klarnaOk(cfg, ["gaming", "topup"]), false);
  assert.equal(klarnaOk(cfg, []), false);
  assert.equal(klarnaOk({ klarna: null }, ["gaming"]), false);
  assert.equal(klarnaOk({ klarna: [] }, ["gaming"]), false);
});

test("pmFine: sagt, was nach dem Bestellknopf passiert", () => {
  assert.match(pmFine({ sheet: false }, "card")[0], /Zahlungsseite/);
  assert.deepEqual(pmFine({ sheet: true, direct: ["paypal"] }, "paypal"), ["Danach bestätigst du die Zahlung bei {0} und kommst automatisch zurück in den Shop.", "PayPal"]);
  assert.match(pmFine({ sheet: true, direct: [] }, "card")[0], /hier im Shop/);
  assert.deepEqual(pmFine({ sheet: true, direct: [] }, "klarna"), ["Die Zahlung mit {0} öffnet sich hier im Shop.", "Klarna"]);
});

test("orderItems: nur was der Shop-Server braucht, Rufnummer und Geschenk bleiben erhalten", () => {
  const cart = [{ k: "a1", id: "lyca", a: 10, q: 1, phone: "+4915112345678" }, { k: "b2", id: "psn", a: 50, q: 2, gift: { to: "freundin-test@example.com" } }, { k: "c3", id: "steam", a: 20, q: 1 }];
  assert.deepEqual(JSON.parse(JSON.stringify(orderItems(cart))), [
    { id: "lyca", a: 10, q: 1, phone: "+4915112345678" },
    { id: "psn", a: 50, q: 2, gift: { to: "freundin-test@example.com" } },
    { id: "steam", a: 20, q: 1 },
  ]);
});

test("Code und E-Mail: Schreibweise und Form", () => {
  assert.equal(normCode("  start5 "), "START5");
  assert.ok(CODE_RE.test("AB12-CD34"));
  assert.ok(!CODE_RE.test("AB"));
  assert.ok(!CODE_RE.test("-ABCD"));
  assert.ok(!CODE_RE.test("ABC DEF"));
  assert.equal(normEmail("  Test-Kasse@Example.com "), "test-kasse@example.com");
  assert.ok(EMAIL_RE.test("test-kasse@example.com"));
  assert.ok(!EMAIL_RE.test("test-kasse@example"));
  assert.ok(!EMAIL_RE.test("test kasse@example.com"));
});

// ---- Auskunft je Warenkorb-Zeile (src/views/cart.js) ----
test("lineInfo: Name, Schild, Stückpreis, Adresse; unbekannte Marke oder Betrag → ok: false", async () => {
  const { lineInfo } = await import("../src/views/cart.js");
  const money = v => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(v);
  const t = Object.assign((s, ...a) => s.replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m), { money, lang: "de", locale: "de-DE" });
  const P = {
    steam: { id: "steam", name: "Steam", cat: "gaming", type: "card", amts: [10, 20], region: "DE" },
    lyca: { id: "lyca", name: "Lycamobile", cat: "topup", type: "card", amts: [10] },
    wow: { id: "wow", name: "WoW Spielzeit", cat: "subs", type: "sub", amts: [12.99], labels: ["30 Tage"], region: "DE" },
  };
  const cat = {
    byId: new Map(Object.entries(P)), unitCents: (p, a) => Math.round(a * 100), isSoldOut: (p, a) => p.id === "steam" && a === 10,
    amountLabel: (p, a) => (p.labels ? p.labels[p.amts.indexOf(a)] : money(a)),
  };
  const s = lineInfo(cat, t, "steam", 20);
  assert.deepEqual({ ok: s.ok, name: s.name, label: s.label.replace(/\s/g, " "), unit: s.unit, sold: s.sold, topup: s.topup, cat: s.cat, url: s.url, where: s.where },
    { ok: true, name: "Steam", label: "20 €", unit: 2000, sold: false, topup: false, cat: "gaming", url: "/marke/steam", where: "Gültig in Deutschland" });
  assert.match(s.face, /^<span class="card/);
  assert.equal(lineInfo(cat, t, "steam", 10).sold, true);
  assert.equal(lineInfo(cat, t, "wow", 12.99).label, "30 Tage");
  const l = lineInfo(cat, t, "lyca", 10);
  assert.deepEqual({ topup: l.topup, sold: l.sold, url: l.url, where: l.where }, { topup: true, sold: false, url: "/aufladen?op=lyca", where: "" });
  assert.deepEqual(lineInfo(cat, t, "steam", 21), { id: "steam", a: 21, ok: false });
  assert.deepEqual(lineInfo(cat, t, "gibtsnicht", 10), { id: "gibtsnicht", a: 10, ok: false });
});
