import { boot, h, $, api } from '/js/common.js';
import { GANGS } from '/shared/data.js';
import { createStage } from '/js/preview3d.js';

const me = await boot({ socket: false });
const next = new URLSearchParams(location.search).get('next');
let target = '/lobby';
try { const u = new URL(next || '', location.origin); if (next && next.startsWith('/') && u.origin === location.origin) target = u.pathname + u.search + u.hash; } catch { /* bleibt /lobby */ }
if (me) location.replace(target);

const mode = $('main').dataset.mode, form = $('#form'), msg = $('#msg');
if (next) $('#swap').href += '?next=' + encodeURIComponent(next);
try { createStage($('#art'), { fov: 30, drag: false }).showLineup(['aylin', 'milo', 'nyx', 'bruno', 'kira']); } catch { /* ohne 3D geht es auch */ }

let gang = GANGS[Math.floor(Math.random() * GANGS.length)].id;
if (mode === 'register') {
  const box = $('#gangs');
  const draw = () => box.replaceChildren(...GANGS.map((g) => h('button', { type: 'button', role: 'radio', 'aria-checked': g.id === gang, class: g.id === gang ? 'on' : '', vars: { '--c': g.color }, onclick: () => { gang = g.id; draw(); } }, h('i', { class: 'gang-dot', vars: { '--c': g.color } }), g.name)));
  draw();
  const prog = () => { $('#s2').classList.toggle('on', $('#name').value.length >= 3 && $('#email').value.includes('@')); $('#s3').classList.toggle('on', $('#password').value.length >= 8); };
  form.addEventListener('input', prog);
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type=submit]'), label = btn.textContent;
  msg.classList.add('hidden');
  const d = Object.fromEntries(new FormData(form));
  btn.disabled = true; btn.textContent = mode === 'login' ? 'Melde an …' : 'Erstelle Konto …';
  try {
    await api(mode === 'login' ? '/login' : '/register', { method: 'POST', body: mode === 'login' ? d : { ...d, gang } });
    location.href = target;
  } catch (err) {
    msg.textContent = err.message; msg.classList.remove('hidden');
    btn.disabled = false; btn.textContent = label;
  }
});
