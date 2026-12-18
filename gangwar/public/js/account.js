import { boot, h, $, api, toast, state, updateNavMe, fmt } from '/js/common.js';
import { GANGS } from '/shared/data.js';

await boot({ auth: true });
const root = $('#account');
const field = (label, input, hint) => h('div', { class: 'field' }, h('label', { for: input.id }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
const msgBox = () => h('div', { class: 'form-msg hidden', role: 'alert' });
const show = (box, text, ok) => { box.textContent = text; box.classList.toggle('ok', !!ok); box.classList.remove('hidden'); };
async function submit(e, box, fn, okText) {
  e.preventDefault(); box.classList.add('hidden');
  const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
  try { await fn(Object.fromEntries(new FormData(e.target))); show(box, okText, true); } catch (err) { show(box, err.message); }
  btn.disabled = false;
}
function render() {
  const u = state.me;
  let gang = u.gang;
  const m1 = msgBox(), m2 = msgBox(), m3 = msgBox(), m4 = msgBox();
  const gangBox = h('div', { class: 'gang-pick', role: 'radiogroup', 'aria-label': 'Gang' });
  const drawGangs = () => gangBox.replaceChildren(...GANGS.map((g) => h('button', { type: 'button', role: 'radio', 'aria-checked': g.id === gang, class: g.id === gang ? 'on' : '', vars: { '--c': g.color }, onclick: () => { gang = g.id; drawGangs(); } }, h('i', { class: 'gang-dot', vars: { '--c': g.color } }), g.name)));
  drawGangs();
  const s = u.settings;
  const range = (id, min, max, step, val, fmtv) => { const out = h('b', { class: 'num' }, fmtv(val)); const inp = h('input', { type: 'range', id, name: id, min, max, step, value: val, oninput: (e) => { out.textContent = fmtv(+e.target.value); } }); return [inp, out]; };
  const [sens, sensO] = range('sens', 0.2, 3, 0.05, s.sens, (v) => v.toFixed(2));
  const [fov, fovO] = range('fov', 60, 110, 1, s.fov, (v) => v + '°');
  const [vol, volO] = range('volume', 0, 1, 0.05, s.volume, (v) => Math.round(v * 100) + ' %');
  const rangeField = (label, inp, out) => h('div', { class: 'field' }, h('label', { for: inp.id, style: { display: 'flex', justifyContent: 'space-between' } }, label, out), inp);
  root.replaceChildren(
    h('div', { class: 'grid' },
      h('form', { class: 'panel panel-pad grid', onsubmit: (e) => submit(e, m1, async (d) => { state.me = (await api('/me', { method: 'PATCH', body: { ...d, gang } })).me; updateNavMe(); }, 'Gespeichert.') },
        h('h3', {}, 'Profil'), m1,
        field('Spielername', h('input', { class: 'input', id: 'name', name: 'name', value: u.name, minlength: 3, maxlength: 16, required: true })),
        field('E-Mail', h('input', { class: 'input', id: 'email', name: 'email', type: 'email', value: u.email, required: true, autocomplete: 'email' })),
        field('Über dich', h('textarea', { class: 'input', id: 'bio', name: 'bio', rows: 2, maxlength: 120 }, u.bio), 'Steht auf deinem Profil. Höchstens 120 Zeichen.'),
        h('div', { class: 'field' }, h('label', {}, 'Gang'), gangBox),
        h('div', {}, h('button', { class: 'btn btn-acc', type: 'submit' }, 'Speichern'))),
      h('form', { class: 'panel panel-pad grid', onsubmit: (e) => submit(e, m2, async (d) => { state.me = (await api('/me', { method: 'PATCH', body: { settings: { sens: +d.sens, fov: +d.fov, volume: +d.volume, quality: d.quality } } })).me; }, 'Einstellungen gespeichert.') },
        h('h3', {}, 'Spieleinstellungen'), m2,
        rangeField('Maus-Empfindlichkeit', sens, sensO), rangeField('Sichtfeld', fov, fovO), rangeField('Lautstärke', vol, volO),
        field('Grafik', h('select', { class: 'input', id: 'quality', name: 'quality' }, h('option', { value: 'high', selected: s.quality === 'high' }, 'Hoch – Schatten, Leuchteffekte'), h('option', { value: 'low', selected: s.quality === 'low' }, 'Niedrig – für schwächere Rechner'))),
        h('div', {}, h('button', { class: 'btn btn-acc', type: 'submit' }, 'Speichern')))),
    h('div', { class: 'grid' },
      h('section', { class: 'panel panel-pad grid' }, h('h3', {}, 'Dein Konto'),
        h('div', { class: 'id-box' }, h('span', {}, u.pid), h('button', { class: 'btn btn-sm', onclick: () => navigator.clipboard?.writeText(u.pid).then(() => toast('Spieler-ID kopiert.')) }, 'Kopieren')),
        h('div', { class: 'kv' }, h('span', {}, 'Dabei seit'), h('b', {}, new Date(u.created).toLocaleDateString('de-DE')), h('span', {}, 'Guthaben'), h('b', {}, fmt(u.cash) + ' $'), h('span', {}, 'Erfahrung'), h('b', {}, fmt(u.xp) + ' XP')),
        h('button', { class: 'btn', onclick: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.href = '/'; } }, 'Abmelden')),
      h('form', { class: 'panel panel-pad grid', onsubmit: (e) => submit(e, m3, async (d) => { await api('/me/password', { method: 'POST', body: d }); e.target.reset(); }, 'Passwort geändert. Andere Geräte wurden abgemeldet.') },
        h('h3', {}, 'Passwort ändern'), m3,
        field('Aktuelles Passwort', h('input', { class: 'input', id: 'current', name: 'current', type: 'password', autocomplete: 'current-password', required: true })),
        field('Neues Passwort', h('input', { class: 'input', id: 'next', name: 'next', type: 'password', autocomplete: 'new-password', minlength: 8, required: true }), 'Mindestens 8 Zeichen.'),
        h('div', {}, h('button', { class: 'btn', type: 'submit' }, 'Passwort ändern'))),
      h('form', { class: 'panel panel-pad grid', style: { borderColor: 'rgba(255,77,90,.3)' }, onsubmit: (e) => { if (!confirm('Konto wirklich löschen? Fortschritt, Freunde und Statistik sind danach weg.')) return e.preventDefault(); submit(e, m4, async (d) => { await api('/me', { method: 'DELETE', body: d }); location.href = '/'; }, 'Konto gelöscht.'); } },
        h('h3', {}, 'Konto löschen'), h('p', { class: 'muted' }, 'Dein Fortschritt, deine Freundesliste und deine Statistik werden endgültig entfernt.'), m4,
        field('Passwort zur Bestätigung', h('input', { class: 'input', id: 'delpw', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
        h('div', {}, h('button', { class: 'btn btn-red', type: 'submit' }, 'Konto endgültig löschen')))));
}
render();
