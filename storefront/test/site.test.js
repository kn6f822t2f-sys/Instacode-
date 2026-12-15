// Teile auf jeder Seite: Kopfzeile (Menü, Kategorien), Fußzeile (Newsletter, Cookie-Einstellungen), Statistik-Skript.
// Die Zählung (track.js) läuft hier ohne Browser mit kleinen Attrappen für Speicher, Cookies und fetch, damit
// Nachrichtenform und Einwilligungslogik gegen den bisherigen Shop geprüft sind.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { startShop, startSite } from "./helfer/attrappe.js";

let shop, site;
before(async () => { shop = await startShop(); site = await startSite(shop.url); });
after(async () => { await site.stop(); await shop.stop(); });

test("jede Seite lädt das Statistik-Skript und hat Menü, Kategorien, Newsletter und Cookie-Einstellungen", async () => {
  for (const path of ["/", "/marke/steam", "/kategorie/gaming", "/suche?q=play"]) {
    const p = await site.page(path);
    assert.equal(p.status, 200, path);
    assert.match(p.text, /<script type="module" src="\/_\/[\w-]+\/js\/track\.js"><\/script>/, path);
    // Ohne Skript bleibt das Menü ein Link
    assert.match(p.text, /<a class="top-btn" href="\/kategorien" data-open="menu"/, path);
    assert.match(p.text, /<nav class="top-cats" aria-label="Kategorien"><a href="\/kategorie\//, path);
    // Newsletter erst mit Skript sichtbar (die Anmeldung braucht die Schnittstelle), Wortlaut wie bisher
    assert.match(p.text, /<form class="st-nl" data-nl novalidate hidden/, path);
    assert.match(p.text, /Du bekommst zuerst eine E-Mail zur Bestätigung\. Erst danach schicken wir dir Werbung per E-Mail\. Widerruf jederzeit, mehr unter <a href="\/datenschutz">Datenschutz<\/a>\./, path);
    assert.match(p.text, /<a href="\/datenschutz" data-ck-open>Cookie-Einstellungen<\/a>/, path);
    assert.match(p.text, /<nav aria-label="Sortiment" data-st-cats>/, path);
  }
  const g = await site.page("/kategorie/gaming");
  assert.match(g.text, /<a href="\/kategorie\/gaming" aria-current="page">Gaming<\/a>/);
});

test("Skripte des Pakets werden ausgeliefert", async () => {
  const home = await site.page("/");
  const v = /\/_\/([\w-]+)\/js\/track\.js/.exec(home.text)[1];
  for (const f of ["app.js", "track.js", "consent.js", "menu.js", "newsletter.js"]) {
    const r = await site.get(`/_/${v}/js/${f}`);
    assert.equal(r.status, 200, f);
    assert.match(r.headers.get("content-type"), /javascript/, f);
  }
});

test("jeder Satz der Skripte steht in src/texts/site.js", async () => {
  const list = (await import("../src/texts/site.js")).default;
  for (const f of ["consent.js", "menu.js", "newsletter.js", "app.js"]) {
    const src = readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");
    for (const [, s] of src.matchAll(/\bt\("((?:[^"\\]|\\.)+)"/g)) assert.ok(list.includes(s), `${f}: „${s}“ fehlt in src/texts/site.js`);
  }
});

// ---- track.js ohne Browser ----
// (shop.js liest die Einstellungen der Seite nur beim ersten Laden: alle Läufe hier haben dieselben Werkzeuge.)
let run = 0;
async function browserLike({ state = null, track = null, path = "/", search = "", referrer = "", cookie = "" } = {}) {
  const store = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
  const ls = store(), ss = store(), sent = [], scripts = [], et = new EventTarget(), doc = new EventTarget();
  if (state) ls.setItem("instacode_v1", JSON.stringify(state));
  let jar = cookie;
  Object.assign(doc, {
    referrer, title: "Test",
    getElementById: id => (id === "boot" ? { textContent: JSON.stringify({ lang: "de", locale: "de-DE", track }) } : null),
    createElement: () => ({}),
    head: { appendChild: el => scripts.push(el.src) },
    get cookie() { return jar; }, set cookie(v) { jar = v; },
  });
  const g = globalThis;
  g.window = g;
  g.document = doc;
  g.localStorage = ls; g.sessionStorage = ss;
  g.location = { pathname: path, search, href: "https://shop.example" + path + search, hostname: "shop.example", origin: "https://shop.example", reload() { sent.push({ reload: true }); } };
  g.fetch = async (url, opts = {}) => { sent.push({ url, method: opts.method, headers: opts.headers, keepalive: opts.keepalive, body: opts.body ? JSON.parse(opts.body) : null }); return { ok: true, json: async () => ({}) }; };
  g.addEventListener = et.addEventListener.bind(et); g.dispatchEvent = et.dispatchEvent.bind(et);
  delete g.dataLayer; delete g.gtag; delete g.icReload;
  const mod = await import(`../public/js/track.js?lauf=${++run}`);
  return { mod, sent, scripts, ls, ss, ev: (name, data = {}) => g.dispatchEvent(new CustomEvent("ic:ev", { detail: { name, ...data } })), ev1: () => sent.filter(x => x.url === "/api/ev").map(x => x.body) };
}
const tick = ms => new Promise(r => setTimeout(r, ms));
const GADS = { gads: "AW-1", gadsBuy: "LBL" };
const ALL = { ck: { s: true, m: true, at: 1 }, ckv: 3, cookie: "all" };

test("Zählung ohne Einwilligung: nur Seite und Herkunft, kein Kauf, nichts von Google", async () => {
  const b = await browserLike({ path: "/marke/steam", referrer: "https://www.google.com/", track: GADS });
  b.ev("add_to_cart", { id: "steam", a: 20, q: 1 });
  b.ev("purchase", { id: "IC-1", value: 25.49 });
  await tick(20);
  assert.deepEqual(b.ev1(), [
    { k: "pv", p: "/marke/steam", r: "https://www.google.com/" },
    { k: "product", p: "/marke/steam", r: "" },
    { k: "cart_add", p: "/marke/steam", r: "" },
  ]);
  const one = b.sent[0];
  assert.equal(one.method, "POST");
  assert.deepEqual(one.headers, { "Content-Type": "application/json", "X-IC": "1" });
  assert.equal(one.keepalive, true);
  assert.deepEqual(b.scripts, []);
  assert.equal(globalThis.dataLayer, undefined);
  assert.equal(b.mod.ckAsk(), true);
});

test("mit Einwilligung: Kennung, Sitzung, Kampagne; Google Ads im Consent Mode; Kauf einmal mit Prüfwert", async () => {
  const b = await browserLike({ state: ALL, path: "/kasse", search: "?utm_source=g&utm_medium=cpc&utm_campaign=x", track: GADS });
  const [pv, co] = b.ev1();
  const v = b.ls.getItem("ic_vid"), s = b.ss.getItem("ic_sid");
  assert.match(v, /^[a-z0-9]{16,32}$/);
  assert.deepEqual(pv, { k: "pv", p: "/kasse", r: "", c: 1, v, s, us: "g", um: "cpc", uc: "x" });
  assert.equal(co.k, "checkout");
  assert.deepEqual(b.scripts, ["https://www.googletagmanager.com/gtag/js?id=AW-1"]);
  const dl = globalThis.dataLayer.map(a => Array.from(a));
  assert.deepEqual(dl[0], ["consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 500 }]);
  assert.deepEqual(dl.find(a => a[0] === "consent" && a[1] === "update")[2], { analytics_storage: "denied", ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
  assert.deepEqual(dl.find(a => a[0] === "config"), ["config", "AW-1", { send_page_view: false }]);

  b.ev("purchase", { id: "IC-7", value: 25.49, currency: "EUR" });
  b.ev("purchase", { id: "IC-7", value: 25.49, currency: "EUR" });
  await tick(50);
  const buys = b.ev1().filter(x => x.k === "purchase");
  assert.equal(buys.length, 1);
  assert.equal(buys[0].m, 2549);
  const conv = globalThis.dataLayer.map(a => Array.from(a)).filter(a => a[1] === "conversion");
  assert.equal(conv.length, 1);
  const tid = createHash("sha256").update("ic-order:IC-7").digest("hex").slice(0, 32);
  assert.deepEqual(conv[0], ["event", "conversion", { send_to: "AW-1/LBL", transaction_id: tid, value: 25.49, currency: "EUR" }]);
  const st = JSON.parse(b.ls.getItem("instacode_v1"));
  assert.deepEqual([st.evb, st.tkb], [["IC-7"], ["IC-7"]]);
});

test("Einwilligung Fassung 2 zählt weiter, fragt aber neu, sobald Werkzeuge eingetragen sind", async () => {
  const b = await browserLike({ state: { ckv: 2, cookie: "stat" }, track: GADS });
  assert.equal(b.ev1()[0].c, 1);
  assert.equal(b.mod.ckAsk(), true);
  assert.deepEqual(b.scripts, []);
});

test("Wahl im Cookie-Fenster: gespeichert wie bisher, Widerruf löscht die Kennung", async () => {
  const b = await browserLike({ track: GADS });
  b.mod.choose("all");
  await tick(80);
  let st = JSON.parse(b.ls.getItem("instacode_v1"));
  assert.deepEqual([st.ck.s, st.ck.m, st.ckv, st.cookie], [true, true, 3, "all"]);
  const ks = b.ev1().map(x => x.k);
  assert.deepEqual(ks, ["pv", "cookie_all", "pv"]);
  assert.equal(b.ev1()[1].c, 1);
  assert.equal(b.scripts.length, 1);
  const v = b.ls.getItem("ic_vid");
  b.mod.choose("pick", { s: false, m: false });
  await tick(200);
  st = JSON.parse(b.ls.getItem("instacode_v1"));
  assert.equal(st.cookie, "min");
  assert.equal(b.ls.getItem("ic_vid"), null);
  assert.deepEqual(b.sent.find(x => x.url === "/api/ev/forget").body, { v });
  assert.deepEqual(b.ev1().at(-1), { k: "cookie_ok", p: "/", r: "" });
  assert.ok(b.sent.some(x => x.reload), "nach dem Widerruf lädt die Seite neu");
});

test("Fehler der Zahlung gehen an /api/xlog, höchstens viermal je Seite", async () => {
  const b = await browserLike({ state: ALL });
  for (let i = 0; i < 6; i++) b.mod.xlog("kasse", "card", { type: "card_error", code: "card_declined", decline_code: "x" });
  globalThis.dispatchEvent(new CustomEvent("ic:xlog", { detail: { step: "js", error: { message: "IntegrationError: kaputt" } } }));
  await tick(10);
  const logs = b.sent.filter(x => x.url === "/api/xlog");
  assert.equal(logs.length, 4);
  assert.deepEqual(logs[0].body, { step: "kasse", w: "card", type: "card_error", code: "card_declined", dc: "x", msg: "" });
});

test("Suchbegriffe wie im bisherigen Shop: search mit, search0 ohne Treffer, ohne Kennung, nicht doppelt", async () => {
  const b = await browserLike({ state: ALL, path: "/kategorie/gaming", track: GADS });
  b.ev("search", { q: " steam ", n: 3 });
  b.ev("search", { q: "steam", n: 3 });
  b.ev("search", { q: "x", n: 0 });
  b.ev("search", { q: "qwertz", n: 0 });
  await tick(10);
  assert.deepEqual(b.ev1().filter(x => /^search/.test(x.k)), [{ k: "search", p: "/kategorie/gaming", q: "steam" }, { k: "search0", p: "/kategorie/gaming", q: "qwertz" }]);
});
