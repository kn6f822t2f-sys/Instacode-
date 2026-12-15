// Bestellseite /bestellung/<nummer> und ihr Nachsehen (/_/bestellung/<nummer>/stand).
import compression from "compression";
import { order, orderPoll } from "../views/order.js";

const compress = compression();

// Die Bestellseite zeigt Codes und trägt den Schlüssel in der Adresse: nie speichern (no-store), nicht in
// Suchmaschinen, kein Referrer nach außen. Deshalb antwortet sie selbst, statt die üblichen Kopfzeilen zu nehmen.
const privat = view => async (ctx, req, res) => {
  const out = await view(ctx, req, res);
  if (out == null || res.headersSent) return out;
  if (ctx.explicit) res.cookie("hl", ctx.lang, { maxAge: 365 * 864e5, sameSite: "lax", secure: req.secure, path: "/" });
  res.set({ "content-language": ctx.lang, "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow", vary: "Cookie, Accept-Language" });
  compress(req, res, () => res.status(ctx.status || 200).type("html").send(String(out)));
  return "";
};

export function register(pages, send) {
  pages.get("/bestellung/:id", send(privat(order)));
  pages.get("/_/bestellung/:id/stand", send(orderPoll));
}
