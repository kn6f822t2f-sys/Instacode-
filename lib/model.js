// Merkmale aus 15-Minuten-Kerzen und eine logistische Regression, die schätzt,
// ob der Kurs in den nächsten Stunden um mehr als die Gebühren steigt.

export const NAMES = ['r1', 'r4', 'r16', 'r48', 'rsi', 'ema', 'vol', 'range', 'volume'];
export const WARMUP = 48;

function ema(values, n) {
  const k = 2 / (n + 1);
  const out = new Array(values.length);
  let e = values[0];
  for (let i = 0; i < values.length; i++) { e = i === 0 ? values[0] : values[i] * k + e * (1 - k); out[i] = e; }
  return out;
}

// Liefert für jede Kerze i (ab WARMUP) einen Merkmalsvektor, sonst null
export function features(candles) {
  const c = candles.map((k) => k.c);
  const v = candles.map((k) => k.v);
  const n = c.length;
  const e12 = ema(c, 12), e48 = ema(c, 48);
  const r1 = c.map((x, i) => (i ? Math.log(x / c[i - 1]) : 0));
  // RSI 14 nach Wilder
  const rsi = new Array(n).fill(50);
  let up = 0, dn = 0;
  for (let i = 1; i < n; i++) {
    const d = c[i] - c[i - 1];
    const u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= 14) { up += u / 14; dn += w / 14; } else { up = (up * 13 + u) / 14; dn = (dn * 13 + w) / 14; }
    rsi[i] = dn === 0 ? 100 : 100 - 100 / (1 + up / dn);
  }
  const out = new Array(n).fill(null);
  for (let i = WARMUP; i < n; i++) {
    let s = 0, s2 = 0;
    for (let j = i - 15; j <= i; j++) { s += r1[j]; s2 += r1[j] * r1[j]; }
    const vol = Math.sqrt(Math.max(s2 / 16 - (s / 16) ** 2, 0));
    let lo = Infinity, hi = -Infinity, vs = 0, vs2 = 0;
    for (let j = i - 47; j <= i; j++) { lo = Math.min(lo, candles[j].l); hi = Math.max(hi, candles[j].h); vs += v[j]; vs2 += v[j] * v[j]; }
    const vm = vs / 48, vsd = Math.sqrt(Math.max(vs2 / 48 - vm * vm, 1e-12));
    out[i] = [
      r1[i],
      Math.log(c[i] / c[i - 4]),
      Math.log(c[i] / c[i - 16]),
      Math.log(c[i] / c[i - 48]),
      (rsi[i] - 50) / 50,
      Math.log(e12[i] / e48[i]),
      vol,
      hi > lo ? (c[i] - lo) / (hi - lo) - 0.5 : 0,
      Math.max(-3, Math.min(3, (v[i] - vm) / vsd)),
    ];
  }
  return out;
}

export function label(candles, i, horizon, threshold) {
  if (i + horizon >= candles.length) return null;
  return Math.log(candles[i + horizon].c / candles[i].c) > threshold ? 1 : 0;
}

const sigmoid = (z) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

export function train(X, y, { epochs = 400, lr = 0.3, l2 = 0.002 } = {}) {
  const d = X[0].length, n = X.length;
  const mean = new Array(d).fill(0), std = new Array(d).fill(0);
  for (const x of X) for (let j = 0; j < d; j++) mean[j] += x[j] / n;
  for (const x of X) for (let j = 0; j < d; j++) std[j] += (x[j] - mean[j]) ** 2 / n;
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j]) || 1;
  const Z = X.map((x) => x.map((v, j) => (v - mean[j]) / std[j]));
  const w = new Array(d).fill(0);
  const pos = y.reduce((a, b) => a + b, 0) / n;
  let b = Math.log(Math.max(pos, 1e-3) / Math.max(1 - pos, 1e-3));
  for (let e = 0; e < epochs; e++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * Z[i][j];
      const err = sigmoid(z) - y[i];
      gb += err / n;
      for (let j = 0; j < d; j++) gw[j] += (err * Z[i][j]) / n;
    }
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] + l2 * w[j]);
    b -= lr * gb;
  }
  return { w, b, mean, std, base: pos, samples: n };
}

export function predict(model, x) {
  if (!model || !x) return null;
  let z = model.b;
  for (let j = 0; j < x.length; j++) z += model.w[j] * ((x[j] - model.mean[j]) / model.std[j]);
  return sigmoid(z);
}
