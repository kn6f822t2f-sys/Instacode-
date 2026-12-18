// REVIER – der Shooter: Bewegung, Waffen, Netzcode, HUD.
import * as THREE from '/vendor/three/three.module.js';
import { boot, state, send, on, h, $, api, avatar, icon, fmt } from '/js/common.js';
import { WEAPONS, WEAPON_LIST, MODES, MAP, PLAYER, RESPAWN_TIME, GANGS, rayBoxes, charById } from '/shared/data.js';
import { buildCharacter, animateCharacter, setCharacterWeapon, buildWeapon, makeEnvironment, mat } from '/js/models.js';
import { buildWorld } from '/js/game/world.js';
import { Sfx } from '/js/game/audio.js';
import { voice, resumeVoice, startVoice, stopVoice, toggleMute } from '/js/voice.js';

const qs = new URLSearchParams(location.search);
const ROOM = (qs.get('room') || '').toUpperCase();
const DEBUG = qs.has('debug');
const fatal = (msg) => { $('#loading').classList.add('hidden'); $('#fatal-text').textContent = msg; $('#fatal').classList.remove('hidden'); document.exitPointerLock?.(); };

const me = await boot({ auth: true });
if (!ROOM) fatal('Es fehlt die Spiel-ID. Starte ein Match aus der Lobby.');
const settings = { ...me.settings };
const sfx = new Sfx(); sfx.volume = settings.volume;
const hiQ = settings.quality !== 'low';

// ---------- Renderer ----------
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, hiQ ? 2 : 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = hiQ; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.08, 900);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(52, 1, 0.01, 10);
const env = makeEnvironment(renderer, '#6a78b0', '#c98a6a', '#2a2422', '#ffc890');
scene.environment = env; scene.environmentIntensity = 0.55;
vmScene.environment = env; vmScene.environmentIntensity = 1.3;
vmScene.add(new THREE.HemisphereLight('#aab4e0', '#4a3a30', 1.4));
const vmSun = new THREE.DirectionalLight('#ffd0a0', 2.4); vmSun.position.set(-1.5, 2, 1.5); vmScene.add(vmSun);
const flashLight = new THREE.PointLight('#ffb060', 0, 14, 2); scene.add(flashLight);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = vmCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- Zustand ----------
const G = { you: 0, mode: MODES.gangwar, gangs: [], roster: new Map(), ents: new Map(), scores: [0, 0], zones: [], timeLeft: 0, ended: false, ready: false, loadout: { primary: 'falke', secondary: 'kobra' }, myTeam: 0, world: null };
const P = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: true, crouch: false, sliding: 0, eye: PLAYER.eye,
  hp: 100, armor: 50, alive: false, prot: false,
  weapons: [], cur: 0, nextShot: 0, reloadEnd: 0, reloadStart: 0, switchT: 0, ads: 0, bloom: 0, punchP: 0, punchY: 0, kick: 0, bob: 0, stepAcc: 0, triggerUsed: false, lastKill: 0, streak: 0, deadAt: 0, fall: 0,
};
const keys = new Set(); const mouse = { l: false, r: false };
let chatOpen = false, paused = false, started = false, now = 0;
const isLocked = () => DEBUG || document.pointerLockElement === canvas;
const teamColor = (team) => (G.mode.teams ? (GANGS.find((g) => g.id === G.gangs[team]) || GANGS[0]).color : team === G.myTeam ? '#d7ff3e' : '#ff4d5a');
const isEnemy = (team) => team !== G.myTeam;
const curW = () => P.weapons[P.cur];
const wdef = () => WEAPONS[curW().id];

// ---------- Ich-Ansicht ----------
const vm = new THREE.Group(); vmScene.add(vm);
const vmCache = new Map();
let vmGun = null;
const flash = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ffd28a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
function viewModel(id) {
  if (vmCache.has(id)) return vmCache.get(id);
  const g = new THREE.Group(), gun = buildWeapon(id); g.add(gun);
  gun.traverse((o) => { o.castShadow = false; });
  const c = charById(me.char), sleeve = mat(c.top, 0.85), glove = mat('#16181c', 0.7);
  const arm = (hx, hy, hz, dx, dy, dz, len) => {
    const a = new THREE.Group(); a.position.set(hx, hy, hz);
    a.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, len, 4, 10), sleeve); fore.position.y = -len / 2 - 0.07; a.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), glove); hand.scale.set(1, 1.25, 1.1); hand.position.y = -0.015; a.add(hand);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.039, 0.026, 10), mat(c.accent, 0.7)); cuff.position.y = -0.065; a.add(cuff);
    g.add(a); return a;
  };
  const hold = gun.userData.hold;
  g.userData = { gun, right: arm(0.004, -0.065, 0.04, 0.32, -0.72, 0.6, 0.36), left: arm(hold[0] - 0.012, hold[1] - 0.035, hold[2], -0.6, -0.7, 0.38, 0.42) };
  vmCache.set(id, g); return g;
}
function equip(id) {
  if (vmGun) vm.remove(vmGun);
  vmGun = viewModel(id); vm.add(vmGun);
  vmGun.add(flash); flash.position.copy(vmGun.userData.gun.userData.muzzle); flash.position.z -= 0.06;
}

// ---------- Effekte ----------
const tracers = [], particles = [], decals = [];
const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5, 1, true); tracerGeo.rotateX(Math.PI / 2);
const UP = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function tracer(from, to, color = '#ffe2a8') {
  const len = from.distanceTo(to); if (len < 1) return;
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.position.copy(from).lerp(to, 0.5); m.scale.set(1, 1, len); m.lookAt(to); scene.add(m);
  tracers.push({ m, life: 0.07 });
}
let glowTex = null;
function puff(pos, color, n, speed, life, size, grav = 9) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: color === '#7a0d12' ? THREE.NormalBlending : THREE.AdditiveBlending }));
    s.position.copy(pos); s.scale.setScalar(size * (0.6 + Math.random() * 0.8)); scene.add(s);
    particles.push({ s, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed), life: life * (0.6 + Math.random() * 0.6), max: life, grav });
  }
}
const decalGeo = new THREE.CircleGeometry(0.06, 8), decalMat = new THREE.MeshBasicMaterial({ color: '#0a0a0a', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
function impact(point, box) {
  puff(point, '#ffcf8a', 4, 4, 0.22, 0.12);
  puff(point, '#9a9a9a', 2, 1.2, 0.5, 0.35, 1);
  const d = new THREE.Mesh(decalGeo, decalMat); d.position.copy(point);
  if (!box) { d.rotation.x = -Math.PI / 2; d.position.y = 0.02; } else {
    const e = [[Math.abs(point.x - box.minX), -1, 0, 0], [Math.abs(point.x - box.maxX), 1, 0, 0], [Math.abs(point.y - box.maxY), 0, 1, 0], [Math.abs(point.z - box.minZ), 0, 0, -1], [Math.abs(point.z - box.maxZ), 0, 0, 1]].sort((a, b) => a[0] - b[0])[0];
    d.position.x += e[1] * 0.01; d.position.y += e[2] * 0.01; d.position.z += e[3] * 0.01;
    d.lookAt(d.position.x + e[1], d.position.y + e[2], d.position.z + e[3]);
  }
  scene.add(d); decals.push(d); if (decals.length > 60) scene.remove(decals.shift());
}
function panTo(x, z) { const dx = x - P.pos.x, dz = z - P.pos.z; const a = Math.atan2(dx, -dz) + P.yaw; return Math.sin(a); }

// ---------- HUD ----------
const hud = {
  feed: $('#feed'), cross: $('#cross'), hit: $('#hitmark'), ann: $('#announce'), xp: $('#xp'), mag: $('#mag'), reserve: $('#reserve'), wname: $('#wname'), other: $('#otherw'),
  hp: $('#hpbar'), hpn: $('#hpnum'), armor: $('#armorbar'), vig: $('#vignette'), score: $('#scorebar'), zones: $('#zones'), cap: $('#capture'), scope: $('#scope'), reload: $('#reloadbar'), chat: $('#chatlog'), chatIn: $('#chatin'),
};
const nameOf = (n) => G.roster.get(n)?.name || '???';
function announce(big, small, color) { hud.ann.replaceChildren(h('div', { style: { color: color || '#fff' } }, big, small ? h('small', {}, small) : null)); }
function xpPop(text) { const d = h('div', {}, text); hud.xp.append(d); setTimeout(() => d.remove(), 1600); }
function feed(k, v, w, hs) {
  const a = G.roster.get(k), b = G.roster.get(v); if (!a || !b) return;
  const d = h('div', { class: k === G.you || v === G.you ? 'mine' : '' }, h('span', { style: { color: teamColor(a.team) } }, a.name), h('em', { class: hs ? 'hs' : '' }, WEAPONS[w]?.name || '', hs ? ' · Kopf' : ''), h('span', { style: { color: teamColor(b.team) } }, b.name));
  hud.feed.append(d); while (hud.feed.children.length > 5) hud.feed.firstChild.remove();
  setTimeout(() => d.remove(), 6000);
}
function hitmark(kill) { hud.hit.className = 'hitmark'; void hud.hit.offsetWidth; hud.hit.className = 'hitmark show' + (kill ? ' kill' : ''); }
function chatLine(name, color, text) { hud.chat.append(h('div', {}, h('b', { style: { color } }, name), text)); while (hud.chat.children.length > 7) hud.chat.firstChild.remove(); }
const fmtTime = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
let lastScoreKey = '';
function renderScore() {
  const m = G.mode;
  let key, nodes;
  if (m.teams) {
    const a = G.myTeam, b = 1 - a, ga = GANGS.find((g) => g.id === G.gangs[a]), gb = GANGS.find((g) => g.id === G.gangs[b]);
    key = `${G.scores[a]}|${G.scores[b]}|${G.timeLeft}`;
    if (key === lastScoreKey) return;
    nodes = [
      h('div', { class: 'team', vars: { '--c': ga.color, '--p': Math.min(100, (G.scores[a] / m.target) * 100) + '%' } }, h('b', {}, G.scores[a]), h('span', {}, ga.name, h('small', {}, 'Dein Team'))),
      h('div', { class: 'time ' + (G.timeLeft <= 30 ? 'low' : '') }, fmtTime(G.timeLeft)),
      h('div', { class: 'team r', vars: { '--c': gb.color, '--p': Math.min(100, (G.scores[b] / m.target) * 100) + '%' } }, h('b', {}, G.scores[b]), h('span', {}, gb.name, h('small', {}, 'Gegner'))),
    ];
  } else {
    const list = [...G.roster.values()].sort((x, y) => y.k - x.k), mine = G.roster.get(G.you), lead = list[0];
    key = `${mine?.k}|${lead?.k}|${lead?.n}|${G.timeLeft}`;
    if (key === lastScoreKey) return;
    nodes = [
      h('div', { class: 'team', vars: { '--c': '#d7ff3e', '--p': Math.min(100, ((mine?.k || 0) / m.target) * 100) + '%' } }, h('b', {}, mine?.k || 0), h('span', {}, 'Du', h('small', {}, `Platz ${list.indexOf(mine) + 1} von ${list.length}`))),
      h('div', { class: 'time ' + (G.timeLeft <= 30 ? 'low' : '') }, fmtTime(G.timeLeft)),
      h('div', { class: 'team r', vars: { '--c': '#ff4d5a', '--p': Math.min(100, ((lead?.k || 0) / m.target) * 100) + '%' } }, h('b', {}, lead?.k || 0), h('span', {}, lead?.n === G.you ? 'Du führst' : lead?.name || '', h('small', {}, 'Spitze'))),
    ];
  }
  lastScoreKey = key; hud.score.replaceChildren(...nodes);
}
function renderZones() {
  if (!G.zones.length) { hud.zones.replaceChildren(); hud.cap.classList.add('hidden'); return; }
  if (!hud.zones.children.length) hud.zones.append(...MAP.zones.map((z) => h('div', { class: 'zone' }, h('u'), h('span', {}, z.id))));
  let inZone = -1;
  G.zones.forEach(([owner, cap, p], i) => {
    const el = hud.zones.children[i], col = owner >= 0 ? teamColor(owner) : '';
    el.style.setProperty('--c', col || 'rgba(255,255,255,.3)');
    el.style.setProperty('--p', Math.round(p * 100) + '%'); el.style.setProperty('--pc', cap >= 0 ? teamColor(cap) : 'transparent');
    G.world?.zones[i].set(cap >= 0 && p > 0 && Math.sin(now * 8) > 0 ? teamColor(cap) : col || '#e8eaee');
    const z = MAP.zones[i];
    if (P.alive && Math.hypot(P.pos.x - z.x, P.pos.z - z.z) < z.r) inZone = i;
  });
  if (inZone >= 0) {
    const [owner, cap, p] = G.zones[inZone], z = MAP.zones[inZone];
    hud.cap.classList.remove('hidden');
    const txt = owner === G.myTeam && (cap < 0 || p === 0) ? `Revier ${z.id} · gehört euch` : cap === G.myTeam ? `Revier ${z.id} wird erobert` : cap >= 0 && p > 0 ? `Revier ${z.id} · Gegner erobern!` : `Revier ${z.id} · ${z.name}`;
    hud.cap.firstChild.textContent = txt;
    hud.cap.style.setProperty('--p', (owner === G.myTeam && p === 0 ? 100 : Math.round(p * 100)) + '%'); hud.cap.style.setProperty('--c', teamColor(cap >= 0 ? cap : owner >= 0 ? owner : G.myTeam));
  } else hud.cap.classList.add('hidden');
}
function renderAmmo() {
  const c = curW(); if (!c) return;
  const w = WEAPONS[c.id], o = P.weapons[1 - P.cur];
  hud.mag.textContent = c.mag; hud.mag.classList.toggle('low', c.mag <= Math.ceil(w.mag * 0.25));
  hud.reserve.textContent = '/ ' + c.reserve; hud.wname.textContent = w.name;
  hud.other.textContent = o ? `[${2 - P.cur}] ${WEAPONS[o.id].name}` : '';
}
function renderVitals() {
  hud.hp.style.width = Math.max(0, P.hp) + '%'; hud.hp.classList.toggle('low', P.hp <= 35); hud.hpn.textContent = Math.max(0, Math.ceil(P.hp));
  hud.armor.style.width = (P.armor / PLAYER.armor) * 100 + '%';
  hud.vig.style.setProperty('--v', P.alive ? Math.max(0, (50 - P.hp) / 50) * 0.55 : 0);
}
function scoreTable() {
  const rows = [...G.roster.values()];
  const row = (r) => h('tr', { class: r.n === G.you ? 'me' : '' }, h('td', {}, r.name, r.bot ? h('span', { class: 'bot' }, 'BOT') : null), h('td', { class: 'r' }, r.k), h('td', { class: 'r' }, r.d), G.mode.id === 'gangwar' ? h('td', { class: 'r' }, r.c) : null);
  const head = h('tr', {}, h('th', {}, 'Spieler'), h('th', { class: 'r' }, 'Kills'), h('th', { class: 'r' }, 'Tode'), G.mode.id === 'gangwar' ? h('th', { class: 'r' }, 'Reviere') : null);
  const body = [];
  if (G.mode.teams) for (const t of [G.myTeam, 1 - G.myTeam]) {
    const g = GANGS.find((x) => x.id === G.gangs[t]);
    body.push(h('tr', { class: 'head', vars: { '--c': g.color } }, h('td', { colspan: 4 }, `${g.name} · ${G.scores[t]}`)));
    body.push(...rows.filter((r) => r.team === t).sort((a, b) => b.k - a.k).map(row));
  } else body.push(...rows.sort((a, b) => b.k - a.k || a.d - b.d).map(row));
  return h('table', { class: 'sb' }, h('thead', {}, head), h('tbody', {}, body));
}
function showBoard(on) {
  $('#board').classList.toggle('hidden', !on);
  if (on) $('#board-box').replaceChildren(h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' } }, h('h2', { style: { fontSize: '34px' } }, G.mode.name), h('span', { class: 'muted' }, `Hafenviertel · Spiel-ID ${ROOM}`)), scoreTable());
}

// Minikarte
const mini = $('#minimap'), mctx = mini.getContext('2d'), MS = 184, mscale = MS / (MAP.size * 2 + 4);
const mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = MS;
{ const g = mapBg.getContext('2d'); g.fillStyle = 'rgba(40,44,54,.9)'; g.fillRect(0, 0, MS, MS);
  for (const b of MAP.boxes) { if (b.k === 'wall' || b.y > 0) continue; g.fillStyle = b.k === 'building' ? '#7d8494' : b.k === 'container' ? '#5d6675' : '#4a5160'; g.fillRect((b.minX + MAP.size + 2) * mscale, (b.minZ + MAP.size + 2) * mscale, b.w * mscale, b.d * mscale); } }
const mp = (v) => (v + MAP.size + 2) * mscale;
function renderMini() {
  mctx.clearRect(0, 0, MS, MS); mctx.drawImage(mapBg, 0, 0);
  G.zones.forEach(([owner], i) => { const z = MAP.zones[i]; mctx.beginPath(); mctx.arc(mp(z.x), mp(z.z), z.r * mscale, 0, 7); mctx.fillStyle = owner >= 0 ? teamColor(owner) + '55' : 'rgba(255,255,255,.14)'; mctx.fill(); mctx.strokeStyle = owner >= 0 ? teamColor(owner) : 'rgba(255,255,255,.6)'; mctx.lineWidth = 1.5; mctx.stroke(); mctx.fillStyle = '#fff'; mctx.font = '700 11px sans-serif'; mctx.textAlign = 'center'; mctx.fillText(z.id, mp(z.x), mp(z.z) + 4); });
  for (const e of G.ents.values()) {
    if (!e.alive) continue;
    const foe = isEnemy(e.info.team);
    if (foe && now - e.lastShot > 2.2) continue;
    mctx.fillStyle = foe ? '#ff4d5a' : teamColor(e.info.team); mctx.beginPath(); mctx.arc(mp(e.g.position.x), mp(e.g.position.z), 3, 0, 7); mctx.fill();
  }
  mctx.save(); mctx.translate(mp(P.pos.x), mp(P.pos.z)); mctx.rotate(-P.yaw); mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4.5, 5); mctx.lineTo(0, 2.5); mctx.lineTo(-4.5, 5); mctx.closePath(); mctx.fill(); mctx.restore();
}

// ---------- Mitspieler ----------
function nameSprite(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
  g.font = '700 30px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color; g.beginPath(); g.moveTo(128, 60); g.lineTo(118, 46); g.lineTo(138, 46); g.fill();
  g.shadowColor = '#000'; g.shadowBlur = 6; g.fillStyle = '#fff'; g.fillText(text.toUpperCase(), 128, 24);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(1.9, 0.48, 1); s.renderOrder = 9; return s;
}
let hitMeshes = [];
function syncRoster(list) {
  const seen = new Set();
  for (const r of list) {
    seen.add(r.n); G.roster.set(r.n, r);
    if (r.n === G.you) { G.myTeam = r.team; continue; }
    if (!G.ents.has(r.n)) {
      const g = buildCharacter(r.char, { teamColor: teamColor(r.team), weapon: 'falke' });
      g.visible = false; scene.add(g);
      const e = { n: r.n, info: r, g, tx: 0, ty: 0, tz: 0, tyaw: 0, tpitch: 0, alive: false, crouch: false, moving: false, speed: 0, lastShot: -9, deadT: 0, first: true, tag: null };
      if (!isEnemy(r.team)) { e.tag = nameSprite(r.name, teamColor(r.team)); e.tag.position.y = 2.2; g.add(e.tag); }
      for (const m of g.userData.hits) m.userData.n = r.n;
      G.ents.set(r.n, e);
    } else G.ents.get(r.n).info = r;
  }
  for (const [n, e] of G.ents) if (!seen.has(n)) { scene.remove(e.g); G.ents.delete(n); G.roster.delete(n); }
  for (const n of [...G.roster.keys()]) if (!seen.has(n)) G.roster.delete(n);
  hitMeshes = [...G.ents.values()].filter((e) => isEnemy(e.info.team)).flatMap((e) => e.g.userData.hits);
  if (!$('#board').classList.contains('hidden')) showBoard(true);
}

// ---------- Kollision ----------
function moveAndCollide(dt) {
  const r = PLAYER.radius, height = P.crouch ? PLAYER.crouchHeight : PLAYER.height, pos = P.pos, vel = P.vel;
  const lim = MAP.size - r;
  pos.x += vel.x * dt; pos.z += vel.z * dt;
  pos.x = Math.max(-lim, Math.min(lim, pos.x)); pos.z = Math.max(-lim, Math.min(lim, pos.z));
  for (const b of MAP.boxes) {
    if (pos.y + 0.02 >= b.maxY || pos.y + height <= b.minY) continue;
    const cx = Math.max(b.minX, Math.min(b.maxX, pos.x)), cz = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
    let dx = pos.x - cx, dz = pos.z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (P.onGround && b.maxY - pos.y <= 0.42) { pos.y = b.maxY; continue; } // kleine Stufe
    if (d2 > 1e-8) { const d = Math.sqrt(d2); dx /= d; dz /= d; pos.x = cx + dx * r; pos.z = cz + dz * r; const vn = vel.x * dx + vel.z * dz; if (vn < 0) { vel.x -= vn * dx; vel.z -= vn * dz; } }
    else { const pen = [[pos.x - b.minX + r, -1, 0], [b.maxX - pos.x + r, 1, 0], [pos.z - b.minZ + r, 0, -1], [b.maxZ - pos.z + r, 0, 1]].sort((a, c) => a[0] - c[0])[0]; pos.x += pen[1] * pen[0]; pos.z += pen[2] * pen[0]; }
  }
  const prevY = pos.y; pos.y += vel.y * dt;
  const wasGround = P.onGround; P.onGround = false;
  if (pos.y <= 0) { pos.y = 0; if (vel.y < -9) P.fall = Math.min(1, -vel.y / 18); vel.y = 0; P.onGround = true; }
  for (const b of MAP.boxes) {
    if (pos.x < b.minX - r * 0.7 || pos.x > b.maxX + r * 0.7 || pos.z < b.minZ - r * 0.7 || pos.z > b.maxZ + r * 0.7) continue;
    if (vel.y <= 0 && prevY >= b.maxY - 0.02 && pos.y <= b.maxY) { pos.y = b.maxY; if (vel.y < -9) P.fall = Math.min(1, -vel.y / 18); vel.y = 0; P.onGround = true; }
    else if (vel.y > 0 && prevY + height <= b.minY + 0.02 && pos.y + height > b.minY) { pos.y = b.minY - height; vel.y = 0; }
  }
  if (!wasGround && P.onGround) sfx.land();
}

// ---------- Waffen ----------
function giveLoadout() {
  P.weapons = [G.loadout.primary, G.loadout.secondary].map((id) => ({ id, mag: WEAPONS[id].mag, reserve: WEAPONS[id].mag * (WEAPONS[id].slot === 'primary' ? 5 : 4) }));
  P.cur = 0; P.reloadEnd = 0; P.switchT = 0.3; equip(P.weapons[0].id); renderAmmo();
}
function startReload() {
  const c = curW(), w = WEAPONS[c.id];
  if (P.reloadEnd || c.mag >= w.mag || c.reserve <= 0 || !P.alive) return;
  P.reloadStart = now; P.reloadEnd = now + w.reload; sfx.reload(w.reload); hud.reload.classList.remove('hidden');
}
function switchWeapon(i) {
  if (i === P.cur || !P.weapons[i] || !P.alive) return;
  P.cur = i; P.reloadEnd = 0; hud.reload.classList.add('hidden'); P.switchT = 0.32; P.nextShot = Math.max(P.nextShot, now + 0.3);
  equip(curW().id); sfx.swap(); renderAmmo();
}
const ray = new THREE.Raycaster();
const camPos = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3();
function fire() {
  const c = curW(), w = WEAPONS[c.id];
  if (now < P.nextShot || P.reloadEnd || P.switchT > 0 || !P.alive) return;
  if (c.mag <= 0) { if (!P.triggerUsed) sfx.empty(); P.triggerUsed = true; startReload(); return; }
  if (!w.auto && P.triggerUsed) return;
  P.triggerUsed = true;
  c.mag--; P.nextShot = (now - P.nextShot < 0.05 ? P.nextShot : now) + 60 / w.rpm;
  const speed = Math.hypot(P.vel.x, P.vel.z);
  let spread = (w.spread + (w.adsSpread - w.spread) * P.ads) * (1 + P.bloom) * (P.onGround ? 1 : 2.4) * (1 + (speed / 8) * (1 - P.ads * 0.5)) * (P.crouch ? 0.75 : 1);
  camera.getWorldPosition(camPos); camera.getWorldDirection(fwd); right.crossVectors(fwd, UP).normalize(); upv.crossVectors(right, fwd);
  const hits = new Map(); let firstEnd = null;
  const muzzle = tmpV.copy(camPos).addScaledVector(right, 0.13 * (1 - P.ads)).addScaledVector(upv, -0.09).addScaledVector(fwd, 0.7).clone();
  for (let i = 0; i < w.pellets; i++) {
    const a = Math.random() * Math.PI * 2, rr = spread * Math.sqrt(Math.random());
    const dir = tmpV2.copy(fwd).addScaledVector(right, Math.cos(a) * rr).addScaledVector(upv, Math.sin(a) * rr).normalize();
    const maxD = Math.max(120, w.range * 1.6);
    const wr = rayBoxes(camPos.x, camPos.y, camPos.z, dir.x, dir.y, dir.z, maxD);
    let dist = wr.dist, box = wr.box, ground = false;
    if (dir.y < -1e-4) { const tg = -camPos.y / dir.y; if (tg < dist) { dist = tg; box = null; ground = true; } }
    ray.set(camPos, dir); ray.far = dist; ray.near = 0;
    const alive = hitMeshes.filter((m) => G.ents.get(m.userData.n)?.alive);
    const hit = ray.intersectObjects(alive, false)[0];
    const end = camPos.clone().addScaledVector(dir, hit ? hit.distance : dist);
    if (hit) {
      const key = hit.object.userData.n + '|' + hit.object.userData.zone;
      hits.set(key, (hits.get(key) || 0) + 1);
      puff(end, '#7a0d12', 5, 2.2, 0.4, 0.22, 6);
    } else if (box || ground) { impact(end, box); }
    if (!firstEnd) firstEnd = end;
    if (i < 3) tracer(muzzle, end);
  }
  send({ t: 'g:shoot', w: c.id, o: muzzle.toArray(), e: firstEnd.toArray(), h: [...hits].map(([k, n]) => { const [id, zone] = k.split('|'); return [+id, zone, n]; }) });
  const rc = w.recoil * (1 - P.ads * 0.25) * (P.crouch ? 0.8 : 1);
  P.pitch = Math.min(1.5, P.pitch + rc * 0.45); P.yaw += (Math.random() - 0.5) * rc * 0.5; P.punchP += rc * 0.9; P.punchY += (Math.random() - 0.5) * rc * 0.6;
  P.kick = Math.min(1.4, P.kick + 0.5 + w.recoil * 6); P.bloom = Math.min(2.2, P.bloom + (w.auto ? 0.32 : 0.6));
  flash.material.opacity = 1; flash.scale.setScalar(0.16 + Math.random() * 0.1 + w.dmg * 0.0012); flash.material.rotation = Math.random() * 6;
  flashLight.position.copy(muzzle); flashLight.intensity = 30;
  sfx.shot(c.id, 0, 0);
  renderAmmo();
  if (c.mag === 0) setTimeout(() => { if (curW() === c) startReload(); }, 180);
}

// ---------- Eingaben ----------
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyC', 'KeyR', 'Tab', 'Digit1', 'Digit2', 'KeyQ']);
addEventListener('keydown', (e) => {
  if (chatOpen) {
    if (e.code === 'Enter') { const t = hud.chatIn.value.trim(); if (t) send({ t: 'g:chat', text: t }); closeChat(); e.preventDefault(); }
    else if (e.code === 'Escape') { closeChat(); e.preventDefault(); }
    return;
  }
  if (!started || G.ended) return;
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Tab') showBoard(true);
  if (e.code === 'Enter' && !paused) { chatOpen = true; hud.chatIn.classList.remove('hidden'); hud.chatIn.parentNode.classList.add('open'); hud.chatIn.focus(); keys.clear(); e.preventDefault(); }
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Digit1') switchWeapon(0);
  if (e.code === 'Digit2') switchWeapon(1);
  if (e.code === 'KeyQ') switchWeapon(1 - P.cur);
  if (e.code === 'KeyV' && voice.on) { toggleMute(); renderVoice(); }
  if (e.code === 'Escape' && DEBUG) setPaused(!paused);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Tab') showBoard(false); });
function closeChat() { chatOpen = false; hud.chatIn.value = ''; hud.chatIn.classList.add('hidden'); hud.chatIn.parentNode.classList.remove('open'); hud.chatIn.blur(); }
canvas.addEventListener('mousedown', (e) => { if (!isLocked()) return; if (e.button === 0) { mouse.l = true; P.triggerUsed = false; } if (e.button === 2) mouse.r = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) { mouse.l = false; P.triggerUsed = false; } if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (isLocked() && started && Math.abs(e.deltaY) > 20) switchWeapon(1 - P.cur); }, { passive: true });
addEventListener('mousemove', (e) => {
  if (!isLocked() || !P.alive || paused || (DEBUG && !e.isTrusted) || (DEBUG && qs.has('nomouse'))) return;
  const zoom = 1 + (wdef().zoom - 1) * P.ads, k = 0.0022 * settings.sens / zoom ** 0.85;
  P.yaw -= e.movementX * k; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - e.movementY * k));
});
addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; });
function lock(retry = true) {
  sfx.init();
  // Chrome lehnt die Maussperre kurz nach Esc ab – dann einmal nachfassen
  const again = () => { if (retry && !isLocked() && !G.ended) setTimeout(() => lock(false), 1300); };
  try { const p = canvas.requestPointerLock?.(); if (p?.catch) p.catch(again); } catch { again(); }
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { setPaused(false); $('#start').classList.add('hidden'); started = true; }
  else if (started && !G.ended && !DEBUG) { setPaused(true); }
});
function setPaused(v) {
  paused = v; keys.clear(); mouse.l = mouse.r = false;
  $('#pause').classList.toggle('hidden', !v);
  if (v) { if (chatOpen) closeChat(); renderPause(); }
}
$('#start-btn').addEventListener('click', () => { lock(); if (DEBUG) { started = true; $('#start').classList.add('hidden'); } });
$('#resume').addEventListener('click', () => { lock(); if (DEBUG) setPaused(false); });
$('#leave').addEventListener('click', () => { send({ t: 'g:leave' }); setTimeout(() => { location.href = '/lobby'; }, 120); });
$('#mic-btn').addEventListener('click', async () => { if (voice.on) stopVoice(); else await startVoice(); renderPause(); renderVoice(); });
for (const [id, key, fmtv] of [['sens', 'sens', (v) => v.toFixed(2)], ['fov', 'fov', (v) => v + '°'], ['vol', 'volume', (v) => Math.round(v * 100) + ' %']]) {
  const inp = $('#set-' + id), out = $('#o-' + id);
  inp.value = settings[key]; out.textContent = fmtv(+settings[key]);
  inp.addEventListener('input', () => { settings[key] = +inp.value; out.textContent = fmtv(+inp.value); if (key === 'volume') sfx.setVolume(settings.volume); });
  inp.addEventListener('change', () => api('/me', { method: 'PATCH', body: { settings } }).catch(() => {}));
}
function renderPause() {
  $('#mic-btn').textContent = !state.party ? 'Sprachchat (nur in einer Party)' : voice.on ? 'Sprachchat beenden' : 'Sprachchat starten';
  $('#mic-btn').disabled = !state.party;
  const opt = (slot) => Object.values(WEAPONS).filter((w) => w.slot === slot && me.owned.weapons.includes(w.id)).map((w) => h('button', { class: 'lo-btn ' + (G.loadout[slot] === w.id ? 'on' : ''), onclick: () => { G.loadout[slot] = w.id; send({ t: 'g:loadout', ...G.loadout }); renderPause(); } }, w.name, h('small', {}, w.cls)));
  $('#loadout-pick').replaceChildren(h('span', { class: 'eyebrow' }, 'Hauptwaffe'), ...opt('primary'), h('span', { class: 'eyebrow', style: { marginTop: '8px' } }, 'Zweitwaffe'), ...opt('secondary'), h('p', { class: 'hint' }, 'Gilt ab dem nächsten Einstieg. Mehr Waffen schaltest du im Arsenal frei.'));
}
function renderVoice() {
  const p = state.party, box = $('#voicelist');
  if (!p || !voice.on) { box.replaceChildren(); return; }
  box.replaceChildren(...p.members.filter((m) => m.voice).map((m) => h('div', { 'data-pid': m.pid }, icon(m.pid === me.pid && voice.muted ? 'micOff' : 'mic', 13), m.name)));
}
on('voice:levels', (levels) => { for (const el of $('#voicelist').children) el.classList.toggle('on', (levels.get(el.dataset.pid) || 0) > 0.04); });
on('party', renderVoice); on('voice:state', renderVoice);

// ---------- Netz ----------
function join() { if (ROOM) send({ t: 'g:join', room: ROOM }); }
on('open', join);
on('g:error', (m) => fatal(m.msg));
on('g:init', async (m) => {
  G.you = m.you; G.mode = MODES[m.mode]; G.gangs = m.gangs; G.scores = m.scores; G.zones = m.zones; G.timeLeft = m.timeLeft; G.loadout = m.loadout;
  const mine = m.roster.find((r) => r.n === m.you); G.myTeam = mine.team;
  if (!G.world) {
    $('#loadtext').textContent = 'Hafenviertel wird aufgebaut …';
    G.world = await buildWorld(scene, settings.quality); glowTex = G.world.glow; flash.material.map = glowTex;
    renderer.compile(scene, camera);
  }
  syncRoster(m.roster);
  P.pos.set(m.spawn.x, 0, m.spawn.z); P.yaw = m.spawn.yaw; P.pitch = 0; P.vel.set(0, 0, 0); P.alive = m.alive; P.hp = 100; P.armor = PLAYER.armor;
  giveLoadout(); renderVitals(); renderScore(); renderZones();
  $('#roomid').textContent = `Spiel-ID ${ROOM}${m.priv ? ' · privat' : ''}`;
  $('#loading').classList.add('hidden'); $('#hud').classList.remove('hidden');
  if (!started) {
    const g = GANGS.find((x) => x.id === G.gangs[G.myTeam]);
    $('#start-title').textContent = G.mode.name; $('#start-sub').textContent = G.mode.teams ? `Du kämpfst für ${g.name}. ${G.mode.desc}` : G.mode.desc;
    $('#start').classList.remove('hidden');
  }
  G.ready = true; resumeVoice();
});
on('g:roster', (m) => { if (G.ready) { syncRoster(m.roster); lastScoreKey = ''; } });
on('g:left', (m) => { const e = G.ents.get(m.n); if (e) { scene.remove(e.g); G.ents.delete(m.n); G.roster.delete(m.n); hitMeshes = hitMeshes.filter((x) => x.userData.n !== m.n); } });
on('g:snap', (m) => {
  if (!G.ready) return;
  G.scores = m.s; G.zones = m.z; G.timeLeft = m.tl;
  for (const a of m.e) {
    if (a[0] === G.you) { if (P.alive) { P.hp = a[6]; P.armor = a[7]; } P.prot = !!(a[8] & 4); continue; }
    const e = G.ents.get(a[0]); if (!e) continue;
    const alive = !!(a[8] & 1);
    e.speed = Math.hypot(a[1] - e.tx, a[3] - e.tz) * 15;
    e.tx = a[1]; e.ty = a[2]; e.tz = a[3]; e.tyaw = a[4]; e.tpitch = a[5]; e.crouch = !!(a[8] & 2); e.moving = !!(a[8] & 8);
    if (alive && (!e.alive || e.first)) { e.g.position.set(e.tx, e.ty, e.tz); e.g.rotation.set(0, e.tyaw, 0); e.g.visible = true; e.first = false; e.g.userData.body.rotation.x = 0; e.g.userData.body.position.y = 0; e.speed = 0; }
    if (!alive && e.alive) e.deadT = now;
    e.alive = alive;
    const wid = WEAPON_LIST[a[9]]; if (wid) setCharacterWeapon(e.g, wid);
  }
});
on('g:shot', (m) => {
  const e = G.ents.get(m.n); if (e) e.lastShot = now;
  const from = new THREE.Vector3(...m.o), to = new THREE.Vector3(...m.e);
  tracer(from, to, '#ffd9a0');
  const d = from.distanceTo(camera.position);
  sfx.shot(m.w, d, panTo(from.x, from.z));
  if (d < 60) puff(from, '#ffc070', 1, 0.2, 0.06, 0.7, 0);
  sfx.impact(to.distanceTo(camera.position), panTo(to.x, to.z));
});
on('g:hit', (m) => { hitmark(m.kill); sfx.hit(m.zone === 'head'); });
on('g:dmg', (m) => {
  P.hp = m.hp; P.armor = m.armor; renderVitals(); sfx.hurt();
  P.punchP += 0.03; P.punchY += (Math.random() - 0.5) * 0.05;
  const ang = Math.atan2(m.x - P.pos.x, -(m.z - P.pos.z)) + P.yaw;
  const i = h('i', { style: { transform: `rotate(${ang}rad)` } }); $('#dmgdir').append(i); setTimeout(() => i.remove(), 1100);
});
on('g:kill', (m) => {
  feed(m.k, m.v, m.w, m.hs);
  if (m.v === G.you) {
    P.alive = false; P.deadAt = now; P.hp = 0; renderVitals(); sfx.death(); mouse.l = mouse.r = false; hud.reload.classList.add('hidden'); P.reloadEnd = 0;
    $('#death-by').textContent = nameOf(m.k); $('#death-sub').textContent = `${WEAPONS[m.w]?.name || ''}${m.hs ? ' · Kopfschuss' : ''} · gleich geht es weiter`;
    $('#death').classList.remove('hidden');
  }
  if (m.k === G.you) {
    sfx.kill(); xpPop('+100 Kill'); if (m.hs) xpPop('+25 Kopfschuss');
    P.streak = now - P.lastKill < 4.5 ? P.streak + 1 : 1; P.lastKill = now;
    if (P.streak >= 2) announce(['', '', 'Doppelkill', 'Dreifachkill', 'Vierfachkill'][Math.min(4, P.streak)] || 'Amoklauf', nameOf(m.v), '#d7ff3e');
  }
});
on('g:spawn', (m) => {
  if (m.n !== G.you) return;
  P.pos.set(m.x, 0, m.z); P.vel.set(0, 0, 0); P.yaw = m.yaw; P.pitch = 0; P.alive = true; P.hp = 100; P.armor = PLAYER.armor; P.crouch = false; P.sliding = 0;
  $('#death').classList.add('hidden'); giveLoadout(); renderVitals();
});
on('g:loadout', (m) => { G.loadout = m.loadout; });
on('g:zone', (m) => { const z = MAP.zones[m.i], mine = m.owner === G.myTeam; announce(`Revier ${z.id} ${mine ? 'erobert' : 'verloren'}`, z.name, teamColor(m.owner)); sfx.capture(mine); if (mine && Math.hypot(P.pos.x - z.x, P.pos.z - z.z) < z.r) xpPop('+150 Revier erobert'); });
on('g:chat', (m) => chatLine(m.name, teamColor(m.team), m.text));
on('g:end', (m) => {
  G.ended = true; G.scores = m.scores; document.exitPointerLock?.(); setPaused(false); showBoard(false);
  $('#death').classList.add('hidden'); $('#hud').classList.add('hidden');
  for (const r of m.roster) G.roster.set(r.n, r);
  const win = m.reward.win, draw = m.winner === -1, r = m.reward, a = m.after;
  sfx.end(win);
  $('#end-box').replaceChildren(
    h('div', {}, h('span', { class: 'eyebrow' }, `${G.mode.name} · Hafenviertel`), h('h2', { style: { fontSize: '64px', marginTop: '10px', color: win ? 'var(--acc)' : draw ? '#fff' : 'var(--red)' } }, win ? 'Sieg' : draw ? 'Unentschieden' : 'Niederlage'),
      h('p', {}, G.mode.teams ? `${G.scores[G.myTeam]} : ${G.scores[1 - G.myTeam]}` : `Gewonnen hat ${nameOf(m.winnerN)}.`)),
    h('div', { class: 'rewards' }, h('div', {}, h('b', {}, '+' + fmt(r.xp)), h('span', {}, 'Erfahrung')), h('div', {}, h('b', {}, '+' + fmt(r.cash) + ' $'), h('span', {}, 'Guthaben')), h('div', {}, h('b', {}, `${r.kills} / ${r.deaths}`), h('span', {}, 'Kills / Tode')), h('div', {}, h('b', {}, a ? a.level : '–'), h('span', {}, a?.levelUp ? 'Level – aufgestiegen!' : 'Level'))),
    scoreTable(),
    h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, h('a', { class: 'btn btn-acc btn-lg', href: '/lobby' }, 'Zurück zur Lobby'), h('a', { class: 'btn btn-lg', href: '/arsenal' }, 'Arsenal')));
  $('#end').classList.remove('hidden');
});
on('close', () => { if (!G.ended && G.ready) chatLine('System', '#ffb02e', 'Verbindung unterbrochen – wird wiederhergestellt …'); });

// ---------- Spielschleife ----------
let last = performance.now(), sendAcc = 0, hudAcc = 0, frames = 0;
function update(dt) {
  now += dt;
  const input = started && !paused && !chatOpen && P.alive && !G.ended && isLocked();
  const w = P.weapons.length ? wdef() : WEAPONS.falke;

  // Bewegung
  let fx = 0, fz = 0;
  if (input) { if (keys.has('KeyW')) fz += 1; if (keys.has('KeyS')) fz -= 1; if (keys.has('KeyD')) fx += 1; if (keys.has('KeyA')) fx -= 1; }
  const wantCrouch = input && keys.has('KeyC');
  const sprint = input && keys.has('ShiftLeft') && fz > 0 && !wantCrouch && P.ads < 0.3;
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  let wx = -sy * fz + cy * fx, wz = -cy * fz - sy * fx; const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (wantCrouch && !P.crouch && P.onGround && hs > 6.2 && P.sliding <= 0) { P.sliding = 0.75; const k = Math.min(11.5, hs * 1.35) / hs; P.vel.x *= k; P.vel.z *= k; sfx.slide(); }
  P.crouch = wantCrouch || P.sliding > 0;
  if (P.alive) {
    if (P.sliding > 0) {
      P.sliding -= dt; const f = Math.exp(-1.6 * dt); P.vel.x *= f; P.vel.z *= f;
      if (!wantCrouch || hs < 3) P.sliding = 0;
    } else {
      const max = (P.crouch ? 2.9 : sprint ? 7.7 : 5.3) * w.move * (1 - P.ads * 0.35);
      if (P.onGround) {
        const acc = wl > 0 ? 70 : 0, fr = Math.exp(-(wl > 0 ? 9 : 14) * dt);
        P.vel.x = P.vel.x * fr + wx * acc * dt; P.vel.z = P.vel.z * fr + wz * acc * dt;
        const s = Math.hypot(P.vel.x, P.vel.z); if (s > max) { P.vel.x *= max / s; P.vel.z *= max / s; }
      } else if (wl > 0) {
        P.vel.x += wx * 16 * dt; P.vel.z += wz * 16 * dt;
        const s = Math.hypot(P.vel.x, P.vel.z), cap = Math.max(max, hs); if (s > cap) { P.vel.x *= cap / s; P.vel.z *= cap / s; }
      }
    }
    if (input && keys.has('Space') && P.onGround) { P.vel.y = 7.4; P.onGround = false; P.sliding = 0; keys.delete('Space'); }
    P.vel.y -= 22 * dt;
    moveAndCollide(dt);
  }
  const speed = Math.hypot(P.vel.x, P.vel.z);
  if (P.onGround && speed > 1.5 && P.sliding <= 0 && P.alive) { P.stepAcc += speed * dt; if (P.stepAcc > (sprint ? 2.5 : 2.1)) { P.stepAcc = 0; if (!P.crouch) sfx.step(sprint); } P.bob += speed * dt * 1.9; }

  // Waffe
  const adsWant = input && mouse.r && !P.reloadEnd && !sprint && P.switchT <= 0 ? 1 : 0;
  P.ads += (adsWant - P.ads) * Math.min(1, dt * (w.scope ? 9 : 14));
  if (input && mouse.l && !sprint) fire();
  if (P.reloadEnd && now >= P.reloadEnd) {
    const c = curW(), need = Math.min(WEAPONS[c.id].mag - c.mag, c.reserve); c.mag += need; c.reserve -= need; P.reloadEnd = 0; hud.reload.classList.add('hidden'); renderAmmo();
  }
  if (P.reloadEnd) hud.reload.style.setProperty('--p', Math.round(((now - P.reloadStart) / (P.reloadEnd - P.reloadStart)) * 100) + '%');
  P.switchT = Math.max(0, P.switchT - dt);
  P.bloom = Math.max(0, P.bloom - dt * (P.ads > 0.5 ? 5 : 3.2));
  P.punchP *= Math.exp(-11 * dt); P.punchY *= Math.exp(-11 * dt); P.kick *= Math.exp(-16 * dt); P.fall *= Math.exp(-7 * dt);
  flash.material.opacity *= Math.exp(-45 * dt); flashLight.intensity *= Math.exp(-40 * dt);

  // Kamera
  const eyeT = !P.alive ? 0.35 : P.crouch ? PLAYER.crouchEye : PLAYER.eye;
  P.eye += (eyeT - P.eye) * Math.min(1, dt * (P.alive ? 13 : 5));
  const bobY = P.onGround && P.alive ? Math.sin(P.bob * 2) * 0.028 * Math.min(1, speed / 5) * (1 - P.ads * 0.8) : 0;
  camera.position.set(P.pos.x, P.pos.y + P.eye + bobY - P.fall * 0.12, P.pos.z);
  camera.rotation.set(Math.max(-1.55, Math.min(1.55, P.pitch + P.punchP)), P.yaw + P.punchY, (P.sliding > 0 ? 0.06 : 0) + (!P.alive ? Math.min(0.9, (now - P.deadAt) * 2.2) : 0));
  const zoom = 1 + (w.zoom - 1) * P.ads, fov = (2 * Math.atan(Math.tan((settings.fov * Math.PI) / 360) / zoom) * 180) / Math.PI + (sprint ? 4 : 0) * Math.min(1, speed / 7);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 14); camera.updateProjectionMatrix(); }
  const scoped = w.scope && P.ads > 0.85 && P.alive;
  hud.scope.classList.toggle('hidden', !scoped);

  // Ich-Ansicht
  if (vmGun) {
    const gd = vmGun.userData.gun.userData, a = P.ads;
    const sw = P.switchT / 0.32, rl = P.reloadEnd ? Math.sin(Math.min(1, (now - P.reloadStart) / (P.reloadEnd - P.reloadStart)) * Math.PI) : 0;
    const sp = sprint && speed > 5.8 ? 1 : 0; vm.userData.sp = (vm.userData.sp || 0) + (sp - (vm.userData.sp || 0)) * Math.min(1, dt * 9);
    const spr = vm.userData.sp * (1 - a), bx = Math.cos(P.bob) * 0.008 * Math.min(1, speed / 5) * (1 - a * 0.85), by = Math.abs(Math.sin(P.bob)) * 0.008 * Math.min(1, speed / 5) * (1 - a * 0.85);
    const long = gd.len > 0.5;
    vm.position.set((long ? 0.15 : 0.13) * (1 - a) + bx + spr * 0.05, (long ? -0.165 : -0.14) * (1 - a) - (gd.sightY + 0.001) * a - by - sw * 0.25 - rl * 0.13 - spr * 0.04 - P.fall * 0.03, (long ? -0.52 : -0.46) * (1 - a) - (long ? 0.36 : 0.4) * a + P.kick * 0.045);
    vm.rotation.set(P.kick * 0.05 + sw * 0.7 + rl * 0.55 - spr * 0.25, spr * 0.6 + rl * 0.25, rl * -0.35 - (P.vel.x * cy - P.vel.z * sy) * 0.004 * (1 - a));
    vm.visible = P.alive && !scoped;
    hud.cross.style.setProperty('--g', 5 + Math.min(40, ((w.spread + (w.adsSpread - w.spread) * a) * (1 + P.bloom) * (P.onGround ? 1 : 2.4) * (1 + speed / 8)) * 520) + 'px');
    hud.cross.style.setProperty('--o', P.alive && !paused ? (w.scope ? (a > 0.4 ? 0 : 0.9) : 1 - a * 0.8) : 0);
  }

  // Mitspieler
  for (const e of G.ents.values()) {
    const g = e.g, u = g.userData;
    if (e.alive) {
      const k = Math.min(1, dt * 14);
      g.position.x += (e.tx - g.position.x) * k; g.position.y += (e.ty - g.position.y) * k; g.position.z += (e.tz - g.position.z) * k;
      let dyaw = e.tyaw - g.rotation.y; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      g.rotation.y += dyaw * k;
      animateCharacter(g, dt, { speed: e.moving ? Math.max(2.5, Math.min(8, e.speed)) : Math.min(8, e.speed), crouch: e.crouch, pitch: e.tpitch });
      if (e.tag) e.tag.visible = true;
    } else if (g.visible) {
      const t = now - e.deadT;
      u.body.rotation.x = -Math.min(1, t * 3.2) * 1.5; u.body.position.y = -Math.min(1, t * 3.2) * 0.75 + (u.body.rotation.x < -1.4 ? 0.2 : 0);
      if (e.tag) e.tag.visible = false;
      if (t > 3.5) g.visible = false;
    }
  }

  // Effekte
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.life -= dt; t.m.material.opacity = Math.max(0, t.life / 0.07) * 0.85; if (t.life <= 0) { scene.remove(t.m); t.m.material.dispose(); tracers.splice(i, 1); } }
  for (let i = particles.length - 1; i >= 0; i--) { const p = particles[i]; p.life -= dt; p.v.y -= p.grav * dt; p.s.position.addScaledVector(p.v, dt); p.s.material.opacity = Math.max(0, p.life / p.max); if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); particles.splice(i, 1); } }
  G.world?.update(now);

  // Netz und HUD
  sendAcc += dt;
  if (sendAcc >= 1 / 15 && P.alive && G.ready && !G.ended) { sendAcc = 0; send({ t: 'g:st', s: [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2), +P.yaw.toFixed(3), +P.pitch.toFixed(3), (P.crouch ? 1 : 0) | (speed > 1 ? 2 : 0), WEAPON_LIST.indexOf(curW().id)] }); }
  hudAcc += dt;
  if (hudAcc >= 0.1) { hudAcc = 0; renderScore(); renderZones(); renderVitals(); renderMini(); if (!P.alive && !G.ended) $('#death-bar').style.setProperty('--p', Math.min(100, ((now - P.deadAt) / RESPAWN_TIME) * 100) + '%'); }
}
function frame() {
  const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (G.ready) {
    update(dt);
    renderer.clear(); renderer.render(scene, camera);
    renderer.clearDepth(); renderer.render(vmScene, vmCam);
    frames++;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (DEBUG) window.__rv = { G, P, keys, mouse, fire, sfx, camera, get frames() { return frames; } };
