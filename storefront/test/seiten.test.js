// Seiten der Website gegen einen nachgebauten Shop-Server: Was rendert die Website selbst, was reicht sie weiter?

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startShop, startSite } from "./helfer/attrappe.js";

let shop, site;
before(async () => { shop = await startShop(); site = await startSite(shop.url); });
after(async () => { await site.stop(); await shop.stop(); });

const own = p => { assert.equal(p.status, 200); assert.match(p.text, /<html lang="de"/); assert.doesNotMatch(p.text, /ALT:/); };
const legacy = (p, path) => { assert.equal(p.status, 200); assert.match(p.text, new RegExp("ALT:" + path.replace(/[/-]/g, "\\$&") + "<")); };

test("Startseite kommt von der Website", async () => {
  const p = await site.page("/");
  own(p);
  assert.match(p.text, /Steam/);
  assert.match(p.text, /bis zu 24 Stunden/);
  assert.equal(p.headers.get("content-language"), "de");
});

test("Produktseite: Beträge, Preis, strukturierte Daten", async () => {
  const p = await site.page("/marke/steam");
  own(p);
  assert.match(p.text, /<h1[^>]*>Steam<\/h1>/);
  assert.match(p.text, /name="a" value="20"/);
  assert.match(p.text, /"@type":"Product"/);
  assert.match(p.text, /Servicegebühr/);
});

test("Produktseite: ausverkaufte Beträge sind gesperrt, ganz ausverkaufte Produkte sagen es", async () => {
  const part = await site.page("/marke/nintendo");
  own(part);
  assert.match(part.text, /name="a" value="15"[^>]* disabled/);
  assert.doesNotMatch(part.text, /name="a" value="25"[^>]* disabled/);
  const all = await site.page("/marke/roblox");
  own(all);
  assert.match(all.text, /Derzeit ausverkauft/);
});

test("Unbekannte Marke, Kategorie und Adresse beantwortet der Shop-Server", async () => {
  legacy(await site.page("/marke/gibt-es-nicht"), "/marke/gibt-es-nicht");
  legacy(await site.page("/kategorie/quatsch"), "/kategorie/quatsch");
  legacy(await site.page("/admin"), "/admin");
});

test("Kategorie, Marken von A bis Z, Neu", async () => {
  const c = await site.page("/kategorie/gaming");
  own(c);
  assert.match(c.text, /href="\/marke\/steam"/);
  own(await site.page("/kategorien"));
  own(await site.page("/marken"));
  own(await site.page("/neu"));
});

test("Suche findet Marken und gibt Eingaben nie ungeschützt aus", async () => {
  const p = await site.page("/suche?q=steam");
  own(p);
  assert.match(p.text, /href="\/marke\/steam"/);
  const x = await site.page("/suche?q=" + encodeURIComponent(`"><script>alert(1)</script>`));
  own(x);
  assert.doesNotMatch(x.text, /<script>alert\(1\)/);
  assert.match(x.text, /&lt;script&gt;alert\(1\)/);
});

test("Handy aufladen: Übersicht, Anbieterseite, anderes Land", async () => {
  const p = await site.page("/aufladen");
  own(p);
  assert.match(p.text, /data-topup=/);
  assert.match(p.text, /Telekom/);
  const brand = await site.page("/marke/telekom");
  own(brand);
  assert.match(brand.text, /data-topup=/);
  const tr = await site.page("/aufladen?land=TR");
  own(tr);
  assert.match(tr.text, /Turkcell/);
  assert.doesNotMatch(tr.text, /Lycamobile/);
});

test("Länderseiten: nur bekannte Länder und Kategorien mit Karten", async () => {
  const p = await site.page("/land/tuerkei");
  own(p);
  assert.match(p.text, /für die Türkei/);
  assert.match(p.text, /href="\/marke\/amazon-tr"/);
  assert.doesNotMatch(p.text, /href="\/marke\/steam"/);
  own(await site.page("/land/tuerkei/gaming"));
  legacy(await site.page("/land/tuerkei/keys"), "/land/tuerkei/keys");
  legacy(await site.page("/land/quatsch"), "/land/quatsch");
});

test("Themenseite kommt aus den Daten des Shop-Servers; ohne Daten bleibt sie beim Shop-Server", async () => {
  const p = await site.page("/gta-6");
  own(p);
  assert.match(p.text, /"@type":"FAQPage"|"@type":"BreadcrumbList"/);
  legacy(await site.page("/rechnungskauf"), "/rechnungskauf");
});

test("Plattformseite zeigt alle Stufen einer Mitgliedschaft", async () => {
  const p = await site.page("/plattform/playstation");
  own(p);
  for (const id of ["psplus-essential", "psplus-extra", "psplus-premium"]) assert.match(p.text, new RegExp(`href="/marke/${id}"`));
  legacy(await site.page("/plattform/quatsch"), "/plattform/quatsch");
});

test("Angebote und Trends rendern auch mit wenig Daten", async () => {
  own(await site.page("/angebote"));
  own(await site.page("/trends"));
});

test("Geschenk-Finder: Formular und Karten zu Vorschlägen", async () => {
  const p = await site.page("/geschenk-finder");
  own(p);
  assert.match(p.text, /name="budget" value="25" checked/);
  const k = await site.page("/_/finder/karten?i=steam:20,steam:7,telekom:15,roblox:10,gibtsnicht:5");
  assert.equal(k.status, 200);
  assert.equal(k.headers.get("x-robots-tag"), "noindex");
  assert.equal((k.text.match(/class="gf-pick"/g) || []).length, 1, "nur lieferbare Karten mit gültigem Betrag, keine Aufladung");
  assert.match(k.text, /data-id="steam" data-a="20"/);
});

test("Sprache: ?hl=en stellt um und merkt sich die Wahl", async () => {
  const r = await site.get("/?hl=en");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie") || "", /hl=en/);
  assert.match(await r.text(), /<html lang="en"/);
  const ar = await site.page("/?hl=ar");
  assert.match(ar.text, /<html lang="ar" dir="rtl"/);
});

test("Schreibende Anfragen gehen unverändert an den Shop-Server", async () => {
  const n = shop.seen.length;
  const r = await site.get("/api/quote", { method: "POST", headers: { "content-type": "application/json", cookie: "sid=abc" }, body: JSON.stringify({ items: [{ id: "steam", a: 20, q: 1 }] }) });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, echo: `{"items":[{"id":"steam","a":20,"q":1}]}` });
  const hit = shop.seen.slice(n).find(x => x.method === "POST" && x.path === "/api/quote");
  assert.ok(hit, "Anfrage kam beim Shop-Server an");
  assert.equal(hit.headers.cookie, "sid=abc");
  assert.equal(hit.headers.host, "shop.example");
});

test("Eigene Dateien und Erreichbarkeit", async () => {
  const h = await site.get("/_/health");
  assert.equal(h.status, 200);
  const { v } = await h.json();
  const css = await site.get(`/_/${v}/app.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get("cache-control"), /immutable/);
  const js = await site.get(`/_/${v}/js/cart.js`);
  assert.equal(js.status, 200);
});

test("Symbol und Vorschaubild kommen im neuen Design von der Website", async () => {
  for (const [url, type] of [["/favicon.svg", "image/svg+xml"], ["/favicon.ico", "image/png"], ["/apple-touch-icon.png", "image/png"], ["/og.png", "image/png"]]) {
    const r = await site.get(url);
    assert.equal(r.status, 200, url);
    assert.match(r.headers.get("content-type"), new RegExp("^" + type.replace("+", "\\+")), url);
    await r.arrayBuffer();
  }
});

test("Schutz-Kopfzeilen auf eigenen Seiten; durchgereichte Antworten behalten die des Shop-Servers", async () => {
  const own = await site.get("/", { headers: { "x-forwarded-proto": "https" } });
  assert.equal(own.headers.get("x-content-type-options"), "nosniff");
  assert.equal(own.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(own.headers.get("referrer-policy"), "no-referrer");
  assert.match(own.headers.get("strict-transport-security") || "", /max-age=31536000/);
  await own.text();
  const plain = await site.get("/");
  assert.equal(plain.headers.get("strict-transport-security"), null);
  await plain.text();
});
