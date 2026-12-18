// Gemeinsame Client-Logik: API, Navigation, Hinweise, Echtzeit-Verbindung, Avatare.
import { GANGS, charById, levelFromXp, xpForLevel } from '/shared/data.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Sicheres Erzeugen von Elementen: Text landet nie als HTML im Dokument.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'vars') for (const [n, val] of Object.entries(v)) el.style.setProperty(n, val);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // nur für fest eingebaute SVGs
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const ICONS = {
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.6.2 4.2 1.9 4.6 4.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  micOff: '<path d="M9 9v2a3 3 0 0 0 5 2.2M15 9.5V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  flag: '<path d="M5 22V3M5 4h12l-2.5 4L17 12H5"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.4 9 8 11 4.6-2 8-6 8-11V5z"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.7 1.8-2.4 3.2-2.4s2.6.7 3.2 2.4M14.5 10h4M14.5 14h3"/>',
  gun: '<path d="M2 8h17l2 2v2h-8l-1.5 3H8l1-3H6l-1 6H2z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.4 4-6.5 8-6.5s7 2.1 8 6.5"/>',
};
export function icon(name, size = 18) {
  return h('span', { style: { display: 'inline-flex', lineHeight: 0 }, 'aria-hidden': 'true', html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>` });
}

export const gangById = (id) => GANGS.find((g) => g.id === id) || GANGS[0];
export const STATUS_TEXT = { offline: 'Offline', online: 'Online', party: 'In einer Party', ingame: 'Im Match' };
export const fmt = (n) => Number(n || 0).toLocaleString('de-DE');

// Gezeichnetes Porträt einer Figur (alle Werte stammen aus den festen Spieldaten).
export function avatarSVG(charId) {
  const c = charById(charId);
  const hair = '#1b1512';
  let gear = '', face = `<circle cx="27.5" cy="28" r="1.5" fill="#16110e"/><circle cx="36.5" cy="28" r="1.5" fill="#16110e"/>`;
  switch (c.head) {
    case 'cap': gear = `<path d="M20.5 24c0-8 5-12.5 11.5-12.5S43.5 16 43.5 24z" fill="${c.accent}"/><path d="M41 21.5h10.5c1 0 1.2 2.5 0 2.5H41z" fill="${c.accent}"/><path d="M20.5 22.5h23v1.6h-23z" fill="rgba(0,0,0,.25)"/>`; break;
    case 'ponytail': gear = `<path d="M20.5 26c-.5-9 4.5-14.5 11.5-14.5S44 17 43.500 26c-2-4-5-6.500-11.500-6.500S22.500 22 20.500 26z" fill="${hair}"/><path d="M43 17c6 1 8 8 5 16-1-5-3-7-6-8z" fill="${hair}"/><circle cx="44" cy="18" r="2" fill="${c.accent}"/>`; break;
    case 'bald': gear = `<path d="M22.500 31c1.500 8 5 10.500 9.500 10.500s8-2.500 9.500-10.500c-3 2.500-6 3.500-9.500 3.500s-6.500-1-9.500-3.500z" fill="${hair}"/>`; break;
    case 'hood': gear = `<path d="M15 44c-1-20 5-35 17-35s18 15 17 35l-6-3c1-13-3-23-11-23s-12 10-11 23z" fill="${c.top}" stroke="rgba(255,255,255,.12)"/><path d="M21 25c1-6 5-9 11-9s10 3 11 9c-3-3-6-4.500-11-4.500S24 22 21 25z" fill="${hair}"/>`; break;
    case 'beanie': gear = `<path d="M20.500 25c-.5-9 4.500-14 11.500-14s12 5 11.500 14z" fill="${c.accent}"/><rect x="19.500" y="21.500" width="25" height="4.500" rx="2" fill="rgba(0,0,0,.28)"/>`; break;
    case 'bandana': gear = `<path d="M20.500 25c-.5-9 4.500-13.500 11.500-13.500S44 16 43.500 25c-3-3.500-6.500-5-11.500-5s-8.500 1.500-11.500 5z" fill="${hair}"/><path d="M21.500 30.500h21c-.5 7-4.500 11-10.500 11s-10-4-10.500-11z" fill="${c.accent}"/>`; break;
    case 'helmet': gear = `<path d="M19 26c-.5-10 5-16 13-16s13.500 6 13 16z" fill="#4c5a3c"/><rect x="19" y="23.500" width="26" height="3" fill="#2f3826"/><rect x="23" y="18" width="18" height="5" rx="2.500" fill="#1b1f24" stroke="${c.accent}" stroke-width="1"/>`; break;
    case 'mask': gear = `<ellipse cx="32" cy="27.500" rx="11.500" ry="13.500" fill="#101114"/>`; face = `<path d="M24.500 27l5-1.500v3.500l-5-.5zM39.500 27l-5-1.500v3.500l5-.5z" fill="${c.accent}"/>`; break;
  }
  const hoodBack = c.head === 'hood' ? `<path d="M15 44c-1-20 5-35 17-35s18 15 17 35z" fill="${c.top}"/>` : '';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${c.name}">
<rect width="64" height="64" fill="#1c2028"/><circle cx="32" cy="34" r="34" fill="${c.accent}" opacity=".16"/>
${hoodBack}<path d="M8 66c1-14 10-21 24-21s23 7 24 21z" fill="${c.top}"/><path d="M26 45.500l6 6 6-6" fill="none" stroke="${c.accent}" stroke-width="2"/>
<rect x="27.500" y="36" width="9" height="11" rx="3" fill="${c.skin}"/><rect x="27.500" y="40" width="9" height="4" fill="rgba(0,0,0,.18)"/>
<ellipse cx="32" cy="27.500" rx="11" ry="13" fill="${c.skin}"/>${face}${gear}</svg>`;
}
export function avatar(charId, size = 36, status) {
  const a = h('span', { class: 'avatar', style: { width: size + 'px', height: size + 'px' }, html: avatarSVG(charId) });
  if (!status) return a;
  return h('span', { class: 'avatar-wrap' }, a, h('i', { class: 'dot ' + status, title: STATUS_TEXT[status] }));
}

// ---------- API ----------
export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch { throw new Error('Keine Verbindung zum Server. Prüf deine Internetverbindung und versuch es noch einmal.'); }
  let data = {};
  try { data = await res.json(); } catch { /* leere Antwort */ }
  if (!res.ok) { const e = new Error(data.error || 'Das hat nicht geklappt. Versuch es noch einmal.'); e.status = res.status; throw e; }
  return data;
}

// ---------- Zustand und Ereignisse ----------
export const state = { me: null, party: null, friends: { friends: [], incoming: [], outgoing: [] }, connected: false };
const bus = new EventTarget();
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

// ---------- Hinweise ----------
let toastBox;
export function toast(text, kind = 'ok', actions) {
  if (!toastBox) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(toastBox); }
  const t = h('div', { class: 'toast ' + kind }, h('div', {}, text));
  const close = () => { if (!t.isConnected) return; t.classList.add('out'); setTimeout(() => t.remove(), 250); };
  if (actions) t.append(h('div', { class: 'row' }, actions.map((a) => h('button', { class: 'btn btn-sm ' + (a.primary ? 'btn-acc' : ''), onclick: () => { a.run(); close(); } }, a.label))));
  toastBox.append(t);
  setTimeout(close, actions ? 20000 : 4200);
  return close;
}

// ---------- Echtzeit ----------
let ws = null, retry = 0, queue = [];
export function send(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); else queue.push(msg);
}
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws.onopen = () => { retry = 0; state.connected = true; for (const m of queue.splice(0)) ws.send(JSON.stringify(m)); emit('open'); };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    switch (m.t) {
      case 'hello': state.me = m.me; state.party = m.party; renderDock(); emit('party', { party: m.party }); for (const i of m.invites || []) showInvite(i); break;
      case 'party': state.party = m.party; renderDock(); break;
      case 'toast': toast(m.text, m.kind); break;
      case 'party:invite': showInvite(m); break;
      case 'friends': refreshFriends(); break;
      case 'presence': {
        const f = state.friends.friends.find((x) => x.pid === m.user.pid);
        if (f) Object.assign(f, m.user);
        break;
      }
      case 'match': if (!location.pathname.startsWith('/play')) { sessionStorage.setItem('rv_mode', m.mode); location.href = '/play?room=' + encodeURIComponent(m.room); } break;
    }
    emit(m.t, m);
  };
  ws.onclose = () => { state.connected = false; emit('close'); if (state.me) setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
function showInvite(i) {
  toast(`${i.from.name} lädt dich in eine Party ein.`, 'invite', [
    { label: 'Beitreten', primary: true, run: () => { send({ t: 'party:accept', party: i.party }); if (!location.pathname.startsWith('/lobby')) setTimeout(() => { location.href = '/lobby'; }, 250); } },
    { label: 'Ablehnen', run: () => send({ t: 'party:decline', party: i.party }) },
  ]);
}
export async function refreshFriends() {
  if (!state.me) return;
  try { state.friends = await api('/friends'); } catch { return; }
  const b = $('#nav-req'); if (b) { b.textContent = state.friends.incoming.length; b.classList.toggle('hidden', !state.friends.incoming.length); }
  emit('friends:data', state.friends);
}

// ---------- Navigation ----------
const LINKS = [['/', 'Start'], ['/lobby', 'Lobby'], ['/arsenal', 'Arsenal'], ['/freunde', 'Freunde'], ['/rangliste', 'Rangliste']];
function renderNav() {
  const nav = $('#nav'); if (!nav) return;
  const me = state.me, here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  nav.className = 'nav';
  nav.replaceChildren(h('div', { class: 'wrap' },
    h('a', { class: 'brand', href: '/', 'aria-label': 'REVIER – Startseite' }, h('i'), 'REVIER'),
    h('nav', { class: 'nav-links', 'aria-label': 'Hauptnavigation' }, LINKS.map(([href, label]) =>
      h('a', { href, class: here === href ? 'on' : '', 'aria-current': here === href ? 'page' : null }, label,
        href === '/freunde' && me ? h('span', { class: 'badge hidden', id: 'nav-req' }, '0') : null))),
    h('button', { class: 'btn btn-sm btn-icon nav-burger', 'aria-label': 'Menü', onclick: () => nav.classList.toggle('open') }, icon('menu')),
    h('div', { class: 'nav-right' }, me ? [
      h('span', { class: 'chip num', title: 'Dein Guthaben' }, h('b', {}, '$'), fmt(me.cash)),
      h('span', { class: 'chip', title: 'Dein Level' }, 'Level ', h('b', {}, me.level)),
      h('div', { class: 'menu' },
        h('button', { class: 'user-btn', 'aria-haspopup': 'true', onclick: (e) => { e.stopPropagation(); e.currentTarget.parentNode.classList.toggle('open'); } }, avatar(me.char, 30), h('span', {}, me.name)),
        h('div', { class: 'menu-pop' },
          h('a', { href: '/profil?id=' + me.pid }, icon('user', 16), 'Mein Profil'),
          h('a', { href: '/konto' }, icon('cog', 16), 'Konto verwalten'),
          h('a', { href: '/arsenal' }, icon('gun', 16), 'Arsenal'),
          h('hr'),
          h('button', { onclick: logout }, icon('out', 16), 'Abmelden'))),
    ] : [
      h('a', { class: 'btn btn-sm btn-ghost', href: '/login' }, 'Anmelden'),
      h('a', { class: 'btn btn-sm btn-acc', href: '/registrieren' }, 'Konto erstellen'),
    ])));
  document.addEventListener('click', () => $$('.menu.open').forEach((m) => m.classList.remove('open')));
  const foot = $('#foot');
  if (foot) {
    foot.className = 'footer';
    foot.replaceChildren(h('div', { class: 'wrap' },
      h('div', {}, '© REVIER – ein Browser-Shooter. Alle Figuren, Gangs und Orte sind frei erfunden.'),
      h('nav', { 'aria-label': 'Fußzeile' }, LINKS.map(([href, label]) => h('a', { href }, label)), h('a', { href: '/konto' }, 'Konto'))));
  }
}
export function updateNavMe() { renderNav(); refreshFriends(); }
async function logout() {
  try { await api('/logout', { method: 'POST' }); } catch { /* egal */ }
  location.href = '/';
}

// Kleine Party-Anzeige auf allen Seiten außer der Lobby
function renderDock() {
  $('#dock')?.remove();
  const p = state.party;
  if (!p || p.members.length < 2 || location.pathname.startsWith('/lobby') || location.pathname.startsWith('/play')) return;
  document.body.append(h('div', { class: 'dock', id: 'dock' },
    h('div', { class: 'stack' }, p.members.map((m) => avatar(m.char, 28))),
    h('div', {}, h('b', {}, `Party ${p.members.length}/5`)),
    h('a', { class: 'btn btn-sm btn-acc', href: '/lobby' }, 'Zur Lobby')));
}

export function observeReveal(root = document) {
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { threshold: 0.12 });
  $$('.reveal', root).forEach((el) => io.observe(el));
}

export function xpProgress(xp) {
  const lvl = levelFromXp(xp), a = xpForLevel(lvl), b = xpForLevel(lvl + 1);
  return { level: lvl, pct: Math.round(((xp - a) / (b - a)) * 100), need: b - xp };
}

// Start jeder Seite. auth: true → ohne Anmeldung geht es zur Anmeldeseite.
export async function boot({ auth = false, socket = true } = {}) {
  try { state.me = (await api('/me')).me; } catch { state.me = null; }
  if (auth && !state.me) { location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search)); return new Promise(() => {}); }
  renderNav();
  observeReveal();
  if (state.me) { if (socket) connect(); refreshFriends(); }
  return state.me;
}
