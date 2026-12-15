// Symbol und Vorschaubild der Website im neuen Design (Favicon, App-Symbole, Bild für geteilte Links).
// Die Adressen sind dieselben wie bisher, deshalb beantwortet sie die Website selbst statt des Shop-Servers.

import path from "node:path";
import { PUBLIC_DIR } from "../assets.js";

const FILES = {
  "/favicon.svg": "favicon.svg", "/favicon.png": "favicon.png", "/favicon.ico": "favicon.png",
  "/apple-touch-icon.png": "apple-touch-icon.png", "/apple-touch-icon-precomposed.png": "apple-touch-icon.png",
  "/icon-192.png": "icon-192.png", "/icon-512.png": "icon-512.png", "/og.png": "og.png",
};

export function register(pages) {
  for (const [url, file] of Object.entries(FILES)) {
    pages.get(url, (req, res) => res.sendFile(path.join(PUBLIC_DIR, "brand", file), { maxAge: "1d", headers: file.endsWith(".png") ? { "content-type": "image/png" } : {} }));
  }
}
