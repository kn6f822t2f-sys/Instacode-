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

const dicts = new Map();
// Wörterbuch des Shop-Servers je Sprache (deutscher Text → Übersetzung) als zweite Quelle hinter den eigenen Dateien.
export function getShopDict(lang) {
  if (!dicts.has(lang)) dicts.set(lang, cached(`/api/i18n/${lang}`, 60 * MIN, { d: {} }));
  return dicts.get(lang)().then(j => (j && j.d) || {}).catch(() => ({}));
}

export const getProductText = id => getJSON(`/api/product/${encodeURIComponent(id)}`).catch(() => ({}));
