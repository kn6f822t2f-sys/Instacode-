// Spiele-Cover verkleinern: Der Shop-Server liefert sie in voller Größe (rund 300 KB je Bild). Für die Kartenregale
// reichen wenige Kilobyte – hier wird einmal verkleinert, als WebP gespeichert und danach aus dem Speicher geliefert.

import sharp from "sharp";
import { SHOP_ORIGIN, SHOP_HOST } from "./shop.js";

const WIDTHS = [160, 320, 480, 640, 960, 1280];
const KINDS = new Set(["p", "l", "h", "g"]);
const MAX_BYTES = 96 * 1024 * 1024;
const cache = new Map();
let bytes = 0;

function remember(key, buf) {
  cache.set(key, buf); bytes += buf.length;
  for (const [k, v] of cache) { if (bytes <= MAX_BYTES) break; cache.delete(k); bytes -= v.length; }
}

export async function cover(req, res) {
  const { id, kind } = req.params;
  if (!/^[\w-]{1,80}$/.test(id) || !KINDS.has(kind)) return res.status(404).end();
  const want = +req.query.w || 320, w = WIDTHS.find(x => x >= want) || WIDTHS[WIDTHS.length - 1];
  const key = `${id}/${kind}/${w}`;
  let buf = cache.get(key);
  if (buf) { cache.delete(key); cache.set(key, buf); }
  else {
    try {
      const r = await fetch(`${SHOP_ORIGIN}/img/cover/${id}/${kind}`, { headers: { host: SHOP_HOST }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return res.status(r.status === 404 ? 404 : 502).end();
      const src = Buffer.from(await r.arrayBuffer());
      buf = await sharp(src).resize({ width: w, withoutEnlargement: true }).webp({ quality: kind === "g" ? 90 : 74 }).toBuffer();
      remember(key, buf);
    } catch (err) {
      console.error("[bild]", key, err.message);
      return res.status(502).end();
    }
  }
  res.set({ "content-type": "image/webp", "cache-control": "public, max-age=604800, stale-while-revalidate=2592000" }).end(buf);
}
