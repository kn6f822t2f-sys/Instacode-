// Sprachen. Deutsch ist die Hauptsprache und zugleich der Schlüssel: t("Zum Warenkorb") schlägt den deutschen Text im
// Wörterbuch der Sprache nach. Eigene Übersetzungen liegen in i18n/<sprache>.json; was dort fehlt, kommt aus dem
// Wörterbuch des Shop-Servers; was auch dort fehlt, bleibt deutsch. Platzhalter: {0}, {1} …

import { readFileSync, existsSync } from "node:fs";
import { getShopDict } from "./shop.js";

export const LANGS = { de: "Deutsch", en: "English", tr: "Türkçe", ar: "العربية", ru: "Русский", pl: "Polski", fr: "Français", es: "Español", it: "Italiano" };
export const LOCALES = { de: "de-DE", en: "en-GB", tr: "tr-TR", ar: "ar", ru: "ru-RU", pl: "pl-PL", fr: "fr-FR", es: "es-ES", it: "it-IT" };
export const RTL = new Set(["ar"]);

const own = {};
for (const lang of Object.keys(LANGS)) {
  if (lang === "de") continue;
  const f = new URL(`../i18n/${lang}.json`, import.meta.url);
  try { own[lang] = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}; } catch { own[lang] = {}; }
}

const BOT = /bot\b|bot\/|crawl|spider|lighthouse|pagespeed|headless|inspectiontool|mediapartners|adsbot|preview|facebookexternalhit|slurp|duckduck|yandex|baidu/i;

// Reihenfolge: ?hl= in der Adresse, dann die gespeicherte Wahl, dann die Gerätesprache (nicht für Suchmaschinen), sonst Deutsch.
export function pickLang(req) {
  const q = String(req.query.hl || "");
  if (LANGS[q]) return { lang: q, explicit: true };
  const c = /(?:^|;\s*)hl=([a-z]{2})/.exec(req.headers.cookie || "");
  if (c && LANGS[c[1]]) return { lang: c[1], explicit: false };
  if (!BOT.test(req.headers["user-agent"] || "")) {
    for (const part of String(req.headers["accept-language"] || "").split(",")) {
      const k = part.trim().slice(0, 2).toLowerCase();
      if (LANGS[k]) return { lang: k, explicit: false };
    }
  }
  return { lang: "de", explicit: false };
}

const missing = new Map();
export const missingStrings = lang => [...(missing.get(lang) || [])];

export async function translator(lang) {
  const locale = LOCALES[lang] || LOCALES.de;
  const eur = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });
  const fill = (s, args) => args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[i] ?? m)) : s;
  const money = v => eur.format(v);
  const num = (v, opts) => new Intl.NumberFormat(locale, opts).format(v);
  if (lang === "de" || !LANGS[lang]) return Object.assign((s, ...a) => fill(s, a), { lang: "de", locale, money, num, rtl: false });
  const mine = own[lang] || {}, theirs = await getShopDict(lang);
  const t = (s, ...a) => {
    let v = mine[s] ?? theirs[s];
    if (v == null) {
      if (!missing.has(lang)) missing.set(lang, new Set());
      missing.get(lang).add(s);
      v = s;
    }
    return fill(v, a);
  };
  return Object.assign(t, { lang, locale, money, num, rtl: RTL.has(lang) });
}
