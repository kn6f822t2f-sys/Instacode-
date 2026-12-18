import { boot, h, $, avatar, api, fmt, gangById, toast, STATUS_TEXT, xpProgress, send, icon } from '/js/common.js';

const me = await boot();
const pid = new URLSearchParams(location.search).get('id') || me?.pid;
const root = $('#profile');
async function load() {
  if (!pid) { location.replace('/login?next=/profil'); return; }
  try {
    const { user: u } = await api('/users/' + encodeURIComponent(pid));
    document.title = `${u.name} – REVIER`;
    const g = gangById(u.gang), xp = xpProgress(u.xp), s = u.stats;
    const act = async (path, ok) => { try { await api('/friends/' + path, { method: 'POST', body: { pid: u.pid } }); toast(ok); load(); } catch (e) { toast(e.message, 'error'); } };
    const actions = !me ? [h('a', { class: 'btn btn-acc', href: '/registrieren' }, 'Konto erstellen und anfragen')]
      : u.relation === 'self' ? [h('a', { class: 'btn', href: '/konto' }, icon('cog', 16), 'Konto verwalten'), h('a', { class: 'btn', href: '/arsenal' }, 'Arsenal')]
        : u.relation === 'friend' ? [u.status !== 'offline' ? h('button', { class: 'btn btn-acc', onclick: () => send({ t: 'party:invite', pid: u.pid }) }, 'In Party einladen') : null, h('button', { class: 'btn', onclick: () => confirm(`${u.name} aus deiner Freundesliste entfernen?`) && act('remove', 'Entfernt.') }, 'Freund entfernen')]
          : u.relation === 'outgoing' ? [h('button', { class: 'btn', onclick: () => act('cancel', 'Anfrage zurückgezogen.') }, 'Anfrage zurückziehen')]
            : u.relation === 'incoming' ? [h('button', { class: 'btn btn-acc', onclick: () => act('accept', `Du bist jetzt mit ${u.name} befreundet.`) }, 'Anfrage annehmen')]
              : [h('button', { class: 'btn btn-acc', onclick: () => act('request', 'Anfrage verschickt.') }, icon('plus', 16), 'Als Freund hinzufügen')];
    const stat = (v, label) => h('div', { class: 'panel stat' }, h('b', { class: 'num' }, v), h('span', {}, label));
    root.replaceChildren(
      h('section', { class: 'panel profile-head' }, avatar(u.char, 112, u.status),
        h('div', { style: { flex: 1, minWidth: '220px' } }, h('span', { class: 'tag' }, u.pid), h('h1', { style: { margin: '10px 0 8px' } }, u.name),
          h('div', { class: 'muted' }, h('i', { class: 'gang-dot', vars: { '--c': g.color } }), g.name, ' · ', STATUS_TEXT[u.status], ' · dabei seit ', new Date(u.created).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })),
          u.bio ? h('p', { style: { marginTop: '10px' } }, u.bio) : null,
          h('div', { style: { maxWidth: '360px', marginTop: '16px' } }, h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' } }, h('b', {}, 'Level ' + xp.level), h('span', { class: 'muted' }, fmt(u.xp) + ' XP')), h('div', { class: 'xp-bar' }, h('u', { vars: { '--v': xp.pct + '%' } })))),
        h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, actions)),
      h('div', { class: 'stat-grid', style: { marginTop: '18px' } },
        stat(fmt(s.kills), 'Kills'), stat((s.kills / Math.max(1, s.deaths)).toFixed(2), 'Kills pro Tod'), stat(fmt(s.wins), 'Siege'), stat(s.matches ? Math.round((s.wins / s.matches) * 100) + ' %' : '–', 'Siegquote'),
        stat(fmt(s.headshots), 'Kopfschüsse'), stat(fmt(s.captures), 'Reviere erobert'), stat(fmt(s.matches), 'Matches'), stat(Math.round(s.playtime / 60) + ' min', 'Spielzeit')));
  } catch (e) {
    root.replaceChildren(h('div', { class: 'panel empty', style: { padding: '70px 20px' } }, h('b', {}, 'Spieler nicht gefunden'), e.message, h('div', { style: { marginTop: '18px' } }, h('a', { class: 'btn btn-acc', href: '/freunde' }, 'Spieler suchen'))));
  }
}
load();
