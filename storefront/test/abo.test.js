// Abo: Pläne und Abschluss, Vertragsseite (Codes, nie speichern, nicht im Suchindex), Kündigungsformular.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startShop, startSite } from "./helfer/attrappe.js";

const PLANS = readFileSync(new URL("./fixtures/abo-plans.json", import.meta.url), "utf8");
const KEY = "schluessel-12345678";
const DAY = 864e5, now = Date.now();
const sub = (over = {}) => ({
  id: "AB-TEST1234", plan: "premium", planName: "Premium", price: 5000, months: 3, status: "active",
  started_at: now - 40 * DAY, next_charge: now + 50 * DAY, next_delivery: now + 20 * DAY, earliest_end: now + 50 * DAY,
  cancel_at: null, cancel_requested_at: null, ended_at: null, refund_due: 0, refunded: 0,
  deliveries: [
    { month: 1, due_at: now - 40 * DAY, status: "delivered", delivered_at: now - 40 * DAY, items: [
      { brand: "netflix", name: "Netflix", label: "Netflix-Guthaben 15 €", face: 1500, every: 1, codes: ["NFLX-AAAA-BBBB"] },
      { brand: "x", name: "<b>Böse</b>", label: "<img src=x onerror=alert(1)>", face: 1000, every: 1, codes: ["\"><script>alert(1)</script>"] }] },
    { month: 2, due_at: now - 10 * DAY, status: "pending", delivered_at: null, items: [] },
  ],
  ...over,
});
let state = "active", plans = PLANS;

let shop, site;
before(async () => {
  shop = await startShop((req, url, send) => {
    if (req.method !== "GET") return false;
    const json = (code, o) => { send(code, "application/json", typeof o === "string" ? o : JSON.stringify(o)); return true; };
    if (url.pathname === "/api/abo/plans") return json(200, plans);
    if (url.pathname === "/api/checkout/email") return json(200, { email: /(^|; )ic_ev=ok/.test(req.headers.cookie || "") ? "kunde@example.com" : null });
    if (url.pathname === "/api/me") return json(200, { user: /(^|; )sid=ok/.test(req.headers.cookie || "") ? { id: 7, email: "kunde@example.com", name: "Kim Kundin", verified: true } : null });
    if (url.pathname === "/api/abo/vertrag/AB-TEST1234") return url.searchParams.get("k") === KEY ? json(200, { sub: sub({ status: state }), email: "kunde@example.com" }) : json(404, { error: "Abo nicht gefunden" });
    if (url.pathname.startsWith("/api/abo/vertrag/")) return json(404, { error: "Abo nicht gefunden" });
    return false;
  });
  site = await startSite(shop.url);
});
after(async () => { await site.stop(); await shop.stop(); });

test("Abo: drei Pläne, erster gewählt, Abschluss mit E-Mail-Schritt", async () => {
  const r = await site.page("/abo");
  assert.equal(r.status, 200);
  for (const name of ["Pro", "Premium", "Max"]) assert.match(r.text, new RegExp(`class="ab-plan-name"[^>]*>${name}<`));
  assert.match(r.text, /data-abo="[^"]*&quot;plan&quot;:&quot;pro&quot;/);
  assert.match(r.text, /data-abo="[^"]*&quot;email&quot;:&quot;&quot;/);
  assert.match(r.text, /<form[^>]* data-mail/);
  assert.match(r.text, /<form[^>]* data-code[^>]* hidden/);
  assert.match(r.text, /Zahlungspflichtig abonnieren/);
  assert.match(r.text, /href="\/kuendigen"/);
  assert.match(r.text, /"@type":"FAQPage"/);
  assert.equal(r.headers.get("cache-control"), "private, no-cache");
  assert.match(r.text, /js\/abo\.js"/);
});

test("Abo: Plan aus der Adresse wird gewählt, unbekannter Plan fällt auf den ersten", async () => {
  const a = await site.page("/abo?plan=premium");
  assert.match(a.text, /data-abo="[^"]*&quot;plan&quot;:&quot;premium&quot;/);
  assert.match(a.text, /50,00\s€/);
  const b = await site.page("/abo?plan=%22%3E%3Cscript%3E");
  assert.equal(b.status, 200);
  assert.match(b.text, /data-abo="[^"]*&quot;plan&quot;:&quot;pro&quot;/);
  assert.doesNotMatch(b.text, /"><script>/);
});

test("Abo: bestätigte E-Mail wird gezeigt, Seite dann nie speichern", async () => {
  const r = await site.page("/abo?plan=max", { headers: { cookie: "ic_ev=ok" } });
  assert.equal(r.status, 200);
  assert.match(r.text, /kunde@example\.com/);
  assert.doesNotMatch(r.text, /<form[^>]* data-mail/);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("Abo: ohne Pläne vom Shop bleibt die Seite beim Shop-Server", async () => {
  plans = JSON.stringify({ plans: [] });
  const other = await startSite(shop.url);
  try {
    const r = await other.page("/abo");
    assert.match(r.text, /ALT:\/abo/);
  } finally { await other.stop(); plans = PLANS; }
});

test("Vertrag: Codes sichtbar, fremde Texte entschärft, nie speichern, nicht im Suchindex", async () => {
  state = "active";
  const r = await site.page(`/abo/AB-TEST1234?k=${KEY}`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  assert.match(r.headers.get("x-robots-tag") || "", /noindex/);
  assert.match(r.text, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(r.text, /class="code-val"[^>]*>NFLX-AAAA-BBBB</);
  assert.match(r.text, /data-copy="NFLX-AAAA-BBBB"/);
  assert.doesNotMatch(r.text, /<img src=x onerror/);
  assert.doesNotMatch(r.text, /"><script>alert\(1\)/);
  assert.match(r.text, /href="\/kuendigen\?abo=AB-TEST1234"/);
  assert.match(r.text, /data-vertrag data-wait="20000"/);
  assert.ok(!r.text.includes(KEY), "Schlüssel steht nicht im HTML");
});

test("Vertrag: Zahlung noch offen wird kurz getaktet aufgefrischt; Bruchstück für das Auffrischen", async () => {
  state = "pending";
  const r = await site.page(`/abo/AB-TEST1234?k=${KEY}&neu=1`);
  assert.match(r.text, /data-vertrag data-wait="2500"/);
  assert.match(r.text, /Zahlung wird bestätigt/);
  const part = await site.page(`/abo/AB-TEST1234?teil=1&k=${KEY}`);
  assert.equal(part.status, 200);
  assert.equal(part.headers.get("cache-control"), "no-store");
  assert.match(part.text, /^\s*<div data-vertrag/);
  assert.doesNotMatch(part.text, /<html/);
  state = "active";
});

test("Vertrag: falscher Schlüssel oder unbekannte Nummer zeigt 404, kaputte Nummer geht nicht an den Shop", async () => {
  const a = await site.page("/abo/AB-TEST1234?k=falscher-schluessel");
  assert.equal(a.status, 404);
  assert.match(a.text, /Abo nicht gefunden/);
  assert.doesNotMatch(a.text, /NFLX-AAAA-BBBB/);
  const b = await site.page("/abo/AB-NOPE0000");
  assert.equal(b.status, 404);
  const c = await site.page("/abo/AB-TEST1234?teil=1&k=falsch-falsch");
  assert.equal(c.status, 404);
  assert.equal(c.text, "");
  const lower = await site.page(`/abo/ab-test1234?k=${KEY}`);
  assert.equal(lower.status, 200, "Kleinschreibung in der Adresse geht auch");
});

test("Kündigen: Formular ohne Anmeldung, Vertragsnummer aus der Adresse, Name und E-Mail aus dem Konto", async () => {
  const r = await site.page("/kuendigen");
  assert.equal(r.status, 200);
  assert.match(r.text, /<h1[^>]*>Verträge hier kündigen</);
  assert.match(r.text, /Jetzt kündigen/);
  assert.match(r.text, /name="kind" value="ordentlich" checked/);
  assert.match(r.text, /name="kind" value="ausserordentlich"/);
  assert.match(r.text, /data-reason hidden/);
  assert.match(r.text, /data-date hidden/);
  assert.match(r.text, /js\/kuendigen\.js"/);
  const withRef = await site.page("/kuendigen?abo=AB-TEST1234%22%3E%3Cb%3E");
  assert.match(withRef.text, /name="ref"[^>]* value="AB-TEST1234B"/);
  assert.doesNotMatch(withRef.text, /AB-TEST1234"><b>/);
  const me = await site.page("/kuendigen?abo=AB-TEST1234", { headers: { cookie: "sid=ok" } });
  assert.match(me.text, /name="name"[^>]* value="Kim Kundin"/);
  assert.match(me.text, /name="email"[^>]* value="kunde@example\.com"/);
  assert.equal(me.headers.get("cache-control"), "no-store");
  assert.match(me.text, /&quot;via&quot;:&quot;konto&quot;/);
});
