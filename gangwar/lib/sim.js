// Match-Simulation auf dem Server: Räume, Bots, Reviere, Schaden, Punkte.
import { WEAPONS, WEAPON_LIST, MODES, MAP, PLAYER, RESPAWN_TIME, CHARACTERS, GANGS, hasLineOfSight } from '../public/shared/data.js';

const TICK = 1 / 20;
const CELL = 1.5;
const N = Math.round((MAP.size * 2) / CELL);
const BOT_NAMES = ['Kalle', 'Zeki', 'Rico', 'Jule', 'Momo', 'Tariq', 'Lenny', 'Sina', 'Boris', 'Nuri', 'Pauli', 'Edda', 'Faruk', 'Greta', 'Hakan', 'Ivo', 'Jascha', 'Lale', 'Mirko', 'Oskar', 'Rana', 'Timo', 'Vito', 'Yara'];
const BOT_WEAPONS = ['falke', 'falke', 'wespe', 'wespe', 'wolf', 'baer'];

// ---------- Navigationsgitter ----------
const blocked = new Uint8Array(N * N);
for (let cz = 0; cz < N; cz++) {
  for (let cx = 0; cx < N; cx++) {
    const x = -MAP.size + (cx + 0.5) * CELL, z = -MAP.size + (cz + 0.5) * CELL;
    for (const b of MAP.boxes) {
      if (b.maxY < 0.5 || b.minY > 1.8) continue;
      if (x > b.minX - 0.75 && x < b.maxX + 0.75 && z > b.minZ - 0.75 && z < b.maxZ + 0.75) { blocked[cz * N + cx] = 1; break; }
    }
  }
}
const cellOf = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + MAP.size) / CELL)));
const cellCenter = (c) => -MAP.size + (c + 0.5) * CELL;
const walkable = (x, z) => Math.abs(x) < MAP.size - 0.5 && Math.abs(z) < MAP.size - 0.5 && !blocked[cellOf(z) * N + cellOf(x)];

function nearestFree(cx, cz) {
  if (!blocked[cz * N + cx]) return [cx, cz];
  for (let r = 1; r < 12; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= N || z >= N) continue;
      if (!blocked[z * N + x]) return [x, z];
    }
  }
  return [cx, cz];
}

const gScore = new Float32Array(N * N), came = new Int32Array(N * N), stamp = new Uint32Array(N * N), closed = new Uint32Array(N * N);
let stampId = 0;
function findPath(sx, sz, tx, tz) {
  let [scx, scz] = nearestFree(cellOf(sx), cellOf(sz));
  let [tcx, tcz] = nearestFree(cellOf(tx), cellOf(tz));
  const start = scz * N + scx, goal = tcz * N + tcx;
  stampId++;
  const heap = [];
  const push = (i, f) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let p = 0; for (;;) { let l = p * 2 + 1, r = l + 1, m = p; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === p) break; [heap[p], heap[m]] = [heap[m], heap[p]]; p = m; } }
    return top[1];
  };
  gScore[start] = 0; stamp[start] = stampId; came[start] = -1; push(start, 0);
  let found = false, guard = 0;
  while (heap.length && guard++ < 9000) {
    const cur = pop();
    if (cur === goal) { found = true; break; }
    if (closed[cur] === stampId) continue;
    closed[cur] = stampId;
    const cx = cur % N, cz = (cur / N) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const ni = nz * N + nx;
      if (blocked[ni]) continue;
      if (dx && dz && (blocked[cz * N + nx] || blocked[nz * N + cx])) continue;
      const g = gScore[cur] + (dx && dz ? 1.414 : 1);
      if (stamp[ni] === stampId && g >= gScore[ni]) continue;
      stamp[ni] = stampId; gScore[ni] = g; came[ni] = cur;
      push(ni, g + Math.hypot(tcx - nx, tcz - nz));
    }
  }
  if (!found) return [];
  const path = [];
  for (let c = goal; c !== -1; c = came[c]) path.push([cellCenter(c % N), cellCenter((c / N) | 0)]);
  path.reverse();
  return path;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const r2 = (v) => Math.round(v * 100) / 100;

export function damageFalloff(w, dist) {
  if (dist <= w.range * 0.5) return 1;
  if (dist <= w.range) return 1 - 0.45 * ((dist - w.range * 0.5) / (w.range * 0.5));
  return 0.3;
}

export class Room {
  constructor(id, modeId, opts, hooks) {
    this.id = id;
    this.mode = typeof modeId === 'string' && Object.hasOwn(MODES, modeId) ? MODES[modeId] : MODES.gangwar;
    this.priv = !!opts.priv;
    this.fill = opts.bots !== false;
    this.hooks = hooks;
    this.ents = [];
    this.nextN = 1;
    this.scores = [0, 0];
    this.zones = this.mode.id === 'gangwar' ? MAP.zones.map(() => ({ owner: -1, cap: -1, p: 0 })) : [];
    this.timeLeft = this.mode.time;
    this.now = 0;
    this.ended = false;
    this.emptyFor = 0;
    this.reserved = new Map(); // pid -> { team, until }
    this.snapAcc = 0; this.rosterAcc = 0; this.zoneAcc = 0;
    const g = [...GANGS].sort(() => Math.random() - 0.5);
    this.gangs = [g[0].id, g[1].id];
    if (this.fill) this.fillBots();
    this.interval = setInterval(() => this.tick(), TICK * 1000);
  }

  get humans() { return this.ents.filter((e) => !e.bot); }
  teamCount(t) { return this.ents.filter((e) => e.team === t).length + [...this.reserved.values()].filter((r) => r.team === t).length; }
  get capacity() { return this.mode.size; }
  freeSlots() { return this.capacity - this.humans.length - this.reserved.size; }

  fillBots() {
    while (this.ents.length + this.reserved.size < this.capacity) this.addBot();
  }
  addBot(team) {
    const used = new Set(this.ents.map((e) => e.name));
    const name = pick(BOT_NAMES.filter((n) => !used.has(n))) || 'Bot';
    const b = this.makeEnt({ name, bot: true, char: pick(CHARACTERS).id, team });
    b.weapon = pick(BOT_WEAPONS);
    b.loadout = { primary: b.weapon, secondary: 'kobra' };
    b.ammo = WEAPONS[b.weapon].mag;
    b.skill = rnd(0.8, 1.15);
    this.spawn(b);
    return b;
  }
  makeEnt({ name, bot, char, team, pid, uid }) {
    const ffa = this.mode.teams === 0;
    const n = this.nextN++;
    if (team === undefined || team === null) team = ffa ? n + 10 : (this.teamCount(0) <= this.teamCount(1) ? 0 : 1);
    const e = {
      n, pid: pid || null, uid: uid || null, name, bot: !!bot, char, team: ffa ? n + 10 : team,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: PLAYER.hp, armor: PLAYER.armor, alive: false, crouch: false, moving: false,
      weapon: 'falke', loadout: { primary: 'falke', secondary: 'kobra' },
      kills: 0, deaths: 0, hs: 0, caps: 0, respawnAt: 0, protUntil: 0, lastHurt: -99, lastShot: -99,
      ws: null, goneAt: 0,
      // Bot-Zustand
      path: [], pi: 0, goalAt: 0, target: null, nextScan: 0, reactAt: 0, nextShot: 0, reloadUntil: 0, ammo: 30, strafe: 1, strafeAt: 0, stuckAt: 0, sx: 0, sz: 0, skill: 1,
    };
    this.ents.push(e);
    return e;
  }

  teamHumans(t) { return this.humans.filter((e) => e.team === t).length + [...this.reserved.values()].filter((r) => r.team === t).length; }
  canSeat(n) { return this.freeSlots() >= n && (this.mode.teams === 0 || Math.min(this.teamHumans(0), this.teamHumans(1)) + n <= this.mode.size / 2); }
  reserve(pids, team) {
    const ffa = this.mode.teams === 0;
    if (!ffa && (team === undefined || team === null)) {
      team = this.teamHumans(0) <= this.teamHumans(1) ? 0 : 1;
    }
    for (const pid of pids) {
      if (this.reserved.has(pid) || this.ents.some((x) => x.pid === pid)) continue;
      this.reserved.set(pid, { team: ffa ? null : team, until: Date.now() + 30000 });
    }
    // Bots Platz machen lassen
    if (this.fill) this.trimBots();
  }
  trimBots() {
    while (this.ents.length + this.reserved.size > this.capacity) {
      const ffa = this.mode.teams === 0;
      const bots = this.ents.filter((e) => e.bot);
      if (!bots.length) break;
      let victim = bots[0];
      if (!ffa) {
        const need = [0, 1].map((t) => this.teamCount(t));
        const t = need[0] >= need[1] ? 0 : 1;
        victim = bots.find((b) => b.team === t) || bots[0];
      }
      this.removeEnt(victim);
    }
  }
  removeEnt(e) {
    const i = this.ents.indexOf(e);
    if (i >= 0) this.ents.splice(i, 1);
    for (const o of this.ents) if (o.target === e) o.target = null;
    this.broadcast({ t: 'g:left', n: e.n });
  }

  join(user, ws) {
    if (this.ended) return ws.send(JSON.stringify({ t: 'g:error', msg: 'Dieses Match ist bereits beendet.' }));
    let e = this.ents.find((x) => x.pid === user.pid);
    if (!e) {
      const res = this.reserved.get(user.pid);
      if (!res && this.freeSlots() <= 0) return ws.send(JSON.stringify({ t: 'g:error', msg: 'Das Match ist voll.' }));
      this.reserved.delete(user.pid);
      let team = res ? res.team : null;
      if (this.mode.teams && team === null) {
        const h0 = this.humans.filter((x) => x.team === 0).length, h1 = this.humans.filter((x) => x.team === 1).length;
        team = h0 <= h1 ? 0 : 1;
      }
      // Bot aus dem Zielteam entfernen, damit die Teams ausgeglichen bleiben
      if (this.fill && this.ents.length >= this.capacity) {
        const bot = this.ents.find((b) => b.bot && (this.mode.teams === 0 || b.team === team)) || this.ents.find((b) => b.bot);
        if (bot) this.removeEnt(bot);
      }
      e = this.makeEnt({ name: user.name, bot: false, char: user.char, team, pid: user.pid, uid: user.id });
      e.loadout = { ...user.loadout };
      e.weapon = e.loadout.primary;
      this.spawn(e);
    }
    e.ws = ws; e.goneAt = 0; e.name = user.name;
    ws.room = this; ws.ent = e;
    ws.send(JSON.stringify({
      t: 'g:init', you: e.n, room: this.id, mode: this.mode.id, gangs: this.gangs, priv: this.priv,
      roster: this.roster(), scores: this.scores, zones: this.zones.map((z) => [z.owner, z.cap, r2(z.p)]), timeLeft: Math.ceil(this.timeLeft),
      spawn: { x: e.x, z: e.z, yaw: e.yaw }, alive: e.alive, loadout: e.loadout,
    }));
    this.sendRoster();
  }
  leave(e, immediate) {
    if (!e || e.bot) return;
    if (e.ws) { e.ws.room = null; e.ws.ent = null; }
    e.ws = null;
    // Wer tot oder gerade getroffen ist, bleibt kurz im Match – sonst wäre Neuverbinden eine Gratis-Heilung
    const keep = !this.ended && (!e.alive || this.now - (e.lastHurt || -99) < 6);
    if (immediate && !keep) { this.dropHuman(e); } else e.goneAt = Date.now() + 8000;
  }
  dropHuman(e) {
    const team = e.team;
    this.removeEnt(e);
    if (this.fill && !this.ended) { if (this.mode.teams) this.addBot(team); else this.addBot(); }
    this.sendRoster();
  }

  roster() {
    return this.ents.map((e) => ({ n: e.n, pid: e.pid, name: e.name, team: e.team, char: e.char, bot: e.bot, k: e.kills, d: e.deaths, c: e.caps }));
  }
  sendRoster() { this.broadcast({ t: 'g:roster', roster: this.roster() }); }
  broadcast(msg, except) {
    const s = JSON.stringify(msg);
    for (const e of this.ents) if (e.ws && e !== except && e.ws.readyState === 1) e.ws.send(s);
  }
  send(e, msg) { if (e.ws && e.ws.readyState === 1) e.ws.send(JSON.stringify(msg)); }

  spawn(e) {
    let sp;
    if (this.mode.teams === 0) {
      let best = -1;
      for (const s of MAP.spawns.ffa) {
        let d = 1e9;
        for (const o of this.ents) if (o !== e && o.alive) d = Math.min(d, Math.hypot(o.x - s.x, o.z - s.z));
        d += Math.random() * 6;
        if (d > best) { best = d; sp = s; }
      }
    } else {
      const list = MAP.spawns[e.team];
      const free = list.filter((s) => !this.ents.some((o) => o !== e && o.alive && Math.hypot(o.x - s.x, o.z - s.z) < 1.2));
      sp = pick(free.length ? free : list);
    }
    e.x = sp.x; e.z = sp.z; e.y = 0; e.yaw = sp.yaw; e.pitch = 0;
    e.hp = PLAYER.hp; e.armor = PLAYER.armor; e.alive = true; e.crouch = false;
    e.protUntil = this.now + 2.5; e.lastHurt = -99;
    if (e.bot) { e.path = []; e.target = null; e.ammo = WEAPONS[e.weapon].mag; e.reloadUntil = 0; e.goalAt = 0; e.sx = e.x; e.sz = e.z; e.stuckAt = this.now + 3; }
    else { if (e.nextLoadout) { e.loadout = e.nextLoadout; e.nextLoadout = null; } e.weapon = e.loadout.primary; e.stAt = this.now; }
    this.broadcast({ t: 'g:spawn', n: e.n, x: e.x, z: e.z, yaw: r2(e.yaw), w: e.weapon });
  }

  enemies(a, b) { return a !== b && a.team !== b.team; }

  damage(victim, attacker, dmg, weaponId, zone) {
    if (!victim.alive || this.ended) return 0;
    if (this.now < victim.protUntil) return 0;
    dmg = Math.round(dmg);
    if (dmg <= 0) return 0;
    let left = dmg;
    if (victim.armor > 0) { const a = Math.min(victim.armor, Math.ceil(left * 0.7)); victim.armor -= a; left -= a; }
    victim.hp -= left;
    victim.lastHurt = this.now;
    const kill = victim.hp <= 0;
    this.send(victim, { t: 'g:dmg', from: attacker.n, dmg, hp: Math.max(0, Math.round(victim.hp)), armor: victim.armor, x: r2(attacker.x), z: r2(attacker.z) });
    this.send(attacker, { t: 'g:hit', n: victim.n, dmg, zone, kill });
    if (kill) {
      victim.hp = 0; victim.alive = false; victim.deaths++; victim.respawnAt = this.now + RESPAWN_TIME;
      attacker.kills++;
      const hs = zone === 'head';
      if (hs) attacker.hs++;
      if (this.mode.teams) this.scores[attacker.team]++;
      this.broadcast({ t: 'g:kill', k: attacker.n, v: victim.n, w: weaponId, hs });
      for (const o of this.ents) if (o.target === victim) o.target = null;
      this.sendRoster();
      this.checkEnd();
    }
    return dmg;
  }

  // ---------- Nachrichten von Spielern ----------
  handle(e, m) {
    if (!e || this.ended && m.t !== 'g:chat') return;
    switch (m.t) {
      case 'g:st': {
        const a = m.s;
        if (!Array.isArray(a) || a.length < 7 || !a.every(Number.isFinite)) return;
        if (!e.alive) return;
        const lim = MAP.size - 0.3;
        const nx = Math.max(-lim, Math.min(lim, a[0])), ny = Math.max(0, Math.min(30, a[1])), nz = Math.max(-lim, Math.min(lim, a[2]));
        // kein Teleportieren und kein Stehen in Wänden; die erlaubte Strecke wächst mit der Zeit seit der letzten gültigen Meldung
        const el = Math.max(0.05, this.now - (e.stAt ?? this.now));
        if (Math.hypot(nx - e.x, nz - e.z) > 12 * el + 2) return;
        if (MAP.boxes.some((b) => nx > b.minX + 0.15 && nx < b.maxX - 0.15 && nz > b.minZ + 0.15 && nz < b.maxZ - 0.15 && ny + 0.15 < b.maxY && ny + 1.2 > b.minY)) return;
        e.x = nx; e.y = ny; e.z = nz; e.stAt = this.now;
        e.yaw = a[3]; e.pitch = Math.max(-1.6, Math.min(1.6, a[4]));
        e.crouch = !!(a[5] & 1); e.moving = !!(a[5] & 2);
        const w = WEAPON_LIST[a[6] | 0];
        if (w === e.loadout.primary || w === e.loadout.secondary) e.weapon = w;
        break;
      }
      case 'g:shoot': {
        if (!e.alive) return;
        const w = typeof m.w === 'string' && Object.hasOwn(WEAPONS, m.w) ? WEAPONS[m.w] : null;
        if (!w || (m.w !== e.loadout.primary && m.w !== e.loadout.secondary)) return;
        // Feuerrate über echte Zeit mit kleinem Puffer, damit gebündelte Pakete nicht verloren gehen
        const iv = 60 / w.rpm, tw = performance.now() / 1000;
        e.shotTok = Math.min(3, (e.shotTok ?? 3) + (tw - (e.shotAt ?? tw)) / (iv * 0.9)); e.shotAt = tw;
        if (e.shotTok < 1) return;
        e.shotTok -= 1; e.lastShot = this.now;
        e.protUntil = 0;
        const o = m.o, end = m.e;
        if (Array.isArray(o) && Array.isArray(end) && o.length === 3 && end.length === 3 && [...o, ...end].every(Number.isFinite)) {
          this.broadcast({ t: 'g:shot', n: e.n, w: m.w, o: o.map(r2), e: end.map(r2) }, e);
        }
        if (!Array.isArray(m.h)) return;
        let pellets = w.pellets;
        for (const h of m.h.slice(0, 6)) {
          if (!Array.isArray(h)) continue;
          const v = this.ents.find((x) => x.n === h[0]);
          if (!v || !v.alive || !this.enemies(e, v)) continue;
          const cnt = Math.max(1, Math.min(pellets, h[2] | 0 || 1));
          pellets -= cnt;
          const dist = Math.hypot(v.x - e.x, v.y - e.y, v.z - e.z);
          if (dist > w.range * 1.3 + 4) continue;
          const zone = h[1] === 'head' ? 'head' : h[1] === 'legs' ? 'legs' : 'body';
          const mult = zone === 'head' ? w.head : zone === 'legs' ? 0.8 : 1;
          this.damage(v, e, w.dmg * mult * damageFalloff(w, dist) * cnt, m.w, zone);
          if (pellets <= 0) break;
        }
        break;
      }
      case 'g:loadout': {
        const user = this.hooks.user(e.uid);
        if (!user) return;
        const own = (k) => (typeof k === 'string' && Object.hasOwn(WEAPONS, k) ? WEAPONS[k] : null);
        const p = own(m.primary), s = own(m.secondary);
        // gilt erst ab dem nächsten Einstieg, damit Client und Server dieselbe Waffe kennen
        const nl = e.nextLoadout || (e.nextLoadout = { ...e.loadout });
        if (p && p.slot === 'primary' && user.owned.weapons.includes(p.id)) nl.primary = p.id;
        if (s && s.slot === 'secondary' && user.owned.weapons.includes(s.id)) nl.secondary = s.id;
        this.send(e, { t: 'g:loadout', loadout: nl });
        break;
      }
      case 'g:chat': {
        const text = String(m.text || '').trim().slice(0, 140);
        if (!text || Date.now() - (e.lastChat || 0) < 700) return;
        e.lastChat = Date.now();
        this.broadcast({ t: 'g:chat', n: e.n, name: e.name, team: e.team, text });
        break;
      }
    }
  }

  // ---------- Bots ----------
  findTarget(b) {
    let best = null, bd = 80;
    const eyeY = b.y + PLAYER.eye;
    for (const o of this.ents) {
      if (!o.alive || !this.enemies(b, o)) continue;
      const d = Math.hypot(o.x - b.x, o.z - b.z);
      if (d >= bd) continue;
      const ty = o.y + (o.crouch ? 0.8 : 1.2);
      if (hasLineOfSight(b.x, eyeY, b.z, o.x, ty, o.z) || hasLineOfSight(b.x, eyeY, b.z, o.x, o.y + (o.crouch ? 1.05 : 1.6), o.z)) { best = o; bd = d; }
    }
    return best;
  }
  chooseGoal(b) {
    if (this.mode.id === 'gangwar') {
      const opts = MAP.zones.map((z, i) => ({ z, s: this.zones[i] }));
      const want = opts.filter((o) => o.s.owner !== b.team || o.s.cap !== -1 && o.s.cap !== b.team);
      const list = want.length ? want : opts;
      list.sort((p, q) => Math.hypot(p.z.x - b.x, p.z.z - b.z) - Math.hypot(q.z.x - b.x, q.z.z - b.z));
      const z = (Math.random() < 0.65 ? list[0] : pick(list)).z;
      const a = Math.random() * Math.PI * 2, r = Math.random() * (z.r - 1.5);
      return [z.x + Math.cos(a) * r, z.z + Math.sin(a) * r];
    }
    const foes = this.ents.filter((o) => o.alive && this.enemies(b, o));
    if (foes.length && Math.random() < 0.75) {
      foes.sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
      const f = foes[Math.min(foes.length - 1, (Math.random() * 2) | 0)];
      return [f.x + rnd(-4, 4), f.z + rnd(-4, 4)];
    }
    return [rnd(-45, 45), rnd(-45, 45)];
  }
  botFire(b, t, dist) {
    const w = WEAPONS[b.weapon];
    b.nextShot = this.now + (60 / w.rpm) * (w.auto ? 1.25 : 1.6) + (w.auto && Math.random() < 0.12 ? rnd(0.25, 0.6) : 0);
    b.ammo--;
    if (b.ammo <= 0) { b.reloadUntil = this.now + w.reload; b.ammo = w.mag; }
    b.protUntil = 0;
    let chance = Math.max(0.05, 0.5 - dist * 0.0075) * b.skill;
    if (dist > w.range) chance *= 0.25;
    if (t.moving) chance *= 0.8;
    if (t.crouch) chance *= 0.85;
    if (!t.bot) chance *= 0.55; else chance *= 1.15;
    let hits = 0, head = false;
    for (let i = 0; i < w.pellets; i++) if (Math.random() < (w.pellets > 1 ? chance * 1.3 : chance)) hits++;
    if (hits && Math.random() < 0.07) head = true;
    const ty = t.y + (head ? 1.6 : 1.15) - (t.crouch ? 0.4 : 0);
    const miss = hits ? 0.15 : 0.9;
    this.broadcast({ t: 'g:shot', n: b.n, w: b.weapon, o: [r2(b.x), r2(b.y + 1.45), r2(b.z)], e: [r2(t.x + rnd(-miss, miss)), r2(ty + rnd(-miss, miss)), r2(t.z + rnd(-miss, miss))] });
    if (hits) this.damage(t, b, w.dmg * (head ? w.head : 1) * damageFalloff(w, dist) * hits, b.weapon, head ? 'head' : 'body');
  }
  botTick(b, dt) {
    const now = this.now;
    b.moving = false;
    if (now >= b.nextScan) {
      b.nextScan = now + 0.2 + Math.random() * 0.1;
      const t = this.findTarget(b);
      if (t !== b.target) { b.target = t; if (t) b.reactAt = now + rnd(0.3, 0.65) / b.skill; }
    }
    const t = b.target && b.target.alive ? b.target : null;
    let speed = 5.4, fighting = false;
    if (t) {
      const dx = t.x - b.x, dz = t.z - b.z, dist = Math.hypot(dx, dz);
      const want = Math.atan2(-dx, -dz);
      let diff = want - b.yaw; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      b.yaw += diff * Math.min(1, dt * 10);
      b.pitch = Math.atan2((t.y + 1.1) - (b.y + PLAYER.eye), dist);
      if (now >= b.reactAt && now >= b.nextShot && now >= b.reloadUntil && Math.abs(diff) < 0.35) this.botFire(b, t, dist);
      const w = WEAPONS[b.weapon];
      if (dist < Math.min(28, w.range * 0.7)) {
        fighting = true;
        if (now >= b.strafeAt) { b.strafeAt = now + rnd(0.6, 1.4); b.strafe = Math.random() < 0.5 ? -1 : 1; }
        const fwd = dist > (w.pellets > 1 ? 6 : 12) ? 0.5 : dist < 5 ? -0.5 : 0;
        const nx = -dz / (dist || 1), nz = dx / (dist || 1);
        const mx = (nx * b.strafe + (dx / (dist || 1)) * fwd) * 3.4 * dt, mz = (nz * b.strafe + (dz / (dist || 1)) * fwd) * 3.4 * dt;
        if (walkable(b.x + mx, b.z + mz)) { b.x += mx; b.z += mz; } else b.strafe *= -1;
        b.moving = true;
      } else speed = 4.2;
    } else b.pitch *= 0.9;
    if (!fighting) {
      if (b.pi >= b.path.length || now >= b.goalAt) {
        const [gx, gz] = this.chooseGoal(b);
        b.path = findPath(b.x, b.z, gx, gz); b.pi = 1; b.goalAt = now + rnd(7, 12);
        if (b.path.length < 2) { b.goalAt = now + 1; b.moving = false; return; }
      }
      const wp = b.path[b.pi];
      if (wp) {
        const dx = wp[0] - b.x, dz = wp[1] - b.z, d = Math.hypot(dx, dz);
        if (d < 0.35) b.pi++;
        else {
          const step = Math.min(d, speed * dt);
          b.x += (dx / d) * step; b.z += (dz / d) * step; b.moving = true;
          if (!t) {
            const want = Math.atan2(-dx, -dz);
            let diff = want - b.yaw; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
            b.yaw += diff * Math.min(1, dt * 7);
          }
        }
      } else b.moving = false;
      // In der Zielzone angekommen: stehen bleiben und sichern
      if (b.pi >= b.path.length && this.mode.id === 'gangwar') { b.moving = false; if (!t) b.yaw += dt * 0.6; }
    }
    if (now >= b.stuckAt) {
      if (Math.hypot(b.x - b.sx, b.z - b.sz) < 0.4 && b.pi < b.path.length) b.goalAt = 0;
      b.sx = b.x; b.sz = b.z; b.stuckAt = now + 2.5;
    }
  }

  // ---------- Reviere ----------
  zoneTick(dt) {
    for (let i = 0; i < this.zones.length; i++) {
      const z = MAP.zones[i], s = this.zones[i];
      const inZone = [[], []];
      for (const e of this.ents) if (e.alive && e.y < 3 && Math.hypot(e.x - z.x, e.z - z.z) < z.r) inZone[e.team].push(e);
      const c0 = inZone[0].length, c1 = inZone[1].length;
      if (c0 && c1) continue;
      const t = c0 ? 0 : c1 ? 1 : -1;
      const rate = dt / 7;
      if (t === -1 || t === s.owner) { if (s.p > 0) { s.p = Math.max(0, s.p - rate * 0.8); if (s.p === 0) s.cap = -1; } continue; }
      const cnt = Math.min(3, inZone[t].length);
      if (s.cap !== t && s.p > 0) { s.p = Math.max(0, s.p - rate * 2); if (s.p === 0) s.cap = t; continue; }
      s.cap = t;
      s.p += rate * (0.7 + 0.3 * cnt);
      if (s.p >= 1) {
        s.owner = t; s.p = 0; s.cap = -1;
        for (const e of inZone[t]) e.caps++;
        this.scores[t] += 3;
        this.broadcast({ t: 'g:zone', i, owner: t });
        this.sendRoster();
        this.checkEnd();
      }
    }
  }

  checkEnd() {
    if (this.ended) return;
    const m = this.mode;
    let over = this.timeLeft <= 0;
    if (m.teams) { if (this.scores[0] >= m.target || this.scores[1] >= m.target) over = true; }
    else if (this.ents.some((e) => e.kills >= m.target)) over = true;
    if (over) this.end();
  }
  end() {
    this.ended = true;
    const m = this.mode;
    let winner = -1, winnerN = 0;
    if (m.teams) winner = this.scores[0] === this.scores[1] ? -1 : this.scores[0] > this.scores[1] ? 0 : 1;
    else { const top = [...this.ents].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0]; if (top) { winner = top.team; winnerN = top.n; } }
    const duration = Math.round(m.time - this.timeLeft);
    for (const e of this.humans) {
      if (!e.ws) continue; // wer nicht mehr verbunden ist, bekommt keine Belohnung
      const win = e.team === winner;
      const xp = e.kills * 100 + e.hs * 25 + e.caps * 150 + (win ? 500 : 150) + Math.min(300, Math.round(duration / 2));
      const cash = Math.round(xp * 0.6);
      const res = { xp, cash, win, kills: e.kills, deaths: e.deaths, hs: e.hs, caps: e.caps, duration };
      const after = this.hooks.reward(e.uid, res);
      this.send(e, { t: 'g:end', winner, winnerN, scores: this.scores, roster: this.roster(), reward: res, after });
    }
    setTimeout(() => this.destroy(), 30000);
  }
  destroy() {
    clearInterval(this.interval);
    for (const e of this.ents) if (e.ws) { e.ws.room = null; e.ws.ent = null; }
    this.hooks.closed(this);
  }

  tick() {
    const dt = TICK;
    this.now += dt;
    const wall = Date.now();
    for (const [pid, r] of this.reserved) if (r.until < wall) { this.reserved.delete(pid); if (this.fill && !this.ended) this.fillBots(); }
    for (const e of [...this.ents]) if (!e.bot && !e.ws && e.goneAt && e.goneAt < wall) this.dropHuman(e);
    if (!this.humans.length && !this.reserved.size) { this.emptyFor += dt; if (this.emptyFor > 12) return this.destroy(); } else this.emptyFor = 0;
    if (this.ended) return;

    this.timeLeft -= dt;
    for (const e of this.ents) {
      if (!e.alive) { if (this.now >= e.respawnAt) this.spawn(e); continue; }
      if (e.hp < PLAYER.hp && this.now - e.lastHurt > 6) e.hp = Math.min(PLAYER.hp, e.hp + 14 * dt);
      if (e.bot) this.botTick(e, dt);
    }
    if (this.zones.length) {
      this.zoneTick(dt);
      this.zoneAcc += dt;
      if (this.zoneAcc >= 5) { this.zoneAcc = 0; for (const s of this.zones) if (s.owner >= 0) this.scores[s.owner]++; }
    }
    this.checkEnd();
    if (this.ended) return;

    this.snapAcc += dt;
    if (this.snapAcc >= 1 / 15) {
      this.snapAcc = 0;
      const e = this.ents.map((x) => [x.n, r2(x.x), r2(x.y), r2(x.z), r2(x.yaw), r2(x.pitch), Math.ceil(x.hp), x.armor,
        (x.alive ? 1 : 0) | (x.crouch ? 2 : 0) | (this.now < x.protUntil ? 4 : 0) | (x.moving ? 8 : 0), WEAPON_LIST.indexOf(x.weapon)]);
      this.broadcast({ t: 'g:snap', e, z: this.zones.map((z) => [z.owner, z.cap, r2(z.p)]), s: this.scores, tl: Math.ceil(this.timeLeft) });
    }
  }
}
