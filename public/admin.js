// Verwaltungsbereich („Führung“)
let api, esc, eur, num, pct, date, toast, areaChart, coinCell, st;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const SECTIONS = [['uebersicht', 'Übersicht'], ['auftraege', 'Aufträge'], ['kunden', 'Kunden'], ['anfragen', 'Anfragen'], ['bot', 'KI-Bot'], ['firma', 'Firma & Einstellungen']];

export async function render(app, section, h) {
  ({ api, esc, eur, num, pct, date, toast, areaChart, coinCell, st } = h);
  document.title = 'Führung – instantcharge';
  const me = await api('/api/admin/me').catch(() => ({ admin: false }));
  if (!me.admin) return login(app, me.configured);
  if (!SECTIONS.some(([k]) => k === section)) section = 'uebersicht';
  app.innerHTML = `<div class="adm"><nav class="adm-side" aria-label="Verwaltung">
    ${SECTIONS.map(([k, v]) => `<a href="/fuehrung/${k}" data-link class="${k === section ? 'on' : ''}">${v}<span class="cnt" data-cnt="${k}"></span></a>`).join('')}
    <span class="grow" style="flex:1"></span><a href="/" data-link>← Zur Website</a><a href="#" id="adm-out">Abmelden</a></nav>
    <div class="adm-main" id="adm"></div></div>`;
  $('#adm-out').addEventListener('click', async (e) => { e.preventDefault(); await api('/api/admin/logout', {}).catch(() => {}); location.href = '/fuehrung'; });
  const box = $('#adm');
  const fn = { uebersicht: overview, auftraege: orders, kunden: customers, anfragen: messages, bot: botPage, firma: settings }[section];
  try { return await fn(box); } catch (e) { if (e.status === 401) return login(app, true); box.innerHTML = `<div class="warn-box">${esc(e.message)}</div>`; }
}

function login(app, configured) {
  app.innerHTML = `<div class="wrap"><div class="card auth"><span class="kicker">Führung</span><h1 style="font-size:32px;margin:14px 0 6px">Verwaltung</h1><p class="muted" style="margin:0 0 20px">Nur für den Betreiber von instantcharge.</p>
    ${configured === false ? '<div class="warn-box" style="margin-bottom:14px">Zugang noch nicht eingerichtet: In Railway die Variablen ADMIN_EMAIL und ADMIN_PASSWORD (mindestens 12 Zeichen) setzen.</div>' : ''}
    <form class="form"><label class="input"><span>E-Mail</span><input name="email" type="email" autocomplete="username" required autofocus></label><label class="input"><span>Passwort</span><input name="password" type="password" autocomplete="current-password" required></label><div class="err" role="alert"></div><button class="btn btn-dark btn-lg btn-block">Anmelden</button></form></div></div>`;
  $('form', app).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try { await api('/api/admin/login', { email: f.get('email'), password: f.get('password') }); location.reload(); } catch (err) { $('.err', app).textContent = err.message; }
  });
}

const statusChip = (s) => `<span class="chip ${s === 'Abschluss gemeldet' ? 'green' : s === 'Abgebrochen' ? 'red' : s === 'Beim Anbieter gestartet' ? 'orange' : ''}">${esc(s)}</span>`;
const orderRow = (o) => `<tr><td class="num small">${esc(o.id)}</td><td>${coinCell({ sym: o.symbol, name: o.side })}</td><td class="r num">${o.side === 'Kauf' ? eur(o.amount) : num(o.amount) + ' ' + esc(o.symbol)}</td><td class="r num hide-xs">${o.side === 'Kauf' ? num(o.receive) + ' ' + esc(o.symbol) : eur(o.receive)}</td><td>${statusChip(o.status)}</td><td class="small hide-s">${o.email ? esc(o.email) : '<span class="muted">Gast</span>'}</td><td class="small muted hide-s">${date(o.created)}</td><td class="tiny muted hide-s num">${esc(o.provider_uid || '')}</td></tr>`;
const orderHead = '<thead><tr><th>Auftrag</th><th>Art</th><th class="r">Betrag</th><th class="r hide-xs">Erwartet</th><th>Status</th><th class="hide-s">Kunde</th><th class="hide-s">Datum</th><th class="hide-s">DFX-ID</th></tr></thead>';

async function overview(box) {
  const d = await api('/api/admin/overview');
  const c = d.company || {};
  const missing = ['name', 'street', 'zip', 'city', 'email'].filter((k) => !c[k]);
  const b = d.bot;
  box.innerHTML = `<h1>Übersicht</h1><p class="muted">Stand ${date(Date.now())}</p>
    ${missing.length ? `<div class="warn-box" style="margin-top:16px">Impressum und Datenschutz sind noch unvollständig. <a href="/fuehrung/firma" data-link><b>Firmendaten eintragen →</b></a></div>` : ''}
    <div class="kpis">
      <div class="card kpi"><span>Kunden</span><b class="num">${d.users}</b><span>+${d.usersWeek} in 7 Tagen</span></div>
      <div class="card kpi"><span>Aufträge</span><b class="num">${d.orders}</b><span>${d.ordersDay} in 24 Std.</span></div>
      <div class="card kpi"><span>Gemeldetes Volumen</span><b class="num">${eur(d.reported.volume, 0)}</b><span>${d.reported.n} abgeschlossen gemeldet</span></div>
      <div class="card kpi"><span>Offene Anfragen</span><b class="num">${d.messagesOpen}</b><span><a href="/fuehrung/anfragen" data-link class="accent">ansehen</a></span></div>
    </div>
    <div class="grid g2">
      <div class="card pad"><h2 class="h3">Aufträge der letzten 30 Tage</h2><svg class="mini-chart" id="ov-chart"></svg><div class="tiny muted" id="ov-tip"></div></div>
      <div class="card pad"><h2 class="h3">KI-Bot</h2>
        <p style="margin:12px 0"><span class="chip ${b.mode === 'live' ? 'dark' : ''}">${b.mode === 'live' ? 'LIVE' : 'Simulation'}</span> <span class="chip ${b.running ? 'green' : ''}">${b.running ? 'läuft' : 'angehalten'}</span></p>
        <div class="num" style="font-size:30px;font-weight:600;letter-spacing:-.04em">${eur(b.equity)}</div>
        <div class="${b.equity >= b.start ? 'up' : 'down'} num">${pct((b.equity / b.start - 1) * 100)} seit Start</div>
        ${b.halted ? `<p class="warn-box small" style="margin-top:12px">${esc(b.halted)}</p>` : ''}
        <a class="btn btn-line btn-sm" style="margin-top:14px" href="/fuehrung/bot" data-link>Zum Bot</a></div>
    </div>
    <div class="card scroll-x" style="margin-top:18px"><div class="pad" style="padding-bottom:0"><h2 class="h3">Neueste Aufträge</h2></div><table class="table">${orderHead}<tbody>${d.recentOrders.map(orderRow).join('') || '<tr><td colspan="8" class="empty">Noch keine Aufträge.</td></tr>'}</tbody></table></div>
    <div class="card pad" style="margin-top:18px"><h2 class="h3">Protokoll</h2><div class="small" style="margin-top:10px;display:grid;gap:6px">${d.log.map((l) => `<div><span class="muted num tiny">${date(l.ts)}</span> · <b>${esc(l.kind)}</b> ${esc(l.text)}</div>`).join('') || '<span class="muted">Leer</span>'}</div></div>`;
  const days = [];
  for (let i = 29; i >= 0; i--) { const dt = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10); days.push([Date.parse(dt), d.perDay.find((x) => x.d === dt)?.n || 0]); }
  areaChart($('#ov-chart'), days, { color: '#ff5708', tip: (p) => { $('#ov-tip').textContent = p ? `${date(p[0], false)}: ${p[1]} Aufträge` : ''; } });
}

async function orders(box) {
  const d = await api('/api/admin/orders');
  box.innerHTML = `<h1>Aufträge</h1><p class="muted">Alle über instantcharge gestarteten Käufe und Verkäufe. Zahlung und Auszahlung laufen bei DFX. Den verbindlichen Status siehst du im DFX-Partnerbereich.</p>
    <div class="tabs-row" style="margin-top:16px"><input class="btn btn-sm btn-line" id="of" placeholder="Suchen: Auftrag, E-Mail, Währung …" style="flex:1;max-width:360px;text-align:left;font-weight:400"></div>
    <div class="card scroll-x"><table class="table">${orderHead}<tbody id="ot"></tbody></table></div>`;
  const fill = (q = '') => { const list = d.orders.filter((o) => JSON.stringify(o).toLowerCase().includes(q)); $('#ot').innerHTML = list.map(orderRow).join('') || '<tr><td colspan="8" class="empty">Keine Aufträge.</td></tr>'; };
  $('#of').addEventListener('input', (e) => fill(e.target.value.trim().toLowerCase()));
  fill();
}

async function customers(box) {
  const d = await api('/api/admin/customers');
  box.innerHTML = `<h1>Kunden</h1><p class="muted">${d.customers.length} Konten</p>
    <div class="card scroll-x" style="margin-top:16px"><table class="table"><thead><tr><th>E-Mail</th><th>Name</th><th class="r">Aufträge</th><th class="hide-xs">Registriert</th><th class="hide-s">Zuletzt angemeldet</th></tr></thead><tbody>
    ${d.customers.map((u) => `<tr><td>${esc(u.email)}</td><td>${esc(u.name)}</td><td class="r num">${u.orders}</td><td class="small muted hide-xs">${date(u.created)}</td><td class="small muted hide-s">${date(u.last_login)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Noch keine Kunden.</td></tr>'}</tbody></table></div>`;
}

async function messages(box) {
  const d = await api('/api/admin/messages');
  box.innerHTML = `<h1>Anfragen</h1><p class="muted">Nachrichten aus dem Kontaktformular.</p><div style="display:grid;gap:12px;margin-top:18px">
    ${d.messages.map((m) => `<div class="card pad" style="${m.done ? 'opacity:.6' : ''}"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b>${esc(m.name)}</b> · <a class="accent" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Ihre Anfrage bei instantcharge: ' + m.topic)}">${esc(m.email)}</a><div class="tiny muted">${esc(m.topic)} · ${date(m.created)}</div></div>
      <button class="btn btn-sm ${m.done ? 'btn-line' : 'btn-dark'}" data-done="${m.id}" data-v="${m.done ? 0 : 1}">${m.done ? 'Wieder öffnen' : 'Erledigt'}</button></div><p style="white-space:pre-wrap;margin:12px 0 0">${esc(m.body)}</p></div>`).join('') || '<div class="card empty">Keine Anfragen.</div>'}</div>`;
  if (box.dataset.bound) return;
  box.dataset.bound = '1';
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-done]');
    if (!b) return;
    b.disabled = true;
    try { await api(`/api/admin/messages/${b.dataset.done}/done`, { done: b.dataset.v === '1' }); } catch (err) { toast(err.message); }
    messages(box);
  });
}

async function settings(box) {
  const d = await api('/api/admin/settings');
  const c = d.company;
  const F = [['name', 'Firmenname', 'z. B. instantcharge'], ['legalForm', 'Rechtsform', 'z. B. UG (haftungsbeschränkt)'], ['ceo', 'Geschäftsführung / Inhaber', ''], ['street', 'Straße und Hausnummer', ''], ['zip', 'PLZ', ''], ['city', 'Ort', ''], ['country', 'Land', 'Deutschland'], ['email', 'E-Mail für Kunden', 'info@instantcharge.de'], ['phone', 'Telefon (freiwillig)', ''], ['register', 'Registernummer', 'z. B. HRB 12345'], ['registerCourt', 'Registergericht', 'z. B. Amtsgericht Köln'], ['vatId', 'USt-IdNr.', 'z. B. DE123456789'], ['supervisor', 'Aufsicht / Erlaubnis (falls vorhanden)', '']];
  box.innerHTML = `<h1>Firma &amp; Einstellungen</h1><p class="muted">Diese Angaben erscheinen in Impressum, Datenschutz, AGB und auf „Über uns“.</p>
    <form class="form" style="margin-top:18px">
      <div class="card pad"><h2 class="h3" style="margin-bottom:14px">Unternehmensdaten</h2><div class="cfg">${F.map(([k, l, ph]) => `<label class="input"><span>${l}</span><input name="${k}" value="${esc(c[k] || '')}" placeholder="${esc(ph)}" maxlength="200"></label>`).join('')}</div></div>
      <div class="card pad"><h2 class="h3" style="margin-bottom:14px">Partner &amp; Hinweise</h2><div class="cfg">
        <label class="input"><span>DFX-Empfehlungscode (refcode)</span><input name="dfxRef" value="${esc(d.dfxRef)}" placeholder="aus deinem DFX-Konto" maxlength="40"><small class="tiny muted">Wird an jeden Kauf angehängt, damit DFX dir Provision zuordnen kann.</small></label>
        <label class="input" style="grid-column:span 2"><span>Hinweis-Banner oben auf der Website (leer = aus)</span><input name="banner" value="${esc(d.banner)}" maxlength="240"></label></div></div>
      <div class="err"></div><div><button class="btn btn-dark btn-lg">Speichern</button></div></form>`;
  $('form', box).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const company = {};
    for (const [k] of F) company[k] = f[k];
    try { await api('/api/admin/settings', { company, dfxRef: f.dfxRef, banner: f.banner }); st.site.company = company; toast('Gespeichert.'); $('.err', box).textContent = ''; } catch (err) { $('.err', box).textContent = err.message; }
  });
}

// ---------- KI-Bot ----------

const CFG = [
  ['budget', 'Bot-Budget (€)', 'So viel Geld darf der Bot höchstens einsetzen.'],
  ['positionPct', 'Einsatz je Kauf (% vom Budget)', ''],
  ['maxPositions', 'Gleichzeitige Positionen', ''],
  ['entryProb', 'Kaufschwelle (Wahrscheinlichkeit 0–1)', 'Höher = seltener, vorsichtiger.'],
  ['exitProb', 'Verkaufsschwelle (0–1)', 'Fällt das Signal darunter, wird verkauft.'],
  ['stopLossPct', 'Stop-Loss (%)', ''],
  ['takeProfitPct', 'Gewinnziel (%)', ''],
  ['maxHoldHours', 'Maximale Haltedauer (Std.)', ''],
  ['dailyLossPct', 'Tagesverlust-Grenze (%)', 'Danach keine neuen Käufe bis morgen.'],
  ['maxDrawdownPct', 'Notbremse (% unter Höchststand)', 'Danach stoppt der Bot ganz.'],
  ['feePct', 'Gebühr je Handel (%)', 'Kraken: meist 0,25–0,40 %.'],
];

async function botPage(box) {
  let d = await api('/api/admin/bot');
  const paint = () => {
    const l = d.ledger || { positions: [] };
    const live = d.mode === 'live';
    const change = l.start ? (l.equity / l.start - 1) * 100 : 0;
    const s = d.stats || {};
    box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:end;gap:14px;flex-wrap:wrap"><div><h1>KI-Bot</h1><p class="muted" style="margin:0">Handelt nur das Bot-Budget auf deinem eigenen Kraken-Konto. Kein Kundengeld.</p></div>
      <div class="row-actions">
        <span class="chip ${live ? 'dark' : 'orange'}" style="padding:8px 12px">${live ? 'LIVE · echtes Geld' : 'Simulation · kein echtes Geld'}</span>
        <button class="btn ${d.running ? 'btn-line' : 'btn-orange'}" data-act="run">${d.running ? 'Anhalten' : 'Starten'}</button>
      </div></div>
      ${d.halted ? `<div class="warn-box" style="margin-top:16px">${esc(d.halted)}</div>` : ''}
      ${d.lastError ? `<div class="warn-box" style="margin-top:12px"><b>Letzter Fehler:</b> ${esc(d.lastError)}</div>` : ''}
      <div class="kpis">
        <div class="card kpi"><span>Bot-Wallet gesamt</span><b class="num">${eur(l.equity)}</b><span class="${change >= 0 ? 'up' : 'down'} num">${pct(change)} seit Start</span></div>
        <div class="card kpi"><span>Freies Geld</span><b class="num">${eur(l.cash)}</b><span>Budget ${eur(d.config.budget, 0)}</span></div>
        <div class="card kpi"><span>Abgeschlossene Trades</span><b class="num">${s.sells || 0}</b><span>${s.sells ? Math.round((s.wins / s.sells) * 100) + ' % mit Gewinn' : '–'}</span></div>
        <div class="card kpi"><span>Ergebnis realisiert</span><b class="num ${(s.pnl || 0) >= 0 ? 'up' : 'down'}">${eur(s.pnl || 0, 2)}</b><span>Gebühren ${eur(s.fees || 0, 2)}</span></div>
      </div>
      <div class="grid g2">
        <div class="card pad"><h2 class="h3">Verlauf der Bot-Wallet</h2><svg class="mini-chart" id="eq"></svg><div class="tiny muted" id="eq-tip">${d.equity.length < 2 ? 'Der Verlauf füllt sich, sobald der Bot läuft.' : ''}</div></div>
        <div class="card pad"><h2 class="h3">Signale jetzt</h2><p class="tiny muted" style="margin:4px 0 12px">Geschätzte Wahrscheinlichkeit, dass der Kurs in 4 Stunden um mehr als die Gebühren steigt. Kauf ab ${pct(d.config.entryProb * 100, 0).replace('+', '')}.</p>
          <div style="display:grid;gap:12px">${Object.entries(d.signals).map(([sym, x]) => `<div><div style="display:flex;justify-content:space-between" class="small"><span>${coinCell({ sym, name: sym }, false)}</span><span class="num">${x.p == null ? '–' : Math.round(x.p * 100) + ' %'} · ${eur(x.price)}</span></div><div class="bar" style="margin-top:6px"><i class="${x.p >= d.config.entryProb ? 'hot' : ''}" data-w="${Math.round((x.p || 0) * 100)}"></i></div></div>`).join('') || '<span class="muted">Noch keine Signale.</span>'}</div>
          <p class="tiny muted" style="margin:12px 0 0">Letzte Entscheidung: ${date(d.lastDecision)}</p></div>
      </div>
      <div class="card scroll-x" style="margin-top:18px"><div class="pad" style="padding-bottom:0;display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 class="h3">Offene Positionen</h2>${l.positions.length ? '<button class="btn btn-line btn-sm" data-act="close">Alle verkaufen</button>' : ''}</div>
        <table class="table"><thead><tr><th>Coin</th><th class="r">Menge</th><th class="r">Einstieg</th><th class="r">Jetzt</th><th class="r">Wert</th><th class="r">Ergebnis</th><th class="hide-s">Seit</th></tr></thead><tbody>
        ${l.positions.map((p) => `<tr><td>${coinCell({ sym: p.sym, name: p.sym }, false)}</td><td class="r num">${num(p.qty, 6)}</td><td class="r num">${eur(p.entry)}</td><td class="r num">${eur(p.price)}</td><td class="r num">${eur(p.value)}</td><td class="r num ${p.value >= p.cost ? 'up' : 'down'}">${eur(p.value - p.cost)}</td><td class="small muted hide-s">${date(p.ts)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Keine offenen Positionen.</td></tr>'}</tbody></table></div>

      <div class="grid g2" style="margin-top:18px">
        <div class="card pad"><h2 class="h3">Rücktest</h2>
          ${d.backtest ? `<p class="small muted" style="margin:6px 0 14px">Modell auf älteren Kursen trainiert und dann auf den letzten ${Math.round((d.backtest.to - d.backtest.from) / 86400e3 * 10) / 10} Tagen getestet (${date(d.backtest.from, false)} – ${date(d.backtest.to, false)}), mit Gebühren.</p>
            <div class="stats" style="grid-template-columns:1fr 1fr"><div><span>Bot</span><b class="num ${d.backtest.returnPct >= 0 ? 'up' : 'down'}">${pct(d.backtest.returnPct)}</b></div><div><span>Nur halten</span><b class="num ${d.backtest.holdPct >= 0 ? 'up' : 'down'}">${pct(d.backtest.holdPct)}</b></div><div><span>Trades</span><b class="num">${d.backtest.trades}</b></div><div><span>Größter Rückgang</span><b class="num">${pct(-d.backtest.maxDrawdownPct)}</b></div></div>
            <p class="tiny muted" style="margin:12px 0 0">Ein Rücktest über wenige Tage sagt wenig über die Zukunft. Gewinne sind nicht garantiert.</p>` : '<p class="muted">Noch nicht genug Kursdaten.</p>'}</div>
        <div class="card pad"><h2 class="h3">Modell</h2><p class="small muted" style="margin:6px 0 12px">Logistische Regression auf 15-Minuten-Kerzen, stündlich neu trainiert${d.model ? `, zuletzt ${date(d.model.trainedAt)} mit ${d.model.samples} Beispielen` : ''}.</p>
          ${d.model ? `<div style="display:grid;gap:6px" class="small">${d.model.weights.map(([n, w]) => `<div style="display:grid;grid-template-columns:110px 1fr 54px;gap:10px;align-items:center"><span class="muted">${esc({ r1: 'Kurs 15 Min.', r4: 'Kurs 1 Std.', r16: 'Kurs 4 Std.', r48: 'Kurs 12 Std.', rsi: 'RSI', ema: 'Trend (EMA)', vol: 'Schwankung', range: 'Lage im Bereich', volume: 'Handelsvolumen' }[n] || n)}</span><div class="bar"><i class="${w > 0 ? 'hot' : ''}" data-w="${Math.min(100, Math.abs(w) * 100)}"></i></div><span class="num tiny r">${w > 0 ? '+' : ''}${w}</span></div>`).join('')}</div>` : ''}</div>
      </div>

      <form class="card pad" id="cfg" style="margin-top:18px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><h2 class="h3">Einstellungen</h2>${d.running ? '<span class="tiny muted">Zum Ändern den Bot anhalten.</span>' : ''}</div>
        <fieldset ${d.running ? 'disabled' : ''} style="border:0;padding:0;margin:16px 0 0">
        <div class="input" style="margin-bottom:14px"><span>Kryptowährungen</span><div class="coin-checks">${['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'LINK', 'BNB'].map((sym) => `<label><input type="checkbox" name="symbols" value="${sym}" ${d.config.symbols.includes(sym) ? 'checked' : ''}><img src="/coins/${sym.toLowerCase()}.png" alt="">${sym}</label>`).join('')}</div></div>
        <div class="cfg">${CFG.map(([k, label, hint]) => `<label class="input"><span>${label}</span><input name="${k}" type="number" step="any" min="${d.limits[k][0]}" max="${d.limits[k][1]}" value="${d.config[k]}">${hint ? `<small class="tiny muted">${hint}</small>` : ''}</label>`).join('')}</div>
        <div class="err" style="margin-top:10px"></div><button class="btn btn-dark" style="margin-top:12px">Speichern</button></fieldset></form>

      <div class="card pad" style="margin-top:18px"><h2 class="h3">Live-Handel</h2>
        <p class="small muted">Für echte Trades braucht der Bot einen API-Schlüssel deines Kraken-Kontos mit den Rechten „Abfragen“ und „Orders erstellen“ (ohne Auszahlungsrecht). Die Schlüssel kommen als KRAKEN_API_KEY und KRAKEN_API_SECRET in die Railway-Variablen, nie in den Chat. Lege für die Bot-Wallet am besten ein eigenes Kraken-Konto an und zahle dort nur das Bot-Budget ein.</p>
        <p class="small">Schlüssel: ${d.keys ? '<span class="chip green">hinterlegt</span>' : '<span class="chip red">fehlen</span>'}</p>
        <div class="row-actions"><button class="btn btn-line" data-act="test" ${d.keys ? '' : 'disabled'}>Verbindung testen</button>
          ${live ? '<button class="btn btn-line" data-act="paper">Zur Simulation wechseln</button>' : `<button class="btn btn-dark" data-act="live" ${d.keys && !d.running ? '' : 'disabled'}>Live schalten</button>`}
          <button class="btn btn-ghost" data-act="reset">${live ? 'Live-Wallet neu beginnen' : 'Simulation zurücksetzen'}</button></div>
        <div id="test-out" class="small" style="margin-top:12px"></div></div>

      <div class="card scroll-x" style="margin-top:18px"><div class="pad" style="padding-bottom:0"><h2 class="h3">Letzte Trades</h2></div><table class="table"><thead><tr><th>Zeit</th><th>Art</th><th>Coin</th><th class="r">Menge</th><th class="r">Preis</th><th class="r">Betrag</th><th class="r">Ergebnis</th><th class="hide-s">Grund</th></tr></thead><tbody>
        ${d.trades.map((t) => `<tr><td class="small muted">${date(t.ts)}</td><td><span class="chip ${t.side === 'Kauf' ? '' : 'dark'}">${esc(t.side)}</span></td><td>${esc(t.symbol)}</td><td class="r num">${num(t.qty, 6)}</td><td class="r num">${eur(t.price)}</td><td class="r num">${eur(t.cost)}</td><td class="r num ${t.pnl == null ? '' : t.pnl >= 0 ? 'up' : 'down'}">${t.pnl == null ? '' : eur(t.pnl)}</td><td class="small muted hide-s">${esc(t.reason)}${t.txid ? ` · <span class="num">${esc(t.txid)}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Noch keine Trades.</td></tr>'}</tbody></table></div>`;
    $$('.bar i[data-w]', box).forEach((i) => { i.style.width = i.dataset.w + '%'; });
    if (d.equity.length >= 2) areaChart($('#eq'), d.equity.map((x) => [x.ts, x.equity]), { tip: (p) => { $('#eq-tip').textContent = p ? `${date(p[0])}: ${eur(p[1])}` : ''; } });
  };
  paint();

  box.addEventListener('submit', async (e) => {
    if (e.target.id !== 'cfg') return;
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { symbols: f.getAll('symbols') };
    for (const [k] of CFG) body[k] = Number(f.get(k));
    try { d = await api('/api/admin/bot/config', body); toast('Gespeichert. Rücktest folgt beim nächsten Lauf.'); paint(); } catch (err) { $('#cfg .err').textContent = err.message; }
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    b.disabled = true;
    try {
      if (act === 'run') d = await api('/api/admin/bot/run', { on: !d.running });
      if (act === 'close' && confirm('Alle offenen Positionen jetzt verkaufen?')) d = await api('/api/admin/bot/close-all', {});
      if (act === 'reset' && confirm(d.mode === 'live' ? 'Live-Buchhaltung neu beginnen? (Nur ohne offene Positionen möglich.)' : 'Simulation auf das Budget zurücksetzen?')) d = await api('/api/admin/bot/reset', {});
      if (act === 'paper') d = await api('/api/admin/bot/mode', { mode: 'paper' });
      if (act === 'live') {
        const word = prompt('Ab jetzt handelt der Bot mit echtem Geld auf deinem Kraken-Konto, bis zum Bot-Budget. Verluste sind möglich.\n\nZum Bestätigen LIVE eintippen:');
        if (word !== 'LIVE') { b.disabled = false; return; }
        d = await api('/api/admin/bot/mode', { mode: 'live', confirm: 'LIVE' });
      }
      if (act === 'test') { const r = await api('/api/admin/bot/test', {}); $('#test-out').innerHTML = `<div class="${r.ok ? 'ok-box' : 'warn-box'}">${esc(r.text)}</div>`; b.disabled = false; return; }
      paint();
    } catch (err) { toast(err.message); b.disabled = false; }
  });
  const t = setInterval(async () => { if (document.hidden || box.querySelector('#cfg :focus')) return; try { d = await api('/api/admin/bot'); paint(); } catch { /* still */ } }, 30000);
  return () => clearInterval(t);
}
