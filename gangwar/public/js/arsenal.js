import { boot, h, $, api, toast, state, fmt, avatar, updateNavMe } from '/js/common.js';
import { WEAPONS, CHARACTERS } from '/shared/data.js';
import { createStage } from '/js/preview3d.js';

await boot({ auth: true });
let tab = 'weapons', sel = state.me.loadout.primary;
let stage = null;
try { stage = createStage($('#stage')); } catch (e) { console.warn(e); }
const bar = (label, v, max, text) => h('div', { class: 'bar' }, h('span', {}, label), h('i', {}, h('u', { vars: { '--v': Math.round(Math.max(0, Math.min(1, v / max)) * 100) + '%' } })), h('span', {}, text ?? Math.round(v)));

function tabs() {
  $('#tabs').replaceChildren(...[['weapons', 'Waffen'], ['chars', 'Figuren']].map(([id, label]) => h('button', { role: 'tab', 'aria-selected': tab === id, class: tab === id ? 'on' : '', onclick: () => { tab = id; sel = id === 'weapons' ? state.me.loadout.primary : state.me.char; render(); } }, label)));
}
async function buy(type, id, name, price) {
  if (!confirm(`${name} für ${fmt(price)} $ freischalten?`)) return;
  try { state.me = (await api('/shop/buy', { method: 'POST', body: { type, id } })).me; toast(`${name} gehört jetzt dir.`); updateNavMe(); render(); }
  catch (e) { toast(e.message, 'error'); }
}
async function patch(body, ok) {
  try { state.me = (await api('/me', { method: 'PATCH', body })).me; toast(ok); updateNavMe(); render(); } catch (e) { toast(e.message, 'error'); }
}
function render() {
  tabs();
  const u = state.me;
  if (tab === 'weapons') {
    const equipped = (id) => u.loadout.primary === id || u.loadout.secondary === id;
    $('#items').replaceChildren(...['primary', 'secondary'].flatMap((slot) => [
      h('div', { class: 'eyebrow', style: { margin: '8px 4px 4px' } }, slot === 'primary' ? 'Hauptwaffen' : 'Zweitwaffen'),
      ...Object.values(WEAPONS).filter((w) => w.slot === slot).map((w) => { const own = u.owned.weapons.includes(w.id); return h('button', { class: 'item ' + (sel === w.id ? 'on' : ''), onclick: () => { sel = w.id; render(); } },
        h('b', {}, w.name), h('small', {}, w.cls), h('span', { class: 'st ' + (equipped(w.id) ? 'eq' : own ? '' : 'price') }, equipped(w.id) ? 'Ausgerüstet' : own ? 'Im Besitz' : fmt(w.price) + ' $')); })]));
    const w = WEAPONS[sel] || WEAPONS[u.loadout.primary], own = u.owned.weapons.includes(w.id);
    stage?.showWeapon(w.id);
    $('#info').replaceChildren(h('span', { class: 'tag' }, w.cls), h('h3', {}, w.name), h('p', { class: 'muted' }, w.desc),
      bar('Schaden', w.dmg * w.pellets, 120), bar('Feuerrate', w.rpm, 900, w.rpm + '/min'), bar('Reichweite', w.range, 220, w.range + ' m'), bar('Kontrolle', 0.09 - w.recoil, 0.08, Math.round((1 - w.recoil / 0.09) * 100)), bar('Magazin', w.mag, 32, w.mag), bar('Nachladen', 3.2 - w.reload, 2, w.reload.toFixed(1) + ' s'),
      h('div', { style: { marginTop: 'auto', display: 'grid', gap: '8px' } },
        equipped(w.id) ? h('button', { class: 'btn', disabled: true }, 'Ausgerüstet')
          : own ? h('button', { class: 'btn btn-acc', onclick: () => patch({ loadout: { [w.slot]: w.id } }, `${w.name} ist jetzt deine ${w.slot === 'primary' ? 'Hauptwaffe' : 'Zweitwaffe'}.`) }, 'Ausrüsten')
            : h('button', { class: 'btn btn-acc', disabled: u.cash < w.price, onclick: () => buy('weapon', w.id, w.name, w.price) }, `Freischalten · ${fmt(w.price)} $`),
        !own && u.cash < w.price ? h('span', { class: 'hint' }, `Dir fehlen noch ${fmt(w.price - u.cash)} $. Ein gewonnenes Match bringt etwa 600–1.200 $.`) : null));
  } else {
    $('#items').replaceChildren(...CHARACTERS.map((c) => { const own = u.owned.chars.includes(c.id); return h('button', { class: 'item ' + (sel === c.id ? 'on' : ''), onclick: () => { sel = c.id; render(); } },
      h('b', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, avatar(c.id, 34), c.name), h('small', {}, c.role), h('span', { class: 'st ' + (u.char === c.id ? 'eq' : own ? '' : 'price') }, u.char === c.id ? 'Aktiv' : own ? 'Im Besitz' : fmt(c.price) + ' $')); }));
    const c = CHARACTERS.find((x) => x.id === sel) || CHARACTERS[0], own = u.owned.chars.includes(c.id);
    stage?.showCharacter(c.id, u.loadout.primary);
    $('#info').replaceChildren(h('span', { class: 'tag' }, c.role), h('h3', {}, c.name), h('p', { class: 'muted' }, c.bio),
      h('p', { class: 'hint' }, 'Figuren sind rein optisch. Tempo, Leben und Trefferzonen sind für alle gleich.'),
      h('div', { style: { marginTop: 'auto', display: 'grid', gap: '8px' } },
        u.char === c.id ? h('button', { class: 'btn', disabled: true }, 'Aktive Figur')
          : own ? h('button', { class: 'btn btn-acc', onclick: () => patch({ char: c.id }, `Du spielst jetzt als ${c.name}.`) }, 'Auswählen')
            : h('button', { class: 'btn btn-acc', disabled: u.cash < c.price, onclick: () => buy('char', c.id, c.name, c.price) }, `Freischalten · ${fmt(c.price)} $`),
        !own && u.cash < c.price ? h('span', { class: 'hint' }, `Dir fehlen noch ${fmt(c.price - u.cash)} $.`) : null));
  }
}
render();
