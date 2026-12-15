// Adressen der Website. Was hier nicht steht (oder wozu eine Ansicht nichts liefert), beantwortet der Shop-Server.

import { product } from "./views/product.js";
import { category, categories, search, newest, brands } from "./views/listing.js";

export function routes(pages, send) {
  pages.get("/marke/:id", send(product));
  pages.get("/kategorie/:id", send(category));
  pages.get("/kategorien", send(categories));
  pages.get("/suche", send(search));
  pages.get("/neu", send(newest));
  pages.get("/marken", send(brands));
}
