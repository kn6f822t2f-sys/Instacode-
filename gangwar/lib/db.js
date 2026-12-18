// Kleine JSON-Datei-Datenbank: alles im Speicher, verzögert und atomar auf Platte.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.DATA_DIR || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data');
const FILE = path.join(DATA_DIR, 'db.json');

export const db = { users: {}, sessions: {} };

try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(FILE)) Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf8')));
} catch (e) {
  console.error('Datenbank konnte nicht gelesen werden:', e.message);
  process.exit(1);
}

let timer = null;
export function save() {
  if (timer) return;
  timer = setTimeout(flush, 400);
}
export function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
export function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, 'hex');
  const b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function newPid() {
  for (;;) {
    const pid = 'RV-' + String(crypto.randomInt(100000, 1000000));
    if (!Object.values(db.users).some((u) => u.pid === pid)) return pid;
  }
}
export const userByPid = (pid) => Object.values(db.users).find((u) => u.pid === String(pid).toUpperCase());
export const userByName = (name) => { const n = String(name).toLowerCase(); return Object.values(db.users).find((u) => u.nameLower === n); };
export const userByEmail = (email) => { const n = String(email).toLowerCase(); return Object.values(db.users).find((u) => u.email === n); };

export function createSession(uid) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { uid, exp: Date.now() + 30 * 864e5 };
  save();
  return token;
}
export function sessionUser(token) {
  const s = token && db.sessions[token];
  if (!s) return null;
  if (s.exp < Date.now()) { delete db.sessions[token]; save(); return null; }
  return db.users[s.uid] || null;
}
