// instantcharge – Webserver ohne Fremdpakete
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, getSetting, setSetting, log } from './lib/db.js';
import * as auth from './lib/auth.js';
import * as market from './lib/market.js';
import * as bot from './lib/bot.js';
import { BY_SYM, COINS } from './lib/coins.js';

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.resolve('public');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECURE = process.env.NODE_ENV === 'production';

// ---------- Hilfsfunktionen ----------

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.json': 'application/json' };

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'",
  "connect-src 'self'", 'frame-src https://app.dfx.swiss', "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
].join('; ');

function headers(res, extra = {}) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self "https://app.dfx.swiss"), clipboard-write=(self "https://app.dfx.swiss")');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
}

function send(res, status, body, extra = {}) {
  headers(res, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.writeHead(status);
  res.end(JSON.stringify(body));
}

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setCookie(res, name, value, maxAgeSec) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (SECURE) parts.push('Secure');
  const prev = res.getHeader('Set-Cookie') || [];
  res.setHeader('Set-Cookie', [...prev, parts.join('; ')]);
}

const ip = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 32 * 1024) fail(413, 'Zu groß');
    chunks.push(c);
  }
  if (!size) return {};
  try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); return v && typeof v === 'object' ? v : {}; } catch { fail(400, 'Ungültige Anfrage'); }
}

function sameOrigin(req) {
  if (req.headers['x-instantcharge'] !== '1') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  const allowed = new Set([`https://${req.headers.host}`, `http://${req.headers.host}`]);
  if (process.env.PUBLIC_ORIGIN) allowed.add(process.env.PUBLIC_ORIGIN.replace(/\/$/, ''));
  return allowed.has(origin);
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

function currentUser(req) {
  const s = auth.readSession('user', cookies(req).ic_s);
  if (!s) return null;
  return db.prepare('SELECT id, email, name, favorites, created FROM users WHERE id = ?').get(s.user_id) || null;
}

function requireAdmin(req) {
  if (!auth.readSession('admin', cookies(req).ic_a)) fail(401, 'Bitte anmelden');
}

const publicUser = (u) => u && { email: u.email, name: u.name, favorites: JSON.parse(u.favorites || '[]'), created: u.created };

const COMPANY_FIELDS = ['name', 'legalForm', 'ceo', 'street', 'zip', 'city', 'country', 'email', 'phone', 'register', 'registerCourt', 'vatId', 'supervisor'];
const company = () => ({ country: 'Deutschland', ...getSetting('company', {}) });

// ---------- API ----------

const routes = [];
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler });

route('GET', '/api/health', () => ({ status: 'ok' }));

route('GET', '/api/site', () => ({
  company: company(),
  banner: getSetting('banner', ''),
  coins: COINS.length,
}));

route('GET', '/api/coins', () => ({ coins: market.list(), ...market.status() }));

route('GET', '/api/market/:sym/:period', async ({ params }) => {
  const data = await market.chart(params.sym.toUpperCase(), params.period);
  if (!data) fail(404, 'Unbekannt');
  return data;
});

route('POST', '/api/quote', async ({ data }) => {
  const sym = str(data.symbol, 10).toUpperCase();
  const amount = Number(data.amount);
  if (!BY_SYM[sym] || !(amount > 0)) fail(400, 'Ungültige Eingabe');
  try { return await market.quote({ sym, buy: data.buy !== false, amount }); } catch { fail(503, 'Der Anbieter ist gerade nicht erreichbar.'); }
});

route('POST', '/api/checkout', async ({ data, req }) => {
  if (auth.limited('co:' + ip(req), 30, 3600e3)) fail(429, 'Zu viele Anfragen. Bitte warte etwas.');
  const sym = str(data.symbol, 10).toUpperCase();
  const buy = data.buy !== false;
  const amount = Number(data.amount);
  if (!BY_SYM[sym] || !(amount > 0)) fail(400, 'Ungültige Eingabe');
  let q;
  try { q = await market.quote({ sym, buy, amount }); } catch { fail(503, 'Der Anbieter ist gerade nicht erreichbar.'); }
  if (q.status === 'unavailable') fail(400, 'Für diese Währung ist das gerade nicht möglich.');
  if (q.status !== 'ok') fail(400, buy ? `Bitte einen Betrag zwischen ${Math.ceil(q.min)} € und ${Math.floor(q.max)} € wählen.` : `Mindestmenge: ${q.min} ${sym}.`);
  const user = currentUser(req);
  const id = 'IC-' + crypto.randomBytes(5).toString('hex').toUpperCase();
  const now = Date.now();
  db.prepare('INSERT INTO orders (id, user_id, side, symbol, amount, receive, fee, rate, status, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, user?.id ?? null, buy ? 'Kauf' : 'Verkauf', sym, amount, q.receive ?? null, q.fee ?? null, q.rate ?? null, 'Kasse geöffnet', now, now);
  return { id, url: market.checkoutUrl({ sym, buy, amount, ref: getSetting('dfxRef', '') }), quote: q };
});

const ORDER_STATUS = { pending: 'Beim Anbieter gestartet', complete: 'Abschluss gemeldet', cancel: 'Abgebrochen' };
route('POST', '/api/orders/:id/event', async ({ params, data, req }) => {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(params.id);
  if (!o) fail(404, 'Unbekannt');
  const user = currentUser(req);
  if (o.user_id && o.user_id !== user?.id) fail(403, 'Nicht erlaubt');
  const status = ORDER_STATUS[data.type];
  if (!status) fail(400, 'Ungültig');
  if (o.status === 'Abschluss gemeldet') return { ok: true };
  const uid = typeof data.uid === 'string' && /^[TQ][0-9a-zA-Z_-]{5,89}$/.test(data.uid) ? data.uid : o.provider_uid;
  db.prepare('UPDATE orders SET status = ?, provider_uid = ?, updated = ? WHERE id = ?').run(status, uid, Date.now(), o.id);
  return { ok: true };
});

route('POST', '/api/contact', async ({ data, req }) => {
  if (auth.limited('ct:' + ip(req), 5, 3600e3)) fail(429, 'Zu viele Nachrichten. Bitte später erneut versuchen.');
  const name = str(data.name, 120), email = str(data.email, 200).toLowerCase(), topic = str(data.topic, 60) || 'Allgemein', text = str(data.body, 4000);
  if (!name || !EMAIL.test(email) || text.length < 10) fail(400, 'Bitte Name, gültige E-Mail und eine Nachricht mit mindestens 10 Zeichen angeben.');
  if (str(data.website, 100)) return { ok: true }; // Spam-Falle
  db.prepare('INSERT INTO messages (name, email, topic, body, created) VALUES (?,?,?,?,?)').run(name, email, topic, text, Date.now());
  return { ok: true };
});

// Konto
route('GET', '/api/auth/me', ({ req }) => ({ user: publicUser(currentUser(req)) }));

route('POST', '/api/auth/register', async ({ data, req, res }) => {
  if (auth.limited('rg:' + ip(req), 10, 3600e3)) fail(429, 'Zu viele Versuche. Bitte später erneut.');
  const email = str(data.email, 200).toLowerCase(), pw = typeof data.password === 'string' ? data.password : '', name = str(data.name, 80);
  if (!EMAIL.test(email)) fail(400, 'Bitte eine gültige E-Mail-Adresse angeben.');
  if (pw.length < 10 || pw.length > 200) fail(400, 'Das Passwort braucht mindestens 10 Zeichen.');
  if (!data.terms) fail(400, 'Bitte AGB und Risikohinweise bestätigen.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.');
  const r = db.prepare('INSERT INTO users (email, name, pw, created, last_login) VALUES (?,?,?,?,?)').run(email, name, auth.hashPassword(pw), Date.now(), Date.now());
  setCookie(res, 'ic_s', auth.createSession('user', Number(r.lastInsertRowid), 30), 30 * 86400);
  return { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid)) };
});

route('POST', '/api/auth/login', async ({ data, req, res }) => {
  const email = str(data.email, 200).toLowerCase(), pw = typeof data.password === 'string' ? data.password : '';
  if (auth.limited('lg:' + ip(req), 10, 15 * 60e3) || auth.limited('lge:' + email, 8, 15 * 60e3)) fail(429, 'Zu viele Versuche. Bitte warte 15 Minuten.');
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!u || !auth.verifyPassword(pw, u.pw)) fail(401, 'E-Mail oder Passwort stimmt nicht.');
  db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(Date.now(), u.id);
  setCookie(res, 'ic_s', auth.createSession('user', u.id, 30), 30 * 86400);
  return { user: publicUser(u) };
});

route('POST', '/api/auth/logout', ({ req, res }) => {
  auth.dropSession(cookies(req).ic_s);
  setCookie(res, 'ic_s', '', 0);
  return { ok: true };
});

route('GET', '/api/account', ({ req }) => {
  const u = currentUser(req);
  if (!u) fail(401, 'Bitte anmelden');
  return { user: publicUser(u), orders: db.prepare('SELECT id, side, symbol, amount, receive, fee, status, provider_uid, created FROM orders WHERE user_id = ? ORDER BY created DESC LIMIT 200').all(u.id) };
});

route('POST', '/api/account/profile', async ({ data, req }) => {
  const u = currentUser(req);
  if (!u) fail(401, 'Bitte anmelden');
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(str(data.name, 80), u.id);
  return { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) };
});

route('POST', '/api/account/favorites', async ({ data, req }) => {
  const u = currentUser(req);
  if (!u) fail(401, 'Bitte anmelden');
  const fav = (Array.isArray(data.symbols) ? data.symbols : []).filter((s) => BY_SYM[s]).slice(0, 20);
  db.prepare('UPDATE users SET favorites = ? WHERE id = ?').run(JSON.stringify([...new Set(fav)]), u.id);
  return { favorites: fav };
});

route('POST', '/api/account/password', async ({ data, req }) => {
  const u = currentUser(req);
  if (!u) fail(401, 'Bitte anmelden');
  const full = db.prepare('SELECT * FROM users WHERE id = ?').get(u.id);
  if (auth.limited('pw:' + u.id, 8, 15 * 60e3)) fail(429, 'Zu viele Versuche.');
  if (!auth.verifyPassword(String(data.current || ''), full.pw)) fail(401, 'Das aktuelle Passwort stimmt nicht.');
  const next = String(data.next || '');
  if (next.length < 10 || next.length > 200) fail(400, 'Das neue Passwort braucht mindestens 10 Zeichen.');
  db.prepare('UPDATE users SET pw = ? WHERE id = ?').run(auth.hashPassword(next), u.id);
  auth.dropUserSessions(u.id, cookies(req).ic_s);
  return { ok: true };
});

route('POST', '/api/account/delete', async ({ data, req, res }) => {
  const u = currentUser(req);
  if (!u) fail(401, 'Bitte anmelden');
  const full = db.prepare('SELECT * FROM users WHERE id = ?').get(u.id);
  if (!auth.verifyPassword(String(data.password || ''), full.pw)) fail(401, 'Das Passwort stimmt nicht.');
  auth.dropUserSessions(u.id);
  db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
  setCookie(res, 'ic_s', '', 0);
  return { ok: true };
});

// Verwaltung („Führung“)
route('GET', '/api/admin/me', ({ req }) => ({ admin: Boolean(auth.readSession('admin', cookies(req).ic_a)), configured: Boolean(ADMIN_EMAIL && ADMIN_PASSWORD.length >= 12) }));

route('POST', '/api/admin/login', async ({ data, req, res }) => {
  if (auth.limited('al:' + ip(req), 5, 15 * 60e3)) fail(429, 'Zu viele Versuche. Bitte warte 15 Minuten.');
  if (!ADMIN_EMAIL || ADMIN_PASSWORD.length < 12) fail(503, 'Zugang nicht eingerichtet: ADMIN_EMAIL und ADMIN_PASSWORD in Railway setzen.');
  const okEmail = auth.safeEqual(str(data.email, 200).toLowerCase(), ADMIN_EMAIL);
  const okPw = auth.safeEqual(String(data.password || ''), ADMIN_PASSWORD);
  if (!okEmail || !okPw) { log('admin', `Fehlgeschlagene Anmeldung von ${ip(req)}`); fail(401, 'Zugangsdaten stimmen nicht.'); }
  setCookie(res, 'ic_a', auth.createSession('admin', null, 1), 86400);
  log('admin', `Anmeldung von ${ip(req)}`);
  return { ok: true };
});

route('POST', '/api/admin/logout', ({ req, res }) => {
  auth.dropSession(cookies(req).ic_a);
  setCookie(res, 'ic_a', '', 0);
  return { ok: true };
});

route('GET', '/api/admin/overview', ({ req }) => {
  requireAdmin(req);
  const day = Date.now() - 86400e3, week = Date.now() - 7 * 86400e3;
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const b = bot.status();
  return {
    users: q('SELECT COUNT(*) AS n FROM users').n,
    usersWeek: q('SELECT COUNT(*) AS n FROM users WHERE created > ?', week).n,
    orders: q('SELECT COUNT(*) AS n FROM orders').n,
    ordersDay: q('SELECT COUNT(*) AS n FROM orders WHERE created > ?', day).n,
    reported: q("SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN side = 'Kauf' THEN amount ELSE receive END), 0) AS volume FROM orders WHERE status = 'Abschluss gemeldet'"),
    messagesOpen: q('SELECT COUNT(*) AS n FROM messages WHERE done = 0').n,
    recentOrders: db.prepare('SELECT o.*, u.email FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created DESC LIMIT 8').all(),
    perDay: db.prepare("SELECT strftime('%Y-%m-%d', created / 1000, 'unixepoch') AS d, COUNT(*) AS n FROM orders WHERE created > ? GROUP BY d ORDER BY d").all(Date.now() - 30 * 86400e3),
    bot: { running: b.running, mode: b.mode, equity: b.ledger?.equity, start: b.ledger?.start, halted: b.halted },
    log: db.prepare('SELECT * FROM log ORDER BY id DESC LIMIT 20').all(),
    company: company(),
  };
});

route('GET', '/api/admin/customers', ({ req }) => {
  requireAdmin(req);
  return { customers: db.prepare('SELECT u.id, u.email, u.name, u.created, u.last_login, (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders FROM users u ORDER BY u.created DESC LIMIT 1000').all() };
});

route('GET', '/api/admin/orders', ({ req }) => {
  requireAdmin(req);
  return { orders: db.prepare('SELECT o.*, u.email FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created DESC LIMIT 1000').all() };
});

route('GET', '/api/admin/messages', ({ req }) => {
  requireAdmin(req);
  return { messages: db.prepare('SELECT * FROM messages ORDER BY done, created DESC LIMIT 500').all() };
});

route('POST', '/api/admin/messages/:id/done', async ({ req, params, data }) => {
  requireAdmin(req);
  db.prepare('UPDATE messages SET done = ? WHERE id = ?').run(data.done === false ? 0 : 1, Number(params.id));
  return { ok: true };
});

route('GET', '/api/admin/settings', ({ req }) => {
  requireAdmin(req);
  return { company: company(), dfxRef: getSetting('dfxRef', ''), banner: getSetting('banner', '') };
});

route('POST', '/api/admin/settings', async ({ req, data }) => {
  requireAdmin(req);
  const c = {};
  for (const f of COMPANY_FIELDS) c[f] = str(data.company?.[f], 200);
  if (c.email && !EMAIL.test(c.email)) fail(400, 'Die Firmen-E-Mail ist ungültig.');
  setSetting('company', c);
  const ref = str(data.dfxRef, 40);
  if (ref && !/^[A-Za-z0-9-]{3,40}$/.test(ref)) fail(400, 'Der DFX-Empfehlungscode ist ungültig.');
  setSetting('dfxRef', ref);
  setSetting('banner', str(data.banner, 240));
  log('admin', 'Firmendaten und Einstellungen gespeichert');
  return { ok: true };
});

route('GET', '/api/admin/bot', ({ req }) => { requireAdmin(req); return bot.status(); });
route('POST', '/api/admin/bot/config', async ({ req, data }) => { requireAdmin(req); try { return bot.setConfig(data); } catch (e) { fail(400, e.message); } });
route('POST', '/api/admin/bot/run', async ({ req, data }) => { requireAdmin(req); try { return await bot.setRunning(Boolean(data.on)); } catch (e) { fail(400, e.message); } });
route('POST', '/api/admin/bot/mode', async ({ req, data }) => {
  requireAdmin(req);
  if (data.mode === 'live' && data.confirm !== 'LIVE') fail(400, 'Zum Bestätigen LIVE eintippen.');
  try { return bot.setMode(data.mode); } catch (e) { fail(400, e.message); }
});
route('POST', '/api/admin/bot/reset', async ({ req }) => { requireAdmin(req); try { return bot.resetLedger(); } catch (e) { fail(400, e.message); } });
route('POST', '/api/admin/bot/close-all', async ({ req }) => { requireAdmin(req); try { return await bot.closeAll(); } catch (e) { fail(400, e.message); } });
route('POST', '/api/admin/bot/test', async ({ req }) => { requireAdmin(req); return bot.testConnection(); });

// ---------- Statische Dateien und Seiten ----------

const ASSET_VERSION = crypto.createHash('sha1')
  .update(['app.js', 'app.css', 'admin.js'].map((f) => { try { return fs.readFileSync(path.join(PUBLIC, f)); } catch { return ''; } }).join(''))
  .digest('hex').slice(0, 10);
const INDEX = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8').replaceAll('__V__', ASSET_VERSION);

function serveStatic(req, res, pathname) {
  const file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC + path.sep)) return false;
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file);
  if (ext === '.html') return false;
  const longCache = /\.(woff2|png|webp|svg)$/.test(ext) || req.url.includes('?v=');
  headers(res, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': longCache ? 'public, max-age=31536000, immutable' : 'public, max-age=300', 'Content-Length': st.size });
  res.writeHead(200);
  if (req.method === 'HEAD') return res.end(), true;
  fs.createReadStream(file).pipe(res);
  return true;
}

const PAGES = /^\/(|kurse|kurs\/[A-Za-z]{2,6}|kaufen|verkaufen|konto|konto\/[a-z-]+|anmelden|registrieren|hilfe|gebuehren|sicherheit|unternehmen|kontakt|impressum|datenschutz|agb|risikohinweise|cookies|fuehrung|fuehrung\/[a-z-]+)$/;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p.startsWith('/api/')) {
      const r = routes.find((x) => x.method === req.method && x.re.test(p));
      if (!r) fail(404, 'Nicht gefunden');
      if (req.method !== 'GET' && !sameOrigin(req)) fail(403, 'Nicht erlaubt');
      const data = req.method === 'GET' ? {} : await body(req);
      const out = await r.handler({ req, res, data, params: r.re.exec(p).groups || {}, query: url.searchParams });
      return send(res, 200, out);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Nicht erlaubt' });
    if (p === '/robots.txt') {
      headers(res, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.writeHead(200);
      return res.end(process.env.ALLOW_INDEXING === '1' ? 'User-agent: *\nDisallow: /fuehrung\nDisallow: /konto\n' : 'User-agent: *\nDisallow: /\n');
    }
    if (serveStatic(req, res, p)) return;
    const known = PAGES.test(p.replace(/\/$/, '') || '/');
    headers(res, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.writeHead(known ? 200 : 404);
    res.end(process.env.ALLOW_INDEXING === '1' ? INDEX : INDEX.replace('<meta name="robots" content="index,follow">', '<meta name="robots" content="noindex,nofollow">'));
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: e instanceof HttpError ? e.message : 'Interner Fehler' });
    else res.end();
  }
});

market.start();
setInterval(auth.cleanup, 3600e3).unref();
server.listen(PORT, () => {
  console.log(`instantcharge läuft auf Port ${PORT}`);
  bot.init().catch((e) => { console.error('Bot-Start fehlgeschlagen', e); log('bot-fehler', 'Start: ' + e.message); });
});

process.on('SIGTERM', () => { server.close(); bot.stopTimers(); db.close(); process.exit(0); });
