// Passwörter (scrypt) und Sitzungen (zufälliges Token im Cookie, nur der Hash in der Datenbank)
import crypto from 'node:crypto';
import { db } from './db.js';

const DAY = 86400000;

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(pw, stored) {
  const [v, s, h] = String(stored).split('$');
  if (v !== 's1' || !s || !h) return false;
  const hash = crypto.scryptSync(pw, Buffer.from(s, 'base64'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(h, 'base64');
  return want.length === hash.length && crypto.timingSafeEqual(want, hash);
}

export function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');

export function createSession(kind, userId, days) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO sessions (id, kind, user_id, created, expires) VALUES (?, ?, ?, ?, ?)').run(tokenHash(token), kind, userId ?? null, now, now + days * DAY);
  return token;
}

export function readSession(kind, token) {
  if (!token || token.length > 100) return null;
  const row = db.prepare('SELECT * FROM sessions WHERE id = ? AND kind = ?').get(tokenHash(token), kind);
  if (!row || row.expires < Date.now()) return null;
  return row;
}

export function dropSession(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE id = ?').run(tokenHash(token));
}

export function dropUserSessions(userId, keepToken) {
  if (keepToken) db.prepare('DELETE FROM sessions WHERE user_id = ? AND kind = ? AND id != ?').run(userId, 'user', tokenHash(keepToken));
  else db.prepare('DELETE FROM sessions WHERE user_id = ? AND kind = ?').run(userId, 'user');
}

export function cleanup() {
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
}

// Einfache Begrenzung von Versuchen je Schlüssel (z. B. IP + Zweck)
const hits = new Map();
export function limited(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 20000) hits.clear();
  return list.length > max;
}
