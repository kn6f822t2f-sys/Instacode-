// Eigene Linien-Symbole (24er Raster, runde Enden). Einmal als Sprite in der Seite, überall per <use> eingesetzt.

import { raw } from "../html.js";

const P = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  cart: '<path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 8.5h6M9 12h6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M5.5 15.5h-1a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.700 2 7.5 6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.500M12 7.700v.1"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  tag: '<path d="M3.500 12.200V5a1.500 1.500 0 0 1 1.500-1.500h7.200a1.500 1.500 0 0 1 1 .4l7 7a1.500 1.500 0 0 1 0 2.100l-7.200 7.200a1.500 1.500 0 0 1-2.100 0l-7-7a1.500 1.500 0 0 1-.4-1z"/><circle cx="8" cy="8" r="1.300"/>',
  ext: '<path d="M14 4.500h5.500V10M19.500 4.500 11 13M9 6.500H6a1.500 1.500 0 0 0-1.500 1.500v10A1.500 1.500 0 0 0 6 19.500h10a1.500 1.500 0 0 0 1.500-1.500v-3"/>',
  shield: '<path d="M12 3.500 5 6v5.500c0 4.300 2.800 7.300 7 9 4.200-1.700 7-4.700 7-9V6z"/><path d="m9 12 2.200 2.200L15 10.500"/>',
  key: '<circle cx="8" cy="15" r="4.500"/><path d="m11.300 11.700 8.200-8.200M16.500 6.500l2.500 2.500M14 9l2 2"/>',
  heart: '<path d="M12 19.500s-7.500-4.400-7.500-9.700A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.500 2.500c0 5.300-7.500 9.700-7.500 9.700z"/>',
};

export const sprite = raw(`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(P).map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</symbol>`).join("")}</defs></svg>`);

export const icon = (name, cls = "") => raw(`<svg class="i${cls ? " " + cls : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`);
