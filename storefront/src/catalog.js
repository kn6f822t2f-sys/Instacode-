// Produktmodell der Website: nimmt den Katalog des Shop-Servers und macht daraus, was die Seiten brauchen
// (eine Karte je Marke, Ländervarianten, Preise, Suche). Preise rechnen Cent-genau wie der Shop-Server.

import { readFileSync } from "node:fs";
import { getCatalogRaw, getConfig, getStock } from "./shop.js";

const TAX = JSON.parse(readFileSync(new URL("./data/taxonomy.json", import.meta.url), "utf8"));
export const CATS = TAX.cats;
export const SUBS = TAX.subs;
export const COUNTRIES = TAX.countries;

export const PLATFORMS = {
  steam: "Steam", pc: "PC", ea: "EA app", bnet: "Battle.net", ubi: "Ubisoft Connect", rockstar: "Rockstar Launcher",
  ps5: "PS5", xbox: "Xbox", xpc: "Xbox & PC", switch: "Switch", switch2: "Switch 2",
};
export const REGIONS = {
  DE: "Deutschland", AT: "Österreich", CH: "Schweiz", EU: "Europa", TR: "Türkei", NL: "Niederlande", FR: "Frankreich",
  IT: "Italien", ES: "Spanien", PL: "Polen", GB: "Großbritannien", US: "USA",
};
const HOME_REGIONS = new Set(["DE", "EU"]);

const fold = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9а-яё+&]+/g, " ").trim();

class Catalog {
  constructor(products, config, stock) {
    this.config = config || {};
    this.soldout = (stock && stock.soldout) || {};
    this.products = products.map(p => ({ ...p, fg: p.fg || "#fff", region: p.region || "DE", from: Math.min(...p.amts) }));
    this.byId = new Map(this.products.map(p => [p.id, p]));

    // Markengruppen: Ländervarianten (Amazon DE/AT/NL …) und Plattformvarianten eines Spiels teilen sich „grp“.
    this.groups = new Map();
    for (const p of this.products) {
      if (!p.grp) continue;
      if (!this.groups.has(p.grp)) this.groups.set(p.grp, []);
      this.groups.get(p.grp).push(p);
    }
    // Je Gruppe eine Karte im Regal: die deutsche (oder europäische) Variante, an der Stelle des ersten Gruppenmitglieds.
    this.listed = [];
    const done = new Set();
    for (const p of this.products) {
      if (!p.grp) { this.listed.push(p); continue; }
      if (done.has(p.grp)) continue;
      done.add(p.grp);
      const g = this.groups.get(p.grp);
      this.listed.push(g.find(x => HOME_REGIONS.has(x.region)) || p);
    }
    this.listedIds = new Set(this.listed.map(p => p.id));
    this.index = this.products.map(p => ({ p, name: fold(p.name), words: fold(p.name).split(" "), tags: (p.tags || []).map(fold), plat: fold(PLATFORMS[p.plat] || "") }));
  }

  get(id) { return this.byId.get(id) || this.byId.get(String(id).toLowerCase()) || null; }
  variants(p) { return p.grp ? this.groups.get(p.grp) || [p] : [p]; }
  // Die Karte, die im Regal für dieses Produkt hängt (bei Ländervarianten die deutsche).
  rep(p) { return !p ? null : this.listedIds.has(p.id) ? p : this.variants(p).find(x => this.listedIds.has(x.id)) || p; }

  // ---- Preise (wie beim Shop-Server: erst Cent, dann Mehrwertsteuer) ----
  get vat() { return +this.config.vat || 0; }
  unitCents(p, amount) {
    const base = Math.round((p.px && p.px[amount] != null ? p.px[amount] : amount) * 100);
    return Math.round(base * (100 + this.vat) / 100);
  }
  price(p, amount) { return this.unitCents(p, amount) / 100; }
  fromPrice(p) { return this.price(p, p.from); }
  feeCents(itemsCents) {
    const fee = +this.config.fee || 0;
    if (!fee) return 0;
    const T = this.config.feeT;
    if (!T || !T.t || !T.t.length) return fee;
    for (const [upTo, cents] of T.t) if (itemsCents <= upTo) return cents;
    return T.pct ? Math.round(itemsCents * T.pct / 100) : T.t[T.t.length - 1][1];
  }
  amountLabel(p, amount, money) { return (p.labels && p.labels[p.amts.indexOf(amount)]) || money(amount); }
  // Laufende Aktion mit Vergleichspreis (niedrigster Preis der letzten 30 Tage, § 11 PAngV).
  promo(p) { const x = p.promo; return x && x.pct > 0 && (!x.until || x.until > Date.now()) ? x : null; }
  promoRef(p, amount) {
    const x = this.promo(p);
    if (!x || !x.ref || x.ref[amount] == null) return 0;
    return Math.round(Math.round(x.ref[amount] * 100) * (100 + this.vat) / 100) / 100;
  }

  // ---- Bestand ----
  isSoldOut(p, amount) {
    if (p.cat === "topup") return false; // Aufladungen werden gebucht, nicht aus einem Vorrat geliefert.
    const s = this.soldout[p.id];
    if (!s) return false;
    if (s === true || s === 1) return true;
    if (Array.isArray(s)) return amount == null ? p.amts.every(a => s.includes(a) || s.includes(String(a))) : s.includes(amount) || s.includes(String(amount));
    if (typeof s === "object") return amount == null ? p.amts.every(a => s[a]) : !!s[amount];
    return false;
  }

  // ---- Listen ----
  inCategory(catId) { return this.listed.filter(p => p.cat === catId); }
  inSub(subId) { return this.listed.filter(p => p.sub === subId); }
  categories() { return CATS.filter(c => this.listed.some(p => p.cat === c.id)); }
  subsOf(catId) { return SUBS.filter(s => s.parent === catId && this.listed.some(p => p.sub === s.id)); }
  pick(ids, n = 99) {
    const seen = new Set(), out = [];
    for (const id of ids || []) {
      const p = this.rep(this.get(id));
      if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); if (out.length >= n) break; }
    }
    return out;
  }
  newest(n) { return this.listed.filter(p => p.added).sort((a, b) => b.added - a.added).slice(0, n); }

  // ---- Suche: Name vor Wortanfang vor Teilwort vor Schlagwort; je Marke ein Treffer ----
  search(query, limit = 60) {
    const q = fold(query);
    if (!q) return [];
    const terms = q.split(" ");
    const scored = [];
    for (const e of this.index) {
      let score = 0;
      for (const t of terms) {
        let s = 0;
        if (e.name === t) s = 100;
        else if (e.name.startsWith(t)) s = 80;
        else if (e.words.some(w => w.startsWith(t))) s = 60;
        else if (e.name.includes(t)) s = 40;
        else if (e.tags.some(x => x === t || x.startsWith(t))) s = 30;
        else if (e.plat && e.plat.startsWith(t)) s = 20;
        else if (t.length >= 3 && e.tags.some(x => x.includes(t))) s = 10;
        if (!s) { score = 0; break; }
        score += s;
      }
      if (!score) continue;
      if (e.name === q) score += 200;
      if (HOME_REGIONS.has(e.p.region)) score += 5;
      if (e.p.hot) score += 3;
      scored.push([score, e.p]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const seen = new Set(), out = [];
    for (const [, p] of scored) {
      const k = p.grp || p.id;
      if (seen.has(k)) continue;
      seen.add(k); out.push(p);
      if (out.length >= limit) break;
    }
    return out;
  }
}

let current = null, sources = [];
export async function getCatalog() {
  const [raw, config, stock] = await Promise.all([getCatalogRaw(), getConfig(), getStock()]);
  if (!current || sources[0] !== raw || sources[1] !== config || sources[2] !== stock) {
    current = new Catalog((raw && raw.products) || [], config, stock);
    sources = [raw, config, stock];
  }
  return current;
}
