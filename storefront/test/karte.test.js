// Markenkarten: Die Schrift auf der Markenfarbe muss lesbar sein (Kontrast mindestens 4,5 zu 1).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readableBg } from "../src/views/card.js";

const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test("helle Markenfarben werden für weiße Schrift abgedunkelt", () => {
  for (const bg of ["#00A3E0", "#3DB2E9", "#34D186", "#FF6900"]) {
    const out = readableBg(bg, "#fff");
    assert.notEqual(out, bg);
    assert.ok(contrast(out, "#ffffff") >= 4.5, `${bg} → ${out}`);
  }
});

test("gut lesbare Farben und Verläufe bleiben unverändert", () => {
  assert.equal(readableBg("#1C3F94", "#fff"), "#1C3F94");
  assert.equal(readableBg("#FFE600", "#111"), "#FFE600");
  const g = "linear-gradient(135deg,#0B1E4A,#1D4ED8,#F97316)";
  assert.equal(readableBg(g, "#fff"), g);
});

test("unbekannte Farbangaben werden nicht angefasst", () => {
  assert.equal(readableBg("#1B1E7A", "white"), "#1B1E7A");
  assert.equal(readableBg("#00A3E080", "#fff"), "#00A3E080");
});
