// Adressen der Website. Jede Datei in src/routes/ meldet ihre Seiten selbst an (export function register).
// Was nirgends angemeldet ist oder wozu eine Ansicht nichts liefert, beantwortet der Shop-Server.

import { readdirSync } from "node:fs";
import { product } from "./views/product.js";
import { category, categories, search, newest, brands } from "./views/listing.js";

const extra = await Promise.all(readdirSync(new URL("./routes/", import.meta.url)).filter(f => f.endsWith(".js")).sort().map(f => import(`./routes/${f}`)));

export function routes(pages, send) {
  pages.get("/marke/:id", send(product));
  pages.get("/kategorie/:id", send(category));
  pages.get("/kategorien", send(categories));
  pages.get("/suche", send(search));
  pages.get("/neu", send(newest));
  pages.get("/marken", send(brands));
  for (const m of extra) m.register(pages, send);
}
