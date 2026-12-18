// REVIER – Server: Konten, Freunde, Party, Chat, Sprach-Signalisierung, Matches.
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { db, save, flush, hashPassword, checkPassword, newPid, userByPid, userByName, userByEmail, createSession, sessionUser } from './lib/db.js';
import { Room } from './lib/sim.js';
import { WEAPONS, CHARACTERS, GANGS, MODES, levelFromXp } from './public/shared/data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4000;
const PROD = process.env.NODE_ENV === 'production';
const app = express();
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; media-src 'self' blob:");
  next();
});

// ---------- Hilfen ----------
const cookieOf = (req, name) => {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|; )' + name + '=([^;]+)'));
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return null; }
};
const authUser = (req) => sessionUser(cookieOf(req, 'rv_session'));
const fail = (res, code, msg) => res.status(code).json({ error: msg });
const need = (req, res, next) => { const u = authUser(req); if (!u) return fail(res, 401, 'Bitte melde dich an.'); req.user = u; next(); };
// Schutz gegen fremde Seiten, die Anfragen im Namen des Spielers schicken
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return fail(res, 403, 'Anfrage abgelehnt.'); } catch { return fail(res, 403, 'Anfrage abgelehnt.'); } }
  next();
});
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key) || { n: 0, reset: now + windowMs };
  if (b.reset < now) { b.n = 0; b.reset = now + windowMs; }
  b.n++; buckets.set(key, b);
  return b.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 60000).unref();

const NAME_RE = /^[A-Za-z0-9_\-.äöüÄÖÜß]{3,16}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const conns = new Map(); // uid -> Set<ws>
const isOnline = (uid) => (conns.get(uid)?.size || 0) > 0;
const rooms = new Map();
const parties = new Map(); // id -> { id, leader(uid), members:[uid], ready:Set, mode, voice:Set }
const partyOf = new Map(); // uid -> partyId
const invites = new Map(); // uid -> Map(partyId -> fromUid)

function statusOf(u) {
  if (!isOnline(u.id)) return 'offline';
  for (const ws of conns.get(u.id)) if (ws.room) return 'ingame';
  return partyOf.has(u.id) ? 'party' : 'online';
}
function pub(u) {
  return { pid: u.pid, name: u.name, char: u.char, gang: u.gang, level: levelFromXp(u.xp), status: statusOf(u), bio: u.bio || '' };
}
function me(u) {
  return {
    ...pub(u), email: u.email, xp: u.xp, cash: u.cash, stats: u.stats, owned: u.owned, loadout: u.loadout, settings: u.settings, created: u.created,
    requests: u.reqIn.length,
  };
}
function sendTo(uid, msg) {
  const set = conns.get(uid); if (!set) return;
  const s = JSON.stringify(msg);
  for (const ws of set) if (ws.readyState === 1) ws.send(s);
}
function notifyFriends(u) {
  const p = pub(u);
  for (const fid of u.friends) sendTo(fid, { t: 'presence', user: p });
}

// ---------- Konto ----------
function setSession(res, uid) {
  const token = createSession(uid);
  res.setHeader('Set-Cookie', `rv_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${PROD ? '; Secure' : ''}`);
}
app.post('/api/register', (req, res) => {
  if (limited('reg:' + req.ip, 8, 3600e3)) return fail(res, 429, 'Zu viele Versuche. Bitte später noch einmal.');
  const name = String(req.body.name || '').trim(), email = String(req.body.email || '').trim().toLowerCase(), password = String(req.body.password || '');
  if (!NAME_RE.test(name)) return fail(res, 400, 'Spielername: 3–16 Zeichen, nur Buchstaben, Zahlen, Punkt, Strich und Unterstrich.');
  if (!EMAIL_RE.test(email)) return fail(res, 400, 'Bitte gib eine gültige E-Mail-Adresse ein.');
  if (password.length < 8 || password.length > 128) return fail(res, 400, 'Das Passwort braucht mindestens 8 Zeichen.');
  if (userByName(name)) return fail(res, 409, 'Dieser Spielername ist schon vergeben.');
  if (userByEmail(email)) return fail(res, 409, 'Mit dieser E-Mail gibt es schon ein Konto.');
  const id = crypto.randomUUID();
  const gang = GANGS.some((g) => g.id === req.body.gang) ? req.body.gang : GANGS[(Math.random() * GANGS.length) | 0].id;
  db.users[id] = {
    id, pid: newPid(), name, nameLower: name.toLowerCase(), email, pass: hashPassword(password), created: Date.now(), lastSeen: Date.now(),
    char: 'milo', gang, bio: '', xp: 0, cash: 1500,
    owned: { weapons: Object.values(WEAPONS).filter((w) => !w.price).map((w) => w.id), chars: CHARACTERS.filter((c) => !c.price).map((c) => c.id) },
    loadout: { primary: 'falke', secondary: 'kobra' },
    stats: { kills: 0, deaths: 0, matches: 0, wins: 0, headshots: 0, captures: 0, playtime: 0 },
    settings: { sens: 1, fov: 80, volume: 0.7, quality: 'high' },
    friends: [], reqIn: [], reqOut: [],
  };
  save();
  setSession(res, id);
  res.json({ me: me(db.users[id]) });
});
app.post('/api/login', (req, res) => {
  if (limited('login:' + req.ip, 12, 600e3)) return fail(res, 429, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
  const login = String(req.body.login || '').trim(), password = String(req.body.password || '');
  const u = login.includes('@') ? userByEmail(login) : userByName(login);
  if (!u || !checkPassword(password, u.pass)) return fail(res, 401, 'Name oder Passwort stimmt nicht.');
  setSession(res, u.id);
  res.json({ me: me(u) });
});
app.post('/api/logout', (req, res) => {
  const t = cookieOf(req, 'rv_session');
  if (t) { delete db.sessions[t]; save(); }
  res.setHeader('Set-Cookie', 'rv_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});
app.get('/api/me', (req, res) => { const u = authUser(req); res.json({ me: u ? me(u) : null }); });
app.patch('/api/me', need, (req, res) => {
  const u = req.user, b = req.body || {};
  if (b.name !== undefined && b.name !== u.name) {
    const name = String(b.name).trim();
    if (!NAME_RE.test(name)) return fail(res, 400, 'Spielername: 3–16 Zeichen, nur Buchstaben, Zahlen, Punkt, Strich und Unterstrich.');
    const other = userByName(name);
    if (other && other !== u) return fail(res, 409, 'Dieser Spielername ist schon vergeben.');
    u.name = name; u.nameLower = name.toLowerCase();
  }
  if (b.email !== undefined && b.email !== u.email) {
    const email = String(b.email).trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return fail(res, 400, 'Bitte gib eine gültige E-Mail-Adresse ein.');
    const other = userByEmail(email);
    if (other && other !== u) return fail(res, 409, 'Mit dieser E-Mail gibt es schon ein Konto.');
    u.email = email;
  }
  if (b.bio !== undefined) u.bio = String(b.bio).slice(0, 120);
  if (b.gang !== undefined && GANGS.some((g) => g.id === b.gang)) u.gang = b.gang;
  if (b.char !== undefined) { if (!u.owned.chars.includes(b.char)) return fail(res, 400, 'Diese Figur gehört dir noch nicht.'); u.char = b.char; }
  if (b.loadout) {
    const p = WEAPONS[b.loadout.primary], s = WEAPONS[b.loadout.secondary];
    if (p && p.slot === 'primary' && u.owned.weapons.includes(p.id)) u.loadout.primary = p.id;
    if (s && s.slot === 'secondary' && u.owned.weapons.includes(s.id)) u.loadout.secondary = s.id;
  }
  if (b.settings && typeof b.settings === 'object') {
    const s = b.settings;
    if (Number.isFinite(s.sens)) u.settings.sens = Math.max(0.1, Math.min(4, s.sens));
    if (Number.isFinite(s.fov)) u.settings.fov = Math.max(60, Math.min(110, s.fov));
    if (Number.isFinite(s.volume)) u.settings.volume = Math.max(0, Math.min(1, s.volume));
    if (['low', 'high'].includes(s.quality)) u.settings.quality = s.quality;
  }
  save();
  notifyFriends(u);
  const pid = partyOf.get(u.id); if (pid) pushParty(parties.get(pid));
  res.json({ me: me(u) });
});
app.post('/api/me/password', need, (req, res) => {
  if (limited('pw:' + req.user.id, 6, 600e3)) return fail(res, 429, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
  const cur = String(req.body.current || ''), next = String(req.body.next || '');
  if (!checkPassword(cur, req.user.pass)) return fail(res, 401, 'Das aktuelle Passwort stimmt nicht.');
  if (next.length < 8 || next.length > 128) return fail(res, 400, 'Das neue Passwort braucht mindestens 8 Zeichen.');
  req.user.pass = hashPassword(next);
  const keep = cookieOf(req, 'rv_session');
  for (const [t, s] of Object.entries(db.sessions)) if (s.uid === req.user.id && t !== keep) delete db.sessions[t];
  save();
  res.json({ ok: true });
});
app.delete('/api/me', need, (req, res) => {
  const u = req.user;
  if (!checkPassword(String(req.body.password || ''), u.pass)) return fail(res, 401, 'Das Passwort stimmt nicht.');
  leaveParty(u.id); invites.delete(u.id);
  for (const o of Object.values(db.users)) {
    o.friends = o.friends.filter((x) => x !== u.id); o.reqIn = o.reqIn.filter((x) => x !== u.id); o.reqOut = o.reqOut.filter((x) => x !== u.id);
  }
  for (const [t, s] of Object.entries(db.sessions)) if (s.uid === u.id) delete db.sessions[t];
  for (const ws of conns.get(u.id) || []) ws.close();
  delete db.users[u.id];
  save();
  res.setHeader('Set-Cookie', 'rv_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

// ---------- Spieler, Freunde ----------
function relation(u, o) {
  if (u.id === o.id) return 'self';
  if (u.friends.includes(o.id)) return 'friend';
  if (u.reqOut.includes(o.id)) return 'outgoing';
  if (u.reqIn.includes(o.id)) return 'incoming';
  return 'none';
}
app.get('/api/users/search', need, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 2) return res.json({ users: [] });
  const out = [];
  for (const o of Object.values(db.users)) {
    if (o.id === req.user.id) continue;
    if (o.nameLower.includes(q) || o.pid.toLowerCase() === q || o.pid.slice(3) === q) out.push({ ...pub(o), relation: relation(req.user, o) });
    if (out.length >= 20) break;
  }
  res.json({ users: out });
});
app.get('/api/users/:pid', (req, res) => {
  const o = userByPid(req.params.pid);
  if (!o) return fail(res, 404, 'Diesen Spieler gibt es nicht.');
  const u = authUser(req);
  res.json({ user: { ...pub(o), xp: o.xp, stats: o.stats, created: o.created, friends: o.friends.length, relation: u ? relation(u, o) : 'none' } });
});
app.get('/api/friends', need, (req, res) => {
  const u = req.user, map = (ids) => ids.map((i) => db.users[i]).filter(Boolean).map(pub);
  res.json({ friends: map(u.friends), incoming: map(u.reqIn), outgoing: map(u.reqOut) });
});
function friendAction(fn) {
  return (req, res) => {
    const o = userByPid(req.body.pid);
    if (!o || o.id === req.user.id) return fail(res, 404, 'Diesen Spieler gibt es nicht.');
    const err = fn(req.user, o);
    if (err) return fail(res, 400, err);
    save();
    sendTo(o.id, { t: 'friends' }); sendTo(req.user.id, { t: 'friends' });
    res.json({ ok: true, relation: relation(req.user, o) });
  };
}
const rm = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); };
const befriend = (u, o) => { rm(u.reqIn, o.id); rm(u.reqOut, o.id); rm(o.reqIn, u.id); rm(o.reqOut, u.id); if (!u.friends.includes(o.id)) u.friends.push(o.id); if (!o.friends.includes(u.id)) o.friends.push(u.id); };
app.post('/api/friends/request', need, friendAction((u, o) => {
  if (u.friends.includes(o.id)) return 'Ihr seid schon befreundet.';
  if (u.friends.length >= 200) return 'Deine Freundesliste ist voll.';
  if (u.reqIn.includes(o.id)) { befriend(u, o); return; }
  if (u.reqOut.includes(o.id)) return 'Die Anfrage ist schon unterwegs.';
  if (u.reqOut.length >= 50) return 'Du hast zu viele offene Anfragen.';
  u.reqOut.push(o.id); o.reqIn.push(u.id);
  sendTo(o.id, { t: 'toast', kind: 'friend', text: `${u.name} möchte mit dir befreundet sein.` });
}));
app.post('/api/friends/accept', need, friendAction((u, o) => {
  if (!u.reqIn.includes(o.id)) return 'Es gibt keine Anfrage von diesem Spieler.';
  befriend(u, o);
  sendTo(o.id, { t: 'toast', kind: 'friend', text: `${u.name} hat deine Anfrage angenommen.` });
}));
app.post('/api/friends/decline', need, friendAction((u, o) => { rm(u.reqIn, o.id); rm(o.reqOut, u.id); }));
app.post('/api/friends/cancel', need, friendAction((u, o) => { rm(u.reqOut, o.id); rm(o.reqIn, u.id); }));
app.post('/api/friends/remove', need, friendAction((u, o) => { rm(u.friends, o.id); rm(o.friends, u.id); }));

// ---------- Arsenal ----------
app.post('/api/shop/buy', need, (req, res) => {
  const u = req.user, { type, id } = req.body || {};
  const item = typeof id !== 'string' ? null : type === 'weapon' ? (Object.hasOwn(WEAPONS, id) ? WEAPONS[id] : null) : type === 'char' ? CHARACTERS.find((c) => c.id === id) : null;
  if (!item) return fail(res, 404, 'Das gibt es nicht.');
  const list = type === 'weapon' ? u.owned.weapons : u.owned.chars;
  if (list.includes(id)) return fail(res, 400, 'Das gehört dir schon.');
  if (!(u.cash >= item.price)) return fail(res, 400, `Dir fehlen ${item.price - u.cash} $. Spiel ein paar Runden, dann reicht es.`);
  u.cash -= item.price; list.push(id);
  save();
  res.json({ me: me(u) });
});

// ---------- Rangliste, Statistik ----------
app.get('/api/leaderboard', (req, res) => {
  const sort = ['xp', 'kills', 'wins'].includes(req.query.sort) ? req.query.sort : 'xp';
  const val = (u) => (sort === 'xp' ? u.xp : u.stats[sort]);
  const users = Object.values(db.users).sort((a, b) => val(b) - val(a)).slice(0, 50)
    .map((u) => ({ ...pub(u), xp: u.xp, kills: u.stats.kills, deaths: u.stats.deaths, wins: u.stats.wins, matches: u.stats.matches }));
  const gangs = GANGS.map((g) => {
    const m = Object.values(db.users).filter((u) => u.gang === g.id);
    return { id: g.id, members: m.length, kills: m.reduce((s, u) => s + u.stats.kills, 0), wins: m.reduce((s, u) => s + u.stats.wins, 0) };
  }).sort((a, b) => b.kills - a.kills);
  res.json({ users, gangs });
});
app.get('/api/stats', (req, res) => {
  res.json({ players: Object.keys(db.users).length, online: [...conns.values()].filter((s) => s.size).length, matches: rooms.size });
});

// ---------- Statische Dateien ----------
const nm = path.join(__dirname, 'node_modules');
app.use('/vendor/three', express.static(path.join(nm, 'three/build'), { maxAge: '7d' }));
app.use('/vendor/three-addons', express.static(path.join(nm, 'three/examples/jsm'), { maxAge: '7d' }));
app.use('/vendor/fonts/barlow', express.static(path.join(nm, '@fontsource/barlow-condensed/files'), { maxAge: '30d' }));
app.use('/vendor/fonts/inter', express.static(path.join(nm, '@fontsource/inter/files'), { maxAge: '30d' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

// ---------- Party ----------
function partyState(p) {
  return {
    id: p.id, leader: db.users[p.leader]?.pid, mode: p.mode,
    members: p.members.map((uid) => { const u = db.users[uid]; return u && { ...pub(u), ready: p.ready.has(uid), voice: p.voice.has(uid) }; }).filter(Boolean),
  };
}
function pushParty(p) { if (!p) return; const st = partyState(p); for (const uid of p.members) sendTo(uid, { t: 'party', party: st }); }
function ensureParty(uid) {
  let pid = partyOf.get(uid);
  if (pid) return parties.get(pid);
  let id; do { id = crypto.randomBytes(3).toString('hex').toUpperCase(); } while (parties.has(id));
  const p = { id, leader: uid, members: [uid], ready: new Set(), mode: 'gangwar', voice: new Set(), kicked: new Set() };
  parties.set(id, p); partyOf.set(uid, id);
  return p;
}
function leaveParty(uid) {
  const pid = partyOf.get(uid); if (!pid) return;
  const p = parties.get(pid);
  partyOf.delete(uid);
  rm(p.members, uid); p.ready.delete(uid); p.voice.delete(uid);
  sendTo(uid, { t: 'party', party: null });
  for (const m of p.members) sendTo(m, { t: 'rtc:leave', pid: db.users[uid]?.pid });
  if (!p.members.length) { parties.delete(pid); for (const m of invites.values()) m.delete(pid); return; }
  if (p.leader === uid) p.leader = p.members[0];
  pushParty(p);
  const u = db.users[uid]; if (u) notifyFriends(u);
}
function joinParty(uid, p) {
  if (p.members.includes(uid)) return null;
  if (p.kicked.has(uid)) return 'Du wurdest aus dieser Party entfernt.';
  if (p.members.length >= 5) return 'Die Party ist voll.';
  leaveParty(uid);
  p.members.push(uid); partyOf.set(uid, p.id);
  invites.get(uid)?.delete(p.id);
  pushParty(p);
  notifyFriends(db.users[uid]);
  return null;
}

// ---------- Matches ----------
const roomHooks = {
  user: (uid) => db.users[uid],
  reward(uid, r) {
    const u = db.users[uid]; if (!u) return null;
    const before = levelFromXp(u.xp);
    u.xp += r.xp; u.cash += r.cash;
    const s = u.stats;
    s.kills += r.kills; s.deaths += r.deaths; s.headshots += r.hs; s.captures += r.caps; s.matches++; s.playtime += r.duration; if (r.win) s.wins++;
    save();
    return { xp: u.xp, cash: u.cash, level: levelFromXp(u.xp), levelUp: levelFromXp(u.xp) > before };
  },
  closed(room) { rooms.delete(room.id); for (const u of Object.values(db.users)) if (isOnline(u.id)) notifyFriends(u); },
};
function createRoom(mode, opts) {
  let id; do { id = crypto.randomBytes(3).toString('hex').toUpperCase(); } while (rooms.has(id));
  const room = new Room(id, mode, opts, roomHooks);
  rooms.set(id, room);
  return room;
}
function startMatch(user, { mode, priv, bots }) {
  if (typeof mode !== 'string' || !Object.hasOwn(MODES, mode)) mode = 'gangwar';
  const p = parties.get(partyOf.get(user.id));
  if (p && p.leader !== user.id) return 'Nur der Anführer der Party kann das Match starten.';
  const members = p ? p.members.filter(isOnline) : [user.id];
  if (p) { const waiting = members.filter((m) => m !== user.id && !p.ready.has(m)); if (waiting.length) return 'Noch nicht alle in der Party sind bereit.'; }
  let room = null;
  if (!priv) for (const r of rooms.values()) if (!r.priv && !r.ended && r.mode.id === mode && r.timeLeft > 120 && r.canSeat(members.length)) { room = r; break; }
  if (!room) room = createRoom(mode, { priv: !!priv, bots: priv ? bots !== false : true });
  room.reserve(members.map((m) => db.users[m].pid));
  for (const m of members) sendTo(m, { t: 'match', room: room.id, mode });
  if (p) { p.ready.clear(); pushParty(p); }
  return null;
}

// ---------- WebSocket ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
server.on('upgrade', (req, socket, head) => {
  if (!req.url.startsWith('/ws')) return socket.destroy();
  const origin = req.headers.origin;
  try { if (origin && new URL(origin).host !== req.headers.host) return socket.destroy(); } catch { return socket.destroy(); }
  const user = authUser(req);
  if (!user) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
  wss.handleUpgrade(req, socket, head, (ws) => onConnect(ws, user.id));
});
const chatLog = [];
function onConnect(ws, uid) {
  const user = db.users[uid];
  ws.uid = uid; ws.alive = true; ws.room = null; ws.ent = null; ws.msgs = 0;
  const first = !isOnline(uid);
  if (!conns.has(uid)) conns.set(uid, new Set());
  conns.get(uid).add(ws);
  user.lastSeen = Date.now();
  const p = parties.get(partyOf.get(uid));
  ws.send(JSON.stringify({ t: 'hello', me: me(user), party: p ? partyState(p) : null, chat: chatLog.slice(-30), invites: [...(invites.get(uid) || [])].map(([id, from]) => ({ party: id, from: db.users[from] && pub(db.users[from]) })).filter((i) => i.from && parties.has(i.party)) }));
  if (first) notifyFriends(user);
  ws.on('error', () => {});
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const u = db.users[uid]; if (!u) return ws.close();
    try { onMessage(ws, u, m); } catch (e) { console.error('WS-Fehler', m.t, e); }
  });
  ws.on('close', () => {
    const set = conns.get(uid); set?.delete(ws);
    if (ws.room) ws.room.leave(ws.ent, false);
    const u = db.users[uid]; if (!u) return;
    setTimeout(() => {
      if (isOnline(uid)) { notifyFriends(u); return; }
      u.lastSeen = Date.now(); save();
      leaveParty(uid);
      notifyFriends(u);
    }, 6000);
  });
}
function onMessage(ws, u, m) {
  if (m.t.startsWith('g:')) {
    if (m.t === 'g:join') {
      const room = rooms.get(String(m.room || '').toUpperCase());
      if (!room) return ws.send(JSON.stringify({ t: 'g:error', msg: 'Dieses Match gibt es nicht mehr.' }));
      // gleiche Person in einem anderen Tab: alte Verbindung lösen
      if (ws.room && ws.room !== room) ws.room.leave(ws.ent, true);
      for (const o of conns.get(u.id)) if (o !== ws && o.room) { o.room.leave(o.ent, o.room !== room); if (o.readyState === 1) o.send(JSON.stringify({ t: 'g:error', msg: 'Dieses Match läuft jetzt in einem anderen Tab.' })); }
      room.join(u, ws);
      notifyFriends(u);
      return;
    }
    if (m.t === 'g:leave') { if (ws.room) { ws.room.leave(ws.ent, true); notifyFriends(u); } return; }
    if (ws.room) ws.room.handle(ws.ent, m);
    return;
  }
  if (m.t === 'rtc') { if (limited('rtc:' + u.id, 600, 10000)) return; } else if (limited('ws:' + u.id, 40, 10000)) return;
  switch (m.t) {
    case 'chat': {
      const text = String(m.text || '').trim().slice(0, 200);
      if (!text || limited('chat:' + u.id, 6, 8000)) return;
      const msg = { t: 'chat', ch: m.ch === 'party' ? 'party' : 'global', from: { pid: u.pid, name: u.name, gang: u.gang }, text, at: Date.now() };
      if (msg.ch === 'party') { const p = parties.get(partyOf.get(u.id)); if (p) for (const uid of p.members) sendTo(uid, msg); }
      else { chatLog.push(msg); if (chatLog.length > 60) chatLog.shift(); const s = JSON.stringify(msg); for (const set of conns.values()) for (const c of set) if (c.readyState === 1 && !c.room) c.send(s); }
      break;
    }
    case 'party:create': { const p = ensureParty(u.id); pushParty(p); notifyFriends(u); break; }
    case 'party:invite': {
      const o = userByPid(m.pid);
      if (!o || !u.friends.includes(o.id)) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: 'Du kannst nur Freunde einladen.' }));
      if (!isOnline(o.id)) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: `${o.name} ist gerade offline.` }));
      const p = ensureParty(u.id);
      if (p.members.length >= 5) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: 'Die Party ist voll.' }));
      if (!invites.has(o.id)) invites.set(o.id, new Map());
      p.kicked.delete(o.id);
      invites.get(o.id).set(p.id, u.id);
      pushParty(p);
      sendTo(o.id, { t: 'party:invite', party: p.id, from: pub(u) });
      ws.send(JSON.stringify({ t: 'toast', kind: 'ok', text: `Einladung an ${o.name} verschickt.` }));
      break;
    }
    case 'party:accept': {
      const id = String(m.party || '').toUpperCase(), p = parties.get(id);
      if (!p || !invites.get(u.id)?.has(id)) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: 'Diese Einladung gilt nicht mehr.' }));
      const err = joinParty(u.id, p);
      if (err) ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: err }));
      break;
    }
    case 'party:decline': invites.get(u.id)?.delete(String(m.party || '').toUpperCase()); break;
    case 'party:join': {
      const p = parties.get(String(m.code || '').trim().toUpperCase());
      if (!p) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: 'Zu diesem Code gibt es keine Party.' }));
      const err = joinParty(u.id, p);
      if (err) ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: err }));
      break;
    }
    case 'party:leave': leaveParty(u.id); break;
    case 'party:kick': {
      const p = parties.get(partyOf.get(u.id)), o = userByPid(m.pid);
      if (!p || p.leader !== u.id || !o || o.id === u.id || !p.members.includes(o.id)) return;
      p.kicked.add(o.id); invites.get(o.id)?.delete(p.id);
      leaveParty(o.id);
      sendTo(o.id, { t: 'toast', kind: 'error', text: 'Du wurdest aus der Party entfernt.' });
      break;
    }
    case 'party:ready': { const p = parties.get(partyOf.get(u.id)); if (!p) return; if (m.ready) p.ready.add(u.id); else p.ready.delete(u.id); pushParty(p); break; }
    case 'party:mode': { const p = parties.get(partyOf.get(u.id)); if (!p || p.leader !== u.id || typeof m.mode !== 'string' || !Object.hasOwn(MODES, m.mode)) return; p.mode = m.mode; pushParty(p); break; }
    case 'voice': { const p = parties.get(partyOf.get(u.id)); if (!p) return; if (m.on) p.voice.add(u.id); else { p.voice.delete(u.id); for (const x of p.members) if (x !== u.id) sendTo(x, { t: 'rtc:leave', pid: u.pid }); } pushParty(p); break; }
    case 'rtc': {
      // Signalisierung für den Sprachchat – nur innerhalb der eigenen Party
      const p = parties.get(partyOf.get(u.id)), o = userByPid(m.to);
      if (!p || !o || !p.members.includes(o.id) || !m.data || typeof m.data !== 'object') return;
      sendTo(o.id, { t: 'rtc', from: u.pid, data: m.data });
      break;
    }
    case 'play': { if (limited('room:' + u.id, 6, 60000)) return; const err = startMatch(u, m); if (err) ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: err })); break; }
    case 'joincode': {
      const room = rooms.get(String(m.code || '').trim().toUpperCase());
      if (!room || room.ended) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: 'Zu dieser Spiel-ID läuft kein Match.' }));
      if (room.freeSlots() <= 0) return ws.send(JSON.stringify({ t: 'toast', kind: 'error', text: 'Das Match ist voll.' }));
      if (limited('room:' + u.id, 6, 60000)) return;
      room.reserve([u.pid]);
      ws.send(JSON.stringify({ t: 'match', room: room.id, mode: room.mode.id }));
      break;
    }
  }
}
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 25000).unref();

server.listen(PORT, () => console.log(`REVIER läuft auf http://localhost:${PORT}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { try { flush(); } catch {} process.exit(0); });
