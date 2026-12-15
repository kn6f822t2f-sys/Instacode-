// Warenkorb und Kasse: die beiden Seiten und die Auskunft für ihre Skripte.
// Der Warenkorb selbst liegt im Browser (localStorage). Bestellung und Zahlung laufen über die API des Shop-Servers.
import { getCatalog } from "../catalog.js";
import { pickLang, translator } from "../i18n.js";
import { cartPage, lineInfo } from "../views/cart.js";
import { checkout } from "../views/checkout.js";
import { parseInfoQuery } from "../../public/js/pay-rechnen.js";

// Die Kasse zeigt die E-Mail-Adresse des Kontos: Sie darf nirgends zwischengespeichert werden, auch nicht für die
// Zurück-Taste. Das Seitengerüst setzt „private, no-cache“; hier wird daraus „no-store“.
const noStore = (req, res, next) => {
  const set = res.setHeader;
  res.setHeader = function (name, value) { return set.call(this, name, /^cache-control$/i.test(name) ? "private, no-store" : value); };
  next();
};

// GET /_/kasse/korb?i=steam:20,psn:50 → was der Browser je Marke und Betrag zum Zeichnen und Rechnen braucht.
// In der Adresse stehen nur Marke und Betrag, nie Rufnummern oder Geschenk-Adressen.
async function korb(req, res) {
  res.set({ "cache-control": "no-store", vary: "Cookie, Accept-Language" });
  try {
    const cat = await getCatalog();
    // Ohne Sortiment (Shop-Server nicht erreichbar) keine Auskunft: Sonst würde der Browser alles als „gibt es nicht mehr“ entfernen.
    if (!cat.products.length) return res.status(503).json({ error: "Sortiment gerade nicht verfügbar." });
    const t = await translator(pickLang(req).lang);
    res.json({ items: parseInfoQuery(req.query.i).map(({ id, a }) => lineInfo(cat, t, id, a)), klarna: Array.isArray(cat.config.klarna) ? cat.config.klarna : null });
  } catch (err) {
    console.error("[kasse] korb", err.message);
    res.status(503).json({ error: "Sortiment gerade nicht verfügbar." });
  }
}

export function register(pages, send) {
  pages.get("/warenkorb", send(cartPage));
  pages.get("/kasse", noStore, send(checkout));
  // Der bisherige Shop hatte die Kasse in Schritten mit eigenen Adressen. Hier ist sie eine Seite.
  pages.get(["/kasse/kontakt", "/kasse/zahlung", "/kasse/pruefen"], (req, res) => res.redirect(302, "/kasse"));
  pages.get("/_/kasse/korb", korb);
}
