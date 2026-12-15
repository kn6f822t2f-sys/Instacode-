// Handy aufladen: eigene Seite und die Seiten der einzelnen Anbieter (/marke/telekom).
import { topup, topupBrand } from "../views/topup.js";

export function register(pages, send) {
  pages.get("/aufladen", send(topup));
  pages.get("/marke/:id", send(topupBrand));
}
