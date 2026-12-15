import test from 'node:test';
import assert from 'node:assert';
import { features, train, predict, WARMUP } from '../lib/model.js';

test('Modell lernt ein einfaches Muster', () => {
  const candles = [];
  let p = 100;
  for (let i = 0; i < 1500; i++) { p *= 1 + Math.sin(i / 9) * 0.004; candles.push({ t: i, o: p, h: p * 1.001, l: p * 0.999, c: p, v: 10 + (i % 7) }); }
  const f = features(candles);
  assert.strictEqual(f[WARMUP - 1], null);
  assert.strictEqual(f[WARMUP].length, 9);
  const X = [], y = [];
  for (let i = WARMUP; i < candles.length - 4; i++) { X.push(f[i]); y.push(candles[i + 4].c > candles[i].c ? 1 : 0); }
  const m = train(X, y);
  let ok = 0;
  for (let i = 0; i < X.length; i++) ok += (predict(m, X[i]) > 0.5 ? 1 : 0) === y[i] ? 1 : 0;
  assert.ok(ok / X.length > 0.8, 'Trefferquote ' + ok / X.length);
});
