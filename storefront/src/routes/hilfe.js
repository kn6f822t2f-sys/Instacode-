// Hilfe und Rechtstexte: /hilfe, /agb, /widerruf, /datenschutz, /preise, /impressum.
import { help } from "../views/help.js";
import { agb, widerruf, datenschutz, preise, impressum } from "../views/legal.js";

export function register(pages, send) {
  pages.get("/hilfe", send(help));
  pages.get("/agb", send(agb));
  pages.get("/widerruf", send(widerruf));
  pages.get("/datenschutz", send(datenschutz));
  pages.get("/preise", send(preise));
  pages.get("/impressum", send(impressum));
}
