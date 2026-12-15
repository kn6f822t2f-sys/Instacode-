// Bestellseite: prüft die Zustände, die Kopfzeilen (nie speichern, kein Referrer), das Maskieren fremder Werte und
// dass der Schlüssel der Bestellung weder im HTML noch im Protokoll landet. Läuft gegen einen kleinen Shop-Server im Test.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";

const KEY = "geheimer-schluessel-4711";
const MIN = 60e3;
const item = (brand, name, face, qty, extra = {}) => ({ id: 1, brand, name, face, unit: face, qty, type: "code", phone: null, gift_to: null, gift_from: null, gift_msg: null, codes: [], ...extra });
const make = (id, status, items, extra = {}) => {
  const subtotal = items.reduce((s, i) => s + i.unit * i.qty, 0), fee = 149;
  return { id, status, channel: "inline", email: "test-bestellung@example.com", currency: "eur", subtotal, discount: 0, fee, vat: 0, total: subtotal + fee, created_at: Date.now() - 5 * MIN, paid_at: null, delivered_at: null, items, ...extra };
};
const paid = { paid_at: Date.now() - 4 * MIN }, done = { ...paid, delivered_at: Date.now() - MIN };
const ORDERS = {
  "IC-WAIT0001": () => make("IC-WAIT0001", "awaiting_payment", [item("steam", "Steam", 2000, 1)], { created_at: Date.now() - 20e3 }),
  "IC-OLD00001": () => make("IC-OLD00001", "awaiting_payment", [item("steam", "Steam", 2000, 1)], { created_at: Date.now() - 60 * MIN }),
  "IC-FAIL0001": () => make("IC-FAIL0001", "awaiting_payment", [item("steam", "Steam", 2000, 1)], { pay_fail: { msg: "Deine Karte wurde abgelehnt." } }),
  "IC-PEND0001": () => make("IC-PEND0001", "payment_pending", [item("steam", "Steam", 2000, 1)]),
  "IC-PROC0001": () => make("IC-PROC0001", "processing", [item("steam", "Steam", 2000, 2)], paid),
  "IC-DONE0001": () => make("IC-DONE0001", "delivered", [item("steam", "Steam", 2000, 2, { codes: ["AAAAA-BBBBB-CCCCC", "DDDDD-EEEEE-FFFFF · PIN 4711"] }), item("fc-ps5", "Fussball 26", 6999, 1, { codes: ["KEY-1234"] }),
    item("steam", "Steam", 1000, 1, { gift_to: "freund@example.com" }), item("lyca", "Lycamobile", 1500, 1, { type: "topup", phone: "+49 1521 0000000", codes: ["gebucht"] })], done),
  "IC-ONE00001": () => make("IC-ONE00001", "delivered", [item("steam", "Steam", 2000, 1, { codes: ["EINZEL-CODE-1"] })], done),
  "IC-EVIL0001": () => make("IC-EVIL0001", "delivered", [item("steam", "<b>Steam</b>", 2000, 1, { codes: ["<img src=x onerror=alert(1)>"] })], { ...done, email: "\"><script>alert(1)</script>@example.com" }),
  "IC-CANC0001": () => make("IC-CANC0001", "canceled", [item("steam", "Steam", 2000, 1)]),
  "IC-REFU0001": () => make("IC-REFU0001", "refunded", [item("steam", "Steam", 2000, 1)], paid),
};
const CATALOG = { products: [
  { id: "steam", name: "Steam", cat: "gaming", type: "card", amts: [10, 20, 50], px: { 10: 10, 20: 20, 50: 50 }, bg: "#171A21", fg: "#fff", region: "DE", ru: { url: "https://store.steampowered.com/account/redeemwalletcode", label: "Steam-Guthaben einlösen" } },
  { id: "fc-ps5", name: "Fussball 26", cat: "keys", type: "key", plat: "ps5", amts: [69.99], labels: ["PS5-Key"], px: { 69.99: 69.99 }, bg: "#0B3D2E", fg: "#fff", region: "EU" },
  { id: "lyca", name: "Lycamobile", cat: "topup", type: "topup", amts: [15], px: { 15: 15 }, bg: "#262A5B", fg: "#fff", region: "DE" },
] };
const CONFIG = { vat: 0, fee: 149, deliv: { mode: "manual", text: "bis zu 24 Stunden", share: 0 }, methods: ["card"], support: "info@instantcodes.de" };

let shop, site, base, seen = [];
before(async () => {
  shop = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x"), json = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    seen.push(req.url);
    if (u.pathname === "/api/catalog") return json(200, CATALOG);
    if (u.pathname === "/api/config") return json(200, CONFIG);
    if (u.pathname === "/api/stock") return json(200, { soldout: {} });
    const m = /^\/api\/orders\/([^/]+)$/.exec(u.pathname);
    if (m && m[1] === "IC-BOOM0001") return json(500, { error: "kaputt" });
    if (m && m[1] === "IC-DEAD0001") return req.socket.destroy();
    if (m && ORDERS[m[1]] && u.searchParams.get("k") === KEY) return json(200, { order: ORDERS[m[1]]() });
    if (m) return json(404, { error: "Bestellung nicht gefunden." });
    json(404, { error: "Nicht gefunden." });
  });
  await new Promise(ok => shop.listen(0, "127.0.0.1", ok));
  process.env.SHOP_ORIGIN = "http://127.0.0.1:" + shop.address().port;
  process.env.PUBLIC_BASE = "http://shop.test";

  const [{ register }, { getCatalog }, { pickLang, translator }] = await Promise.all([import("../src/routes/bestellung.js"), import("../src/catalog.js"), import("../src/i18n.js")]);
  // dieselbe Auslieferung wie in server.js
  const send = view => async (req, res, next) => {
    try {
      const { lang, explicit } = pickLang(req);
      const ctx = { req, t: await translator(lang), cat: await getCatalog(), lang, explicit, explicitLang: explicit && lang !== "de" };
      const out = await view(ctx, req, res);
      if (res.headersSent) return;
      if (out == null) return next("route");
      res.set({ "cache-control": "private, no-cache" }).status(ctx.status || 200).type("html").send(out);
    } catch (err) { next(err); }
  };
  const app = express(), pages = express.Router();
  register(pages, send);
  app.use(pages);
  await new Promise(ok => { site = app.listen(0, "127.0.0.1", ok); });
  base = "http://127.0.0.1:" + site.address().port;
});
after(() => { site.close(); shop.close(); });

const get = async (path, headers = {}) => { const r = await fetch(base + path, { headers: { "accept-language": "de", ...headers } }); return { r, body: await r.text() }; };
const page = id => get(`/bestellung/${id}?k=${KEY}`);

test("geliefert: Codes stehen im HTML, PIN getrennt, Seite wird nie gespeichert", async () => {
  const { r, body } = await page("IC-DONE0001");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  assert.match(r.headers.get("x-robots-tag"), /noindex/);
  assert.match(body, /<meta name="referrer" content="no-referrer">/);
  assert.match(body, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(body, /class="code-val" id="oc1" translate="no">AAAAA-BBBBB-CCCCC</);
  assert.match(body, /id="oc2" translate="no">DDDDD-EEEEE-FFFFF</);
  assert.match(body, /id="oc2p" translate="no">4711</);
  assert.match(body, /Code 1 von 2/);
  assert.match(body, /href="\/go\/steam"/);
  assert.match(body, /Öffne auf der PS5 den PlayStation Store\./);
  assert.match(body, /Der Code wurde an freund@example\.com gesendet\./);
  assert.match(body, /Guthaben wurde auf \+49 1521 0000000 gebucht\./);
  assert.match(body, /Deine Codes sind da/);
  assert.match(body, /pill pill-ok">Geliefert</);
  assert.ok(!body.includes("gebucht\"]"), "Text der Aufladung ist kein Code");
});

test("der Schlüssel steht nirgends im HTML", async () => {
  for (const id of ["IC-DONE0001", "IC-PROC0001", "IC-WAIT0001", "IC-CANC0001"]) {
    const { body } = await page(id);
    assert.ok(!body.includes(KEY), id);
  }
  const miss = await get(`/bestellung/IC-GIBTSNICHT?k=${KEY}`);
  assert.ok(!miss.body.includes(KEY));
});

test("ein Code: Hauptknopf ist das Kopieren, Überschrift in der Einzahl", async () => {
  const { body } = await page("IC-ONE00001");
  assert.match(body, /Dein Code ist da/);
  assert.equal((body.match(/btn-go/g) || []).length, 1);
  assert.match(body, /btn btn-s btn-go" type="button" data-or-copy="oc1"/);
  assert.match(body, /data-or-go="oc1"/);
});

test("bezahlt, wartet auf Lieferung: Lieferzeit aus den Einstellungen, kein „sofort“", async () => {
  const { r, body } = await page("IC-PROC0001");
  assert.equal(r.status, 200);
  assert.match(body, /Wir bereiten deine Codes vor/);
  assert.match(body, /Die Lieferzeit beträgt bis zu 24 Stunden\./);
  assert.match(body, /pill pill-wait">In Bearbeitung</);
  assert.match(body, /bezahlt über Stripe/);
  const main = body.slice(body.indexOf("<main"), body.indexOf("</main>"));
  assert.ok(!/sofort/i.test(main), "kein Sofort-Versprechen");
  assert.ok(!main.includes("code-val"), "noch keine Codes");
  assert.match(main, /aria-current="step"/);
});

test("Zahlung offen, abgelehnt, zu alt, in Bearbeitung", async () => {
  let { body } = await page("IC-WAIT0001");
  assert.match(body, /Zahlung wird bestätigt/);
  assert.match(body, /&quot;sk&quot;:&quot;awaiting_payment&quot;/);
  ({ body } = await page("IC-FAIL0001"));
  assert.match(body, /Zahlung nicht abgeschlossen/);
  assert.match(body, /Deine Karte wurde abgelehnt\. Es wurde nichts abgebucht\./);
  assert.match(body, /data-or-retry/);
  assert.match(body, /pill pill-bad">Nicht bezahlt</);
  ({ body } = await page("IC-OLD00001"));
  assert.match(body, /Noch keine Zahlung eingegangen/);
  assert.match(body, /&quot;sk&quot;:&quot;awaiting_payment\|l&quot;/);
  ({ body } = await page("IC-PEND0001"));
  assert.match(body, /Zahlung in Bearbeitung/);
});

test("storniert und erstattet", async () => {
  let { body } = await page("IC-CANC0001");
  assert.match(body, /Bestellung storniert/);
  assert.match(body, /data-or-retry/);
  assert.ok(!body.includes("data-or-acct "), "kein Kontoangebot bei stornierter Bestellung");
  ({ body } = await page("IC-REFU0001"));
  assert.match(body, /Bestellung erstattet/);
  assert.match(body, />erstattet</);
  assert.ok(!body.includes("data-or-retry"));
});

test("falscher Schlüssel oder unbekannte Nummer: 404 mit Wegen weiter", async () => {
  for (const path of ["/bestellung/IC-DONE0001?k=falsch", "/bestellung/IC-DONE0001", "/bestellung/IC-GIBTSNICHT?k=" + KEY, "/bestellung/%3Cscript%3E"]) {
    const { r, body } = await get(path);
    assert.equal(r.status, 404, path);
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.match(body, /Bestellung nicht gefunden/);
    assert.match(body, /href="\/login\?r=/);
    assert.match(body, /href="\/hilfe"/);
    assert.ok(!body.includes("AAAAA-BBBBB"), "keine Codes");
    assert.ok(!body.includes("<script>alert"), "nichts Fremdes ungeschützt");
  }
});

test("Shop-Server antwortet nicht: 503 mit Hinweis, Schlüssel nicht im Protokoll", async () => {
  const lines = [], orig = console.error;
  console.error = (...a) => lines.push(a.join(" "));
  try {
    for (const id of ["IC-BOOM0001", "IC-DEAD0001"]) {
      const { r, body } = await page(id);
      assert.equal(r.status, 503, id);
      assert.equal(r.headers.get("cache-control"), "no-store");
      assert.match(body, /lässt sich gerade nicht laden/);
    }
  } finally { console.error = orig; }
  assert.ok(lines.length >= 1, "der Ausfall wird protokolliert");
  assert.ok(!lines.join("\n").includes(KEY), "Schlüssel im Protokoll");
});

test("fremde Werte werden maskiert", async () => {
  const { body } = await page("IC-EVIL0001");
  assert.ok(!body.includes("<img src=x"));
  assert.ok(!body.includes("<script>alert"));
  assert.ok(!body.includes("<b>Steam</b>"));
  assert.match(body, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("Nachsehen: gleicher Stand ohne HTML, neuer Stand mit HTML, weg ist weg", async () => {
  let { r, body } = await get(`/_/bestellung/IC-PROC0001/stand?k=${KEY}&sk=processing`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  let j = JSON.parse(body);
  assert.deepEqual({ sk: j.sk, status: j.status, html: j.html }, { sk: "processing", status: "processing", html: undefined });
  ({ body } = await get(`/_/bestellung/IC-DONE0001/stand?k=${KEY}&sk=processing`));
  j = JSON.parse(body);
  assert.equal(j.sk, "delivered");
  assert.match(j.html, /^<div class="or-live/);
  assert.match(j.html, /AAAAA-BBBBB-CCCCC/);
  assert.ok(!j.html.includes(KEY));
  ({ body } = await get(`/_/bestellung/IC-WAIT0001/stand?k=${KEY}&sk=awaiting_payment&late=1`));
  j = JSON.parse(body);
  assert.equal(j.sk, "awaiting_payment|l");
  assert.match(j.html, /Noch keine Zahlung eingegangen/);
  ({ r, body } = await get(`/_/bestellung/IC-DONE0001/stand?k=falsch`));
  assert.equal(r.status, 404);
  assert.deepEqual(JSON.parse(body), { gone: true });
  ({ r, body } = await get(`/_/bestellung/IC-BOOM0001/stand?k=${KEY}`));
  assert.equal(r.status, 503);
  assert.deepEqual(JSON.parse(body), { retry: true });
});

test("Cookie und Schlüssel gehen an den Shop-Server, sonst nichts", async () => {
  seen = [];
  await get(`/bestellung/IC-DONE0001?k=${KEY}&payment_intent=pi_123&redirect_status=succeeded`);
  const calls = seen.filter(u => u.startsWith("/api/orders/"));
  assert.deepEqual(calls, [`/api/orders/IC-DONE0001?k=${KEY}`]);
});

test("Stand und Code-Trennung", async () => {
  const { orderState, splitCode } = await import("../src/views/order.js");
  assert.deepEqual(splitCode("ABC-123 · PIN 9876"), { code: "ABC-123", pin: "9876" });
  assert.deepEqual(splitCode("ABC-123"), { code: "ABC-123", pin: null });
  const now = 1e12, o = (status, x = {}) => ({ status, created_at: now - 1000, items: [], ...x });
  assert.equal(orderState(o("awaiting_payment"), { now }).sk, "awaiting_payment");
  assert.equal(orderState(o("awaiting_payment"), { now, late: true }).sk, "awaiting_payment|l");
  assert.equal(orderState(o("awaiting_payment", { created_at: now - 16 * MIN }), { now }).sk, "awaiting_payment|l");
  assert.equal(orderState(o("awaiting_payment", { pay_fail: { msg: "x" } }), { now, late: true }).sk, "awaiting_payment|x");
  assert.equal(orderState(o("payment_pending", { pay_fail: {} }), { now }).sk, "payment_pending|x");
  assert.equal(orderState(o("payment_pending"), { now, late: true }).sk, "payment_pending");
  assert.equal(orderState(o("processing", { pay_fail: { msg: "alt" }, paid_at: now }), { now, late: true }).sk, "processing");
  assert.equal(orderState(o("delivered", { paid_at: now }), { now }).done, true);
  assert.equal(orderState(o("on_hold"), { now }).known, false);
});
