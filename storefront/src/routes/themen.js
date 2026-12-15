// Themenseiten, Plattform-Seiten, Angebote und Trends.
import { theme } from "../views/theme.js";
import { platform } from "../views/platform.js";
import { deals } from "../views/deals.js";
import { trends } from "../views/trends.js";

export function register(pages, send) {
  pages.get(/^\/(?:rechnungskauf|zahlungsarten|gta-6|gta-6-ultimate-edition|ea-fc-2[67]|prepaid-karten|kaufen(?:\/[a-z0-9-]+)?|ohne-aufpreis|geschenkgutscheine|einloesen(?:\/[\w-]+)?)\/?$/, send(theme));
  pages.get("/plattform/:name", send(platform));
  pages.get("/angebote", send(deals));
  pages.get("/trends", send(trends));
}
