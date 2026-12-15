// Die Karte am Haken: das zentrale Bauteil. Hochformat wie die Kartenträger am Kassenregal, oben die Eurolochung.
// Spiele zeigen ihr Cover, Marken ihr Logo auf der Markenfarbe (oder auf Weiß, wenn das Logo eigene Farben hat).

import { html, raw, cssColor } from "../html.js";
import { PLATFORMS } from "../catalog.js";

const SAFE_PATH = /^\/[\w./-]+$/;
const SLUG = /^[\w-]+$/;

export const coverUrl = (p, kind, w) => `/_/img/cover/${encodeURIComponent(p.id)}/${kind}?w=${w}`;

// Größe des Logos nach Seitenverhältnis: breite Schriftzüge und runde Zeichen sollen gleich gewichtig wirken.
function logoBox(ratio, scale) {
  const a = +ratio || 2.5, s = +scale || 1, area = 1500, maxW = 74, maxH = 42;
  let w = Math.sqrt(area * a), h = w / a;
  if (w > maxW) { w = maxW; h = w / a; }
  if (h > maxH) { h = maxH; w = h * a; }
  return [w * s, h * s];
}

// ---- Lesbarkeit der Schriftzüge: Markenfarbe so weit abdunkeln (oder aufhellen), bis die Schrift darauf gut lesbar ist ----
const rgb = h => { let x = h.slice(1); if (x.length < 6) x = [...x.slice(0, 3)].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)); };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const HEX = /#[0-9a-f]{3,8}/gi;
const tuned = new Map();
export function readableBg(bg, fg) {
  const key = bg + "|" + fg;
  if (tuned.has(key)) return tuned.get(key);
  let out = bg;
  const stops = bg.match(HEX) || [];
  if (/^#[0-9a-f]{3,6}$/i.test(fg) && stops.length && stops.every(s => s.length === 4 || s.length === 7)) {
    const text = rgb(fg), cols = stops.map(rgb);
    // Die Schrift steht in der Kartenmitte: bei Verläufen zählt die mittlere Farbe.
    const mid = cols.length % 2 ? cols[(cols.length - 1) / 2] : cols[cols.length / 2 - 1].map((v, i) => (v + cols[cols.length / 2][i]) / 2);
    const toward = lum(text) > lum(mid) ? 0 : 255, shift = (c, k) => c.map(v => v + (toward - v) * k);
    let k = 0;
    while (k < 0.45 && contrast(text, shift(mid, k)) < 4.5) k += 0.05;
    if (k) { let i = 0; out = bg.replace(HEX, () => hex(shift(cols[i++], k))); }
  }
  if (tuned.size > 2000) tuned.clear();
  tuned.set(key, out);
  return out;
}

export function cardFace(p, { eager = false, size = 200 } = {}) {
  const fg = cssColor(p.fg, "#fff");
  let bg = cssColor(p.bg, "#1B1E7A");
  const load = eager ? raw('fetchpriority="high"') : raw('loading="lazy" decoding="async"');
  let cls = "", inner;
  if (p.cov) {
    cls = " is-cover";
    inner = html`<img class="card-cover" src="${coverUrl(p, "p", size <= 200 ? 320 : 640)}" srcset="${coverUrl(p, "p", 320)} 320w, ${coverUrl(p, "p", 640)} 640w" sizes="${size}px" alt="" width="320" height="448" ${load}>`;
  } else if (p.logo && SAFE_PATH.test(p.logo)) {
    const [w, h] = logoBox(p.lar, p.lsc);
    cls = p.lc === "light" ? " is-light" : "";
    inner = html`<img class="card-logo" src="${p.logo}" alt="" style="width:${w.toFixed(1)}cqi;height:${h.toFixed(1)}cqi" ${load}>`;
  } else if (p.si && SLUG.test(p.si)) {
    bg = readableBg(bg, fg);
    inner = html`<i class="card-si" style="--si:url(/logo/${p.si}.svg)"></i>${p.sio ? "" : html`<b class="card-word">${p.sit || (p.mark && p.mark.t) || p.name}</b>`}`;
  } else {
    bg = readableBg(bg, fg);
    const m = p.mark || {}, text = m.t || p.name;
    const long = Math.max(...String(text).split(/\s+/).map(w => w.length));
    inner = html`<b class="card-word${long > 9 ? " is-long" : ""}">${text}${m.two ? html`<small>${m.two}</small>` : ""}</b>`;
  }
  return html`<span class="card${cls}" style="--bg:${bg};--fg:${fg}"><i class="card-hole"></i>${inner}${p.type === "key" && p.plat ? html`<em class="card-plat">${PLATFORMS[p.plat] || p.plat}</em>` : ""}</span>`;
}

// Karte mit Haken, Name und Preis – so hängt sie im Regal.
export function hangCard(p, { cat, t, eager = false, size = 148 }) {
  const sold = cat.isSoldOut(p);
  const promo = cat.promo(p);
  const price = sold ? t("Ausverkauft") : (p.amts.length > 1 ? t("ab {0}", t.money(cat.fromPrice(p))) : t.money(cat.fromPrice(p)));
  return html`<a class="hang${sold ? " is-sold" : ""}" href="/marke/${p.id}" data-pid="${p.id}">
  ${cardFace(p, { eager, size })}
  <span class="hang-name">${p.name}</span>
  <span class="hang-price">${promo ? html`<mark>−${promo.pct} %</mark> ` : ""}${price}</span>
</a>`;
}
