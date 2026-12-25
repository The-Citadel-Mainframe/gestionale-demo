'use strict';
// Colori, nome e logo. Tutto resta nel browser; il link condivide solo colori, tema, nome e settore.
const PRESETS = [
  ['Blu', '#2456d6', '#152238'], ['Verde', '#1d7a4f', '#10261d'], ['Petrolio', '#0f7482', '#0d2529'],
  ['Viola', '#6d45c4', '#211838'], ['Rosso', '#b4303c', '#2a1418'], ['Grafite', '#475569', '#1c1f24']
];
const DEFAULT_THEME = { primary: '#2456d6', side: '#152238', mode: 'light', name: '', logo: '' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gd.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('gd.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('gd.' + k); } catch { /* memoria non disponibile */ } }
};
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => { const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const mix = (a, b, t) => '#' + rgb(a).map((c, i) => Math.round(c + (rgb(b)[i] - c) * t).toString(16).padStart(2, '0')).join('');
const onColor = h => ratio(h, '#ffffff') >= ratio(h, '#111318') ? '#ffffff' : '#111318';
// Variante del colore leggibile come testo sullo sfondo del tema.
function readable(c, bg) {
  const to = onColor(bg);
  let t = 0, out = c;
  while (ratio(out, bg) < 4.5 && t < 1) { t += .08; out = mix(c, to, Math.min(t, 1)); }
  return out;
}

function loadTheme() {
  const t = { ...DEFAULT_THEME, ...(store.get('theme') || {}) };
  const q = new URLSearchParams(location.hash.slice(1));
  if (HEX.test('#' + q.get('p'))) t.primary = '#' + q.get('p');
  if (HEX.test('#' + q.get('s'))) t.side = '#' + q.get('s');
  if (['light', 'dark'].includes(q.get('m'))) t.mode = q.get('m');
  if (q.has('n')) t.name = q.get('n').slice(0, 40);
  if (!HEX.test(t.primary)) t.primary = DEFAULT_THEME.primary;
  if (!HEX.test(t.side)) t.side = DEFAULT_THEME.side;
  if (typeof t.logo !== 'string' || !t.logo.startsWith('data:image/png;base64,')) t.logo = '';
  return t;
}

function applyTheme(t, fallbackName) {
  const root = document.documentElement, dark = t.mode === 'dark';
  root.dataset.mode = t.mode;
  const vars = {
    '--primary': t.primary, '--on-primary': onColor(t.primary),
    '--primary-text': readable(t.primary, dark ? '#1c1e23' : '#ffffff'),
    '--side': t.side, '--on-side': onColor(t.side)
  };
  for (const k in vars) root.style.setProperty(k, vars[k]);
  const name = t.name.trim() || fallbackName;
  document.getElementById('brandName').textContent = name;
  const logo = document.getElementById('logo'), monoEl = document.getElementById('mono');
  logo.hidden = !t.logo; monoEl.hidden = !!t.logo;
  if (t.logo) logo.src = t.logo; else logo.removeAttribute('src');
  monoEl.textContent = name.slice(0, 1).toUpperCase();
}
