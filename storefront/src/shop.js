// Zugriff auf den Shop-Server (Katalog, Einstellungen, Bestand). Der Shop-Server bleibt die einzige Quelle für
// Produkte, Preise, Kasse und Konto – diese Website liest nur und reicht alles andere an ihn durch.

export const SHOP_ORIGIN = (process.env.SHOP_ORIGIN || "https://www.instantcodes.de").replace(/\/+$/, "");
// Öffentliche Adresse des Shops (für canonical, Sitemap, JSON-LD) und Host-Kopfzeile beim Durchreichen.
export const PUBLIC_BASE = (process.env.PUBLIC_BASE || "https://www.instantcodes.de").replace(/\/+$/, "");
export const SHOP_HOST = process.env.SHOP_HOST || new URL(PUBLIC_BASE).host;

const TIMEOUT = 8000;

async function getJSON(path) {
  const r = await fetch(SHOP_ORIGIN + path, {
    headers: { host: SHOP_HOST, "x-ic": "1", accept: "application/json", "x-forwarded-proto": "https" },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

// Zwischenspeicher: liefert sofort den letzten Stand und lädt im Hintergrund nach (stale-while-revalidate).
function cached(path, ttl, fallback) {
  let value, at = 0, loading = null;
  const load = () => loading ||= getJSON(path)
    .then(v => { value = v; at = Date.now(); return v; })
    .catch(err => { console.error("[shop]", err.message); if (value === undefined) { if (fallback === undefined) throw err; return fallback; } return value; })
    .finally(() => { loading = null; });
  return async () => {
    if (value === undefined) return load();
    if (Date.now() - at > ttl) load().catch(() => {});
    return value;
  };
}

const MIN = 60e3;
export const getCatalogRaw = cached("/api/catalog", 5 * MIN);
export const getConfig = cached("/api/config", 1 * MIN);
export const getStock = cached("/api/stock", 1 * MIN, { soldout: {} });
export const getTrends = cached("/api/trends", 10 * MIN, {});
export const getAboPlans = cached("/api/abo/plans", 5 * MIN, { plans: [] });

const dicts = new Map();
// Wörterbuch des Shop-Servers je Sprache (deutscher Text → Übersetzung) als zweite Quelle hinter den eigenen Dateien.
export function getShopDict(lang) {
  if (!dicts.has(lang)) dicts.set(lang, cached(`/api/i18n/${lang}`, 60 * MIN, { d: {} }));
  return dicts.get(lang)().then(j => (j && j.d) || {}).catch(() => ({}));
}

// Themenseiten (Rechnungskauf, GTA 6, Einlöse-Anleitungen …): der Inhalt kommt vom Shop-Server, je Adresse 10 Minuten gemerkt.
// Gibt es die Seite nicht, kommt null zurück (auch das wird gemerkt, damit unbekannte Adressen den Shop-Server nicht belasten).
const themes = new Map();
export async function getTheme(path) {
  const hit = themes.get(path), now = Date.now();
  if (hit && now - hit.at < 10 * MIN) return hit.value;
  try {
    const r = await fetch(SHOP_ORIGIN + "/api/thema?p=" + encodeURIComponent(path), { headers: { host: SHOP_HOST, "x-ic": "1", accept: "application/json", "x-forwarded-proto": "https" }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!r.ok && r.status !== 404) throw new Error("HTTP " + r.status);
    const value = r.ok ? await r.json() : null;
    if (themes.size > 500) themes.clear();
    themes.set(path, { at: now, value });
    return value;
  } catch (err) {
    console.error("[shop] thema", path, err.message);
    return hit ? hit.value : null;
  }
}

export const getProductText = id => getJSON(`/api/product/${encodeURIComponent(id)}`).catch(() => ({}));

// Anfrage im Namen eines Besuchers (Konto, Bestellung): reicht dessen Anmeldung (Cookie), Adresse und Sprache an den
// Shop-Server weiter und speichert nichts zwischen. Liefert { status, ok, data, setCookie }.
// Für Seiten, die schon beim Rendern wissen müssen, wer angemeldet ist oder wie es um eine Bestellung steht.
export async function shopFetch(req, path, { method = "GET", body } = {}) {
  if (process.env.SHOP_READONLY === "1" && method !== "GET") return { status: 403, ok: false, data: { error: "Entwicklungsmodus: Schreibende Anfragen sind gesperrt." }, setCookie: [] };
  const h = req.headers, headers = {
    host: SHOP_HOST, "x-ic": "1", accept: "application/json",
    "x-forwarded-proto": h["x-forwarded-proto"] || "https",
    "x-forwarded-for": h["x-forwarded-for"] || req.socket.remoteAddress || "",
  };
  for (const k of ["cookie", "user-agent", "accept-language"]) if (h[k]) headers[k] = h[k];
  if (body !== undefined) headers["content-type"] = "application/json";
  try {
    const r = await fetch(SHOP_ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT), redirect: "manual" });
    let data = {};
    try { data = await r.json(); } catch {}
    return { status: r.status, ok: r.ok, data, setCookie: r.headers.getSetCookie?.() || [] };
  } catch (err) {
    console.error("[shop]", method, path, err.message);
    return { status: 502, ok: false, data: { error: "Der Shop-Server antwortet gerade nicht." }, setCookie: [] };
  }
}
