'use strict';
const $ = s => document.querySelector(s);
// Costruisce elementi senza innerHTML: i testi inseriti dall'utente restano testo.
function h(tag, attrs, ...kids) {
  const e = document.createElementNS(['svg', 'rect', 'line', 'text', 'path'].includes(tag) ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter(c => c != null && c !== false));
  return e;
}
const eur = n => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n);
const dmy = d => d ? d.split('-').reverse().join('/') : '';
const sum = (a, f) => a.reduce((t, v) => t + f(v), 0);
const nextId = a => a.reduce((m, v) => Math.max(m, v.id), 0) + 1;

let theme = loadTheme();
const hashSector = new URLSearchParams(location.hash.slice(1)).get('k');
let sector = [hashSector, store.get('sector')].find(k => Object.hasOwn(SECTORS, k || '')) || 'riparazioni';
let db, view = 'dashboard', period = 60;
const filters = { q: '', status: '', type: '' };
const S = () => SECTORS[sector];
const code = id => `${S().code}-${String(id).padStart(4, '0')}`;

function loadData() {
  const d = store.get('data.' + sector);
  db = d && ['records', 'moves', 'clients', 'subjects', 'costs'].every(k => Array.isArray(d[k])) ? d : seedData(sector);
}
const save = () => { if (!store.set('data.' + sector, db)) toast('Memoria del browser non disponibile: le modifiche valgono fino alla chiusura'); };

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3000);
}

const VIEWS = () => ({ dashboard: 'Dashboard', records: S().records, moves: 'Movimenti', clients: 'Clienti', lists: 'Elenchi', data: 'Dati ed esportazione', features: 'Funzioni su richiesta' });

function render() {
  applyTheme(theme, S().company);
  $('#nav').replaceChildren(...Object.entries(VIEWS()).map(([k, label]) =>
    h('button', { type: 'button', 'aria-current': k === view ? 'page' : false, onclick: () => { view = k; Object.assign(filters, { q: '', status: '', type: '' }); render(); } }, label)));
  $('#title').textContent = VIEWS()[view];
  $('#tip').hidden = true;
  $('#view').replaceChildren(...PAGES[view]());
}

/* ---------- componenti ---------- */
const button = (label, onclick, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick }, label);
const card = (title, ...kids) => h('section', { class: 'card' }, title && h('h2', {}, title), ...kids);
function table(cols, rows, onRow) {
  if (!rows.length) return h('p', { class: 'empty' }, 'Nessun risultato');
  return h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, cols.map(c => h('th', { class: c.num ? 'num' : false }, c.label)))),
    h('tbody', {}, rows.map(r => h('tr', {}, cols.map((c, i) => h('td', { class: c.num ? 'num' : false },
      i === 0 && onRow ? h('button', { type: 'button', class: 'link', onclick: () => onRow(r) }, c.get(r)) : c.get(r))))))));
}
const badge = s => h('span', { class: 'badge ' + (s === S().done ? 'ok' : s === S().cancelled ? 'off' : 'open') }, s);
const recordCols = () => [
  { label: 'Codice', get: r => code(r.id) }, { label: 'Cliente', get: r => r.client },
  { label: S().subject, get: r => r.subject }, { label: S().detail, get: r => r.detail },
  { label: 'Stato', get: r => badge(r.status) }, { label: 'Apertura', get: r => dmy(r.opened) },
  { label: 'Importo', num: true, get: r => eur(r.price) }
];
// Ricerca: ridisegna solo i risultati, il campo mantiene il focus.
function listView(addLabel, onAdd, select, results) {
  const out = h('div');
  const draw = () => out.replaceChildren(results());
  draw();
  return [h('div', { class: 'toolbar' },
    h('input', { type: 'search', placeholder: 'Cerca', 'aria-label': 'Cerca', value: filters.q, oninput: e => { filters.q = e.target.value; draw(); } }),
    select && h('select', { 'aria-label': select.label, onchange: e => { filters[select.key] = e.target.value; draw(); } },
      h('option', { value: '' }, select.label), select.options.map(o => h('option', { selected: o === filters[select.key] }, o))),
    button(addLabel, onAdd, 'primary')), card('', out)];
}
const match = (...v) => v.join(' ').toLowerCase().includes(filters.q.trim().toLowerCase());

/* ---------- grafico entrate / uscite ---------- */
function chart() {
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i);
    const key = iso(d).slice(0, 7);
    const of = type => sum(db.moves.filter(m => m.type === type && m.date.startsWith(key)), m => m.amount);
    return { label: d.toLocaleDateString('it-IT', { month: 'short' }), in: of('Entrata'), out: of('Uscita') };
  });
  const W = 600, H = 220, L = 52, B = 24;
  const raw = Math.max(1, ...months.flatMap(m => [m.in, m.out]));
  const unit = 10 ** Math.floor(Math.log10(raw)), max = Math.ceil(raw / unit * 2) / 2 * unit;
  const y = v => (H - B) - v / max * (H - B - 10);
  const slot = (W - L) / months.length, tip = $('#tip');
  const bar = (x, v, cls, text) => {
    const top = y(v), r = Math.min(4, H - B - top);
    const show = e => { tip.textContent = text; tip.hidden = false; const b = e.target.getBoundingClientRect(); tip.style.left = b.left + b.width / 2 + 'px'; tip.style.top = b.top - 6 + 'px'; };
    return h('path', { class: cls, tabindex: 0, 'aria-label': text, d: `M${x} ${H - B}V${top + r}q0 ${-r} ${r} ${-r}h${22 - 2 * r}q${r} 0 ${r} ${r}V${H - B}z`, onpointerenter: show, onfocus: show, onpointerleave: () => tip.hidden = true, onblur: () => tip.hidden = true });
  };
  return card('Entrate e uscite, ultimi 6 mesi',
    h('div', { class: 'legend' }, h('span', { class: 'k-in' }, 'Entrate'), h('span', { class: 'k-out' }, 'Uscite')),
    h('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'group', 'aria-label': 'Entrate e uscite per mese' },
      [0, .5, 1].map(t => [h('line', { x1: L, x2: W, y1: y(max * t), y2: y(max * t) }),
        h('text', { x: L - 8, y: y(max * t) + 4, 'text-anchor': 'end' }, Math.round(max * t).toLocaleString('it-IT'))]),
      months.map((m, i) => {
        const c = L + slot * i + slot / 2;
        return [bar(c - 23, m.in, 'in', `${m.label}: entrate ${eur(m.in)}`), bar(c + 1, m.out, 'out', `${m.label}: uscite ${eur(m.out)}`),
          h('text', { x: c, y: H - 6, 'text-anchor': 'middle' }, m.label)];
      })),
    h('details', {}, h('summary', {}, 'Tabella'), table([
      { label: 'Mese', get: m => m.label }, { label: 'Entrate', num: true, get: m => eur(m.in) }, { label: 'Uscite', num: true, get: m => eur(m.out) }], months)));
}

/* ---------- pagine ---------- */
const PAGES = {
  dashboard() {
    const from = daysAgo(period - 1);
    const moves = db.moves.filter(m => m.date >= from && m.date <= daysAgo(0));
    const inc = sum(moves.filter(m => m.type === 'Entrata'), m => m.amount), out = sum(moves.filter(m => m.type === 'Uscita'), m => m.amount);
    const open = db.records.filter(r => r.status !== S().done && r.status !== S().cancelled);
    const kpi = (l, v) => h('div', { class: 'kpi' }, h('span', {}, l), h('strong', {}, v));
    const counts = S().statuses.map(s => [s, open.filter(r => r.status === s).length]).filter(([s]) => s !== S().done && s !== S().cancelled);
    const max = Math.max(1, ...counts.map(c => c[1]));
    return [
      h('div', { class: 'toolbar', role: 'group', 'aria-label': 'Periodo' }, [30, 60, 180, 365].map(p =>
        h('button', { type: 'button', class: 'btn', 'aria-pressed': String(p === period), onclick: () => { period = p; render(); } }, `Ultimi ${p} giorni`))),
      h('div', { class: 'kpis' }, kpi(`${S().records} aperte`.replace('Ordini aperte', 'Ordini aperti'), open.length), kpi('Entrate', eur(inc)), kpi('Uscite', eur(out)), kpi('Saldo', eur(inc - out))),
      h('div', { class: 'grid' }, chart(),
        card('Aperti per stato', counts.map(([s, n]) => h('div', { class: 'meter' }, h('span', {}, s), h('b', {}, n), h('i', {}, h('i', { style: `width:${n / max * 100}%` })))))),
      card('Ultimi inserimenti', table(recordCols(), [...db.records].sort((a, b) => b.opened.localeCompare(a.opened) || b.id - a.id).slice(0, 6), editRecord))
    ];
  },
  records: () => listView('Nuovo inserimento', () => editRecord(), { key: 'status', label: 'Tutti gli stati', options: S().statuses }, () =>
    table(recordCols(), db.records.filter(r => (!filters.status || r.status === filters.status) && match(code(r.id), r.client, r.subject, r.detail))
      .sort((a, b) => b.opened.localeCompare(a.opened) || b.id - a.id), editRecord)),
  moves: () => listView('Nuovo movimento', () => editMove(), { key: 'type', label: 'Entrate e uscite', options: ['Entrata', 'Uscita'] }, () =>
    table([
      { label: 'Data', get: m => dmy(m.date) }, { label: 'Tipo', get: m => m.type }, { label: 'Categoria', get: m => m.category },
      { label: 'Riferimento', get: m => m.record ? code(m.record) : '' }, { label: 'Nota', get: m => m.note }, { label: 'Importo', num: true, get: m => eur(m.amount) }
    ], db.moves.filter(m => (!filters.type || m.type === filters.type) && match(dmy(m.date), m.category, m.note, m.record ? code(m.record) : ''))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), editMove)),
  clients: () => listView('Nuovo cliente', () => editClient(), null, () =>
    table([
      { label: 'Nome', get: c => c.name }, { label: 'Telefono', get: c => c.phone }, { label: 'E-mail', get: c => c.email },
      { label: S().records, num: true, get: c => db.records.filter(r => r.client === c.name).length }
    ], db.clients.filter(c => match(c.name, c.phone, c.email)), editClient)),
  lists() {
    const editList = (title, key) => {
      const input = h('input', { required: true, maxlength: 40, 'aria-label': 'Nuova voce: ' + title, placeholder: 'Nuova voce' });
      return card(title,
        h('ul', { class: 'items' }, db[key].map((v, i) => h('li', {}, v, h('button', { type: 'button', class: 'link', 'aria-label': 'Rimuovi ' + v, onclick: () => {
          if (db[key].length < 2) return toast('Serve almeno una voce');
          db[key].splice(i, 1); save(); render(); } }, 'Rimuovi')))),
        h('form', { class: 'toolbar', onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (v && !db[key].includes(v)) { db[key].push(v); save(); render(); } } },
          input, h('button', { class: 'btn' }, 'Aggiungi')));
    };
    return [h('div', { class: 'grid even' }, editList(S().subject, 'subjects'), editList('Categorie di spesa', 'costs'))];
  },
  data: () => [
    card('Esportazione CSV (apribile con Excel)', h('div', { class: 'toolbar' },
      button(S().records, () => csv(S().records, ['Codice', 'Cliente', S().subject, S().detail, 'Stato', 'Apertura', 'Chiusura', 'Importo'],
        db.records.map(r => [code(r.id), r.client, r.subject, r.detail, r.status, dmy(r.opened), dmy(r.closed), r.price]))),
      button('Movimenti', () => csv('Movimenti', ['Data', 'Tipo', 'Categoria', 'Riferimento', 'Nota', 'Importo'],
        db.moves.map(m => [dmy(m.date), m.type, m.category, m.record ? code(m.record) : '', m.note, m.amount]))),
      button('Clienti', () => csv('Clienti', ['Nome', 'Telefono', 'E-mail'], db.clients.map(c => [c.name, c.phone, c.email]))))),
    card('Ripristino', h('p', {}, 'Elimina le modifiche di questo settore e rigenera i dati fittizi.'),
      button('Ripristina dati demo', () => { if (confirm('Eliminare le modifiche di questo settore?')) { store.del('data.' + sector); loadData(); render(); toast('Dati ripristinati'); } }, 'danger'))
  ],
  features: () => [
    card('Funzioni non attive in questa demo web', h('p', {}, 'Disponibili in un gestionale desktop Windows realizzato su misura.'),
      h('ul', { class: 'features' }, [
        ['Dati in locale', 'Database sul PC, utilizzabile senza connessione'],
        ['Più postazioni', 'Sincronizzazione in rete locale tra PC titolare e PC dipendenti'],
        ['Copie di sicurezza', 'Backup automatici cifrati'],
        ['Accessi', 'Accesso personale e permessi per ruolo'],
        ['Aggiornamenti', 'Installazione dal programma con verifica della firma'],
        ['Importazione', 'Caricamento dei dati da fogli Excel esistenti']
      ].map(([t, d]) => h('li', {}, h('strong', {}, t), h('span', {}, d))))),
    card('Contatto', h('a', { class: 'btn primary', href: document.querySelector('.by').href, target: '_blank', rel: 'noopener' }, 'Sito The Citadel'))
  ]
};

function csv(name, head, rows) {
  // L'apostrofo impedisce a Excel di interpretare un testo come formula.
  const cell = v => { let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const blob = new Blob(['\ufeff' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: name.toLowerCase() + '.csv' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- moduli di inserimento ---------- */
function form(title, fields, values, onSave, onDelete) {
  const dlg = $('#editor'), inputs = {};
  const rows = fields.map(f => {
    const v = values[f.key] ?? '';
    inputs[f.key] = f.options
      ? h('select', {}, [...new Set([...f.options, v].filter(Boolean))].map(o => h('option', { selected: o === v }, o)))
      : h('input', { type: f.type || 'text', value: v, required: f.required, min: f.type === 'number' ? 0 : false, max: f.type === 'number' ? 1000000 : false, step: f.type === 'number' ? '0.01' : false, maxlength: 80 });
    return h('label', {}, f.label, inputs[f.key]);
  });
  dlg.replaceChildren(h('form', { onsubmit: e => {
    e.preventDefault();
    const out = {};
    for (const f of fields) out[f.key] = f.type === 'number' ? Number(inputs[f.key].value) : inputs[f.key].value.trim();
    if (onSave(out) === false) return;
    save(); dlg.close(); render(); toast('Salvato');
  } },
    h('h2', { id: 'editorTitle' }, title), rows,
    h('div', { class: 'actions' },
      onDelete && button('Elimina', () => { if (confirm('Eliminare questo elemento?')) { onDelete(); save(); dlg.close(); render(); toast('Eliminato'); } }, 'danger'),
      button('Annulla', () => dlg.close()), h('button', { class: 'btn primary' }, 'Salva'))));
  dlg.showModal();
}
function editRecord(r) {
  const s = S();
  if (!r && !db.clients.length) return toast('Inserire prima un cliente');
  form(r ? `${s.record} ${code(r.id)}` : 'Nuovo inserimento', [
    { key: 'client', label: 'Cliente', options: db.clients.map(c => c.name) },
    { key: 'subject', label: s.subject, options: db.subjects },
    { key: 'detail', label: s.detail, required: true },
    { key: 'status', label: 'Stato', options: s.statuses },
    { key: 'opened', label: 'Data di apertura', type: 'date', required: true },
    { key: 'price', label: `Importo in euro (con stato "${s.done}" crea l'entrata)`, type: 'number', required: true }
  ], r || { opened: daysAgo(0), status: s.statuses[0], price: 0 }, v => {
    const rec = r || { id: nextId(db.records), closed: '' };
    const ended = v.status === s.done || v.status === s.cancelled;
    Object.assign(rec, v, { closed: ended ? rec.closed || daysAgo(0) : '' });
    if (!r) db.records.push(rec);
    let m = db.moves.find(x => x.record === rec.id);
    if (v.status !== s.done) db.moves = db.moves.filter(x => x !== m);
    else if (m) m.amount = v.price;
    else db.moves.push({ id: nextId(db.moves), date: rec.closed, type: 'Entrata', category: s.records, amount: v.price, note: '', record: rec.id });
  }, r && (() => { db.records = db.records.filter(x => x !== r); db.moves = db.moves.filter(x => x.record !== r.id); }));
}
function editMove(m) {
  form(m ? 'Movimento' : 'Nuovo movimento', [
    { key: 'date', label: 'Data', type: 'date', required: true },
    { key: 'type', label: 'Tipo', options: ['Entrata', 'Uscita'] },
    { key: 'category', label: 'Categoria', options: [...db.costs, S().records] },
    { key: 'amount', label: 'Importo in euro', type: 'number', required: true },
    { key: 'note', label: 'Nota' }
  ], m || { date: daysAgo(0), type: 'Uscita', amount: 0 }, v => {
    if (m) Object.assign(m, v); else db.moves.push({ id: nextId(db.moves), record: 0, ...v });
  }, m && (() => { db.moves = db.moves.filter(x => x !== m); }));
}
function editClient(c) {
  form(c ? 'Cliente' : 'Nuovo cliente', [
    { key: 'name', label: 'Nome', required: true }, { key: 'phone', label: 'Telefono', type: 'tel' }, { key: 'email', label: 'E-mail', type: 'email' }
  ], c || {}, v => {
    if (db.clients.some(x => x !== c && x.name.toLowerCase() === v.name.toLowerCase())) { toast('Nome già presente'); return false; }
    if (c) { db.records.forEach(r => { if (r.client === c.name) r.client = v.name; }); Object.assign(c, v); }
    else db.clients.push({ id: nextId(db.clients), ...v });
  }, c && (() => { db.clients = db.clients.filter(x => x !== c); }));
}

/* ---------- personalizzazione ---------- */
function setTheme(patch) {
  Object.assign(theme, patch);
  if (!store.set('theme', theme)) toast('Memoria del browser non disponibile');
  // Un link condiviso non deve sovrascrivere le modifiche successive al ricaricamento.
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  applyTheme(theme, S().company);
}
function openPanel() {
  const dlg = $('#panel');
  const color = (label, key) => h('label', { class: 'row' }, label, h('input', { type: 'color', value: theme[key], oninput: e => setTheme({ [key]: e.target.value }) }));
  const link = h('input', { readonly: true, hidden: true, 'aria-label': 'Link del tema' });
  dlg.replaceChildren(
    h('h2', { id: 'panelTitle' }, 'Personalizza'),
    h('div', { class: 'presets' }, PRESETS.map(([n, primary, side]) => h('button', { type: 'button', class: 'preset', onclick: () => { setTheme({ primary, side }); openPanel(); } },
      h('i', { style: `background:linear-gradient(90deg,${side} 50%,${primary} 50%)` }), n))),
    color('Colore principale', 'primary'), color('Colore del menu', 'side'),
    h('label', { class: 'row' }, 'Tema', h('select', { onchange: e => setTheme({ mode: e.target.value }) },
      h('option', { value: 'light' }, 'Chiaro'), h('option', { value: 'dark', selected: theme.mode === 'dark' }, 'Scuro'))),
    h('label', {}, 'Nome azienda', h('input', { value: theme.name, maxlength: 40, placeholder: S().company, oninput: e => setTheme({ name: e.target.value }) })),
    h('label', {}, 'Logo (PNG, JPG, WebP)', h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', onchange: e => readLogo(e.target.files[0]) })),
    button('Rimuovi logo', () => setTheme({ logo: '' })),
    button('Copia link del tema', async () => {
      const q = new URLSearchParams({ p: theme.primary.slice(1), s: theme.side.slice(1), m: theme.mode, k: sector });
      if (theme.name.trim()) q.set('n', theme.name.trim());
      link.value = `${location.origin}${location.pathname}#${q}`; link.hidden = false; link.select();
      try { await navigator.clipboard.writeText(link.value); toast('Link copiato'); } catch { toast('Copiare il link dal campo'); }
    }), link,
    h('p', { class: 'hint' }, 'Il logo resta in questo browser e non è incluso nel link.'),
    h('div', { class: 'actions' },
      button('Ripristina', () => { setTheme({ ...DEFAULT_THEME }); openPanel(); }),
      button('Chiudi', () => dlg.close(), 'primary')));
  if (!dlg.open) dlg.showModal();
}
function readLogo(file) {
  if (!file) return;
  if (file.size > 5e6) return toast('File troppo grande (massimo 5 MB)');
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const k = Math.min(1, 240 / Math.max(img.width, img.height));
    const c = h('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    setTheme({ logo: c.toDataURL('image/png') });
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Immagine non leggibile'); };
  img.src = url;
}

$('#sector').append(...Object.entries(SECTORS).map(([k, s]) => h('option', { value: k, selected: k === sector }, s.label)));
$('#sector').addEventListener('change', e => { sector = e.target.value; store.set('sector', sector); Object.assign(filters, { q: '', status: '', type: '' }); loadData(); render(); });
$('#customize').addEventListener('click', openPanel);
window.addEventListener('hashchange', () => location.reload());
// Un link condiviso viene memorizzato.
if (location.hash) { store.set('theme', theme); store.set('sector', sector); }
loadData();
render();
