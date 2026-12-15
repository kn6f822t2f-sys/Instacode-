// instantcharge – Oberfläche (ohne Fremdbibliotheken)
const V = new URL(import.meta.url).searchParams.get('v') || '';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const nf = (min, max) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max });
export function eur(v, digits) {
  if (v == null || !Number.isFinite(+v)) return '–';
  const d = digits ?? (Math.abs(v) < 1 ? 4 : 2);
  return nf(d, d).format(v) + ' €';
}
export const num = (v, d = 8) => (v == null || !Number.isFinite(+v) ? '–' : nf(0, d).format(v));
export const pct = (v, d = 2) => (v == null || !Number.isFinite(+v) ? '–' : (v > 0 ? '+' : '') + nf(d, d).format(v) + ' %');
export const date = (ts, time = true) => (ts ? new Intl.DateTimeFormat('de-DE', time ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(new Date(ts)) : '–');
const compact = (v) => (v == null ? '–' : new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 1 }).format(v) + ' €');

export async function api(path, data) {
  const opts = data === undefined
    ? { headers: { 'X-Instantcharge': '1' }, cache: 'no-store' }
    : { method: 'POST', headers: { 'X-Instantcharge': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
  let res;
  try { res = await fetch(path, opts); } catch { throw Object.assign(new Error('Keine Verbindung. Bitte prüfe dein Internet.'), { status: 0 }); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(j.error || 'Das hat nicht geklappt.'), { status: res.status });
  return j;
}

export function toast(text) {
  $('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 3600);
}

const ICON = {
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  arrow: '<svg class="arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  star: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.6 2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5-4.8-4.5 6.5-.8z"/></svg>',
  eye: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  bank: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18M12 3l9 5H3z"/></svg>',
  shield: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
  bolt: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  chart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/></svg>',
  user: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
};
export { ICON };

export const st = { coins: [], user: undefined, site: { company: {} }, coinsAt: 0 };
const coin = (sym) => st.coins.find((c) => c.sym === sym);
const coinImg = (sym) => `/coins/${String(sym).toLowerCase()}.png`;
export function coinCell(c, withName = true) {
  return `<span class="coin"><img src="${coinImg(c.sym)}" alt="" width="34" height="34" loading="lazy"><span>${withName ? `<b>${esc(c.name)}</b><br>` : ''}<span class="sym">${esc(c.sym)}</span></span></span>`;
}

async function loadCoins() {
  try { const r = await api('/api/coins'); st.coins = r.coins; st.coinsAt = Date.now(); document.dispatchEvent(new Event('coins')); } catch { /* später erneut */ }
}

// ---------- Diagramme ----------

export function sparkline(values, up) {
  if (!values?.length) return '<svg class="spark"></svg>';
  const w = 120, h = 36, min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? '#0b8a4c' : '#c9302c'}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

// Fläche mit Hover-Anzeige; points = [[sekunden|ms, wert], ...]
export function areaChart(svg, points, { tip, ms = false, color } = {}) {
  if (!points?.length) { svg.innerHTML = ''; return; }
  const W = svg.clientWidth || 800, H = svg.clientHeight || 300;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const vals = points.map((p) => p[1]);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || Math.abs(max) * 0.01 || 1;
  const pad = 14;
  const x = (i) => (i / (points.length - 1 || 1)) * W;
  const y = (v) => pad + (1 - (v - min) / span) * (H - pad * 2);
  const up = vals.at(-1) >= vals[0];
  const col = color || (up ? '#0b8a4c' : '#c9302c');
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  const gid = 'g' + Math.random().toString(36).slice(2, 8);
  svg.innerHTML = `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".18"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}L${W},${H}L0,${H}Z" fill="url(#${gid})"/>
    <path d="${line}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" class="draw"/>
    <line class="hx" x1="0" x2="0" y1="0" y2="${H}" stroke="#13131333" stroke-dasharray="3 3" visibility="hidden"/>
    <circle class="hd" r="5" fill="#fff" stroke="${col}" stroke-width="2.5" visibility="hidden"/>`;
  const hx = svg.querySelector('.hx'), hd = svg.querySelector('.hd');
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1))));
    const px = x(i), py = y(points[i][1]);
    hx.setAttribute('x1', px); hx.setAttribute('x2', px); hd.setAttribute('cx', px); hd.setAttribute('cy', py);
    hx.setAttribute('visibility', 'visible'); hd.setAttribute('visibility', 'visible');
    tip?.(points[i], i);
  };
  svg.onpointermove = move;
  svg.onpointerdown = move;
  svg.onpointerleave = () => { hx.setAttribute('visibility', 'hidden'); hd.setAttribute('visibility', 'hidden'); tip?.(null); };
  return { up, first: vals[0], last: vals.at(-1), ms };
}

// ---------- Fenster ----------

export function modal(html, { wide = false, onClose } = {}) {
  const layer = $('#layer');
  layer.innerHTML = `<div class="overlay"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const prev = document.activeElement;
  document.body.style.overflow = 'hidden';
  const close = () => {
    layer.innerHTML = '';
    document.body.style.overflow = '';
    document.removeEventListener('keydown', key);
    onClose?.();
    prev?.focus?.();
  };
  const key = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  $('.overlay', layer).addEventListener('click', (e) => { if (e.target.classList.contains('overlay')) close(); });
  $$('[data-close]', layer).forEach((b) => b.addEventListener('click', close));
  setTimeout(() => ($('[autofocus]', layer) || $('.x', layer))?.focus(), 30);
  return { el: $('.modal', layer), close };
}

// ---------- Handelsbox ----------

function tradeHtml() {
  return `<div class="trade">
    <div class="seg" role="tablist"><span class="pill"></span><button role="tab" data-side="buy">Kaufen</button><button role="tab" data-side="sell">Verkaufen</button></div>
    <div class="field">
      <label for="amt" class="amt-label">Du zahlst</label>
      <div class="field-row"><input id="amt" inputmode="decimal" autocomplete="off" aria-describedby="qbox"><span class="unit muted"></span></div>
    </div>
    <div class="quick"></div>
    <div class="field">
      <label>Kryptowährung</label>
      <div class="field-row" style="justify-content:space-between"><button class="select" type="button" aria-haspopup="listbox"></button><span class="muted small price-now num"></span></div>
    </div>
    <div class="qbox" id="qbox" aria-live="polite"></div>
    <button class="btn btn-orange btn-lg btn-block go" type="button">Weiter zur Zahlung ${ICON.arrow}</button>
    <p class="note">Abwicklung, Identitätsprüfung und Zahlung laufen bei DFX AG (Schweiz). Dort entsteht dein Vertrag. Kryptowährungen schwanken stark. Ein Totalverlust ist möglich.</p>
  </div>`;
}

export function mountTrade(root, opts = {}) {
  root.innerHTML = tradeHtml();
  const s = { buy: opts.buy !== false, sym: opts.sym || 'BTC', amount: opts.amount || (opts.buy === false ? '' : '250'), seq: 0, quote: null };
  const el = (q) => root.querySelector(q);
  const tradeable = () => st.coins.filter((c) => (s.buy ? c.buy : c.sell));
  let timer;

  function render() {
    const seg = el('.seg');
    seg.classList.toggle('right', !s.buy);
    $$('.seg button', root).forEach((b) => { const on = (b.dataset.side === 'buy') === s.buy; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (!tradeable().some((c) => c.sym === s.sym) && tradeable().length) s.sym = tradeable()[0].sym;
    const c = coin(s.sym) || { sym: s.sym, name: s.sym };
    el('.amt-label').textContent = s.buy ? 'Du zahlst' : 'Du verkaufst';
    el('.unit').textContent = s.buy ? 'EUR' : c.sym;
    el('#amt').value = s.amount;
    el('#amt').placeholder = s.buy ? '250' : '0,01';
    el('.select').innerHTML = `<img src="${coinImg(c.sym)}" alt="">${esc(c.name)} <span class="muted">${esc(c.sym)}</span>${ICON.down}`;
    el('.price-now').textContent = c.price ? '1 ' + c.sym + ' ≈ ' + eur(c.price) : '';
    el('.quick').innerHTML = s.buy ? [50, 100, 250, 500, 1000].map((v) => `<button type="button" data-v="${v}">${v} €</button>`).join('') : '';
    el('.go').innerHTML = (s.buy ? 'Weiter zur Zahlung ' : 'Weiter zum Verkauf ') + ICON.arrow;
  }

  function amountValue() {
    const v = Number(String(s.amount).replace(/\s/g, '').replace(/\./g, (m, i, str) => (str.includes(',') ? '' : m)).replace(',', '.'));
    return Number.isFinite(v) ? v : 0;
  }

  async function requote() {
    const id = ++s.seq;
    const box = el('.qbox');
    const amount = amountValue();
    s.quote = null;
    if (!(amount > 0)) { box.innerHTML = `<span class="muted">Betrag eingeben, dann siehst du sofort, was du ${s.buy ? 'bekommst' : 'ausgezahlt bekommst'}, mit allen Gebühren.</span>`; return; }
    box.innerHTML = '<div class="skeleton" style="width:60%"></div><br><div class="skeleton" style="width:40%"></div>';
    try {
      const q = await api('/api/quote', { symbol: s.sym, buy: s.buy, amount });
      if (id !== s.seq) return;
      s.quote = q;
      if (q.status === 'unavailable') { box.innerHTML = '<span class="muted">Für diese Auswahl gerade nicht verfügbar.</span>'; return; }
      if (q.status !== 'ok') {
        box.innerHTML = `<span class="down">${s.buy ? `Bitte zwischen ${eur(q.min, 0)} und ${eur(Math.min(q.max, 1e6), 0)} wählen.` : `Mindestens ${num(q.min, 6)} ${esc(s.sym)} verkaufen.`}</span>`;
        return;
      }
      box.innerHTML = s.buy
        ? `<div class="qline"><span>Du erhältst ungefähr</span><b class="qbig num">${num(q.receive, 8)} ${esc(s.sym)}</b></div>
           <div class="qline muted"><span>Gebühren gesamt</span><span class="num">${eur(q.fee)}</span></div>
           <div class="qline muted"><span>Kurs inkl. Gebühren</span><span class="num">${eur(q.amount / q.receive)}</span></div>`
        : `<div class="qline"><span>Du erhältst ungefähr</span><b class="qbig num">${eur(q.receive)}</b></div>
           <div class="qline muted"><span>Gebühren gesamt</span><span class="num">${eur(q.fee)}</span></div>
           <div class="qline muted"><span>Kurs nach Gebühren</span><span class="num">${eur(q.rate)}</span></div>`;
    } catch (e) {
      if (id === s.seq) box.innerHTML = `<span class="down">${esc(e.message)}</span>`;
    }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(requote, 380); };

  root.addEventListener('click', async (e) => {
    const side = e.target.closest('[data-side]');
    if (side) { const buy = side.dataset.side === 'buy'; if (buy !== s.buy) { s.buy = buy; s.amount = buy ? '250' : ''; render(); requote(); } return; }
    const q = e.target.closest('.quick button');
    if (q) { s.amount = q.dataset.v; render(); requote(); return; }
    if (e.target.closest('.select')) return openPicker(el('.select'), tradeable(), s.sym, (sym) => { s.sym = sym; render(); requote(); });
    if (e.target.closest('.go')) return go();
  });
  el('#amt').addEventListener('input', (e) => { s.amount = e.target.value.replace(/[^\d.,]/g, '').slice(0, 14); if (e.target.value !== s.amount) e.target.value = s.amount; later(); });
  el('#amt').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });

  async function go() {
    const btn = el('.go');
    if (!s.quote || s.quote.status !== 'ok') { await requote(); if (!s.quote || s.quote.status !== 'ok') return el('#amt').focus(); }
    btn.disabled = true;
    const html = btn.innerHTML;
    btn.innerHTML = '<span class="spin"></span>';
    try {
      const r = await api('/api/checkout', { symbol: s.sym, buy: s.buy, amount: amountValue() });
      openCheckout(r, s.buy);
    } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.innerHTML = html; }
  }

  const onCoins = () => {
    const c = coin(s.sym);
    if (!c) return;
    el('.price-now').textContent = c.price ? '1 ' + c.sym + ' ≈ ' + eur(c.price) : '';
  };
  document.addEventListener('coins', onCoins);
  render();
  requote();
  return { set(sym) { s.sym = sym; render(); requote(); }, destroy() { document.removeEventListener('coins', onCoins); } };
}

function openPicker(anchor, list, current, pick) {
  $('.picker')?.remove();
  const box = document.createElement('div');
  box.className = 'picker card';
  box.setAttribute('role', 'listbox');
  box.innerHTML = list.map((c) => `<button type="button" role="option" data-sym="${esc(c.sym)}" class="${c.sym === current ? 'on' : ''}" aria-selected="${c.sym === current}">${coinCell(c)}<span class="num small">${eur(c.price)}</span></button>`).join('');
  document.body.append(box);
  const r = anchor.getBoundingClientRect();
  const top = r.bottom + window.scrollY + 8;
  box.style.top = top + 'px';
  box.style.left = Math.max(12, Math.min(r.left + window.scrollX, window.innerWidth - box.offsetWidth - 12)) + 'px';
  box.querySelector('.on, button')?.focus();
  const off = (e) => { if (!box.contains(e.target)) { box.remove(); document.removeEventListener('pointerdown', off, true); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { box.remove(); anchor.focus(); } });
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-sym]'); if (b) { box.remove(); document.removeEventListener('pointerdown', off, true); pick(b.dataset.sym); anchor.focus(); } });
}

function openCheckout(r, buy) {
  let reported = false;
  const m = modal(`<div class="modal-head"><div><b>${buy ? 'Kauf' : 'Verkauf'} bei DFX</b><div class="tiny muted">Auftrag ${esc(r.id)} · Betrag und Gebühren im Fenster prüfen</div></div><button class="x" data-close aria-label="Schließen">×</button></div>
    <iframe src="${esc(r.url)}" title="DFX Kasse" allow="clipboard-write; payment" referrerpolicy="strict-origin-when-cross-origin"></iframe>`, {
    wide: true,
    onClose: () => { window.removeEventListener('message', onMsg); if (!reported) toast('Kasse geschlossen. Schon erteilte Aufträge bleiben bei DFX bestehen.'); },
  });
  const frame = $('iframe', m.el);
  function onMsg(e) {
    if (e.origin !== 'https://app.dfx.swiss' || e.source !== frame.contentWindow) return;
    const d = e.data;
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    if (d.type === 'cancel') { api(`/api/orders/${r.id}/event`, { type: 'cancel' }).catch(() => {}); reported = true; m.close(); toast('Vorgang abgebrochen.'); return; }
    if (d.type === (buy ? 'buy' : 'sell')) {
      const uid = d[d.type]?.uid;
      const done = d.isComplete === true;
      api(`/api/orders/${r.id}/event`, { type: done ? 'complete' : 'pending', uid }).catch(() => {});
      if (done) { reported = true; toast('Danke! DFX hat den Abschluss gemeldet. Den Beleg bekommst du von DFX.'); }
    }
  }
  window.addEventListener('message', onMsg);
}

// ---------- Rahmen ----------

const NAV = [['/kurse', 'Kurse'], ['/kaufen', 'Kaufen'], ['/verkaufen', 'Verkaufen'], ['/gebuehren', 'Gebühren'], ['/hilfe', 'Hilfe'], ['/unternehmen', 'Unternehmen']];

function header() {
  const u = st.user;
  $('#top').innerHTML = `${st.site.banner ? `<div class="banner">${esc(st.site.banner)}</div>` : ''}
  <header class="hdr"><div class="wrap">
    <a class="logo" href="/" data-link aria-label="instantcharge Startseite"><img src="/instantcharge.svg" alt="" width="26" height="27">instantcharge</a>
    <nav class="nav" aria-label="Hauptmenü">${NAV.map(([h, t]) => `<a href="${h}" data-link>${t}</a>`).join('')}</nav>
    <div class="hdr-right">
      ${u ? `<a class="btn btn-line btn-sm" href="/konto" data-link>${ICON.user.replace('22', '18').replace('22', '18')} Konto</a>`
          : `<a class="btn btn-ghost btn-sm hide-m" href="/anmelden" data-link>Anmelden</a><a class="btn btn-dark btn-sm" href="/registrieren" data-link>Konto eröffnen</a>`}
      <button class="menu-btn" aria-label="Menü" aria-expanded="false"><span></span></button>
    </div>
  </div></header>`;
  $('.menu-btn').addEventListener('click', toggleMenu);
  markNav();
}

function toggleMenu() {
  const open = $('.mobile-nav');
  const btn = $('.menu-btn');
  if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; return; }
  const nav = document.createElement('nav');
  nav.className = 'mobile-nav';
  nav.innerHTML = [['/', 'Start'], ...NAV, ['/kontakt', 'Kontakt'], st.user ? ['/konto', 'Mein Konto'] : ['/anmelden', 'Anmelden']].map(([h, t]) => `<a href="${h}" data-link>${t}</a>`).join('')
    + (st.user ? '' : '<a class="btn btn-orange btn-lg" href="/registrieren" data-link style="margin-top:18px;border:0">Konto eröffnen</a>');
  document.body.append(nav);
  btn.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
}

function markNav() {
  $$('.nav a').forEach((a) => a.classList.toggle('on', location.pathname === a.getAttribute('href') || (a.getAttribute('href') === '/kurse' && location.pathname.startsWith('/kurs/'))));
}

function footer() {
  const c = st.site.company || {};
  $('#bottom').innerHTML = `<footer class="ftr"><div class="wrap">
    <div class="ftr-grid">
      <div><a class="logo" href="/" data-link><img src="/instantcharge.svg" alt="" width="26" height="27">instantcharge</a>
        <p class="muted small" style="max-width:300px">Kryptowährungen in Euro kaufen und verkaufen. Klar, schnell und mit allen Gebühren vorab.</p>
        <div class="pays"><span><img src="/pay/sepa.svg" alt="">SEPA-Überweisung</span><span>Echtzeit-Überweisung</span></div>
      </div>
      <div><h4>Produkt</h4><ul><li><a href="/kurse" data-link>Kurse</a></li><li><a href="/kaufen" data-link>Krypto kaufen</a></li><li><a href="/verkaufen" data-link>Krypto verkaufen</a></li><li><a href="/gebuehren" data-link>Gebühren</a></li></ul></div>
      <div><h4>Unternehmen</h4><ul><li><a href="/unternehmen" data-link>Über uns</a></li><li><a href="/sicherheit" data-link>Sicherheit</a></li><li><a href="/hilfe" data-link>Hilfe &amp; FAQ</a></li><li><a href="/kontakt" data-link>Kontakt</a></li></ul></div>
      <div><h4>Rechtliches</h4><ul><li><a href="/impressum" data-link>Impressum</a></li><li><a href="/datenschutz" data-link>Datenschutz</a></li><li><a href="/agb" data-link>AGB</a></li><li><a href="/risikohinweise" data-link>Risikohinweise</a></li><li><a href="/cookies" data-link>Cookies</a></li></ul></div>
    </div>
    <div class="ftr-bottom">
      <span><b>Risikohinweis:</b> Kryptowerte sind sehr schwankungsanfällig und können ihren Wert vollständig verlieren. Es gibt keine Einlagensicherung. Nichts auf dieser Website ist eine Anlageberatung.</span>
      <span>Kauf und Verkauf wickelt DFX AG (Schweiz) ab. Kurse: Kraken. Markennamen gehören ihren Inhabern.</span>
      <span>© ${new Date().getFullYear()} ${esc(c.name || 'instantcharge')}</span>
    </div>
  </div></footer>`;
}

// ---------- Seiten ----------

const H = (title, desc) => { document.title = title ? `${title} – instantcharge` : 'instantcharge – Krypto kaufen und verkaufen'; $('meta[name=description]')?.setAttribute('content', desc || 'Bitcoin, Ethereum und weitere Kryptowährungen in Euro kaufen und verkaufen.'); };

function marketRows(list, { limit, favs } = {}) {
  const fav = new Set(st.user?.favorites || []);
  return list.slice(0, limit || list.length).map((c) => `<tr class="link" data-href="/kurs/${c.sym}">
    <td>${favs ? `<button class="fav ${fav.has(c.sym) ? 'on' : ''}" data-fav="${c.sym}" aria-label="Merken">${ICON.star}</button>` : ''}${coinCell(c)}</td>
    <td class="r num">${eur(c.price)}</td>
    <td class="r num ${c.change >= 0 ? 'up' : 'down'}">${pct(c.change)}</td>
    <td class="r hide-xs">${sparkline(c.spark, c.change >= 0)}</td>
    <td class="r num hide-s muted">${compact(c.vol)}</td>
    <td class="r hide-s">${c.buy ? `<a class="btn btn-line btn-sm" href="/kaufen?c=${c.sym}" data-link>Kaufen</a>` : '<span class="chip">Nur Kurs</span>'}</td>
  </tr>`).join('');
}

const marketHead = '<thead><tr><th>Name</th><th class="r">Preis</th><th class="r">24 Std.</th><th class="r hide-xs">Verlauf</th><th class="r hide-s">Volumen 24 Std.</th><th class="hide-s"></th></tr></thead>';
const loadingRows = (n) => Array.from({ length: n }, () => '<tr><td colspan="6"><div class="skeleton" style="width:100%;height:30px"></div></td></tr>').join('');

function pageHome(app) {
  H('', 'Bitcoin, Ethereum, Solana und mehr in Euro kaufen und verkaufen. Live-Kurse, alle Gebühren vorab, Bezahlung per Überweisung.');
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div>
      <span class="kicker"><span class="dot"></span>Live-Kurse in Euro</span>
      <h1 class="display">Krypto kaufen.<br><span class="accent">Ohne Umwege.</span></h1>
      <p class="lead">Bitcoin, Ethereum und weitere Kryptowährungen per Überweisung kaufen und wieder verkaufen. Du siehst vorher genau, was du bekommst, mit allen Gebühren.</p>
      <div class="hero-cta"><a class="btn btn-dark btn-lg" href="/kaufen" data-link>Jetzt kaufen ${ICON.arrow}</a><a class="btn btn-line btn-lg" href="/kurse" data-link>Kurse ansehen</a></div>
      <div class="trust"><span>${ICON.check}Gebühren vorab sichtbar</span><span>${ICON.check}Zahlung per SEPA</span><span>${ICON.check}Keine Verwahrung bei uns</span></div>
    </div>
    <div id="hero-trade"></div>
  </div></div>
  <div class="tick-wrap" aria-hidden="true"><div class="ticker" id="ticker"></div></div>

  <section><div class="wrap">
    <div class="sec-head reveal"><div><h2 class="h2">Die Märkte heute</h2><p class="muted" style="margin-top:10px">Preise in Euro, alle 15 Sekunden aktualisiert.</p></div><a class="btn btn-line" href="/kurse" data-link>Alle Kurse ${ICON.arrow}</a></div>
    <div class="card scroll-x reveal"><table class="table">${marketHead}<tbody id="home-market">${loadingRows(6)}</tbody></table></div>
  </div></section>

  <section><div class="wrap">
    <div class="sec-head reveal"><h2 class="h2">In drei Schritten dabei</h2></div>
    <div class="grid g3 steps">
      <div class="card step reveal"><h3>Betrag wählen</h3><p class="muted">Kryptowährung und Betrag eingeben. Das Angebot zeigt sofort Menge, Kurs und alle Gebühren.</p></div>
      <div class="card step reveal"><h3>Einmal verifizieren</h3><p class="muted">Beim ersten Kauf bestätigt DFX deine Identität, wie es das Gesetz verlangt. Danach geht es schneller.</p></div>
      <div class="card step reveal"><h3>Überweisen und erhalten</h3><p class="muted">Du überweist per SEPA. Nach Zahlungseingang schickt DFX die Coins an deine eigene Wallet.</p></div>
    </div>
  </div></section>

  <section><div class="wrap">
    <div class="sec-head reveal"><h2 class="h2">Warum instantcharge</h2></div>
    <div class="grid g4">
      <div class="card feature reveal"><div class="ico">${ICON.eye}</div><h3>Ehrliche Preise</h3><p class="muted small">Jedes Angebot zeigt den Endbetrag. Keine versteckten Aufschläge im Kurs.</p></div>
      <div class="card feature reveal"><div class="ico">${ICON.bank}</div><h3>Bezahlen per Bank</h3><p class="muted small">SEPA- oder Echtzeit-Überweisung in Euro. Verkäufe kommen auf dein Bankkonto.</p></div>
      <div class="card feature reveal"><div class="ico">${ICON.shield}</div><h3>Deine Coins, deine Wallet</h3><p class="muted small">Wir verwahren weder Geld noch Coins. Alles geht direkt an deine eigene Wallet.</p></div>
      <div class="card feature reveal"><div class="ico">${ICON.chart}</div><h3>Live-Kurse</h3><p class="muted small">Kurse, Charts und 24-Stunden-Werte für alle großen Kryptowährungen.</p></div>
    </div>
  </div></section>

  <section><div class="wrap"><div class="band reveal">
    <h2 class="h2">Bereit für deinen ersten Kauf?</h2>
    <p class="lead" style="margin:16px 0 28px">Konto in einer Minute eröffnen. Dein Verlauf und deine Favoriten bleiben gespeichert.</p>
    <div class="hero-cta"><a class="btn btn-orange btn-lg" href="/registrieren" data-link>Kostenlos registrieren ${ICON.arrow}</a><a class="btn btn-lg" href="/hilfe" data-link style="color:#fff;border-color:#ffffff33">Fragen &amp; Antworten</a></div>
  </div></div></section>`;
  const params = new URLSearchParams(location.search);
  const trade = mountTrade($('#hero-trade'), { sym: params.get('c') || 'BTC' });
  const fill = () => {
    if (!st.coins.length) return;
    $('#home-market').innerHTML = marketRows(st.coins, { limit: 6 });
    const t = st.coins.filter((c) => c.price).map((c) => `<span class="tick"><img src="${coinImg(c.sym)}" alt="">${esc(c.sym)} <span class="num">${eur(c.price)}</span> <span class="num ${c.change >= 0 ? 'up' : 'down'}">${pct(c.change)}</span></span>`).join('');
    $('#ticker').innerHTML = t + t;
  };
  fill();
  document.addEventListener('coins', fill);
  return () => { document.removeEventListener('coins', fill); trade.destroy(); };
}

function pageMarkets(app) {
  H('Kurse', 'Aktuelle Kryptokurse in Euro: Bitcoin, Ethereum, Solana, XRP und mehr.');
  let filter = '', only = 'all';
  app.innerHTML = `<div class="wrap"><div class="page-head"><span class="kicker"><span class="dot"></span>Live</span><h1>Kryptokurse in Euro</h1><p class="lead">Preise von Kraken, alle 15 Sekunden aktualisiert. Tippe auf eine Währung für Chart und Details.</p></div>
    <div class="tabs-row"><button class="btn btn-sm btn-dark" data-only="all">Alle</button><button class="btn btn-sm btn-line" data-only="buy">Kaufbar</button>${st.user ? '<button class="btn btn-sm btn-line" data-only="fav">Favoriten</button>' : ''}
      <input class="btn btn-sm btn-line" id="q" placeholder="Suchen …" aria-label="Suchen" style="flex:1;min-width:160px;max-width:280px;text-align:left;font-weight:400"></div>
    <div class="card scroll-x"><table class="table">${marketHead}<tbody id="mk">${loadingRows(8)}</tbody></table></div>
    <p class="tiny muted" style="margin-top:14px">„Nur Kurs“: Diese Währungen zeigen wir zur Information. Kauf und Verkauf sind dafür bei unserem Partner gerade nicht möglich.</p></div>`;
  const fill = () => {
    if (!st.coins.length) return;
    const fav = new Set(st.user?.favorites || []);
    const list = st.coins.filter((c) => (only === 'buy' ? c.buy : only === 'fav' ? fav.has(c.sym) : true) && (c.name + c.sym).toLowerCase().includes(filter));
    $('#mk').innerHTML = list.length ? marketRows(list, { favs: Boolean(st.user) }) : '<tr><td colspan="6" class="empty">Keine Treffer.</td></tr>';
  };
  $('#q').addEventListener('input', (e) => { filter = e.target.value.trim().toLowerCase(); fill(); });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-only]');
    if (b) { only = b.dataset.only; $$('[data-only]', app).forEach((x) => { x.classList.toggle('btn-dark', x === b); x.classList.toggle('btn-line', x !== b); }); fill(); }
  });
  fill();
  document.addEventListener('coins', fill);
  return () => document.removeEventListener('coins', fill);
}

const PERIOD_LABEL = { day: '24 Std.', week: '7 Tage', month: '30 Tage', year: '1 Jahr' };

function pageCoin(app, m) {
  const sym = m[1].toUpperCase();
  let c = coin(sym);
  if (st.coins.length && !c) return pageNotFound(app);
  H(`${c?.name || sym} Kurs`, `${c?.name || sym} (${sym}) Kurs in Euro, Chart und Kauf über instantcharge.`);
  let period = 'day';
  app.innerHTML = `<div class="wrap">
    <div class="coin-top">
      <div><a href="/kurse" data-link class="small muted">← Alle Kurse</a>
        <div style="margin-top:14px;display:flex;align-items:center;gap:14px"><span class="coin"><img src="${coinImg(sym)}" alt=""></span><div><h1 style="font-size:30px">${esc(c?.name || sym)} <span class="muted" style="font-weight:400">${esc(sym)}</span></h1></div></div>
      </div>
      <div style="text-align:right"><div class="big-price num" id="cp">–</div><div id="cc" class="num"></div></div>
    </div>
    <div class="two">
      <div>
        <div class="card chart-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div class="chart-tip num" id="tip"></div><div class="periods">${Object.entries(PERIOD_LABEL).map(([k, v]) => `<button data-p="${k}" class="${k === period ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <svg class="chart" id="chart" role="img" aria-label="Kursverlauf"></svg>
        </div>
        <div class="stats" style="margin-top:18px" id="stats"></div>
        <div class="card pad" style="margin-top:18px"><h2 class="h3">Über ${esc(c?.name || sym)}</h2><p class="muted" id="about" style="margin-bottom:0"></p></div>
      </div>
      <div class="sticky" id="side"></div>
    </div></div>`;
  let trade = null;
  const side = $('#side');
  const paintSide = () => {
    c = coin(sym);
    if (!c) return;
    if (c.buy && !trade) trade = mountTrade(side, { sym });
    if (!c.buy && !side.innerHTML) side.innerHTML = `<div class="card pad"><h3 class="h3">Nur Kursanzeige</h3><p class="muted">${esc(c.name)} kannst du bei uns gerade nicht kaufen oder verkaufen. Unser Partner bietet diese Währung derzeit nicht an.</p><a class="btn btn-dark btn-block" href="/kaufen" data-link>Andere Kryptowährung kaufen</a></div>`;
    $('#cp').textContent = eur(c.price);
    $('#cc').innerHTML = `<span class="${c.change >= 0 ? 'up' : 'down'}">${pct(c.change)}</span> <span class="muted small">24 Std.</span>`;
    $('#stats').innerHTML = `<div><span>Hoch 24 Std.</span><b class="num">${eur(c.high)}</b></div><div><span>Tief 24 Std.</span><b class="num">${eur(c.low)}</b></div><div><span>Volumen 24 Std.</span><b class="num">${compact(c.vol)}</b></div><div><span>Bei uns</span><b>${c.buy && c.sell ? 'Kaufen & verkaufen' : c.buy ? 'Nur kaufen' : 'Nur Kurs'}</b></div>`;
  };
  async function loadChart() {
    const svg = $('#chart');
    svg.innerHTML = '';
    try {
      const d = await api(`/api/market/${sym}/${period}`);
      const pts = d.points.map(([t, p]) => [t * 1000, p]);
      const info = areaChart(svg, pts, { tip: (p) => { $('#tip').textContent = p ? `${eur(p[1])} · ${date(p[0], period !== 'year')}` : periodText(); } });
      const periodText = () => `${PERIOD_LABEL[period]}: ${pct((info.last / info.first - 1) * 100)}`;
      $('#tip').textContent = periodText();
    } catch { $('#tip').textContent = 'Chart gerade nicht verfügbar.'; }
  }
  $('.periods').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; period = b.dataset.p; $$('.periods button').forEach((x) => x.classList.toggle('on', x === b)); loadChart(); });
  $('#about').textContent = COIN_ABOUT[sym] || '';
  paintSide();
  loadChart();
  const onResize = () => loadChart();
  let rt;
  const resize = () => { clearTimeout(rt); rt = setTimeout(onResize, 250); };
  window.addEventListener('resize', resize);
  document.addEventListener('coins', paintSide);
  return () => { document.removeEventListener('coins', paintSide); window.removeEventListener('resize', resize); trade?.destroy(); };
}

const COIN_ABOUT = {
  BTC: 'Bitcoin ist die erste und größte Kryptowährung. Die Menge ist auf 21 Millionen begrenzt, Überweisungen laufen ohne Bank über ein weltweites Netzwerk.',
  ETH: 'Ethereum ist eine Blockchain für Anwendungen und digitale Verträge. Ether (ETH) bezahlt die Gebühren im Netzwerk.',
  SOL: 'Solana ist eine schnelle Blockchain mit niedrigen Gebühren, beliebt für Zahlungen, Spiele und digitale Sammlerstücke.',
  BNB: 'BNB ist die Währung der BNB Smart Chain und wird dort für Gebühren und Anwendungen genutzt.',
  LINK: 'Chainlink liefert Blockchains Daten aus der echten Welt, zum Beispiel Kurse, und wird von vielen Anwendungen genutzt.',
  USDC: 'USDC ist ein Stablecoin, der an den US-Dollar gekoppelt ist. In Euro schwankt der Wert mit dem Dollarkurs.',
  USDT: 'Tether (USDT) ist der meistgenutzte Stablecoin und an den US-Dollar gekoppelt.',
  XRP: 'XRP ist die Währung des XRP Ledger und wurde für schnelle Überweisungen zwischen Ländern entwickelt.',
  ADA: 'Cardano ist eine Blockchain, die auf wissenschaftlich geprüfte Entwicklung und Energieeffizienz setzt.',
  DOGE: 'Dogecoin entstand 2013 als Spaß-Währung und ist heute eine der bekanntesten Kryptowährungen.',
};

function pageTrade(app, buy) {
  H(buy ? 'Krypto kaufen' : 'Krypto verkaufen', buy ? 'Bitcoin und andere Kryptowährungen per Überweisung kaufen. Alle Gebühren vorab.' : 'Kryptowährungen verkaufen und Euro aufs Bankkonto erhalten.');
  const sym = new URLSearchParams(location.search).get('c')?.toUpperCase() || 'BTC';
  app.innerHTML = `<div class="wrap"><div class="two" style="padding:56px 0 30px">
    <div>
      <span class="kicker"><span class="dot"></span>${buy ? 'Kaufen' : 'Verkaufen'}</span>
      <h1 class="display" style="font-size:clamp(40px,6vw,72px);margin:18px 0">${buy ? 'Krypto kaufen <span class="accent">per Überweisung</span>' : 'Verkaufen und <span class="accent">Euro erhalten</span>'}</h1>
      <p class="lead">${buy ? 'Wähle Kryptowährung und Betrag. Du siehst sofort, wie viel du bekommst. Bezahlt wird per SEPA- oder Echtzeit-Überweisung, die Coins gehen an deine eigene Wallet.' : 'Gib an, wie viel du verkaufen möchtest. Du siehst den Euro-Betrag nach allen Gebühren. Das Geld kommt auf dein Bankkonto.'}</p>
      <div class="grid g2" style="margin-top:30px">
        <div class="card pad"><h3 class="h3" style="font-size:18px">${buy ? 'Was du brauchst' : 'So läuft es ab'}</h3><ul class="muted small" style="padding-left:18px;margin-bottom:0">${buy ? '<li>Ein Bankkonto in Euro</li><li>Eine eigene Wallet-Adresse</li><li>Ausweis für die einmalige Prüfung</li>' : '<li>Angebot prüfen</li><li>Coins an die angezeigte Adresse senden</li><li>Euro kommt aufs Bankkonto</li>'}</ul></div>
        <div class="card pad"><h3 class="h3" style="font-size:18px">Gut zu wissen</h3><p class="muted small" style="margin:0">Den Vertrag schließt du mit DFX AG. Bei uns liegt kein Guthaben. Mit Konto siehst du deine Aufträge jederzeit unter „Konto“.</p></div>
      </div>
    </div>
    <div class="sticky" id="t"></div>
  </div></div>`;
  const t = mountTrade($('#t'), { buy, sym });
  return () => t.destroy();
}

// ---------- Konto ----------

function pageAuth(app, mode) {
  if (st.user) { go('/konto', true); return; }
  const reg = mode === 'register';
  H(reg ? 'Konto eröffnen' : 'Anmelden');
  app.innerHTML = `<div class="wrap"><div class="card auth fade-page">
    <h1 style="font-size:34px">${reg ? 'Konto eröffnen' : 'Willkommen zurück'}</h1>
    <p class="muted" style="margin:8px 0 22px">${reg ? 'Kostenlos. Dein Verlauf und deine Favoriten bleiben gespeichert.' : 'Melde dich mit E-Mail und Passwort an.'}</p>
    <form class="form" novalidate>
      ${reg ? '<label class="input"><span>Name (freiwillig)</span><input name="name" autocomplete="name" maxlength="80"></label>' : ''}
      <label class="input"><span>E-Mail</span><input name="email" type="email" autocomplete="email" required autofocus></label>
      <label class="input"><span>Passwort</span><input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="10" required>${reg ? '<small class="muted tiny">Mindestens 10 Zeichen. Nutze ein Passwort nur für instantcharge.</small>' : ''}</label>
      ${reg ? '<label class="check"><input type="checkbox" name="terms" required><span>Ich akzeptiere die <a href="/agb" data-link class="accent">AGB</a>, habe die <a href="/datenschutz" data-link class="accent">Datenschutzerklärung</a> und die <a href="/risikohinweise" data-link class="accent">Risikohinweise</a> gelesen.</span></label>' : ''}
      <div class="err" role="alert"></div>
      <button class="btn btn-dark btn-lg btn-block" type="submit">${reg ? 'Konto eröffnen' : 'Anmelden'}</button>
    </form>
    <p class="small muted" style="margin:20px 0 0;text-align:center">${reg ? 'Schon ein Konto? <a href="/anmelden" data-link class="accent">Anmelden</a>' : 'Noch kein Konto? <a href="/registrieren" data-link class="accent">Jetzt eröffnen</a>'}</p>
  </div></div>`;
  $('form', app).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = $('button[type=submit]', app);
    btn.disabled = true;
    $('.err', app).textContent = '';
    try {
      const r = await api(reg ? '/api/auth/register' : '/api/auth/login', { name: f.get('name'), email: f.get('email'), password: f.get('password'), terms: f.get('terms') === 'on' });
      st.user = r.user;
      header();
      toast(reg ? 'Konto eröffnet. Willkommen!' : 'Angemeldet.');
      go(new URLSearchParams(location.search).get('weiter') || '/konto', true);
    } catch (err) { $('.err', app).textContent = err.message; btn.disabled = false; }
  });
}

async function pageAccount(app) {
  if (st.user === null) { go('/anmelden?weiter=/konto', true); return; }
  H('Mein Konto');
  app.innerHTML = '<div class="wrap"><div class="empty"><span class="spin"></span></div></div>';
  let data;
  try { data = await api('/api/account'); } catch (e) { if (e.status === 401) { st.user = null; header(); go('/anmelden?weiter=/konto', true); return; } app.innerHTML = `<div class="wrap empty">${esc(e.message)}</div>`; return; }
  const u = data.user;
  const tab = new URLSearchParams(location.search).get('t') || 'auftraege';
  const initial = (u.name || u.email).trim()[0]?.toUpperCase() || '?';
  app.innerHTML = `<div class="wrap fade-page">
    <div class="acc-head"><div style="display:flex;gap:16px;align-items:center"><div class="avatar">${esc(initial)}</div><div><h1 style="font-size:30px">${esc(u.name || 'Mein Konto')}</h1><div class="muted small">${esc(u.email)} · dabei seit ${date(u.created, false)}</div></div></div>
      <div class="row-actions"><a class="btn btn-orange" href="/kaufen" data-link>Krypto kaufen</a><button class="btn btn-line" id="logout">Abmelden</button></div></div>
    <div class="tabs-row">${[['auftraege', 'Aufträge'], ['favoriten', 'Favoriten'], ['einstellungen', 'Einstellungen']].map(([k, v]) => `<a class="btn btn-sm ${k === tab ? 'btn-dark' : 'btn-line'}" href="/konto?t=${k}" data-link>${v}</a>`).join('')}</div>
    <div id="acc"></div></div>`;
  $('#logout').addEventListener('click', async () => { await api('/api/auth/logout', {}).catch(() => {}); st.user = null; header(); toast('Abgemeldet.'); go('/', true); });
  const box = $('#acc');
  if (tab === 'auftraege') {
    box.innerHTML = data.orders.length ? `<div class="card scroll-x"><table class="table"><thead><tr><th>Auftrag</th><th>Art</th><th class="r">Betrag</th><th class="r hide-xs">Erwartet</th><th>Status</th><th class="hide-s">Datum</th></tr></thead><tbody>${data.orders.map((o) => `<tr>
      <td class="num small">${esc(o.id)}</td><td>${coinCell({ sym: o.symbol, name: o.side }, true)}</td>
      <td class="r num">${o.side === 'Kauf' ? eur(o.amount) : num(o.amount) + ' ' + esc(o.symbol)}</td>
      <td class="r num hide-xs">${o.side === 'Kauf' ? num(o.receive) + ' ' + esc(o.symbol) : eur(o.receive)}</td>
      <td><span class="chip ${o.status === 'Abschluss gemeldet' ? 'green' : o.status === 'Abgebrochen' ? 'red' : ''}">${esc(o.status)}</span></td>
      <td class="small muted hide-s">${date(o.created)}</td></tr>`).join('')}</tbody></table></div>
      <p class="tiny muted" style="margin-top:12px">„Abschluss gemeldet“ heißt: DFX hat den Auftrag im Zahlungsfenster bestätigt. Den verbindlichen Beleg und den Zahlungsstatus findest du in deinem DFX-Konto.</p>`
      : `<div class="card empty"><p>Noch keine Aufträge.</p><a class="btn btn-dark" href="/kaufen" data-link>Ersten Kauf starten</a></div>`;
  } else if (tab === 'favoriten') {
    const fav = new Set(u.favorites);
    const list = st.coins.filter((c) => fav.has(c.sym));
    box.innerHTML = list.length ? `<div class="card scroll-x"><table class="table">${marketHead}<tbody>${marketRows(list, { favs: true })}</tbody></table></div>` : '<div class="card empty"><p>Noch keine Favoriten. Markiere Währungen auf der Kursseite mit dem Stern.</p><a class="btn btn-dark" href="/kurse" data-link>Zu den Kursen</a></div>';
  } else {
    box.innerHTML = `<div class="grid g2">
      <form class="card pad form" id="f-profile"><h2 class="h3">Profil</h2><label class="input"><span>Name</span><input name="name" value="${esc(u.name)}" maxlength="80"></label><button class="btn btn-dark">Speichern</button></form>
      <form class="card pad form" id="f-pw"><h2 class="h3">Passwort ändern</h2><label class="input"><span>Aktuelles Passwort</span><input name="current" type="password" autocomplete="current-password" required></label><label class="input"><span>Neues Passwort</span><input name="next" type="password" autocomplete="new-password" minlength="10" required></label><div class="err"></div><button class="btn btn-dark">Ändern</button><span class="tiny muted">Andere Geräte werden dabei abgemeldet.</span></form>
      <form class="card pad form" id="f-del"><h2 class="h3">Konto löschen</h2><p class="muted small" style="margin:0">Löscht dein Konto, deine Favoriten und die Zuordnung deiner Aufträge. Aufträge bei DFX bleiben davon unberührt.</p><label class="input"><span>Passwort zur Bestätigung</span><input name="password" type="password" autocomplete="current-password" required></label><div class="err"></div><button class="btn btn-red">Endgültig löschen</button></form>
    </div>`;
    $('#f-profile').addEventListener('submit', async (e) => { e.preventDefault(); try { const r = await api('/api/account/profile', { name: new FormData(e.target).get('name') }); st.user = r.user; toast('Gespeichert.'); } catch (err) { toast(err.message); } });
    $('#f-pw').addEventListener('submit', async (e) => { e.preventDefault(); const f = new FormData(e.target); try { await api('/api/account/password', { current: f.get('current'), next: f.get('next') }); e.target.reset(); $('.err', e.target).textContent = ''; toast('Passwort geändert.'); } catch (err) { $('.err', e.target).textContent = err.message; } });
    $('#f-del').addEventListener('submit', async (e) => { e.preventDefault(); if (!confirm('Konto wirklich endgültig löschen?')) return; try { await api('/api/account/delete', { password: new FormData(e.target).get('password') }); st.user = null; header(); toast('Konto gelöscht.'); go('/', true); } catch (err) { $('.err', e.target).textContent = err.message; } });
  }
}

// ---------- Inhaltsseiten ----------

const head = (kicker, title, lead) => `<div class="page-head"><span class="kicker">${kicker}</span><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div>`;
const todo = (v, label = 'wird ergänzt') => (v ? esc(v) : `<span class="todo">[${label}]</span>`);

const FAQ = [
  ['Konto & Start', [
    ['Was ist instantcharge?', 'instantcharge zeigt dir Kryptokurse in Euro und bringt dich direkt zum Kauf oder Verkauf. Die Abwicklung, also Identitätsprüfung, Zahlung und Versand der Coins, übernimmt unser Partner DFX AG aus der Schweiz.'],
    ['Brauche ich ein Konto?', 'Für Kurse und Angebote nicht. Mit Konto speichern wir deine Aufträge und Favoriten, damit du alles an einem Ort siehst. Die Identitätsprüfung für den Kauf selbst findet bei DFX statt.'],
    ['Warum muss ich mich ausweisen?', 'Beim Kauf und Verkauf von Kryptowährungen ist eine Identitätsprüfung gesetzlich vorgeschrieben (Geldwäscheprävention). DFX fragt die Angaben einmalig ab.'],
  ]],
  ['Kaufen & Verkaufen', [
    ['Wie bezahle ich?', 'Per SEPA- oder Echtzeit-Überweisung in Euro. Nach dem Start bekommst du im Zahlungsfenster die Bankverbindung und eine Referenz. Wichtig: die Referenz bei der Überweisung angeben.'],
    ['Wohin gehen meine Coins?', 'An deine eigene Wallet. Du gibst die Adresse im Zahlungsfenster an. Wir verwahren keine Coins.'],
    ['Wie lange dauert ein Kauf?', 'Nach Zahlungseingang meist wenige Minuten bis Stunden. Eine normale SEPA-Überweisung braucht oft einen Bankarbeitstag, eine Echtzeit-Überweisung ist schneller.'],
    ['Wie verkaufe ich?', 'Menge eingeben, Angebot prüfen, dann im Fenster die Coins an die angezeigte Adresse senden. Der Euro-Betrag kommt auf dein Bankkonto.'],
    ['Gibt es Mindestbeträge?', 'Ja, je nach Währung. Wenn ein Betrag zu klein ist, zeigt das Angebot sofort die erlaubte Spanne.'],
  ]],
  ['Gebühren & Sicherheit', [
    ['Was kostet das?', 'Die Gebühren von DFX und Netzwerk siehst du in jedem Angebot vorab, als Endbetrag. instantcharge selbst berechnet dir nichts zusätzlich. Mehr dazu unter „Gebühren“.'],
    ['Ist mein Geld bei euch sicher?', 'Bei uns liegt weder Geld noch Krypto. Wir speichern nur dein Konto und deine Auftragsübersicht. Passwörter speichern wir nur verschlüsselt (gehasht).'],
    ['Werdet ihr mich je nach meiner Seed-Phrase fragen?', 'Nein, niemals. Gib deine Wiederherstellungswörter nie weiter, auch nicht an angebliche Mitarbeiter.'],
    ['Gibt es eine Einlagensicherung?', 'Nein. Kryptowerte sind nicht durch eine Einlagensicherung geschützt und können ihren Wert vollständig verlieren.'],
  ]],
];

function pageHelp(app) {
  H('Hilfe & FAQ', 'Antworten zu Konto, Kauf, Verkauf, Gebühren und Sicherheit bei instantcharge.');
  app.innerHTML = `<div class="wrap">${head('Hilfe', 'Fragen &amp; Antworten', 'Alles Wichtige zu Kauf, Verkauf, Gebühren und Sicherheit. Nichts gefunden? Schreib uns.')}
    ${FAQ.map(([cat, list]) => `<h2 class="h3" style="margin:34px 0 4px">${cat}</h2><div class="faq">${list.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`).join('')}
    <div class="card pad" style="margin-top:46px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div><h3 class="h3">Noch Fragen?</h3><p class="muted" style="margin:6px 0 0">Wir antworten in der Regel innerhalb eines Werktags.</p></div><a class="btn btn-dark" href="/kontakt" data-link>Kontakt aufnehmen ${ICON.arrow}</a></div></div>`;
}

function pageFees(app) {
  H('Gebühren', 'Alle Gebühren beim Krypto-Kauf und -Verkauf über instantcharge, mit Live-Beispielen.');
  app.innerHTML = `<div class="wrap">${head('Gebühren', 'Was ein Kauf <span class="accent">wirklich</span> kostet', 'Jedes Angebot zeigt den Endbetrag. Hier siehst du Live-Beispiele für Bitcoin, direkt vom Anbieter berechnet.')}
    <div class="grid g2">
      <div class="card scroll-x"><table class="table"><thead><tr><th>Kauf BTC</th><th class="r">Gebühren</th><th class="r">Du erhältst</th></tr></thead><tbody id="fb">${loadingRows(3)}</tbody></table></div>
      <div class="card scroll-x"><table class="table"><thead><tr><th>Verkauf BTC</th><th class="r">Gebühren</th><th class="r">Du erhältst</th></tr></thead><tbody id="fs">${loadingRows(3)}</tbody></table></div>
    </div>
    <div class="prose" style="margin-top:40px">
      <h2>Woraus sich die Gebühren zusammensetzen</h2>
      <ul><li><b>Gebühr von DFX:</b> ein Prozentsatz vom Betrag, je nach Kauf oder Verkauf.</li><li><b>Netzwerkgebühr:</b> Kosten der Blockchain für den Versand der Coins.</li><li><b>Bankgebühr:</b> bei manchen Zahlarten ein kleiner fester Betrag.</li></ul>
      <h2>Was instantcharge berechnet</h2>
      <p>Wir berechnen dir keine zusätzliche Gebühr und keinen Aufschlag im Kurs. Wenn du über uns kaufst, kann es sein, dass DFX uns eine Vermittlungsprovision aus der eigenen Gebühr zahlt. Für dich wird es dadurch nicht teurer.</p>
      <p class="muted small">Die Beispiele sind Live-Angebote zum Zeitpunkt des Ladens. Maßgeblich ist immer das Angebot im Zahlungsfenster.</p>
    </div></div>`;
  const row = async (buy, amount, el) => {
    try {
      const q = await api('/api/quote', { symbol: 'BTC', buy, amount });
      return `<tr><td class="num">${buy ? eur(amount, 0) : num(amount) + ' BTC'}</td><td class="r num">${eur(q.fee)}${q.amount ? ` <span class="muted tiny">(${nf(1, 2).format(((buy ? q.fee / q.amount : q.fee / (q.receive + q.fee)) || 0) * 100)} %)</span>` : ''}</td><td class="r num">${buy ? num(q.receive) + ' BTC' : eur(q.receive)}</td></tr>`;
    } catch { return `<tr><td colspan="3" class="muted">${esc(el)} gerade nicht verfügbar</td></tr>`; }
  };
  Promise.all([100, 500, 1000].map((a) => row(true, a, 'Beispiel'))).then((r) => { $('#fb') && ($('#fb').innerHTML = r.join('')); });
  Promise.all([0.002, 0.01, 0.05].map((a) => row(false, a, 'Beispiel'))).then((r) => { $('#fs') && ($('#fs').innerHTML = r.join('')); });
}

function pageSecurity(app) {
  H('Sicherheit', 'So schützt instantcharge dein Konto und deine Daten.');
  app.innerHTML = `<div class="wrap">${head('Sicherheit', 'Sicher, weil wir <span class="accent">nichts verwahren</span>', 'Dein Geld und deine Coins liegen nie bei uns. Das macht uns zu einem schlechten Ziel für Angreifer.')}
    <div class="grid g3">
      <div class="card feature"><div class="ico">${ICON.shield}</div><h3>Keine Verwahrung</h3><p class="muted small">Coins gehen direkt an deine Wallet, Euro direkt auf dein Bankkonto. Bei instantcharge gibt es kein Guthaben, das gestohlen werden könnte.</p></div>
      <div class="card feature"><div class="ico">${ICON.user}</div><h3>Geschützte Konten</h3><p class="muted small">Passwörter speichern wir nur als scrypt-Hash. Anmeldungen sind begrenzt, Sitzungen laufen über sichere Cookies.</p></div>
      <div class="card feature"><div class="ico">${ICON.bolt}</div><h3>Verschlüsselt</h3><p class="muted small">Alle Verbindungen laufen über HTTPS. Strenge Sicherheitsregeln im Browser verhindern fremde Skripte.</p></div>
    </div>
    <div class="prose" style="margin-top:40px">
      <h2>So schützt du dich</h2>
      <ul><li>Gib niemals deine Seed-Phrase oder privaten Schlüssel weiter. Wir fragen nie danach.</li><li>Prüfe die Adresse in deiner Browserzeile: <b>instantcharge.de</b>.</li><li>Vorsicht bei Nachrichten, die schnelle Gewinne versprechen oder Druck machen.</li><li>Nutze für instantcharge ein eigenes, langes Passwort.</li></ul>
      <h2>Sicherheitslücke gefunden?</h2><p>Bitte melde sie uns über das <a href="/kontakt" data-link class="accent">Kontaktformular</a> mit dem Thema „Sicherheit“. Wir kümmern uns sofort darum.</p>
    </div></div>`;
}

function pageCompany(app) {
  H('Über uns', 'instantcharge: Kryptowährungen einfach und ehrlich kaufen.');
  const c = st.site.company || {};
  app.innerHTML = `<div class="wrap">${head('Unternehmen', 'Krypto, so <span class="accent">einfach wie Überweisen</span>', 'instantcharge macht den Einstieg in Kryptowährungen klar und fair: echte Kurse, Endbeträge vorab und keine Tricks.')}
    <div class="grid g3">
      <div class="card feature"><h3>Klarheit</h3><p class="muted small">Jede Zahl, die zählt, steht vor dem Kauf auf dem Bildschirm. Keine Kleingedruckt-Überraschungen.</p></div>
      <div class="card feature"><h3>Fairness</h3><p class="muted small">Kein Aufschlag im Kurs, keine Gebühr von uns. Wir verdienen höchstens an einer Vermittlungsprovision unseres Partners.</p></div>
      <div class="card feature"><h3>Ehrlichkeit</h3><p class="muted small">Krypto ist riskant. Das sagen wir offen, statt mit Gewinnversprechen zu werben.</p></div>
    </div>
    <div class="two" style="margin-top:40px">
      <div class="prose"><h2>Wie instantcharge arbeitet</h2><p>Wir bauen die Oberfläche: Kurse, Angebote, Konto und Übersicht. Den eigentlichen Kauf und Verkauf wickelt DFX AG aus der Schweiz ab, inklusive Identitätsprüfung, Zahlung und Versand der Coins. So bekommst du eine einfache Oberfläche und eine etablierte Abwicklung.</p>
        <h2>Partner</h2><p><b>DFX AG</b>: Abwicklung von Kauf und Verkauf.<br><b>Kraken</b>: Quelle unserer Kursdaten.<br><b>Railway</b>: Hosting in der EU (Amsterdam).</p></div>
      <div class="card pad"><h3 class="h3">Unternehmensdaten</h3>
        <p class="small" style="line-height:1.8;margin-bottom:0">${todo(c.name, 'Firmenname')} ${c.legalForm ? esc(c.legalForm) : ''}<br>${todo(c.street, 'Straße')}<br>${todo(c.zip, 'PLZ')} ${todo(c.city, 'Ort')}<br>${esc(c.country || '')}<br>${c.ceo ? 'Geschäftsführung: ' + esc(c.ceo) + '<br>' : ''}${c.register ? esc(c.register) + (c.registerCourt ? ', ' + esc(c.registerCourt) : '') + '<br>' : ''}${c.email ? `<a class="accent" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}</p>
        <a class="btn btn-line btn-block" style="margin-top:18px" href="/kontakt" data-link>Kontakt</a></div>
    </div></div>`;
}

function pageContact(app) {
  H('Kontakt', 'Kontakt zu instantcharge.');
  const c = st.site.company || {};
  app.innerHTML = `<div class="wrap">${head('Kontakt', 'Schreib uns', 'Fragen zu Konto, Auftrag oder Sicherheit? Wir antworten meist innerhalb eines Werktags.')}
    <div class="two">
      <form class="card pad form" novalidate>
        <div class="grid g2"><label class="input"><span>Name</span><input name="name" autocomplete="name" required maxlength="120"></label><label class="input"><span>E-Mail</span><input name="email" type="email" autocomplete="email" required></label></div>
        <label class="input"><span>Thema</span><select name="topic"><option>Allgemein</option><option>Auftrag</option><option>Konto</option><option>Sicherheit</option><option>Presse &amp; Partner</option></select></label>
        <label class="input"><span>Nachricht</span><textarea name="body" required maxlength="4000" placeholder="Bei Aufträgen bitte die Auftragsnummer (IC-…) angeben."></textarea></label>
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="err" role="alert"></div>
        <button class="btn btn-dark btn-lg">Nachricht senden</button>
        <p class="tiny muted" style="margin:0">Wir nutzen deine Angaben nur, um deine Anfrage zu beantworten. Mehr in der <a href="/datenschutz" data-link class="accent">Datenschutzerklärung</a>.</p>
      </form>
      <div class="card pad"><h3 class="h3">Direkt</h3><p class="muted small">${c.email ? `E-Mail: <a class="accent" href="mailto:${esc(c.email)}">${esc(c.email)}</a><br>` : ''}${c.phone ? `Telefon: ${esc(c.phone)}<br>` : ''}Fragen zu Zahlung oder Identitätsprüfung beantwortet DFX direkt im Zahlungsfenster und unter dfx.swiss.</p></div>
    </div></div>`;
  $('form', app).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = $('button', e.target);
    btn.disabled = true;
    try { await api('/api/contact', f); e.target.innerHTML = '<div class="ok-box">Danke! Deine Nachricht ist angekommen. Wir melden uns per E-Mail.</div>'; } catch (err) { $('.err', e.target).textContent = err.message; btn.disabled = false; }
  });
}

function legal(app, title, html) {
  H(title);
  app.innerHTML = `<div class="wrap">${head('Rechtliches', title)}<div class="prose">${html}<p class="muted small" style="margin-top:40px">Stand: Dezember 2026</p></div></div>`;
}

function address(c) {
  return `${todo(c.name, 'Firmenname')}${c.legalForm ? ' ' + esc(c.legalForm) : ''}<br>${todo(c.street, 'Straße und Hausnummer')}<br>${todo(c.zip, 'PLZ')} ${todo(c.city, 'Ort')}<br>${esc(c.country || 'Deutschland')}`;
}

function pageImprint(app) {
  const c = st.site.company || {};
  legal(app, 'Impressum', `<h2>Angaben gemäß § 5 DDG</h2><p>${address(c)}</p>
    <p>${c.ceo ? `Vertreten durch: ${esc(c.ceo)}<br>` : 'Vertreten durch: <span class="todo">[Geschäftsführung]</span><br>'}
    ${c.register ? `Registereintrag: ${esc(c.register)}${c.registerCourt ? ', ' + esc(c.registerCourt) : ''}<br>` : ''}
    ${c.vatId ? `Umsatzsteuer-ID: ${esc(c.vatId)}<br>` : ''}</p>
    <h2>Kontakt</h2><p>E-Mail: ${c.email ? `<a class="accent" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '<span class="todo">[E-Mail]</span>'}<br>${c.phone ? 'Telefon: ' + esc(c.phone) : ''}</p>
    ${c.supervisor ? `<h2>Aufsicht</h2><p>${esc(c.supervisor)}</p>` : ''}
    <h2>Verantwortlich für den Inhalt</h2><p>${todo(c.ceo, 'Name')}, Anschrift wie oben.</p>
    <h2>Verbraucherstreitbeilegung</h2><p>Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
    <h2>Hinweis zu Kauf und Verkauf</h2><p>Kauf und Verkauf von Kryptowerten schließt du mit der DFX AG, Schweiz, ab. instantcharge stellt Kursinformationen und den Zugang zur Abwicklung bereit.</p>`);
}

function pagePrivacy(app) {
  const c = st.site.company || {};
  legal(app, 'Datenschutzerklärung', `<h2>1. Verantwortlicher</h2><p>${address(c)}<br>E-Mail: ${todo(c.email, 'E-Mail')}</p>
    <h2>2. Hosting und Server-Protokolle</h2><p>Die Website läuft bei Railway Corporation in einem Rechenzentrum in Amsterdam (EU). Beim Aufruf verarbeitet der Server deine IP-Adresse und technische Anfragedaten, um die Seite auszuliefern, Missbrauch zu begrenzen (z. B. zu viele Anmeldeversuche) und Fehler zu finden. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Railway kann als Anbieter mit Sitz in den USA Daten in Drittländer übermitteln; dafür werden Standardvertragsklauseln genutzt <span class="todo">[mit Railway-Vertrag abgleichen]</span>.</p>
    <h2>3. Konto</h2><p>Wenn du ein Konto eröffnest, speichern wir E-Mail-Adresse, optional deinen Namen, ein gehashtes Passwort, Favoriten und die Zuordnung deiner Aufträge. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO. Du kannst dein Konto jederzeit unter „Konto → Einstellungen“ löschen.</p>
    <h2>4. Aufträge und Zahlungsfenster von DFX</h2><p>Startest du einen Kauf oder Verkauf, speichern wir eine Auftragsnummer mit Währung, Betrag, Angebot und Status. Das Zahlungsfenster wird direkt von der DFX AG (Schweiz) geladen. Was du dort eingibst (z. B. Identität, Bankdaten, Wallet-Adresse), verarbeitet DFX in eigener Verantwortung nach deren Datenschutzerklärung. DFX meldet uns im Fenster nur den Stand des Vorgangs und eine Vorgangskennung. Für die Schweiz besteht ein Angemessenheitsbeschluss der EU-Kommission.</p>
    <h2>5. Kursdaten</h2><p>Kurse lädt unser Server bei Kraken und Angebote bei DFX. Dabei werden keine personenbezogenen Daten von dir übermittelt.</p>
    <h2>6. Kontaktformular</h2><p>Name, E-Mail, Thema und Nachricht speichern wir, um deine Anfrage zu beantworten (Art. 6 Abs. 1 lit. b bzw. f DSGVO), und löschen sie, wenn sie nicht mehr gebraucht werden.</p>
    <h2>7. Cookies</h2><p>Wir setzen nur technisch notwendige Cookies für die Anmeldung. Keine Werbe- oder Analyse-Cookies. Details unter <a href="/cookies" data-link class="accent">Cookies</a>.</p>
    <h2>8. Deine Rechte</h2><p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO) sowie auf Beschwerde bei einer Datenschutz-Aufsichtsbehörde. Schreib uns dafür an die oben genannte E-Mail.</p>`);
}

function pageTerms(app) {
  const c = st.site.company || {};
  legal(app, 'Allgemeine Geschäftsbedingungen', `<h2>1. Geltung</h2><p>Diese AGB gelten für die Nutzung von instantcharge.de, betrieben von ${todo(c.name, 'Firmenname')}.</p>
    <h2>2. Leistungen von instantcharge</h2><p>instantcharge stellt Kursinformationen, Angebotsberechnungen, ein Nutzerkonto mit Auftragsübersicht und den Zugang zur Abwicklung durch die DFX AG bereit. instantcharge kauft, verkauft oder verwahrt selbst keine Kryptowerte für Kunden und nimmt kein Kundengeld entgegen.</p>
    <h2>3. Kauf und Verkauf</h2><p>Verträge über den Kauf oder Verkauf von Kryptowerten kommen ausschließlich zwischen dir und der DFX AG zustande. Es gelten deren Bedingungen, die dir im Zahlungsfenster angezeigt werden. Angebote auf instantcharge sind unverbindliche Berechnungen; maßgeblich ist das Angebot im Zahlungsfenster.</p>
    <h2>4. Konto</h2><p>Die Nutzung des Kontos ist kostenlos. Du bist für die Geheimhaltung deines Passworts verantwortlich. Wir dürfen Konten bei Missbrauch sperren.</p>
    <h2>5. Keine Anlageberatung</h2><p>Inhalte auf instantcharge sind keine Anlageberatung und keine Empfehlung zum Kauf oder Verkauf. Bitte beachte die <a href="/risikohinweise" data-link class="accent">Risikohinweise</a>.</p>
    <h2>6. Vergütung</h2><p>instantcharge berechnet dir keine Gebühren. instantcharge kann von DFX eine Vermittlungsprovision erhalten.</p>
    <h2>7. Haftung</h2><p>Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie bei Verletzung von Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit haften wir nur bei Verletzung wesentlicher Pflichten und begrenzt auf den vorhersehbaren Schaden. Für Kursentwicklungen und die Leistungen von DFX haften wir nicht.</p>
    <h2>8. Schlussbestimmungen</h2><p>Es gilt deutsches Recht. Zwingende Verbraucherschutzvorschriften deines Wohnsitzlandes bleiben unberührt.</p>`);
}

function pageRisk(app) {
  legal(app, 'Risikohinweise', `<div class="warn-box">Kryptowerte sind hochspekulativ. Investiere nur Geld, dessen vollständigen Verlust du verkraften kannst.</div>
    <h2>Kursrisiko</h2><p>Kurse können innerhalb von Minuten stark steigen oder fallen. Ein Totalverlust ist möglich.</p>
    <h2>Kein Einlagenschutz</h2><p>Kryptowerte sind nicht durch eine gesetzliche Einlagensicherung geschützt.</p>
    <h2>Unumkehrbare Überweisungen</h2><p>Transaktionen auf der Blockchain lassen sich nicht zurückholen. Eine falsche Adresse oder ein falsches Netzwerk kann zum Verlust führen.</p>
    <h2>Verwahrung</h2><p>Wer Zugriff auf die privaten Schlüssel deiner Wallet hat, hat Zugriff auf deine Coins. Bewahre Seed-Phrase und Schlüssel sicher und offline auf.</p>
    <h2>Stablecoins</h2><p>Stablecoins wie USDC und USDT sind an den US-Dollar gekoppelt. In Euro schwanken sie mit dem Wechselkurs, und die Kopplung kann versagen.</p>
    <h2>Steuern</h2><p>Gewinne aus Kryptowerten können steuerpflichtig sein. Bewahre deine Belege auf und frag bei Bedarf eine Steuerberatung.</p>
    <h2>Betrug</h2><p>Sei misstrauisch bei Gewinnversprechen, Druck und angeblichen Helfern. instantcharge fragt dich nie nach deiner Seed-Phrase.</p>`);
}

function pageCookies(app) {
  legal(app, 'Cookies', `<p>instantcharge nutzt nur Cookies, die für die Funktion nötig sind. Dafür brauchen wir keine Einwilligung. Wir setzen keine Werbe-, Analyse- oder Tracking-Cookies.</p>
    <div class="card scroll-x"><table class="table"><thead><tr><th>Name</th><th>Zweck</th><th>Dauer</th></tr></thead><tbody>
    <tr><td class="num">ic_s</td><td>Hält dich in deinem Konto angemeldet</td><td>30 Tage</td></tr>
    <tr><td class="num">ic_a</td><td>Anmeldung im Verwaltungsbereich (nur Betreiber)</td><td>1 Tag</td></tr></tbody></table></div>
    <p>Im Zahlungsfenster von DFX können eigene Cookies von DFX gesetzt werden. Dafür gilt die Datenschutzerklärung von DFX.</p>`);
}

function pageNotFound(app) {
  H('Seite nicht gefunden');
  app.innerHTML = `<div class="wrap"><div class="page-head" style="text-align:center;padding:110px 0"><span class="kicker">404</span><h1>Diese Seite gibt es nicht.</h1><p class="lead" style="margin:0 auto 26px">Vielleicht hilft dir einer dieser Wege weiter.</p><div class="hero-cta" style="justify-content:center"><a class="btn btn-dark" href="/" data-link>Zur Startseite</a><a class="btn btn-line" href="/kurse" data-link>Kurse</a></div></div></div>`;
}

// ---------- Router ----------

const ROUTES = [
  [/^\/$/, pageHome], [/^\/kurse$/, pageMarkets], [/^\/kurs\/([A-Za-z]{2,6})$/, pageCoin],
  [/^\/kaufen$/, (a) => pageTrade(a, true)], [/^\/verkaufen$/, (a) => pageTrade(a, false)],
  [/^\/anmelden$/, (a) => pageAuth(a, 'login')], [/^\/registrieren$/, (a) => pageAuth(a, 'register')], [/^\/konto$/, pageAccount],
  [/^\/hilfe$/, pageHelp], [/^\/gebuehren$/, pageFees], [/^\/sicherheit$/, pageSecurity], [/^\/unternehmen$/, pageCompany], [/^\/kontakt$/, pageContact],
  [/^\/impressum$/, pageImprint], [/^\/datenschutz$/, pagePrivacy], [/^\/agb$/, pageTerms], [/^\/risikohinweise$/, pageRisk], [/^\/cookies$/, pageCookies],
  [/^\/fuehrung(?:\/([a-z-]+))?$/, async (a, m) => { const mod = await import(`/admin.js?v=${V}`); return mod.render(a, m[1] || 'uebersicht', { api, esc, eur, num, pct, date, toast, areaChart, coinCell, st }); }],
];

let cleanup = null;
let observer = null;

export function go(path, replace = false) {
  if (replace) history.replaceState(null, '', path); else history.pushState(null, '', path);
  render();
  if (!replace) window.scrollTo({ top: 0, behavior: 'instant' });
}

async function render() {
  $('.mobile-nav')?.remove();
  document.body.style.overflow = '';
  $('.menu-btn')?.setAttribute('aria-expanded', 'false');
  $('.picker')?.remove();
  if (typeof cleanup === 'function') { try { cleanup(); } catch { /* egal */ } }
  cleanup = null;
  const app = $('#app');
  const path = location.pathname.replace(/\/$/, '') || '/';
  const admin = path.startsWith('/fuehrung');
  $('#bottom').hidden = admin;
  const hit = ROUTES.find(([re]) => re.test(path));
  app.classList.remove('fade-page');
  void app.offsetWidth;
  app.classList.add('fade-page');
  if (!hit) pageNotFound(app);
  else cleanup = await hit[1](app, path.match(hit[0]));
  markNav();
  observer?.disconnect();
  observer = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); observer.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el) => observer.observe(el));
}

document.addEventListener('click', (e) => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    e.preventDefault(); e.stopPropagation();
    const set = new Set(st.user?.favorites || []);
    const s = fav.dataset.fav;
    if (set.has(s)) set.delete(s); else set.add(s);
    fav.classList.toggle('on', set.has(s));
    api('/api/account/favorites', { symbols: [...set] }).then((r) => { st.user.favorites = r.favorites; }).catch((err) => toast(err.message));
    return;
  }
  const a = e.target.closest('a[data-link], tr[data-href]');
  if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.tagName === 'TR' && e.target.closest('a,button')) return;
  const href = a.getAttribute('href') || a.dataset.href;
  if (!href?.startsWith('/')) return;
  e.preventDefault();
  go(href);
});
window.addEventListener('popstate', render);
window.addEventListener('scroll', () => $('.hdr')?.classList.toggle('scrolled', scrollY > 8), { passive: true });

async function boot() {
  header();
  footer();
  const [site, me] = await Promise.allSettled([api('/api/site'), api('/api/auth/me')]);
  if (site.status === 'fulfilled') st.site = site.value;
  st.user = me.status === 'fulfilled' ? me.value.user : null;
  header();
  footer();
  await loadCoins();
  render();
  setInterval(() => { if (!document.hidden) loadCoins(); }, 20000);
}
boot();
