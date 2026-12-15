// Besucherstatistik für den Inhaber (/api/ev), Fehlerprotokoll der Zahlung (/api/xlog) und – nur mit Einwilligung –
// Google Ads und Google Analytics. Nachrichten, Ereignisnamen und Speicherorte sind dieselben wie im bisherigen Shop,
// damit die Auswertung nach dem Umzug weiterläuft und niemand erneut nach seiner Einwilligung gefragt wird.
import { boot, api } from "./shop.js";

const KEY = "instacode_v1", CKV = 3, T = boot.track || null;
const S = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };
// Direkt in den gemeinsamen Speicher schreiben: ohne „cart:change“, damit Warenkorb und Kasse nicht neu rechnen.
const save = obj => { try { localStorage.setItem(KEY, JSON.stringify({ ...S(), ...obj })); } catch {} };
const list = (s, k) => (Array.isArray(s[k]) ? s[k] : []);

// ---- Einwilligung ----
// Fassung 3: ck = {s: Statistik, m: Marketing, at}. Fassung 2 (nur cookie "stat"/"all") gilt für die Statistik weiter,
// fragt aber neu, sobald Werkzeuge eingetragen sind (dann kommt ein Zweck dazu).
const ckOk = s => s.ckv === CKV && !!s.ck && typeof s.ck === "object";
export const mktOn = () => !!(T && (T.gads || T.meta || T.tiktok));
export const ckStat = (s = S()) => (ckOk(s) ? !!s.ck.s : s.ckv === 2 && (s.cookie === "stat" || s.cookie === "all"));
export const ckMkt = (s = S()) => ckOk(s) && !!s.ck.m && mktOn();
export const ckAsk = (s = S()) => !(ckOk(s) || (s.ckv === 2 && !!s.cookie && !T));
export const tools = () => ({ stat: T && T.ga4 ? ["Google Analytics"] : [], mkt: T && T.gads ? ["Google Ads"] : [] });

// ---- Zählen (ohne Einwilligung nur Seite und Herkunft, ohne Kennung; mit Einwilligung Kennung, Sitzung, Kampagne) ----
let first = true;
const rnd = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map(x => x.toString(36).padStart(2, "0")).join("").slice(0, 22); };
const vid = () => { try { let v = localStorage.getItem("ic_vid"); if (!/^[a-z0-9]{16,32}$/.test(v || "")) { v = rnd(); localStorage.setItem("ic_vid", v); } return v; } catch { return ""; } };
const sid = () => { try {
  let s = sessionStorage.getItem("ic_sid");
  if (!s) {
    s = rnd(); sessionStorage.setItem("ic_sid", s);
    const q = new URLSearchParams(location.search);
    sessionStorage.setItem("ic_utm", JSON.stringify([q.get("utm_source") || "", q.get("utm_medium") || "", q.get("utm_campaign") || ""]));
  }
  return s;
} catch { return ""; } };
// Herkunft nur von außen: Der bisherige Shop wechselte Seiten ohne Neuladen, eigene Seiten waren nie Herkunft.
const ref = () => { const r = document.referrer || ""; try { return r && new URL(r).origin === location.origin ? "" : r; } catch { return r; } };
const post = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-IC": "1" }, body: JSON.stringify(body), keepalive: true, credentials: "same-origin" }).catch(() => {});

export function count(k, m) {
  try {
    const o = { k, p: location.pathname, r: first && k === "pv" ? ref() : "" };
    if (ckStat()) {
      const v = vid(), s = sid();
      if (v) {
        let u = [];
        try { u = JSON.parse(sessionStorage.getItem("ic_utm") || "[]"); } catch {}
        Object.assign(o, { c: 1, v, s, us: u[0] || "", um: u[1] || "", uc: u[2] || "", r: first ? ref() : "" });
        if (m != null) o.m = m;
      }
    } else if (k === "purchase") return;
    if (k === "pv") first = false;
    post("/api/ev", o);
    if (k === "pv") gPage(); else gEvent(k);
  } catch {}
}

// Widerruf der Statistik: Kennung im Browser löschen und den Server bitten, die Daten dazu zu löschen.
function forget() {
  try {
    const v = localStorage.getItem("ic_vid");
    localStorage.removeItem("ic_vid"); sessionStorage.removeItem("ic_sid"); sessionStorage.removeItem("ic_utm");
    if (v) fetch("/api/ev/forget", { method: "POST", headers: { "Content-Type": "application/json", "X-IC": "1" }, body: JSON.stringify({ v }), keepalive: true }).catch(() => {});
  } catch {}
}

// ---- Fehler der Zahlung an den Inhaber melden (höchstens 4 je Seite, ohne Kundendaten) ----
let xn = 0;
export function xlog(step, w, x) {
  if (xn++ >= 4) return;
  try {
    const e = x || {};
    api("/xlog", { method: "POST", body: { step, w: w || "", type: e.type || "", code: e.code || "", dc: e.decline_code || "", msg: e.code ? "" : String(e.message || e).slice(0, 160) } }).catch(() => {});
  } catch {}
}
addEventListener("error", e => { const m = String((e && e.message) || ""); if (/stripe/i.test(String((e && e.filename) || "")) || /IntegrationError/.test(m)) xlog("js", "", { message: m }); });
addEventListener("unhandledrejection", e => { const r = e && e.reason, m = String((r && r.message) || ""); if (r && (r.name === "IntegrationError" || /IntegrationError/.test(m))) xlog("js", "", { message: m }); });
// Andere Skripte melden ohne Import: dispatchEvent(new CustomEvent("ic:xlog", { detail: { step, w, error } }))
addEventListener("ic:xlog", e => { const d = e.detail || {}; xlog(d.step || "", d.w, d.error); });

// ---- Google (nur nach Einwilligung; Consent Mode v2: alles „denied“, bis die Wahl da ist) ----
const G = { on: 0, ga: 0, ad: 0 };
const gtag = (...a) => { try { window.gtag(...a); } catch {} };
function gLoad() {
  if (!T) return null;
  const s = S(), wa = !!T.ga4 && ckOk(s) && !!s.ck.s, wm = ckMkt(s);
  let fresh = null;
  if ((wa || (wm && T.gads)) && !G.on) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 500 });
    gtag("set", "ads_data_redaction", true);
    const el = document.createElement("script");
    el.async = true; el.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(T.ga4 || T.gads);
    document.head.appendChild(el);
    gtag("js", new Date());
    G.on = 1;
  }
  if (G.on) gtag("consent", "update", { analytics_storage: wa ? "granted" : "denied", ad_storage: wm ? "granted" : "denied", ad_user_data: wm ? "granted" : "denied", ad_personalization: wm ? "granted" : "denied" });
  if (wa && !G.ga) { gtag("config", T.ga4, { send_page_view: false }); G.ga = 1; fresh = { ga: 1 }; }
  if (wm && T.gads && !G.ad) { gtag("config", T.gads, { send_page_view: false }); G.ad = 1; }
  return fresh;
}
function gPage() { if (G.ga) gtag("event", "page_view", { page_location: location.origin + location.pathname, page_title: document.title }); }
function gEvent(k) {
  if (!G.ga) return;
  const id = (location.pathname.match(/^\/marke\/([\w-]+)/) || [])[1];
  if (k === "product" && id) gtag("event", "view_item", { items: [{ item_id: id }] });
  else if (k === "cart_add") gtag("event", "add_to_cart", {});
  else if (k === "checkout") gtag("event", "begin_checkout", {});
}
// Cookies der Werkzeuge entfernen (eigene Domain und Hauptdomain)
const STAT_RE = /^(_ga|_gid|_gat)/, MKT_RE = /^(_gcl|_fbp|_fbc|_ttp|_tt_|ttcsid)/;
function wipe(re) {
  const names = document.cookie.split(";").map(c => c.split("=")[0].trim()).filter(n => n && (re ? re.test(n) : STAT_RE.test(n) || MKT_RE.test(n)));
  const host = location.hostname, root = host.replace(/^www\./, "");
  names.forEach(n => ["", host, "." + root].forEach(d => { document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? "; domain=" + d : ""}`; }));
}

// ---- Kauf: einmal je Bestellung, für die Statistik nur der Betrag, an Google dazu ein Prüfwert statt der Bestellnummer ----
const tid = id => { try {
  if (!id || !window.crypto || !crypto.subtle) return Promise.resolve("");
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode("ic-order:" + id)).then(b => Array.from(new Uint8Array(b)).slice(0, 16).map(x => x.toString(16).padStart(2, "0")).join(""));
} catch { return Promise.resolve(""); } };
let pending = null;
function buy(d) {
  if (!d || !d.id) return;
  pending = d;
  const cents = Math.round((+d.value || 0) * 100);
  let s = S();
  if (ckStat(s) && !list(s, "evb").includes(d.id)) { save({ evb: [...list(s, "evb"), d.id].slice(-30) }); count("purchase", cents); }
  s = S();
  if (!(G.ga || G.ad) || list(s, "tkb").includes(d.id)) return;
  save({ tkb: [...list(s, "tkb"), d.id].slice(-30) });
  const v = { value: cents / 100, currency: "EUR" };
  if (G.ga || (G.ad && T.gadsBuy)) tid(d.id).catch(() => "").then(h => {
    const g = h ? { transaction_id: h, ...v } : v;
    if (G.ga) gtag("event", "purchase", g);
    if (G.ad && T.gadsBuy) gtag("event", "conversion", { send_to: T.gads + "/" + T.gadsBuy, ...g });
  });
}

// ---- Wahl im Cookie-Fenster (consent.js): v = "min" | "all" | "pick" ----
export function choose(v, pick = {}) {
  const wasS = ckStat(), wasM = ckMkt();
  let s = false, m = false;
  if (v === "all") { s = true; m = true; } else if (v === "pick") { s = !!pick.s; m = !!pick.m; }
  save({ ck: { s, m, at: Date.now() }, ckv: CKV, cookie: s ? (m ? "all" : "stat") : "min" });
  if (!s && wasS) forget(); else if (s && !wasS) setTimeout(() => count("pv"), 50);
  // Widerruf: Google abmelden, Cookies löschen und neu laden, damit nichts weiterläuft.
  const now = S(), revoked = (wasS && !(ckOk(now) && now.ck.s) && G.ga) || (wasM && !ckMkt(now) && G.ad);
  if (revoked) {
    if (G.on) gtag("consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    wipe(); setTimeout(() => location.reload(), 150);
  } else {
    const fresh = gLoad();
    if (fresh && !(ckStat() && !wasS)) gPage();
  }
  count(ckMkt() ? "cookie_all" : ckStat() ? "cookie_stat" : "cookie_ok");
  // Ein Kauf auf dieser Seite, der vor der Wahl noch nicht gezählt werden durfte, zählt jetzt (einmal).
  if (pending && !revoked) buy(pending);
}

// ---- Ereignisse der anderen Skripte (shop.js ev) auf die Namen des bisherigen Shops abbilden ----
// Produktansicht, Kasse und Anmeldeseite zählt der bisherige Shop beim Seitenaufruf, nicht beim Ereignis.
addEventListener("ic:ev", e => {
  const d = e.detail || {};
  if (d.name === "add_to_cart") count("cart_add");
  else if (d.name === "purchase") buy(d);
  else if (d.name === "search") searched(d.q, d.n);
});

// Suchbegriffe für „Einblicke“ im Adminbereich (was gesucht und nicht gefunden wird): wie bisher ohne Kennung und ohne
// Einwilligung nur Begriff und Seite, „search“ mit Treffern, „search0“ ohne; derselbe Begriff nicht zweimal hintereinander.
let lastQ = "";
function searched(q, n) {
  try {
    q = String(q || "").trim();
    if (q.length < 2 || q === lastQ) return;
    lastQ = q;
    post("/api/ev", { k: n ? "search" : "search0", p: location.pathname, q });
  } catch {}
}

function route() {
  const p = location.pathname, s = S();
  count("pv");
  if (/^\/marke\//.test(p)) count("product");
  else if (/^\/kasse/.test(p)) count("checkout");
  else if (/^\/login|^\/konto$/.test(p) && !s.user && !s.acct) count("login_open");
}

// ---- Cookie-Fenster: beim ersten Besuch nach kurzer Zeit, sonst über „Cookie-Einstellungen“ ----
const ask = focus => import("./consent.js").then(m => m.show(focus)).catch(() => {});
addEventListener("ic:consent-open", () => ask(true));
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-ck-open]") && !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); ask(true); } });

// Start: Reste nach einem Widerruf entfernen, laden, was erlaubt ist, Seitenaufruf zählen.
try { const s = S(); if (!(ckOk(s) && s.ck.s)) wipe(STAT_RE); if (!ckMkt(s)) wipe(MKT_RE); gLoad(); } catch {}
// (app.js lädt die Seite gerade in der gemerkten Sprache neu: dann zählt erst der neue Aufruf.)
if (!window.icReload) route();
// Zurück aus dem Verlauf (Seite aus dem Zwischenspeicher): zählt wie ein Seitenwechsel im bisherigen Shop.
addEventListener("pageshow", e => { if (e.persisted) count("pv"); });
if (ckAsk() && !window.icReload) setTimeout(() => { if (ckAsk()) ask(false); }, 1600);
