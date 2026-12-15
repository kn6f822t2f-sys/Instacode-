// Warenkorb und Kasse gegen einen nachgebauten Shop-Server: Gerüst der Seiten, Rechtstexte wörtlich, keine
// Zwischenspeicherung, Auskunft je Warenkorb-Zeile, Anmeldung über das Cookie des Shop-Servers.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { startShop, startSite } from "./helfer/attrappe.js";

// Cookie „konto=1“: angemeldetes Konto. Cookie „ev=1“: E-Mail-Adresse schon bestätigt (ohne Konto).
const who = (req, url, send) => {
  const c = req.headers.cookie || "";
  if (url.pathname === "/api/me") return send(200, "application/json", JSON.stringify({ user: /konto=1/.test(c) ? { id: 7, email: "konto-test@example.com", name: "Tina Test", verified: true } : null })), true;
  if (url.pathname === "/api/checkout/email") return send(200, "application/json", JSON.stringify({ email: /ev=1/.test(c) ? "bestaetigt-test@example.com" : null })), true;
  return false;
};

let shop, site;
before(async () => { shop = await startShop(who); site = await startSite(shop.url); });
after(async () => { await site.stop(); await shop.stop(); });

const own = p => { assert.equal(p.status, 200); assert.match(p.text, /<html lang="de"/); assert.doesNotMatch(p.text, /ALT:/); };
const data = text => JSON.parse(/<script type="application\/json" id="ckData">(.*?)<\/script>/s.exec(text)[1]);

test("Warenkorb: eigene Seite, nicht indexiert, nie aufbewahrt, ein Weg zur Kasse", async () => {
  const p = await site.page("/warenkorb");
  own(p);
  assert.equal(p.headers.get("cache-control"), "no-store");
  assert.match(p.text, /<meta name="robots" content="noindex/);
  assert.match(p.text, /<a class="btn btn-go btn-wide" href="\/kasse" data-go>Zur Kasse<\/a>/);
  assert.match(p.text, /Dein Warenkorb ist leer/);
  assert.match(p.text, /warenkorb\.js/);
  // Lieferzeit aus den Einstellungen, nie „sofort“
  assert.match(p.text, /in bis zu 24 Stunden/);
  assert.doesNotMatch(p.text, /sofort/i);
});

test("Kasse: Zustimmung und Bestellknopf wörtlich wie im bisherigen Shop", async () => {
  const p = await site.page("/kasse");
  own(p);
  assert.equal(p.headers.get("cache-control"), "no-store");
  assert.match(p.text, /<meta name="robots" content="noindex,nofollow"/);
  const consent = /<label class="check ck-consent"[^>]*>(.*?)<\/label>/s.exec(p.text)[1].replace(/<input[^>]*>/, "").replace(/<[^>]+>/g, "").trim();
  assert.equal(consent, "Ich akzeptiere die AGB und habe die Datenschutzerklärung gelesen. Ich stimme der sofortigen Lieferung zu und weiß, dass mein Widerrufsrecht damit erlischt.");
  for (const href of ["/agb", "/datenschutz", "/widerruf"]) assert.match(p.text, new RegExp(`<a href="${href}" target="_blank" rel="noopener">`));
  assert.match(p.text, /<button class="btn btn-go btn-wide ck-paybtn" type="submit" data-pay>.*<span>Zahlungspflichtig bestellen<\/span><\/button>/);
  assert.equal(p.text.match(/btn-go/g).length, 2);   // Bestellknopf und „bezahlen“ im Zahlungsblatt (eigene Ansicht)
});

test("Kasse: Zahlungsarten aus den Einstellungen in der Reihenfolge des bisherigen Shops, Klarna erst nach Prüfung des Warenkorbs", async () => {
  const p = await site.page("/kasse");
  const order = [...p.text.matchAll(/name="pm" value="([a-z_]+)"/g)].map(m => m[1]);
  assert.deepEqual(order, ["card", "klarna", "amazon_pay", "revolut_pay", "paypal", "eps", "bancontact"]);
  assert.match(p.text, /<label class="ck-pm" data-klarna hidden>/);
  assert.match(p.text, /Achtung! Kreditaufnahme kostet Geld\./);
  assert.match(p.text, /<b>Karte, Apple Pay, Google Pay<\/b><small>Visa, Mastercard, Amex<\/small>/);
  assert.match(p.text, /src="\/pay\/apple-pay\.svg"/);
  const d = data(p.text);
  assert.deepEqual({ payments: d.payments, sheet: d.sheet, evreq: d.evreq, direct: d.direct, pk: d.pk }, { payments: true, sheet: true, evreq: false, direct: ["amazon_pay", "revolut_pay", "paypal"], pk: "pk_test_fixture" });
});

test("Kasse ohne Cookie: keine Adresse, der Shop-Server wird gar nicht erst gefragt", async () => {
  const before = shop.seen.length;
  const d = data((await site.page("/kasse")).text);
  assert.deepEqual({ email: d.email, user: d.user, verified: d.verified }, { email: "", user: false, verified: false });
  assert.ok(!shop.seen.slice(before).some(r => r.path === "/api/me" || r.path === "/api/checkout/email"));
});

test("Kasse mit Konto oder bestätigter Adresse: E-Mail steht fest, Cookie geht an den Shop-Server", async () => {
  const before = shop.seen.length;
  const k = data((await site.page("/kasse", { headers: { cookie: "konto=1" } })).text);
  assert.deepEqual({ email: k.email, user: k.user, name: k.name }, { email: "konto-test@example.com", user: true, name: "Tina Test" });
  const me = shop.seen.slice(before).find(r => r.path === "/api/me");
  assert.equal(me.headers.cookie, "konto=1");
  const e = data((await site.page("/kasse", { headers: { cookie: "ev=1" } })).text);
  assert.deepEqual({ email: e.email, user: e.user, verified: e.verified }, { email: "bestaetigt-test@example.com", user: false, verified: true });
});

test("Alte Schritt-Adressen der Kasse führen auf die eine Kasse", async () => {
  for (const p of ["/kasse/kontakt", "/kasse/zahlung", "/kasse/pruefen"]) {
    const r = await site.get(p);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "/kasse");
  }
});

test("Auskunft je Warenkorb-Zeile: Name, Schild, Cent-Preis, Bestand; Unbekanntes als ok: false, nie zwischengespeichert", async () => {
  const r = await site.get("/_/kasse/korb?i=" + encodeURIComponent("steam:20,nintendo:15,lyca:10,steam:21,gibtsnicht:5,<b>:1"));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const { items } = await r.json();
  const by = Object.fromEntries(items.map(x => [`${x.id}:${x.a}`, x]));
  assert.deepEqual(Object.keys(by), ["steam:20", "nintendo:15", "lyca:10", "steam:21", "gibtsnicht:5"]);
  assert.deepEqual({ ok: by["steam:20"].ok, name: by["steam:20"].name, unit: by["steam:20"].unit, sold: by["steam:20"].sold, url: by["steam:20"].url }, { ok: true, name: "Steam", unit: 2000, sold: false, url: "/marke/steam" });
  assert.match(by["steam:20"].face, /^<span class="card/);
  assert.equal(by["nintendo:15"].sold, true);
  assert.deepEqual({ topup: by["lyca:10"].topup, url: by["lyca:10"].url }, { topup: true, url: "/aufladen?op=lyca" });
  assert.deepEqual(by["steam:21"], { id: "steam", a: 21, ok: false });
  assert.deepEqual(by["gibtsnicht:5"], { id: "gibtsnicht", a: 5, ok: false });
});

test("Arabisch: Kasse von rechts nach links, Texte der Skripte liegen übersetzbar in der Seite", async () => {
  const p = await site.page("/kasse?hl=ar");
  assert.equal(p.status, 200);
  assert.match(p.text, /<html lang="ar" dir="rtl">/);
  const texte = JSON.parse(/<script type="application\/json" id="texte">(.*?)<\/script>/s.exec(p.text)[1]);
  assert.ok("Bitte setz den Haken bei AGB und sofortiger Lieferung." in texte);
  assert.ok("Der Preis hat sich gerade geändert. Bitte prüfen und erneut bestellen." in texte);
});

test("Jeder Satz, den Warenkorb und Kasse im Browser zeigen, steht in einer Textliste (src/texts)", async () => {
  const lists = await Promise.all(readdirSync(new URL("../src/texts/", import.meta.url)).map(f => import(`../src/texts/${f}`)));
  const known = new Set(lists.flatMap(m => m.default));
  const missing = [];
  for (const f of ["warenkorb", "kasse", "pay-korb", "pay-sheet", "pay-code", "cart", "shop"]) {
    const src = readFileSync(new URL(`../public/js/${f}.js`, import.meta.url), "utf8");
    for (const [, s] of src.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) if (!known.has(s)) missing.push(`${f}.js: ${s}`);
  }
  // Sätze, die als Konstante oder Rechenergebnis durch t() gehen
  const { pmFine } = await import("../public/js/pay-rechnen.js");
  for (const s of [pmFine({ sheet: false }, "card")[0], pmFine({ sheet: true, direct: ["paypal"] }, "paypal")[0], pmFine({ sheet: true }, "card")[0], pmFine({ sheet: true }, "eps")[0]]) if (!known.has(s)) missing.push("pmFine: " + s);
  const consts = readFileSync(new URL("../public/js/pay-sheet.js", import.meta.url), "utf8").matchAll(/const (?:XFAIL|NET_MSG|SRV_MSG) = "([^"]+)"/g);
  for (const [, s] of consts) if (!known.has(s)) missing.push("pay-sheet.js: " + s);
  assert.deepEqual(missing, []);
});
