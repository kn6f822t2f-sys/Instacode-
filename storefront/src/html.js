// HTML bauen ohne Framework: html`…` maskiert jeden eingesetzten Wert, außer er ist selbst schon html`…` oder raw(…).

const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => MAP[c]);

class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

export const raw = v => new Safe(String(v ?? ""));

const put = v => {
  if (v == null || v === false || v === true) return "";
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(put).join("");
  return esc(v);
};

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += put(values[i]) + strings[i + 1];
  return new Safe(out);
}

// JSON für <script type="application/json|ld+json">: „</script>“ und Zeilentrenner entschärfen.
export const json = v => raw(JSON.stringify(v).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16)));

// Nur einfache Farbwerte und Verläufe aus dem Katalog in style="" lassen.
export const cssColor = (v, fallback) => {
  const s = String(v ?? "");
  return /^(#[0-9a-f]{3,8}|linear-gradient\([#0-9a-z,.%\s-]+\))$/i.test(s) ? s : fallback;
};
