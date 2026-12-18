import { boot, h, $, icon, avatar, api, state, send, on, toast, STATUS_TEXT, refreshFriends } from '/js/common.js';

const me = await boot({ auth: true });
$('#my-id').append(h('div', { class: 'id-box' }, h('span', {}, h('small', { class: 'muted', style: { font: '600 11px var(--body)', letterSpacing: '.12em', display: 'block', marginBottom: '4px' } }, 'DEINE SPIELER-ID'), me.pid),
  h('button', { class: 'btn btn-sm btn-icon', 'aria-label': 'Spieler-ID kopieren', onclick: () => navigator.clipboard?.writeText(me.pid).then(() => toast('Spieler-ID kopiert.')) }, icon('copy', 16))));

async function act(path, pid, okText) {
  try { await api('/friends/' + path, { method: 'POST', body: { pid } }); if (okText) toast(okText); await refreshFriends(); if ($('#q').value.trim().length >= 2) search(); }
  catch (e) { toast(e.message, 'error'); }
}
const row = (u, sub, ...acts) => h('div', { class: 'frow' }, avatar(u.char, 40, u.status),
  h('a', { class: 'who', href: '/profil?id=' + u.pid }, h('b', {}, u.name), h('small', {}, sub ?? `${u.pid} · Level ${u.level}`)), h('div', { class: 'acts' }, acts));
const empty = (title, text) => h('div', { class: 'empty' }, h('b', {}, title), text);

function render() {
  const { friends, incoming, outgoing } = state.friends, order = { party: 0, online: 0, ingame: 1, offline: 2 };
  $('#count').textContent = `${friends.filter((f) => f.status !== 'offline').length} von ${friends.length} online`;
  $('#friends').replaceChildren(...(friends.length ? [...friends].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name)).map((f) => row(f, `${STATUS_TEXT[f.status]} · ${f.pid}`,
    f.status !== 'offline' ? h('button', { class: 'btn btn-sm', onclick: () => send({ t: 'party:invite', pid: f.pid }) }, 'In Party einladen') : null,
    h('button', { class: 'btn btn-sm btn-icon', 'aria-label': f.name + ' entfernen', title: 'Aus der Freundesliste entfernen', onclick: () => { if (confirm(`${f.name} aus deiner Freundesliste entfernen?`)) act('remove', f.pid, `${f.name} wurde entfernt.`); } }, icon('x', 14))))
    : [empty('Noch niemand hier', 'Such oben nach einem Namen oder einer Spieler-ID.')]));
  $('#incoming').replaceChildren(...(incoming.length ? incoming.map((u) => row(u, null,
    h('button', { class: 'btn btn-sm btn-acc', onclick: () => act('accept', u.pid, `Du bist jetzt mit ${u.name} befreundet.`) }, 'Annehmen'),
    h('button', { class: 'btn btn-sm', onclick: () => act('decline', u.pid) }, 'Ablehnen'))) : [empty('Keine offenen Anfragen', 'Wenn dir jemand eine Anfrage schickt, steht sie hier.')]));
  $('#outgoing').replaceChildren(...(outgoing.length ? outgoing.map((u) => row(u, null, h('button', { class: 'btn btn-sm', onclick: () => act('cancel', u.pid) }, 'Zurückziehen'))) : [empty('Nichts unterwegs', 'Deine verschickten Anfragen erscheinen hier.')]));
}
async function search() {
  const q = $('#q').value.trim(), box = $('#results');
  if (q.length < 2) { box.replaceChildren(); return; }
  try {
    const { users } = await api('/users/search?q=' + encodeURIComponent(q));
    box.replaceChildren(...(users.length ? users.map((u) => row(u, null,
      u.relation === 'friend' ? h('span', { class: 'tag' }, 'Befreundet')
        : u.relation === 'outgoing' ? h('span', { class: 'tag' }, 'Angefragt')
          : u.relation === 'incoming' ? h('button', { class: 'btn btn-sm btn-acc', onclick: () => act('accept', u.pid, `Du bist jetzt mit ${u.name} befreundet.`) }, 'Annehmen')
            : h('button', { class: 'btn btn-sm btn-acc', onclick: () => act('request', u.pid, `Anfrage an ${u.name} verschickt.`) }, icon('plus', 15), 'Anfragen')))
      : [empty('Niemand gefunden', `Zu „${q}“ gibt es keinen Spieler. Prüf die Schreibweise oder die ID.`)]));
  } catch (e) { toast(e.message, 'error'); }
}
let timer;
$('#q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 250); });
$('#search').addEventListener('submit', (e) => { e.preventDefault(); search(); });
on('friends:data', render); on('presence', render);
render();
