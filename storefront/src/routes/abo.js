// Abo: Pläne und Abschluss, Vertragsseite, Kündigung.
import { abo, aboContract, cancel } from "../views/abo.js";

export function register(pages, send) {
  pages.get("/abo", send(abo));
  pages.get(/^\/abo\/(AB-[A-Za-z0-9]{4,16})$/, send(aboContract));
  pages.get("/kuendigen", send(cancel));
}
