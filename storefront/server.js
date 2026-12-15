// instantcodes – die Website. Liefert die Seiten fertig gerendert aus und reicht alles andere (API, Kasse, Konto,
// Admin, Webhooks, Bilder) unverändert an den Shop-Server weiter.

import express from "express";
import compression from "compression";
import path from "node:path";
import { getCatalog } from "./src/catalog.js";
import { pickLang, translator, LANGS } from "./src/i18n.js";
import { proxy } from "./src/proxy.js";
import { cover } from "./src/images.js";
import { CSS, ASSET_V, PUBLIC_DIR } from "./src/assets.js";
import { home } from "./src/views/home.js";
import { routes as shopRoutes } from "./src/routes.js";

const PORT = +process.env.PORT || 8080;
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

// Schutz-Kopfzeilen für alles, was diese Website selbst ausliefert – dieselben wie beim Shop-Server.
// Durchgereichte Antworten bringen die Kopfzeilen des Shop-Servers mit; die haben dann Vorrang.
app.use((req, res, next) => {
  res.set({
    "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "no-referrer",
    "cross-origin-opener-policy": "same-origin-allow-popups", "cross-origin-resource-policy": "same-origin",
  });
  if (req.secure) res.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  next();
});

// Erreichbarkeit dieser Website selbst (ohne den Shop-Server zu fragen).
app.get("/_/health", (req, res) => res.json({ ok: true, v: ASSET_V }));

// ---- eigene Dateien: Stylesheet, Skripte, Schriften, verkleinerte Cover ----
const forever = { "cache-control": "public, max-age=31536000, immutable" };
app.get("/_/:v/app.css", compression(), (req, res) => res.set(forever).type("css").send(CSS));
app.use("/_/:v/js", express.static(path.join(PUBLIC_DIR, "js"), { immutable: true, maxAge: "1y", index: false }));
app.use("/_/fonts", express.static(path.join(PUBLIC_DIR, "fonts"), { immutable: true, maxAge: "1y", index: false }));
app.get("/_/img/cover/:id/:kind", cover);

// ---- Seiten ----
const compress = compression();
async function context(req) {
  const { lang, explicit } = pickLang(req);
  return { req, t: await translator(lang), cat: await getCatalog(), explicitLang: explicit && lang !== "de", lang, explicit };
}
// Eine Ansicht liefert fertiges HTML – oder nichts, dann übernimmt der Shop-Server die Adresse.
const send = view => async (req, res, next) => {
  try {
    const ctx = await context(req);
    const out = await view(ctx, req, res);
    if (res.headersSent) return;
    if (ctx.redirect) return res.redirect(301, ctx.redirect);
    if (out == null) return next("route");
    // Wer eine Sprache über ?hl= wählt, behält sie auf diesem Gerät.
    if (ctx.explicit) res.cookie("hl", ctx.lang, { maxAge: 365 * 864e5, sameSite: "lax", secure: req.secure, path: "/" });
    // Seiten mit persönlichen Daten oder Codes (ctx.noStore) darf der Browser gar nicht aufbewahren.
    res.set({ "content-language": ctx.lang, "cache-control": ctx.noStore ? "no-store" : "private, no-cache", vary: "Cookie, Accept-Language" });
    compress(req, res, () => res.status(ctx.status || 200).type("html").send(out));
  } catch (err) { next(err); }
};
const pages = express.Router();
pages.get("/", send(home));
shopRoutes(pages, send);
app.use((req, res, next) => (req.method === "GET" || req.method === "HEAD") && !req.path.startsWith("/api/") ? pages(req, res, next) : next());

// ---- alles andere: Shop-Server ----
app.use(proxy);

// Fehler beim Rendern: lieber die bisherige Seite des Shop-Servers zeigen als eine Fehlerseite.
app.use((err, req, res, next) => {
  console.error("[seite]", req.method, req.path, err);
  if (res.headersSent) return res.destroy();
  proxy(req, res);
});

app.listen(PORT, () => console.log(`instantcodes Website läuft auf Port ${PORT} (Sprachen: ${Object.keys(LANGS).join(", ")})`));
