import { boot, h, $, icon, avatar, api, fmt, gangById, state, send, on, toast, xpProgress, STATUS_TEXT } from '/js/common.js';
import { MODES, WEAPONS, charById } from '/shared/data.js';
import { voice, startVoice, stopVoice, toggleMute, resumeVoice } from '/js/voice.js';

const me = await boot({ auth: true });
let mode = localStorage.getItem('rv_mode') || 'gangwar';
if (!MODES[mode]) mode = 'gangwar';
let priv = false, bots = true, chatTab = 'global', searching = false;
const chat = { global: [], party: [] };

const root = $('#lobby');
const colL = h('div', { class: 'lobby-col' }), colM = h('div', { class: 'lobby-col' }), colR = h('div', { class: 'lobby-col' });
root.append(colL, colM, colR);

const isLeader = () => !state.party || state.party.leader === state.me.pid;
const curMode = () => (state.party ? state.party.mode : mode);
const copy = (text, what) => navigator.clipboard?.writeText(text).then(() => toast(what + ' kopiert.'), () => toast(text));

// Eingabefelder nur einmal bauen, damit getippte Codes ein Neuzeichnen überstehen
const gameCodeForm = h('form', { style: { display: 'flex', gap: '8px' }, onsubmit: (e) => { e.preventDefault(); const v = e.target.code.value.trim(); if (v) send({ t: 'joincode', code: v }); } },
        h('input', { class: 'input', name: 'code', placeholder: 'z. B. A1B2C3', maxlength: 6, 'aria-label': 'Spiel-ID', style: { textTransform: 'uppercase', letterSpacing: '.1em' } }),
        h('button', { class: 'btn', style: { height: '46px' } }, 'Los'));
const partyCodeForm = h('form', { style: { display: 'flex', gap: '6px' }, onsubmit: (e) => { e.preventDefault(); const v = e.target.code.value.trim(); if (v) { send({ t: 'party:join', code: v }); e.target.reset(); } } },
        h('input', { class: 'input', name: 'code', placeholder: 'Code eingeben', maxlength: 6, 'aria-label': 'Party-Code eingeben', style: { height: '34px', width: '138px', textTransform: 'uppercase' } }),
        h('button', { class: 'btn btn-sm' }, 'Beitreten'));
// ---------- Links: Modus, Spiel-ID, Profil ----------
function renderLeft() {
  const u = state.me, xp = xpProgress(u.xp), g = gangById(u.gang), lead = isLeader();
  colL.replaceChildren(
    h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Modus'), !lead ? h('span', { class: 'hint' }, 'Wählt der Anführer') : null),
      h('div', { class: 'mode-pick', role: 'radiogroup', 'aria-label': 'Spielmodus' },
        Object.values(MODES).map((m) => h('button', { class: 'mode-opt ' + (curMode() === m.id ? 'on' : ''), role: 'radio', 'aria-checked': curMode() === m.id, disabled: !lead,
          onclick: () => { mode = m.id; localStorage.setItem('rv_mode', mode); if (state.party) send({ t: 'party:mode', mode }); renderLeft(); } },
          h('b', {}, m.name, h('span', { class: 'tag' }, m.teams ? '5 vs 5' : '8 Spieler')), h('small', {}, m.desc))),
        h('label', { style: { display: 'flex', gap: '9px', alignItems: 'center', padding: '8px 4px 0', fontSize: '14px' } },
          h('input', { type: 'checkbox', checked: priv, disabled: !lead, onchange: (e) => { priv = e.target.checked; renderLeft(); } }), 'Privates Match (nur mit Spiel-ID)'),
        priv ? h('label', { style: { display: 'flex', gap: '9px', alignItems: 'center', padding: '0 4px', fontSize: '14px' } },
          h('input', { type: 'checkbox', checked: bots, onchange: (e) => { bots = e.target.checked; } }), 'Freie Plätze mit Bots füllen') : null)),
    h('section', { class: 'panel panel-pad' }, h('h3', { style: { fontSize: '20px', marginBottom: '12px' } }, 'Mit Spiel-ID beitreten'),
      gameCodeForm),
    h('section', { class: 'panel panel-pad' },
      h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '14px' } }, avatar(u.char, 52),
        h('div', { style: { minWidth: 0 } }, h('b', { style: { fontSize: '17px' } }, u.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, h('i', { class: 'gang-dot', vars: { '--c': g.color } }), g.name))),
      h('div', { class: 'id-box', style: { marginBottom: '14px' } }, h('span', { title: 'Deine Spieler-ID' }, u.pid), h('button', { class: 'btn btn-sm btn-icon', 'aria-label': 'Spieler-ID kopieren', onclick: () => copy(u.pid, 'Spieler-ID') }, icon('copy', 16))),
      h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' } }, h('b', {}, 'Level ' + xp.level), h('span', { class: 'muted' }, `noch ${fmt(xp.need)} XP`)),
      h('div', { class: 'xp-bar', style: { marginBottom: '16px' } }, h('u', { vars: { '--v': xp.pct + '%' } })),
      h('div', { class: 'kv' }, h('span', {}, 'Figur'), h('b', {}, charById(u.char).name), h('span', {}, 'Hauptwaffe'), h('b', {}, WEAPONS[u.loadout.primary].name), h('span', {}, 'Zweitwaffe'), h('b', {}, WEAPONS[u.loadout.secondary].name),
        h('span', {}, 'Kills / Tode'), h('b', {}, `${fmt(u.stats.kills)} / ${fmt(u.stats.deaths)}`), h('span', {}, 'Siege'), h('b', {}, `${fmt(u.stats.wins)} von ${fmt(u.stats.matches)}`)),
      h('a', { class: 'btn btn-sm', href: '/arsenal', style: { marginTop: '16px', width: '100%' } }, icon('gun', 16), 'Ausrüstung ändern')));
}

// ---------- Mitte: Party und Chat ----------
const slotsEl = h('div', { class: 'slots' });
const playRow = h('div', { class: 'play-row' });
const partyTop = h('div', { class: 'party-top' });
const chatLog = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
const chatTabs = h('div', { class: 'tabs' });
const chatInput = h('input', { class: 'input', placeholder: 'Nachricht schreiben …', maxlength: 200, 'aria-label': 'Nachricht' });
colM.append(
  h('section', { class: 'panel party-stage' }, partyTop, slotsEl, playRow),
  h('section', { class: 'panel chat' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Chat'), chatTabs), chatLog,
    h('form', { onsubmit: (e) => { e.preventDefault(); const text = chatInput.value.trim(); if (!text) return; send({ t: 'chat', ch: chatTab, text }); chatInput.value = ''; } }, chatInput, h('button', { class: 'btn btn-icon', style: { height: '40px', width: '44px' }, 'aria-label': 'Senden' }, icon('send')))));

function renderParty() {
  const p = state.party, u = state.me, lead = isLeader();
  const members = p ? p.members : [{ ...u, ready: false, voice: false }];
  partyTop.replaceChildren(
    h('h3', {}, p && members.length > 1 ? `Deine Party · ${members.length}/5` : 'Deine Party'),
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
      p ? h('button', { class: 'chip', title: 'Party-Code kopieren', onclick: () => copy(p.id, 'Party-Code') }, 'Party-Code ', h('b', {}, p.id), icon('copy', 14))
        : h('button', { class: 'btn btn-sm', onclick: () => send({ t: 'party:create' }) }, icon('plus', 16), 'Party eröffnen'),
      partyCodeForm,
      p ? h('button', { class: 'btn btn-sm ' + (voice.on ? 'btn-acc' : ''), 'aria-pressed': voice.on, onclick: () => (voice.on ? stopVoice() : startVoice()) }, icon(voice.on ? 'mic' : 'micOff', 16), voice.on ? 'Sprachchat an' : 'Sprachchat') : null,
      p && voice.on ? h('button', { class: 'btn btn-sm', 'aria-pressed': voice.muted, onclick: toggleMute }, voice.muted ? 'Stumm' : 'Mikro offen') : null,
      p ? h('button', { class: 'btn btn-sm btn-red', onclick: () => { stopVoice(); send({ t: 'party:leave' }); } }, 'Verlassen') : null));
  const cells = members.map((m) => {
    const self = m.pid === u.pid, leader = p ? p.leader === m.pid : true;
    return h('div', { class: 'slot filled ' + (self ? 'me' : ''), 'data-pid': m.pid },
      m.voice ? h('span', { class: 'mic', title: 'Im Sprachchat' }, icon('mic', 16)) : null,
      p && lead && !self ? h('button', { class: 'btn btn-sm btn-icon x', 'aria-label': m.name + ' entfernen', onclick: () => send({ t: 'party:kick', pid: m.pid }) }, icon('x', 14)) : null,
      avatar(m.char, 84), h('b', {}, m.name), h('small', {}, 'Level ' + m.level),
      h('span', { class: 'state ' + (leader ? 'lead' : m.ready ? 'ready' : '') }, leader ? 'Anführer' : m.ready ? 'Bereit' : 'Nicht bereit'));
  });
  for (let i = members.length; i < 5; i++) cells.push(h('button', { class: 'slot', onclick: () => { $('#friends-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Wähl rechts einen Freund aus oder gib deinen Party-Code weiter.'); if (!p) send({ t: 'party:create' }); } }, icon('plus', 26), 'Einladen'));
  slotsEl.replaceChildren(...cells);

  const m = MODES[curMode()];
  if (lead) {
    const waiting = p ? p.members.filter((x) => x.pid !== u.pid && !x.ready).length : 0;
    playRow.replaceChildren(
      h('button', { class: 'btn btn-acc play-btn ' + (searching ? 'searching' : ''), disabled: searching || waiting > 0, onclick: play }, searching ? 'Match wird vorbereitet …' : 'Spielen'),
      h('div', { class: 'muted', style: { fontSize: '13.500px', maxWidth: '26ch' } }, waiting ? `Warte auf ${waiting} ${waiting === 1 ? 'Mitspieler' : 'Mitspieler'} – alle müssen bereit sein.` : `${m.name}${priv ? ' · privat' : ''} · Hafenviertel`));
  } else {
    const ready = p.members.find((x) => x.pid === u.pid)?.ready;
    playRow.replaceChildren(
      h('button', { class: 'btn play-btn ' + (ready ? '' : 'btn-acc'), onclick: () => send({ t: 'party:ready', ready: !ready }) }, ready ? 'Doch nicht bereit' : 'Bereit'),
      h('div', { class: 'muted', style: { fontSize: '13.500px', maxWidth: '26ch' } }, ready ? 'Der Anführer startet das Match.' : `${m.name} · sag Bescheid, wenn du so weit bist.`));
  }
  renderChatTabs();
}
function play() {
  searching = true; renderParty();
  send({ t: 'play', mode: curMode(), priv, bots });
  setTimeout(() => { if (searching) { searching = false; renderParty(); } }, 4000);
}
function renderChatTabs() {
  if (chatTab === 'party' && !state.party) chatTab = 'global';
  chatTabs.replaceChildren(
    h('button', { class: chatTab === 'global' ? 'on' : '', onclick: () => { chatTab = 'global'; renderChatTabs(); renderChat(); } }, 'Alle'),
    state.party ? h('button', { class: chatTab === 'party' ? 'on' : '', onclick: () => { chatTab = 'party'; renderChatTabs(); renderChat(); } }, 'Party') : null);
}
function renderChat() {
  const list = chat[chatTab];
  chatLog.replaceChildren(...(list.length ? list.map((m) => h('div', { class: 'msg' }, h('b', { style: { color: gangById(m.from.gang).color } }, m.from.name), m.text))
    : [h('div', { class: 'sys' }, chatTab === 'party' ? 'Hier schreibt nur deine Party.' : 'Noch ruhig hier. Sag Hallo.')]));
  chatLog.scrollTop = chatLog.scrollHeight;
}

// ---------- Rechts: Freunde ----------
const fList = h('div', { class: 'flist' });
colR.append(h('section', { class: 'panel', id: 'friends-panel' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Freunde'), h('a', { class: 'btn btn-sm', href: '/freunde' }, icon('search', 15), 'Finden')), fList));
function renderFriends() {
  const { friends, incoming } = state.friends, order = { ingame: 1, party: 0, online: 0, offline: 2 };
  const inParty = new Set((state.party?.members || []).map((m) => m.pid));
  const rows = [...friends].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name)).map((f) => h('div', { class: 'frow' },
    avatar(f.char, 38, f.status),
    h('a', { class: 'who', href: '/profil?id=' + f.pid }, h('b', {}, f.name), h('small', {}, STATUS_TEXT[f.status] + ' · Level ' + f.level)),
    h('div', { class: 'acts' }, inParty.has(f.pid) ? h('span', { class: 'tag' }, 'In der Party') : f.status !== 'offline' ? h('button', { class: 'btn btn-sm', onclick: () => send({ t: 'party:invite', pid: f.pid }) }, 'Einladen') : null)));
  fList.replaceChildren(
    incoming.length ? h('a', { class: 'frow', href: '/freunde', style: { background: 'rgba(74,168,255,.08)' } }, icon('users'), h('div', { class: 'who' }, h('b', {}, `${incoming.length} neue ${incoming.length === 1 ? 'Anfrage' : 'Anfragen'}`), h('small', {}, 'Ansehen und annehmen'))) : null,
    ...(rows.length ? rows : [h('div', { class: 'empty' }, h('b', {}, 'Noch keine Freunde'), 'Such Spieler nach Name oder Spieler-ID.', h('div', { style: { marginTop: '14px' } }, h('a', { class: 'btn btn-sm btn-acc', href: '/freunde' }, 'Freunde finden')))]));
}

// ---------- Ereignisse ----------
on('hello', (m) => { chat.global = m.chat || []; renderLeft(); renderParty(); renderChat(); resumeVoice(); });
on('party', () => { renderLeft(); renderParty(); renderFriends(); });
on('friends:data', renderFriends);
on('presence', renderFriends);
on('chat', (m) => { chat[m.ch].push(m); if (chat[m.ch].length > 80) chat[m.ch].shift(); if (m.ch === chatTab) renderChat(); else if (m.ch === 'party') toast(`${m.from.name}: ${m.text}`, 'invite'); });
on('voice:state', renderParty);
on('voice:levels', (levels) => { for (const el of slotsEl.querySelectorAll('.slot.filled')) el.classList.toggle('speaking', (levels.get(el.dataset.pid) || 0) > 0.04); });
on('toast', () => { if (searching) { searching = false; renderParty(); } });
on('open', () => { $('#conn').replaceChildren(h('i', { class: 'live-dot' }), 'Verbunden'); });
on('close', () => { $('#conn').textContent = 'Verbindung wird wiederhergestellt …'; });

renderLeft(); renderParty(); renderChat(); renderFriends();
