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

export function cardFace(p, { eager = false, size = 200 } = {}) {
  const bg = cssColor(p.bg, "#1B1E7A"), fg = cssColor(p.fg, "#fff");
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
    inner = html`<i class="card-si" style="--si:url(/logo/${p.si}.svg)"></i>${p.sio ? "" : html`<b class="card-word">${p.sit || (p.mark && p.mark.t) || p.name}</b>`}`;
  } else {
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
