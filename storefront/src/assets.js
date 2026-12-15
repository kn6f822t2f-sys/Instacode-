// Stylesheet und Skripte der Website: einmal beim Start einlesen, mit einem Prüfwert in der Adresse ausliefern
// (dadurch dürfen Browser sie dauerhaft speichern; nach jeder Änderung gilt automatisch eine neue Adresse).

import { readdirSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const PUBLIC_DIR = fileURLToPath(new URL("../public/", import.meta.url));

const walk = dir => readdirSync(dir).sort().flatMap(f => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

export const CSS = walk(path.join(PUBLIC_DIR, "css")).filter(f => f.endsWith(".css")).map(f => readFileSync(f, "utf8")).join("\n");

const hash = createHash("sha256").update(CSS);
for (const f of walk(path.join(PUBLIC_DIR, "js"))) hash.update(f).update(readFileSync(f));
export const ASSET_V = hash.digest("base64url").slice(0, 10);
