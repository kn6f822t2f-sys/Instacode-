// Hilfe und Rechtstexte gegen einen nachgebauten Shop-Server: Fragen mit den Fakten aus den Einstellungen,
// Suche ohne Skript, strukturierte Daten, Rechtstexte mit den Bedingungen aus der Konfiguration.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startShop, startSite } from "./helfer/attrappe.js";

const base = JSON.parse(readFileSync(new URL("./fixtures/config.json", import.meta.url), "utf8"));
// Zweiter Shop mit anderen Einstellungen: automatische Lieferung, feste Gebühr, Anmeldung über Google und SMS,
// Telefon-Assistent, keine Klarna-Freigabe, Support-Adresse mit Zeichen, die maskiert werden müssen.
const other = { ...base, deliv: { mode: "auto", text: "bis zu 2 Stunden" }, feeT: null, fee: 199, klarna: [], site: "", support: `hilfe+"x"@shop.example`,
  auth: { code: true, google: true, sms: true }, phone: { tel: "+4922000000", show: "0220 00000" }, track: { ga4: "G-TEST" } };

let shop, site, shop2, site2;
before(async () => {
  shop = await startShop(); site = await startSite(shop.url);
  shop2 = await startShop((req, url, send) => url.pathname === "/api/config" ? (send(200, "application/json", JSON.stringify(other)), true) : false);
  site2 = await startSite(shop2.url);
});
after(async () => { await site.stop(); await shop.stop(); await site2.stop(); await shop2.stop(); });

const own = p => { assert.equal(p.status, 200); assert.match(p.text, /<html lang="/); assert.doesNotMatch(p.text, /ALT:/); };
const text = h => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const ld = (h, type) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])).find(j => j["@type"] === type);
const visibleQuestions = h => [...h.matchAll(/<details data-hp-q="[^"]*"( hidden)?[^>]*>\s*<summary><span>([^<]*)<\/span>/g)].filter(m => !m[1]).map(m => m[2]);

test("Hilfe: elf Fragen in fünf Themen, Lieferzeit und Zahlungsarten aus den Einstellungen", async () => {
  const p = await site.page("/hilfe");
  own(p);
  // Elf: „Kann ich einen Gutschein verschenken?“ fehlt, solange die Produktseite „Als Geschenk senden“ nicht anbietet
  assert.equal(visibleQuestions(p.text).length, 11);
  assert.doesNotMatch(p.text, /Als Geschenk senden/);
  for (const topic of ["Lieferung und Codes", "Bezahlung und Belege", "Einlösen und Regionen", "Geschenke und Ausland", "Konto und Rückgabe"]) assert.match(p.text, new RegExp(`<h2 class="hp-group-h"[^>]*>${topic}</h2>`));
  const t = text(p.text);
  assert.match(t, /Die Lieferzeit beträgt bis zu 24 Stunden nach Zahlungseingang/);
  assert.doesNotMatch(t, /Meist sofort/);
  assert.match(t, /Apple Pay, Google Pay, PayPal, Karte oder Klarna \(nur für /);
  assert.match(t, /Achtung! Kreditaufnahme kostet Geld\./);
  assert.match(p.text, /href="mailto:hilfe@shop\.example"/);
  assert.match(p.text, /<nav class="hp-legal"[^>]*>\s*<a href="\/agb">/);
  assert.match(p.text, /<meta name="robots" content="index,follow/);
  assert.match(p.text, /<link rel="canonical" href="https:\/\/shop\.example\/hilfe">/);
  assert.match(p.headers.get("cache-control"), /private, no-cache/);
});

test("Hilfe: FAQPage-Daten mit allen Fragen und Antworten", async () => {
  const p = await site.page("/hilfe");
  const faq = ld(p.text, "FAQPage");
  assert.ok(faq, "FAQPage fehlt");
  assert.equal(faq.mainEntity.length, 11);
  assert.equal(faq.mainEntity[0]["@type"], "Question");
  assert.match(faq.mainEntity[0].acceptedAnswer.text, /bis zu 24 Stunden/);
});

test("Hilfe: Suche ohne Skript blendet unpassende Fragen aus, gibt Eingaben nie ungeschützt aus", async () => {
  const p = await site.page("/hilfe?q=Rechnung");
  own(p);
  assert.deepEqual(visibleQuestions(p.text), ["Kann ich Gutscheine auf Rechnung kaufen?", "Bekomme ich eine Rechnung oder einen Beleg?"]);
  assert.match(p.text, /<meta name="robots" content="noindex,follow">/);
  assert.match(p.text, /<link rel="canonical" href="https:\/\/shop\.example\/hilfe">/);
  const none = await site.page("/hilfe?q=" + encodeURIComponent(`"><script>alert(1)</script>`));
  own(none);
  assert.doesNotMatch(none.text, /<script>alert/);
  assert.equal(visibleQuestions(none.text).length, 0);
  assert.match(none.text, /data-hp-none>/);
  assert.match(none.text, /Keine Treffer/);
});

test("Hilfe: andere Einstellungen ändern die Antworten (automatische Lieferung, keine Klarna-Freigabe, Telefon)", async () => {
  const p = await site2.page("/hilfe");
  own(p);
  const t = text(p.text);
  assert.match(t, /Meist sofort: Nach der Zahlung kommt dein Code automatisch per E-Mail\. .*Lieferzeit bis zu 2 Stunden/);
  assert.match(t, /Kauf auf Rechnung ist derzeit nicht möglich/);
  assert.doesNotMatch(t, /Klarna \(nur/);
  assert.match(p.text, /href="tel:\+4922000000"/);
  assert.match(p.text, /href="mailto:hilfe\+&quot;x&quot;@shop\.example"/);
});

test("Rechtstexte: alle fünf Seiten kommen von der Website, mit Umschalter, Stand und Canonical", async () => {
  const docs = { agb: "Allgemeine Geschäftsbedingungen", widerruf: "Widerrufsbelehrung", datenschutz: "Datenschutzerklärung", preise: "Preise und Gebühren", impressum: "Impressum" };
  for (const [id, h1] of Object.entries(docs)) {
    const p = await site.page("/" + id);
    own(p);
    assert.match(p.text, new RegExp(`<h1 class="page-title">${h1}</h1>`), id);
    assert.match(p.text, new RegExp(`<a class="chip" href="/${id}" aria-current="page">`), id);
    assert.match(p.text, new RegExp(`<link rel="canonical" href="https://shop\\.example/${id}">`), id);
    assert.match(p.text, /<meta name="robots" content="index,follow/, id);
    if (id !== "impressum") assert.match(p.text, /<p class="lgl-stand">Stand: Dezember 2026<\/p>/, id);
    assert.match(p.text, /hilfe@shop\.example/, id);
  }
});

test("Impressum: Anbieter und Anschrift wie auf der bisherigen Seite", async () => {
  const t = text((await site.page("/impressum")).text);
  assert.match(t, /Instantcodes – Ekrem Dinler c\/o Online-Impressum 11678 Europaring 90 53757 Sankt Augustin E-Mail: hilfe@shop\.example/);
});

test("AGB und Preise: gestaffelte Servicegebühr aus den Einstellungen, feste Gebühr im zweiten Shop", async () => {
  const rule = "bis 20,00 € Warenwert 1,49 €, bis 50,00 € 2,49 €, bis 100,00 € 4,49 €, bis 200,00 € 7,99 €, darüber 4 % des Warenwerts";
  const agb = text((await site.page("/agb")).text).replace(/ /g, " ");
  assert.ok(agb.includes(`Servicegebühr an, deren Höhe sich nach dem Warenwert der Bestellung richtet (${rule}).`));
  assert.match(agb, /Onlineshop instantcodes \(shop\.example\)\./);
  const preise = text((await site.page("/preise")).text).replace(/ /g, " ");
  assert.ok(preise.includes(`Ihre Höhe richtet sich nach dem Warenwert der Bestellung: ${rule}.`));
  const agb2 = text((await site2.page("/agb")).text).replace(/ /g, " ");
  assert.match(agb2, /Servicegebühr von 1,99 € an, die im Warenkorb/);
  assert.match(agb2, /Onlineshop instantcodes\. Anbieter/);
});

test("Datenschutz: nennt nur eingerichtete Anmeldungen und Werkzeuge, Nummern verschieben sich mit dem Telefon-Assistenten", async () => {
  const a = text((await site.page("/datenschutz")).text);
  assert.doesNotMatch(a, /Anmeldung über einen Anbieter/);
  assert.doesNotMatch(a, /KI-Telefonassistent/);
  assert.match(a, /5\. Cookies und lokaler Speicher/);
  assert.match(a, /und die Cookies der genannten Werkzeuge werden entfernt/);
  const p2 = await site2.page("/datenschutz");
  const b = text(p2.text);
  assert.match(b, /Anmeldung über einen Anbieter: Google \(Google Ireland Ltd\., Irland\)\./);
  assert.match(b, /Anmeldung per SMS-Code: Twilio/);
  assert.match(b, /5\. KI-Telefonassistent Unter unserer Rufnummer 0220 00000 nimmt/);
  assert.match(b, /6\. Cookies und lokaler Speicher/);
  assert.match(b, /\(siehe Abschnitt 8\)/);
  assert.match(b, /Google Analytics 4/);
  assert.doesNotMatch(b, /Meta-Pixel/);
  assert.match(p2.text, /<h2 id="datenschutz-6" tabindex="-1">6\. Cookies/);
});

test("Rechtstexte in anderen Sprachen: AGB bleiben deutsch mit Hinweis, Preise werden übersetzt", async () => {
  const p = await site.page("/agb?hl=en");
  own(p);
  assert.match(p.text, /<html lang="en"/);
  assert.match(p.text, /This legal text is only binding in German, so it is not translated\./);
  assert.match(p.text, /<article class="prose lgl-doc" lang="de" dir="ltr">/);
  assert.match(p.text, /<h1 class="page-title">Allgemeine Geschäftsbedingungen<\/h1>/);
  const pr = await site.page("/preise?hl=en");
  own(pr);
  assert.doesNotMatch(pr.text, /only binding in German/);
  assert.match(pr.text, /<article class="prose lgl-doc">/);
  assert.doesNotMatch((await site.page("/agb")).text, /lgl-note/);
});
