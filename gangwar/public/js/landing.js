import { boot, h, $, icon, avatar, api, fmt, gangById, observeReveal, state, xpProgress } from '/js/common.js';
import { WEAPONS, CHARACTERS, MODES, GANGS } from '/shared/data.js';
import { createStage } from '/js/preview3d.js';

const me = await boot();

// ---------- Hero ----------
const cta = (big) => me
  ? [h('a', { class: 'btn btn-acc ' + (big ? 'btn-lg' : ''), href: '/lobby' }, 'Zur Lobby'), h('a', { class: 'btn ' + (big ? 'btn-lg' : ''), href: '/arsenal' }, 'Arsenal ansehen')]
  : [h('a', { class: 'btn btn-acc ' + (big ? 'btn-lg' : ''), href: '/registrieren' }, 'Kostenlos spielen'), h('a', { class: 'btn ' + (big ? 'btn-lg' : ''), href: '/login' }, 'Anmelden')];
$('#hero-cta').append(...cta(true));
$('#cta-bottom').append(h('div', { style: { display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' } }, cta(true)));

const words = ['Gangwar', 'Reviere erobern', 'Party bis 5 Spieler', 'Sprachchat', '7 Waffen', '8 Figuren', 'Rangliste', 'Kein Download', 'Team-Deathmatch', 'Jeder gegen jeden'];
$('#ticker').append(...[...words, ...words].map((w) => h('span', {}, h('b', {}, '//'), w)));

try {
  const lineup = createStage($('#hero-canvas'), { fov: 30, drag: false });
  lineup.showLineup(undefined, innerWidth > 900 ? -2.6 : 0);
} catch (e) { console.warn('3D nicht verfügbar', e); }

function countUp(el, to) {
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / 900); el.textContent = fmt(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
api('/stats').then((s) => { countUp($('#st-online'), s.online); countUp($('#st-players'), s.players); countUp($('#st-matches'), s.matches); }).catch(() => {});

// ---------- Features ----------
const feats = [
  ['flag', 'Gangwar um drei Reviere', 'Containerhof, Kiosk-Platz und Werkstatt. Wer ein Revier hält, sammelt Punkte – wer alle hält, gewinnt schnell.'],
  ['bolt', 'Schnelles Movement', 'Sprinten, rutschen, springen, ducken. Die Steuerung reagiert sofort und belohnt, wer in Bewegung bleibt.'],
  ['target', 'Waffen mit Gewicht', 'Rückstoß, Streuung, Kopfschüsse und Schadensabfall auf Distanz. Zielen über Kimme, Rotpunkt oder Zielfernrohr.'],
  ['users', 'Party mit bis zu fünf', 'Lade Freunde ein oder gib deinen Party-Code weiter. Ihr landet zusammen im selben Team.'],
  ['mic', 'Sprachchat in der Party', 'Mikro an, losreden – direkt zwischen euren Browsern, in der Lobby und im Match.'],
  ['id', 'Freunde und Spieler-ID', 'Jedes Konto hat eine eigene ID. Such Spieler nach Name oder ID und sieh, wer gerade online ist.'],
];
$('#feat-grid').append(...feats.map(([ic, title, text], i) => h('article', { class: 'panel feat reveal', vars: { '--d': i * 0.06 + 's' } }, h('div', { class: 'ico' }, icon(ic, 22)), h('h3', {}, title), h('p', {}, text))));

// ---------- Modi ----------
const art = {
  gangwar: 'radial-gradient(500px 300px at 20% 10%, rgba(62,224,138,.55), transparent 60%), radial-gradient(500px 300px at 90% 30%, rgba(176,108,255,.55), transparent 60%), #15181e',
  tdm: 'radial-gradient(400px 300px at 80% 0%, rgba(255,77,90,.5), transparent 60%), #15181e',
  ffa: 'radial-gradient(400px 300px at 30% 0%, rgba(255,176,46,.5), transparent 60%), #15181e',
};
$('#mode-grid').append(...Object.values(MODES).map((m, i) => h('article', { class: 'panel mode-card reveal', vars: { '--art': art[m.id], '--d': i * 0.08 + 's' } },
  h('span', { class: 'tag ' + (i === 0 ? 'acc' : '') }, m.teams ? '5 gegen 5' : '8 Spieler'), h('h3', {}, m.name), h('p', {}, m.desc))));

// ---------- Waffen ----------
let stage = null;
try { stage = createStage($('#weapon-canvas')); } catch (e) { console.warn(e); }
const bar = (label, v, max, text) => h('div', { class: 'bar' }, h('span', {}, label), h('i', {}, h('u', { vars: { '--v': Math.round(Math.min(1, v / max) * 100) + '%' } })), h('span', {}, text ?? Math.round(v)));
function showWeapon(id) {
  const w = WEAPONS[id];
  document.querySelectorAll('#weapon-list .pick').forEach((b) => { b.classList.toggle('on', b.dataset.id === id); b.setAttribute('aria-selected', b.dataset.id === id); });
  stage?.showWeapon(id);
  $('#weapon-info').replaceChildren(
    h('span', { class: 'tag' }, w.cls), h('h3', {}, w.name), h('p', { class: 'muted' }, w.desc),
    bar('Schaden', w.dmg * w.pellets, 120), bar('Feuerrate', w.rpm, 900, w.rpm + '/min'), bar('Reichweite', w.range, 220, w.range + ' m'),
    bar('Kontrolle', 0.09 - w.recoil, 0.08, Math.round((1 - w.recoil / 0.09) * 100)), bar('Magazin', w.mag, 32, w.mag),
    h('div', { style: { marginTop: 'auto' } }, h('span', { class: 'tag' }, w.price ? fmt(w.price) + ' $ im Arsenal' : 'Von Anfang an dabei')));
}
$('#weapon-list').append(...Object.values(WEAPONS).map((w) => h('button', { class: 'pick', role: 'tab', 'data-id': w.id, onclick: () => showWeapon(w.id) }, h('span', {}, h('b', {}, w.name), h('small', {}, w.cls)))));
showWeapon('falke');

// ---------- Figuren ----------
$('#char-strip').append(...CHARACTERS.map((c, i) => h('div', { class: 'panel char-card reveal', vars: { '--c': c.accent, '--d': i * 0.05 + 's' }, title: c.bio }, avatar(c.id, 84), h('b', {}, c.name), h('small', {}, c.role))));

// ---------- Lobby: Vorschau oder echte Kurzansicht ----------
function mockLobby() {
  const slot = (c, name, st, cls) => h('div', { class: 'slot filled ' + (cls || '') }, avatar(c, 84), h('b', {}, name), h('small', {}, 'Level ' + (3 + name.length)), h('span', { class: 'state ' + st[1] }, st[0]));
  const friend = (c, name, status, text) => h('div', { class: 'frow' }, avatar(c, 36, status), h('div', { class: 'who' }, h('b', {}, name), h('small', {}, text)), h('div', { class: 'acts' }, h('span', { class: 'btn btn-sm' }, 'Einladen')));
  return h('div', { class: 'lobby', 'aria-hidden': 'true', inert: true },
    h('div', { class: 'lobby-col' }, h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Modus')),
      h('div', { class: 'mode-pick' }, Object.values(MODES).map((m, i) => h('div', { class: 'mode-opt ' + (i ? '' : 'on') }, h('b', {}, m.name), h('small', {}, m.desc)))))),
    h('div', { class: 'lobby-col' }, h('div', { class: 'panel party-stage' },
      h('div', { class: 'party-top' }, h('h3', {}, 'Deine Party'), h('span', { class: 'chip' }, 'Party-Code ', h('b', {}, '7F3A9C'))),
      h('div', { class: 'slots' }, slot('milo', 'Du', ['Anführer', 'lead'], 'me'), slot('aylin', 'Sturmkind', ['Bereit', 'ready']), slot('nyx', 'Schatten', ['Bereit', 'ready']), h('div', { class: 'slot' }, icon('plus', 26), 'Einladen'), h('div', { class: 'slot' }, icon('plus', 26), 'Einladen')),
      h('div', { class: 'play-row' }, h('span', { class: 'btn btn-acc play-btn' }, 'Spielen')))),
    h('div', { class: 'lobby-col' }, h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h3', {}, 'Freunde')),
      h('div', { class: 'flist' }, friend('bruno', 'Hafenkönig', 'online', 'Online'), friend('kira', 'NullEins', 'ingame', 'Im Match'), friend('dante', 'Kurier', 'online', 'Online'), friend('vera', 'Rotlicht', 'offline', 'Offline')))));
}
const wrap = $('#lobby-wrap');
if (!me) {
  wrap.classList.add('locked');
  wrap.append(mockLobby(), h('div', { class: 'lock-over' }, h('div', { class: 'lock-card' },
    h('div', { class: 'lock-ico' }, icon('lock', 26)),
    h('h3', {}, 'Lobby gesperrt'),
    h('p', {}, 'Mit einem Konto schaltest du Lobby, Party, Sprachchat, Freundesliste und deinen Fortschritt frei.'),
    h('a', { class: 'unlock-bar', href: '/registrieren' }, 'Konto erstellen und freischalten'),
    h('div', { class: 'unlock-steps' }, h('span', {}, h('b', {}, '1'), 'Name wählen'), h('span', {}, h('b', {}, '2'), 'Gang aussuchen'), h('span', {}, h('b', {}, '3'), 'Losspielen')),
    h('p', { style: { margin: '16px 0 0', fontSize: '14px' } }, 'Schon dabei? ', h('a', { href: '/login', style: { color: 'var(--acc)', fontWeight: 600 } }, 'Anmelden')))));
} else {
  $('#lobby-title').textContent = 'Deine Lobby ist offen';
  $('#lobby-sub').textContent = 'Du bist angemeldet. Von hier geht es direkt in die Party und ins Match.';
  const xp = xpProgress(me.xp), g = gangById(me.gang);
  const live = h('div', { class: 'panel party-stage', style: { minHeight: '0' } },
    h('div', { class: 'party-top' },
      h('div', { style: { display: 'flex', gap: '16px', alignItems: 'center' } }, avatar(me.char, 72, 'online'),
        h('div', {}, h('h3', { style: { fontSize: '34px' } }, me.name), h('div', { class: 'muted' }, h('i', { class: 'gang-dot', vars: { '--c': g.color } }), g.name, ' · Level ', xp.level))),
      h('div', { class: 'id-box', title: 'Deine Spieler-ID' }, me.pid)),
    h('div', { style: { margin: '22px 0', position: 'relative' } }, h('div', { class: 'xp-bar' }, h('u', { vars: { '--v': xp.pct + '%' } })), h('div', { class: 'hint', style: { marginTop: '8px' } }, `Noch ${fmt(xp.need)} XP bis Level ${xp.level + 1}`)),
    h('div', { class: 'play-row' }, h('a', { class: 'btn btn-acc play-btn', href: '/lobby' }, 'Lobby öffnen'), h('a', { class: 'btn btn-lg', href: '/freunde' }, icon('users'), 'Freunde', h('span', { class: 'badge ' + (me.requests ? '' : 'hidden') }, me.requests))));
  wrap.append(live);
}

// ---------- Rangliste ----------
api('/leaderboard').then(({ users, gangs }) => {
  const top = users.slice(0, 5);
  $('#lb-top').replaceChildren(top.length ? h('table', { class: 'table' }, h('tbody', {}, top.map((u, i) => h('tr', {},
    h('td', { class: 'rank r' + (i + 1) }, i + 1),
    h('td', {}, h('a', { class: 'player-cell', href: '/profil?id=' + u.pid }, avatar(u.char, 32), u.name)),
    h('td', { class: 'r muted' }, 'Level ' + u.level), h('td', { class: 'r' }, fmt(u.kills) + ' Kills')))))
    : h('div', { class: 'empty' }, h('b', {}, 'Noch ist alles offen'), 'Spiel das erste Match und steh ganz oben.'));
  const max = Math.max(1, ...gangs.map((g) => g.kills));
  $('#lb-gangs').replaceChildren(...gangs.map((g) => { const gg = GANGS.find((x) => x.id === g.id); return h('div', { class: 'frow' }, h('i', { class: 'gang-dot', vars: { '--c': gg.color }, style: { width: '14px', height: '14px' } }),
    h('div', { class: 'who' }, h('b', {}, gg.name), h('div', { class: 'xp-bar', style: { marginTop: '6px' } }, h('u', { vars: { '--v': Math.round((g.kills / max) * 100) + '%' }, style: { background: gg.color } }))),
    h('div', { class: 'r num', style: { textAlign: 'right', fontSize: '13px' } }, h('b', {}, fmt(g.kills)), h('div', { class: 'muted' }, g.members + ' Mitgl.'))); }));
}).catch(() => {});

// ---------- Steuerung ----------
const keys = [['Laufen', ['W', 'A', 'S', 'D']], ['Sprinten', ['Shift']], ['Springen', ['Leertaste']], ['Ducken / Rutschen', ['C']], ['Schießen', ['Linke Maustaste']], ['Zielen', ['Rechte Maustaste']], ['Nachladen', ['R']], ['Waffe wechseln', ['1', '2', 'Mausrad']], ['Punktestand', ['Tab']], ['Chat', ['Enter']], ['Mikro stumm', ['V']], ['Menü', ['Esc']]];
$('#keys').append(...keys.map(([label, ks]) => h('div', {}, h('span', {}, label), h('span', { style: { display: 'flex', gap: '5px' } }, ks.map((k) => h('kbd', {}, k))))));
observeReveal();
