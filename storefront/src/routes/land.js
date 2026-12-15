// Länderseiten (/land/tuerkei, /land/tuerkei/gaming) und Geschenk-Finder.
import { land } from "../views/land.js";
import { finder, finderPicks } from "../views/finder.js";

export function register(pages, send) {
  pages.get("/land/:slug", send(land));
  pages.get("/land/:slug/:cat", send(land));
  pages.get("/geschenk-finder", send(finder));
  pages.get("/_/finder/karten", send(finderPicks));
}
