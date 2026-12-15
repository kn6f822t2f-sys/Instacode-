// Konto: Anmelden (/login, /verifizieren, /passwort), /konto mit Reitern, Merkliste und die Bruchstücke für die Skripte.
// Persönliche Seiten: nie speichern, nicht im Suchindex, Daten aus dem Shop nur maskiert, Rücksprung nur auf diese Seite.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { startShop, startSite } from "./helfer/attrappe.js";
import { safeNext } from "../src/views/login.js";

const DAY = 864e5, now = Date.now();
const CODE = "GEHEIM-CODE-1234";
const orders = [
  { id: "IC-7K2M9Q", created_at: now - DAY, status: "delivered", total: 5149, items: [{ brand: "netflix", name: "Netflix", qty: 2, codes: [CODE] }, { brand: "spotify", name: "Spotify", qty: 1 }] },
  { id: "IC-5H8D2A", created_at: now - 3 * DAY, status: "processing", total: 5099, items: [{ brand: "psn", name: "PlayStation", qty: 1 }] },
  { id: "IC-3B7F1Z", created_at: now - 9 * DAY, status: "cancelled", total: 2549, items: [{ brand: "steam", name: "Steam", qty: 1 }] },
  { id: "IC-2C6E4X", created_at: now - 20 * DAY, status: "refunded", total: 3049, items: [{ brand: "amazon", name: "Amazon", qty: 1 }] },
  { id: "IC-1A9Y8W", created_at: now - 40 * DAY, status: "delivered", total: 1049, items: [{ brand: "gibtsnicht", name: "<b>Alt</b> & \"weg\"", qty: 1 }] },
  { id: "../../böse", created_at: now, status: "delivered", total: 1, items: [] },
];
const sub = { id: "AB-TEST1234", plan: "premium", planName: "Premium", price: 5000, months: 3, status: "active", started_at: now - 40 * DAY, next_charge: now + 50 * DAY,
  next_delivery: now + 20 * DAY, earliest_end: now + 50 * DAY, cancel_at: null, cancel_requested_at: null, ended_at: null, refund_due: 0, refunded: 0, deliveries: [] };
const passkeys = [{ id: "cGstMQ", name: "iCloud-Schlüsselbund · iPhone", created_at: now - 30 * DAY, last_used: now - DAY, synced: true },
  { id: "cGstMg", name: "Passkey <script>alert(1)</script>", created_at: now - 5 * DAY, last_used: null, synced: false }];
let empty = false, review = false, meStatus = 200, ordersStatus = 200, meCalls = 0, meOutAfter = Infinity;

const signed = req => /(^|;\s*)sid=ok/.test(req.headers.cookie || "");
let shop, site;
before(async () => {
  shop = await startShop((req, url, send, body, res) => {
    const json = (code, o) => { send(code, "application/json", JSON.stringify(o)); return true; };
    const p = url.pathname;
    if (p === "/api/me" && req.method === "GET") {
      if (meStatus !== 200) return json(meStatus, { error: "kaputt" });
      res.setHeader("set-cookie", "sid=ok; Path=/; HttpOnly");
      const out = ++meCalls > meOutAfter; // Sitzung läuft nach so vielen Abfragen ab
      return json(200, { user: signed(req) && !out ? { id: 7, email: "test-konto@example.com", name: "Kim <i>Kundin</i>", verified: true } : null });
    }
    if (!p.startsWith("/api/") || p.startsWith("/api/i18n") || ["/api/catalog", "/api/config", "/api/stock", "/api/trends"].includes(p)) return false;
    if (!signed(req)) return json(401, { error: "Bitte melde dich an." });
    if (p === "/api/orders") return ordersStatus !== 200 ? json(ordersStatus, { error: "x" }) : json(200, { orders: empty ? [] : orders });
    if (p === "/api/abo/mine") return json(200, { subs: empty ? [] : [sub] });
    if (p === "/api/passkeys") return json(200, { passkeys: empty ? [] : passkeys });
    if (p === "/api/consent") return json(200, { review, newsletter: "active" });
    if (p === "/api/auth/links") return json(200, { links: [{ provider: "google", name: "Google", email: "kim@example.com", created_at: now - 9 * DAY, last_at: now }], hasEmail: true });
    return false;
  });
  site = await startSite(shop.url);
});
after(async () => { await site.stop(); await shop.stop(); });

const ME = { headers: { cookie: "sid=ok" } };
const noStore = h => assert.match(h.get("cache-control") || "", /no-store/);
const dataOf = (text, attr) => JSON.parse(new RegExp(`${attr}="([^"]*)"`).exec(text)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'"));

test("safeNext: nur Pfade dieser Seite, sonst /konto", () => {
  for (const ok of ["/konto", "/bestellung/IC-7K2M9Q", "/abo?plan=pro", "/konto/einstellungen", "/marke/netflix"]) assert.equal(safeNext(ok), ok);
  for (const bad of ["//evil.example/x", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/login", "/login?next=/x", "/verifizieren", "/passwort?t=x",
    "/a\nb", "/<script>", "", null, undefined, "/" + "a".repeat(400), "konto"]) assert.equal(safeNext(bad), "/konto", String(bad));
});

test("/login: Formular mit Code-Feld, nie speichern, nicht im Index", async () => {
  const r = await site.page("/login");
  assert.equal(r.status, 200);
  noStore(r.headers);
  assert.match(r.text, /<meta name="robots" content="noindex,nofollow"/);
  assert.match(r.text, /id="acMail"[^>]*autocomplete="email"|autocomplete="email"[^>]*id="acMail"/);
  assert.match(r.text, /class="[^"]*input-code[^"]*"[^>]*autocomplete="one-time-code"|autocomplete="one-time-code"[^>]*class="[^"]*input-code/);
  assert.match(r.text, /<label[^>]*for="acCode"/);
  assert.match(r.text, /js\/login\.js"/);
  const d = dataOf(r.text, "data-login");
  assert.equal(d.next, "/konto");
  assert.equal(d.mode, "login");
  assert.equal(d.pk, "shop.example");
  // Ein Hauptknopf je Schritt: E-Mail-Schritt sichtbar, Code-Schritt versteckt
  const steps = r.text.split(/(?=<form[^>]*data-step=)/).slice(1);
  assert.equal(steps.length, 2);
  assert.doesNotMatch(steps[0].slice(0, steps[0].indexOf(">")), /\bhidden\b/);
  assert.match(steps[1].slice(0, steps[1].indexOf(">")), /\bhidden\b/);
  for (const s of steps) assert.equal((s.match(/btn-go/g) || []).length, 1);
});

test("/login: Rücksprung nur auf diese Seite, auch über ?r= wie im Shop", async () => {
  assert.equal(dataOf((await site.page("/login?next=%2Fbestellung%2FIC-7K2M9Q")).text, "data-login").next, "/bestellung/IC-7K2M9Q");
  assert.equal(dataOf((await site.page("/login?r=%2Fabo")).text, "data-login").next, "/abo");
  assert.equal(dataOf((await site.page("/login?next=%2F%2Fevil.example%2Fx")).text, "data-login").next, "/konto");
  assert.equal(dataOf((await site.page("/login?next=https%3A%2F%2Fevil.example")).text, "data-login").next, "/konto");
});

test("/login: Fehlermeldung aus der Adresse nur als Text", async () => {
  const r = await site.page("/login?fehler=%3Cscript%3Ealert(1)%3C%2Fscript%3E");
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.text, /<script>alert\(1\)/);
  assert.match(r.text, /&lt;script&gt;alert\(1\)/);
  assert.match((await site.page("/login?abgemeldet=1")).text, /Du bist abgemeldet\./);
});

test("/login angemeldet: gleich weiter zum Ziel, fremde Ziele werden zu /konto", async () => {
  let r = await site.get("/login", ME);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "/konto");
  r = await site.get("/login?next=%2Fbestellung%2FIC-7K2M9Q", ME);
  assert.equal(r.headers.get("location"), "/bestellung/IC-7K2M9Q");
  r = await site.get("/login?next=%2F%2Fevil.example", ME);
  assert.equal(r.headers.get("location"), "/konto");
});

test("/verifizieren und /passwort", async () => {
  const v = await site.page("/verifizieren");
  assert.equal(v.status, 200);
  noStore(v.headers);
  assert.equal(dataOf(v.text, "data-login").mode, "verify");
  // Schlüssel aus der Adresse ins Cookie (nur /passwort), dann ohne ?t= weiter: Werkzeuge mit der Adresse sehen ihn nicht
  const go = await site.get("/passwort?t=abcdefghijklmnop1234");
  assert.equal(go.status, 302);
  assert.equal(go.headers.get("location"), "/passwort");
  const ck = go.headers.get("set-cookie");
  assert.match(ck, /^ic_pwt=abcdefghijklmnop1234;/);
  assert.match(ck, /Path=\/passwort/);
  assert.match(ck, /HttpOnly/);
  const ok = await site.page("/passwort", { headers: { cookie: "ic_pwt=abcdefghijklmnop1234" } });
  assert.equal(ok.status, 200);
  noStore(ok.headers);
  assert.match(ok.text, /data-reset="abcdefghijklmnop1234"/);
  assert.doesNotMatch(ok.text, /\?t=abcdefghijklmnop1234/);
  assert.match((await site.page("/passwort")).text, /Link unvollständig/);
  assert.match(ok.text, /autocomplete="new-password"/);
  const bad = await site.page("/passwort?t=%3Cx%3E");
  assert.doesNotMatch(bad.text, /data-reset[ >]/);
  assert.match(bad.text, /Link unvollständig/);
});

test("/konto ohne Anmeldung: zur Anmeldung mit Rücksprung, nie speichern", async () => {
  for (const [path, next] of [["/konto", "%2Fkonto"], ["/konto/einstellungen", "%2Fkonto%2Feinstellungen"], ["/konto/abos", "%2Fkonto%2Fabos"]]) {
    const r = await site.get(path);
    assert.equal(r.status, 302, path);
    assert.equal(r.headers.get("location"), "/login?next=" + next);
    noStore(r.headers);
  }
});

test("/konto: Übersicht mit den letzten Bestellungen, ohne Codes, Daten maskiert", async () => {
  const r = await site.page("/konto", ME);
  assert.equal(r.status, 200);
  noStore(r.headers);
  assert.match(r.text, /<meta name="robots" content="noindex,nofollow"/);
  assert.match(r.text, /Hallo, Kim/);
  assert.doesNotMatch(r.text, /<i>Kundin<\/i>/);
  for (const id of ["IC-7K2M9Q", "IC-5H8D2A", "IC-3B7F1Z"]) assert.match(r.text, new RegExp(`href="/bestellung/${id}"`));
  assert.doesNotMatch(r.text, /href="\/bestellung\/IC-2C6E4X"/, "nur die letzten drei");
  assert.match(r.text, /Alle 5 Bestellungen ansehen/);
  assert.doesNotMatch(r.text, new RegExp(CODE));
  assert.doesNotMatch(r.text, /böse/);
  assert.match(r.text, /href="\/konto\/abos"/, "laufendes Abo verlinkt");
  assert.doesNotMatch(r.text, /data-pk-add/, "Passkey-Knopf nur ohne Passkey");
  assert.match(r.text, /aria-current="page"[^>]*>Übersicht</);
});

test("/konto/bestellungen: alle Bestellungen, fremde Namen maskiert", async () => {
  const r = await site.page("/konto/bestellungen", ME);
  assert.equal(r.status, 200);
  assert.equal((r.text.match(/class="ac-ord"/g) || []).length, 5);
  assert.doesNotMatch(r.text, /<b>Alt<\/b>/);
  assert.doesNotMatch(r.text, new RegExp(CODE));
  assert.match(r.text, /2 Artikel|3 Artikel/);
});

test("/konto/abos: Abo-Karte, leer mit Weg zu /abo", async () => {
  const r = await site.page("/konto/abos", ME);
  assert.equal(r.status, 200);
  assert.match(r.text, /AB-TEST1234/);
  empty = true;
  try {
    const e = await site.page("/konto/abos", ME);
    assert.match(e.text, /href="\/abo"/);
    assert.match(e.text, /Noch kein Abo/);
    const o = await site.page("/konto", ME);
    assert.match(o.text, /Noch keine Bestellungen/);
    assert.match(o.text, /data-pk-add/, "ohne Passkey: Knopf zum Anlegen (vom Skript sichtbar gemacht)");
  } finally { empty = false; }
});

test("/konto/einstellungen: Passkeys maskiert, Löschen nur über Bestätigung, Bewertungs-Schalter nur mit Einwilligung", async () => {
  const r = await site.page("/konto/einstellungen", ME);
  assert.equal(r.status, 200);
  noStore(r.headers);
  assert.doesNotMatch(r.text, /<script>alert\(1\)/);
  assert.match(r.text, /Passkey &lt;script&gt;/);
  assert.match(r.text, /<b>iCloud-Schlüsselbund<\/b>/);
  assert.doesNotMatch(r.text, /Schlüsselbund · iPhone/, "kein Mittelpunkt aus dem Shop-Namen");
  assert.match(r.text, /data-pk-del="cGstMQ"/);
  assert.match(r.text, /<dialog class="sheet[^"]*"[^>]*data-del-sheet/);
  assert.match(r.text, /type="checkbox"[^>]*name="ok"/);
  assert.match(r.text, /role="switch"[^>]*aria-checked="(true|false)"[^>]*data-alerts|data-alerts[^>]*role="switch"/);
  assert.match(r.text, /data-link-del="google"/);
  assert.match(r.text, /data-logout/);
  assert.doesNotMatch(r.text, /data-review/, "Bewertungsanfragen sind im Shop aus");
  review = true;
  try { assert.match((await site.page("/konto/einstellungen", ME)).text, /data-review/); } finally { review = false; }
});

test("/konto: fremde Reiter bleiben beim Shop, Favoriten gehen zur Merkliste", async () => {
  const n = await site.page("/konto/nummern", ME);
  assert.match(n.text, /ALT:\/konto\/nummern/);
  const f = await site.get("/konto/favoriten", ME);
  assert.equal(f.status, 302);
  assert.equal(f.headers.get("location"), "/merkliste");
});

test("/konto: Sitzung unterwegs abgelaufen führt zur Anmeldung, Shop gestört zeigt 503", async () => {
  ordersStatus = 401;
  try {
    meCalls = 0; meOutAfter = 1; // erste Abfrage angemeldet, danach abgelaufen
    const r = await site.get("/konto", ME);
    assert.equal(r.status, 302);
    assert.match(r.headers.get("location"), /^\/login\?next=%2Fkonto/);
    // 401 bei den Bestellungen, /api/me sagt aber weiter „angemeldet“: keine Weiterleitungsschleife über /login
    meCalls = 0; meOutAfter = Infinity;
    const s = await site.page("/konto", ME);
    assert.equal(s.status, 200);
    assert.match(s.text, /nicht laden/);
  } finally { ordersStatus = 200; meOutAfter = Infinity; }
  meStatus = 502;
  try {
    const r = await site.page("/konto", ME);
    assert.equal(r.status, 503);
    noStore(r.headers);
  } finally { meStatus = 200; }
});

test("/merkliste und Karten-Bruchstück: nur bekannte ids, maskiert, nie speichern", async () => {
  const m = await site.page("/merkliste");
  assert.equal(m.status, 200);
  assert.match(m.text, /<meta name="robots" content="noindex,follow"/);
  assert.match(m.text, /data-wish-shelf/);
  assert.match(m.text, /js\/merkliste\.js"/);
  const f = await site.page("/_/konto/merkliste?ids=netflix,%22%3E%3Cimg%20src%3Dx%3E,gibtsnicht,spotify,netflix");
  assert.equal(f.status, 200);
  noStore(f.headers);
  const ids = [...f.text.matchAll(/data-wish-rm="([^"]+)"/g)].map(x => x[1]);
  assert.deepEqual(ids, ["netflix", "spotify"]);
  assert.doesNotMatch(f.text, /<img src=x>/);
  const none = await site.page("/_/konto/merkliste?ids=");
  assert.equal(none.status, 200);
  assert.doesNotMatch(none.text, /ac-wish-item/);
});

test("/_/konto/passkeys: nur angemeldet", async () => {
  const a = await site.get("/_/konto/passkeys");
  assert.equal(a.status, 401);
  const b = await site.page("/_/konto/passkeys", ME);
  assert.equal(b.status, 200);
  noStore(b.headers);
  assert.match(b.text, /data-pk-del="cGstMg"/);
  assert.doesNotMatch(b.text, /<script>alert/);
});

test("Texte der Konto-Skripte stehen in src/texts/konto.js", () => {
  const list = readFileSync(new URL("../src/texts/konto.js", import.meta.url), "utf8");
  const dir = new URL("../public/js/", import.meta.url);
  const files = readdirSync(dir).filter(f => /^(login|konto.*|passkey|merkliste)\.js$/.test(f));
  assert.ok(files.length >= 4);
  const missing = [];
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), "utf8");
    for (const [, s] of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) if (!list.includes(JSON.stringify(JSON.parse(`"${s}"`)))) missing.push(`${f}: ${s}`);
  }
  assert.deepEqual(missing, []);
});
