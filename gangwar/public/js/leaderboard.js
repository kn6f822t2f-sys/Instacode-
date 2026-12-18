import { boot, h, $, avatar, api, fmt, state } from '/js/common.js';
import { GANGS } from '/shared/data.js';

await boot();
let sort = 'xp';
const TABS = [['xp', 'Level'], ['kills', 'Kills'], ['wins', 'Siege']];
function tabs() { $('#tabs').replaceChildren(...TABS.map(([id, label]) => h('button', { role: 'tab', 'aria-selected': sort === id, class: sort === id ? 'on' : '', onclick: () => { sort = id; tabs(); load(); } }, label))); }
async function load() {
  try {
    const { users, gangs } = await api('/leaderboard?sort=' + sort);
    $('#board').replaceChildren(users.length ? h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Spieler'), h('th', { class: 'r' }, 'Level'), h('th', { class: 'r' }, 'Kills'), h('th', { class: 'r' }, 'K/D'), h('th', { class: 'r' }, 'Siege'), h('th', { class: 'r' }, 'Matches'))),
      h('tbody', {}, users.map((u, i) => { const g = GANGS.find((x) => x.id === u.gang); return h('tr', { class: state.me?.pid === u.pid ? 'me' : '' },
        h('td', { class: 'rank r' + (i + 1) }, i + 1),
        h('td', {}, h('a', { class: 'player-cell', href: '/profil?id=' + u.pid }, avatar(u.char, 34), h('span', {}, u.name, h('div', { class: 'muted', style: { fontSize: '12px', fontWeight: 400 } }, h('i', { class: 'gang-dot', vars: { '--c': g.color } }), g.tag)))),
        h('td', { class: 'r' }, u.level), h('td', { class: 'r' }, fmt(u.kills)), h('td', { class: 'r' }, (u.kills / Math.max(1, u.deaths)).toFixed(2)), h('td', { class: 'r' }, fmt(u.wins)), h('td', { class: 'r' }, fmt(u.matches))); })))
      : h('div', { class: 'empty' }, h('b', {}, 'Noch ist alles offen'), 'Spiel das erste Match und steh ganz oben.'));
    const max = Math.max(1, ...gangs.map((g) => g.kills));
    $('#gangs').replaceChildren(...gangs.map((g, i) => { const gg = GANGS.find((x) => x.id === g.id); return h('div', { class: 'frow' }, h('span', { class: 'rank r' + (i + 1) }, i + 1),
      h('div', { class: 'who' }, h('b', {}, h('i', { class: 'gang-dot', vars: { '--c': gg.color } }), gg.name), h('div', { class: 'xp-bar', style: { marginTop: '6px' } }, h('u', { vars: { '--v': Math.round((g.kills / max) * 100) + '%' }, style: { background: gg.color } }))),
      h('div', { class: 'num', style: { textAlign: 'right', fontSize: '13px' } }, h('b', {}, fmt(g.kills) + ' Kills'), h('div', { class: 'muted' }, `${g.members} Mitglieder · ${fmt(g.wins)} Siege`))); }));
  } catch (e) { $('#board').replaceChildren(h('div', { class: 'empty' }, h('b', {}, 'Rangliste nicht erreichbar'), e.message)); }
}
tabs(); load();
