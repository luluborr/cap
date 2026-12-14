'use strict';

/* ================================================================
   Sommet : suivi des unités brutes et nettes.
   Toutes les données restent dans le téléphone (localStorage).
   ================================================================ */

const KEY = 'cap-data-v1';
const YEAR_KEY = 'cap-year';
const STATS_KEY = 'cap-stats-seg';
const CAMPS = ['Camp de base', 'Camp d’altitude', 'Grand sommet'];
const TIERS = [8000, 10000, 12000];
const APP_VERSION = '2026-12-14.7';

const TYPES = {
  immo:     { label: 'Dossier immo',  long: 'Dossier immobilier',        icon: 'house',     color: 'var(--c3)' },
  p3:       { label: '3e pilier',     long: '3e pilier',                 icon: 'shield',    color: 'var(--c0)' },
  transfer: { label: 'Transfert',     long: 'Libre passage / placement', icon: 'transfer',  color: 'var(--c2)', amount: 'Montant transféré' },
  hypo:     { label: 'Hypothèque',    long: 'Hypothèque',                icon: 'bank',      color: 'var(--c5)', amount: 'Montant de l’hypothèque' },
  things:   { label: 'Ass. choses',   long: 'Assurance choses',          icon: 'umbrella',  color: 'var(--c6)' },
  health:   { label: 'Ass. maladie',  long: 'Assurance maladie',         icon: 'heart',     color: 'var(--c4)' },
  other:    { label: 'Autre',         long: 'Autre affaire',             icon: 'sparkles',  color: 'var(--c1)' },
};
const SOURCES = {
  agence: { label: 'Agence partenaire', icon: 'handshake', color: 'var(--c3)' },
  reco:   { label: 'Recommandation',    icon: 'users',     color: 'var(--c0)' },
  volley: { label: 'VBC Cheseaux',      icon: 'ball',      color: 'var(--c1)' },
  kalvia: { label: 'Kalvia',            icon: 'megaphone', color: 'var(--c4)' },
  client: { label: 'Client actuel',     icon: 'user',      color: 'var(--c2)' },
  autre:  { label: 'Autre',             icon: 'dot',       color: 'var(--c5)' },
};
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MSHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const de = m => (/^[aeiouy]/.test(MONTHS[m]) ? 'd’' : 'de ') + MONTHS[m];
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);

const $ = s => document.querySelector(s);
const fmt = n => new Intl.NumberFormat('fr-CH', { maximumFractionDigits: 0 }).format(Math.round(n || 0));
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mkey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^\d.,-]/g, '').replace(',', '.')); return isNaN(n) ? null : n; };

/* ---------- Données ---------- */
function defaults() {
  return { settings: { defaultGoal: 10000, goals: {} }, monthGoals: {}, net: {}, deals: [] };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.deals)) {
      return {
        settings: { defaultGoal: d.settings?.defaultGoal ?? 10000, goals: d.settings?.goals || {} },
        monthGoals: d.monthGoals || {}, net: d.net || {},
        deals: d.deals.map(x => ({ id: x.id, type: TYPES[x.type] ? x.type : 'other', source: SOURCES[x.source] ? x.source : 'autre',
          date: x.date, units: +x.units || 0, amount: x.amount ?? null, note: x.note || '' })),
      };
    }
  } catch (e) { /* données illisibles : on repart de zéro */ }
  return defaults();
}
let data = load();
function save() { localStorage.setItem(KEY, JSON.stringify(data)); }

const state = { view: 'home', year: null, filterType: '', filterSource: '', seg: localStorage.getItem(STATS_KEY) || 'brut' };

function defaultYear() {
  const saved = +localStorage.getItem(YEAR_KEY);
  if (saved) return saved;
  const d = new Date();
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(); // en décembre, on prépare l'année suivante
}
const goalOf = y => +(data.settings.goals[y] ?? data.settings.defaultGoal) || 0;
const monthGoalSet = (y, m) => data.monthGoals[mkey(y, m)] ?? null;
const monthTarget = (y, m) => monthGoalSet(y, m) ?? goalOf(y) / 12;
const netOf = (y, m) => data.net[mkey(y, m)] ?? null;
const dealsOf = y => data.deals.filter(d => d.date && d.date.startsWith(String(y))).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const sum = arr => arr.reduce((s, d) => s + (+d.units || 0), 0);
const brutByMonth = y => { const a = Array(12).fill(0); dealsOf(y).forEach(d => a[+d.date.slice(5, 7) - 1] += +d.units || 0); return a; };
const netTotal = y => { let t = 0; for (let m = 0; m < 12; m++) t += +netOf(y, m) || 0; return t; };
/* Mois mis en avant : le mois actuel, janvier pour une année à venir, décembre pour une année passée */
function focusMonth(y) {
  const now = new Date();
  if (y === now.getFullYear()) return now.getMonth();
  return y > now.getFullYear() ? 0 : 11;
}
/* Dernier mois écoulé ou en cours (-1 si l'année n'a pas commencé) */
function lastMonthOf(y) {
  const now = new Date();
  if (y < now.getFullYear()) return 11;
  if (y > now.getFullYear()) return -1;
  return now.getMonth();
}

/* ---------- Navigation ---------- */
function go(view) {
  state.view = view;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.go === view));
  window.scrollTo(0, 0);
  render();
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) go(g.dataset.go);
});

/* ---------- Rendu ---------- */
function render() {
  renderYearSelect();
  if (state.view === 'home') renderHome();
  if (state.view === 'deals') renderDeals();
  if (state.view === 'stats') renderStats();
  if (state.view === 'settings') renderSettings();
  if (typeof updateBadge === 'function') updateBadge();
}

function renderYearSelect() {
  const years = new Set([new Date().getFullYear(), new Date().getFullYear() + 1, state.year]);
  data.deals.forEach(d => d.date && years.add(+d.date.slice(0, 4)));
  $('#year-select').innerHTML = [...years].sort((a, b) => b - a).map(y => `<option value="${y}" ${y === state.year ? 'selected' : ''}>${y}</option>`).join('');
}

function ringSVG(pct, goal) {
  const r = 46, c = 2 * Math.PI * r, p = Math.min(pct, 1);
  const ticks = TIERS.filter(t => t < goal).map(t => {
    const a = (t / goal) * 2 * Math.PI;
    const x1 = 54 + (r - 7) * Math.cos(a), y1 = 54 + (r - 7) * Math.sin(a);
    const x2 = 54 + (r + 7) * Math.cos(a), y2 = 54 + (r + 7) * Math.sin(a);
    return `<line class="ring-tick" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="2" stroke-linecap="round"/>`;
  }).join('');
  return `<svg viewBox="0 0 108 108"><circle class="ring-track" cx="54" cy="54" r="${r}" fill="none" stroke-width="10"/>
    <circle class="ring-fill" cx="54" cy="54" r="${r}" fill="none" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c}" data-target="${c * (1 - p)}"/>${ticks}</svg>
    <div class="ring-label"><div>${Math.round(pct * 100)}%<small>de l'objectif</small></div></div>`;
}

/* La montagne de l'accueil : le grimpeur monte le long de l'arête, le drapeau au sommet = objectif annuel */
const RIDGE = [[6, 98], [22, 78], [30, 83], [45, 55], [53, 60], [72, 14]];
function pointAt(frac) {
  const segs = []; let total = 0;
  for (let i = 1; i < RIDGE.length; i++) { const [x1, y1] = RIDGE[i - 1], [x2, y2] = RIDGE[i]; const l = Math.hypot(x2 - x1, y2 - y1); segs.push([x1, y1, x2, y2, l]); total += l; }
  let d = Math.max(0, Math.min(1, frac)) * total;
  for (const [x1, y1, x2, y2, l] of segs) { if (d <= l) { const k = l ? d / l : 0; return { x: x1 + (x2 - x1) * k, y: y1 + (y2 - y1) * k, total }; } d -= l; }
  return { x: RIDGE[RIDGE.length - 1][0], y: RIDGE[RIDGE.length - 1][1], total };
}
function mountainSVG(pct, goal) {
  const p = Math.min(pct, 1), at = pointAt(p), len = pointAt(0).total;
  const path = 'M' + RIDGE.map(q => q.join(' ')).join(' L');
  const camps = TIERS.filter(t => t < goal).map(t => { const c = pointAt(t / goal); return `<circle class="mt-camp ${pct >= t / goal ? 'on' : ''}" cx="${c.x}" cy="${c.y}" r="2.6"/>`; }).join('');
  const top = p >= 1;
  return `<svg viewBox="0 0 120 108" class="mt" aria-hidden="true">
    <path class="mt-back" d="M58 100 L92 40 L100 48 L118 100 Z"/>
    <path class="mt-body" d="M2 100 ${RIDGE.map(q => 'L' + q.join(' ')).join(' ')} L84 34 L91 42 L114 100 Z"/>
    <path class="mt-snow" d="M72 14 L80 28 L75 26 L71 31 L67 26 L63 29 Z"/>
    <path class="mt-track" d="${path}"/>
    <path class="mt-fill" d="${path}" stroke-dasharray="${len}" stroke-dashoffset="${len}" data-target="${len * (1 - p)}"/>
    ${camps}
    <g class="mt-flag ${top ? 'on' : ''}"><line x1="72" y1="14" x2="72" y2="1"/><path d="M72 1 L82 4.5 L72 8 Z"/></g>
    <g class="mt-climber" style="transform:translate(6px,98px)" data-to="translate(${at.x}px,${at.y}px)"><circle r="4.4"/></g>
  </svg>
  <div class="mt-label"><strong>${Math.round(pct * 100)}%</strong><small>${top ? 'sommet atteint' : 'de l’ascension'}</small></div>`;
}

function renderHome() {
  const y = state.year, goal = goalOf(y), list = dealsOf(y), units = sum(list);
  $('#home-eyebrow').textContent = `Objectif ${y} : ${fmt(goal)} unités`;
  $('#hero-year').textContent = y;
  animateNumber($('#hero-units'), units);
  const net = netTotal(y);
  $('#hero-sub').textContent = net ? `${fmt(net)} unités nettes encaissées` : `${list.length} affaire${list.length > 1 ? 's' : ''} signée${list.length > 1 ? 's' : ''}`;
  $('#hero-ring').innerHTML = mountainSVG(goal ? units / goal : 0, goal);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const f = $('#hero-ring .mt-fill'); if (f) f.style.strokeDashoffset = f.dataset.target;
    const c = $('#hero-ring .mt-climber'); if (c) c.style.transform = c.dataset.to;
  }));

  // Carte du mois
  const m = focusMonth(y), done = brutByMonth(y)[m], set = monthGoalSet(y, m), target = monthTarget(y, m);
  const p = target ? Math.min(1, done / target) : 0, reached = target && done >= target;
  const mnet = netOf(y, m);
  $('#month-card').innerHTML = `
    <div class="mc-top"><span class="mc-icon">${icon('target', 20)}</span>
      <div class="mc-head"><div class="mc-title">Objectif ${de(m)}</div>
        <div class="mc-goal">${fmt(target)} unités brutes${set == null ? ' <em>(suggéré)</em>' : ''}</div></div>
      <span class="mc-chev">${icon('chevronRight', 18)}</span></div>
    <div class="mc-bar"><i style="width:${p * 100}%" class="${reached ? 'done' : ''}"></i></div>
    <div class="mc-foot"><span><strong>${fmt(done)}</strong> réalisées</span>
      <span>${reached ? 'Sommet du mois atteint !' : 'encore ' + fmt(target - done)}</span></div>
    ${mnet != null ? `<div class="mc-net">${icon('wallet', 15)} ${fmt(mnet)} unités nettes encaissées</div>` : ''}`;
  $('#month-card').onclick = () => openMonth(y, m);

  // Rythme
  const now = new Date(), cy = now.getFullYear();
  let html;
  if (y === cy) {
    const cm = now.getMonth();
    const dim = new Date(cy, cm + 1, 0).getDate();
    let expected = 0;
    for (let i = 0; i < cm; i++) expected += monthTarget(y, i);
    expected += monthTarget(y, cm) * (now.getDate() / dim);
    const diff = units - expected;
    const perMonth = Math.max(0, goal - units) / (12 - cm);
    html = diff >= 0
      ? `<div class="pace-icon good">${icon('trendUp', 22)}</div><div><div class="pace-big">${fmt(diff)} unités d'avance</div><div class="pace-sub">${cheer('ahead')}</div></div>`
      : `<div class="pace-icon late">${icon('trendDown', 22)}</div><div><div class="pace-big">${fmt(-diff)} unités de retard</div><div class="pace-sub">Il te faut ${fmt(perMonth)} unités par mois jusqu'en décembre. ${cheer('behind')}</div></div>`;
  } else if (y > cy) {
    html = `<div class="pace-icon good">${icon('flag', 22)}</div><div><div class="pace-big">${fmt(goal / 12)} unités par mois</div><div class="pace-sub">C'est le rythme moyen pour atteindre ${fmt(goal)} en ${y}. ${cheer('future')}</div></div>`;
  } else {
    const ok = units >= goal;
    html = `<div class="pace-icon ${ok ? 'good' : 'late'}">${icon('flag', 22)}</div><div><div class="pace-big">${ok ? 'Sommet atteint' : 'Année terminée'}</div><div class="pace-sub">${fmt(units)} unités sur ${fmt(goal)}.</div></div>`;
  }
  $('#pace-card').innerHTML = html;

  renderBadges();
  renderReminders();

  // Paliers
  $('#tiers').innerHTML = TIERS.map(t => {
    const ok = units >= t, pr = Math.min(1, units / t);
    return `<div class="tier ${ok ? 'done' : ''}"><div class="tier-badge">${icon(ok ? 'flag' : 'lock', 20)}</div>
      <div class="tier-num">${fmt(t)}</div><span class="tier-alt">${CAMPS[TIERS.indexOf(t)]}</span><div class="tier-sub">${ok ? 'Atteint !' : 'encore ' + fmt(t - units)}</div>
      <div class="tier-bar"><i style="width:${pr * 100}%"></i></div></div>`;
  }).join('');

  // Dernières affaires
  const recent = list.slice(0, 5);
  $('#recent-list').innerHTML = recent.map(dealItem).join('');
  document.getElementById('home-empty')?.remove();
  if (!recent.length) $('#recent-list').insertAdjacentHTML('afterend', `<div class="empty" id="home-empty">Aucune affaire en ${y} pour l'instant.<br>Appuie sur le <strong>+</strong> pour ajouter la première.</div>`);
}

function dealItem(d) {
  const t = TYPES[d.type] || TYPES.other, s = SOURCES[d.source] || SOURCES.autre;
  const [yy, mm, dd] = d.date.split('-');
  const extra = d.amount ? ` · ${fmt(d.amount)}` : '';
  return `<li class="deal-wrap" data-id="${d.id}">
    <button class="deal-del" tabindex="-1">${icon('trash', 18)}<span>Supprimer</span></button>
    <div class="deal">
    <div class="deal-icon" style="background:${t.color}">${icon(t.icon, 20)}</div>
    <div class="deal-main"><div class="deal-title">${esc(t.long)}${d.note ? ' · ' + esc(d.note) : ''}</div>
      <div class="deal-sub">${esc(s.label)} · ${+dd} ${MSHORT[+mm - 1]} ${yy}${extra}</div></div>
    <div class="deal-units">${fmt(d.units)}<small>unités</small></div></div></li>`;
}
document.addEventListener('click', e => {
  const del = e.target.closest('.deal-del');
  if (del) { deleteDeal(del.closest('.deal-wrap').dataset.id); return; }
  const li = e.target.closest('.deal');
  if (!li) return;
  const wrap = li.closest('.deal-wrap');
  if (wrap.classList.contains('open')) { closeSwipes(); return; }
  openSheet(data.deals.find(d => d.id === wrap.dataset.id));
});

/* Glisser une affaire vers la gauche pour la supprimer */
function closeSwipes(except) {
  document.querySelectorAll('.deal-wrap.open').forEach(w => { if (w !== except) { w.classList.remove('open'); w.querySelector('.deal').style.transform = ''; } });
}
let swipe = null;
document.addEventListener('touchstart', e => {
  const li = e.target.closest('.deal'); if (!li) { closeSwipes(); return; }
  const wrap = li.closest('.deal-wrap');
  closeSwipes(wrap);
  swipe = { li, wrap, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, base: wrap.classList.contains('open') ? -96 : 0, dir: null };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!swipe) return;
  const dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y;
  if (!swipe.dir) swipe.dir = Math.abs(dx) > Math.abs(dy) + 4 ? 'h' : (Math.abs(dy) > 6 ? 'v' : null);
  if (swipe.dir !== 'h') return;
  swipe.dx = Math.min(0, Math.max(-140, swipe.base + dx));
  swipe.li.style.transition = 'none';
  swipe.li.style.transform = `translateX(${swipe.dx}px)`;
}, { passive: true });
document.addEventListener('touchend', () => {
  if (!swipe) return;
  const s = swipe; swipe = null;
  if (s.dir !== 'h') return;
  s.li.style.transition = '';
  if (s.dx < -120) { deleteDeal(s.wrap.dataset.id); return; }
  const open = s.dx < -48;
  s.wrap.classList.toggle('open', open);
  s.li.style.transform = open ? 'translateX(-96px)' : '';
});

function deleteDeal(id) {
  const idx = data.deals.findIndex(d => d.id === id); if (idx < 0) return;
  const removed = data.deals[idx];
  data.deals.splice(idx, 1); save(); render();
  toast('Affaire supprimée', 'Annuler', () => { data.deals.push(removed); save(); render(); toast('Affaire rétablie'); });
}

function renderDeals() {
  const y = state.year;
  $('#deals-eyebrow').textContent = 'Année ' + y;
  $('#f-type').innerHTML = `<option value="">Tous les types</option>` + Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${state.filterType === k ? 'selected' : ''}>${t.long}</option>`).join('');
  $('#f-source').innerHTML = `<option value="">Toutes les sources</option>` + Object.entries(SOURCES).map(([k, s]) => `<option value="${k}" ${state.filterSource === k ? 'selected' : ''}>${s.label}</option>`).join('');
  const q = norm(state.query || '');
  const list = dealsOf(y).filter(d => (!state.filterType || d.type === state.filterType) && (!state.filterSource || d.source === state.filterSource)
    && (!q || norm([d.note, TYPES[d.type]?.long, TYPES[d.type]?.label, SOURCES[d.source]?.label, d.units, d.amount, fmt(d.amount), d.date].join(' ')).includes(q)));
  $('#f-count').textContent = `${list.length} affaire${list.length > 1 ? 's' : ''}`;
  $('#f-total').textContent = fmt(sum(list)) + ' unités brutes';
  $('#deal-list').innerHTML = list.map(dealItem).join('');
  document.getElementById('deals-empty')?.remove();
  if (!list.length) $('#deal-list').insertAdjacentHTML('afterend', `<div class="empty" id="deals-empty">Rien à afficher.</div>`);
}
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s'’]/g, '');
$('#f-query').addEventListener('input', e => { state.query = e.target.value; renderDeals(); });
$('#f-type').addEventListener('change', e => { state.filterType = e.target.value; renderDeals(); });
$('#f-source').addEventListener('change', e => { state.filterSource = e.target.value; renderDeals(); });

/* ---------- Statistiques ---------- */
function barChart(series, opts = {}) {
  const W = 336, H = 170, pad = 30, bw = (W - pad) / 12;
  const all = series.flatMap(s => s.values).concat(opts.goals || []);
  const max = Math.max(...all, 1);
  const yOf = v => H - 20 - (v / max) * (H - 34);
  let out = '';
  const n = series.length, gap = 4, inner = (bw - gap * 2) / n;
  if (opts.sel != null) out += `<rect class="ch-sel" x="${pad + opts.sel * bw + 1}" y="4" width="${bw - 2}" height="${H - 22}" rx="7"/>`;
  for (let i = 0; i < 12; i++) {
    series.forEach((s, k) => {
      const v = s.values[i] || 0, x = pad + i * bw + gap + k * inner;
      const h = v ? Math.max((H - 20) - yOf(v), 2) : 0;
      out += `<rect class="${s.cls}" x="${x}" y="${(H - 20) - h}" width="${Math.max(inner - (n > 1 ? 1 : 0), 1)}" height="${h}" rx="3"/>`;
    });
    if (opts.goals) {
      const gy = yOf(opts.goals[i]);
      out += `<line class="mc-goaltick" x1="${pad + i * bw + 2}" x2="${pad + (i + 1) * bw - 2}" y1="${gy}" y2="${gy}"/>`;
    }
    out += `<text class="mc-label ${i === opts.sel ? 'on' : ''}" x="${pad + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">${MONTHS[i][0].toUpperCase()}</text>`;
  }
  for (let i = 0; i < 12; i++) out += `<rect class="ch-hit" data-cm="${i}" x="${pad + i * bw}" y="0" width="${bw}" height="${H}"/>`;
  out = `<text class="mc-label" x="0" y="${yOf(max) + 4}">${fmt(max)}</text><line class="mc-axis" x1="${pad}" x2="${W}" y1="${H - 20}" y2="${H - 20}"/>` + out;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${opts.label || ''}">${out}</svg>`;
}

function defaultSel(y, brut) {
  let m = -1;
  for (let i = 0; i < 12; i++) if (brut[i] || netOf(y, i) != null) m = i;
  return m >= 0 ? m : focusMonth(y);
}
/* Profil d'altitude : le cumul de l'année comme une montée, avec les camps et le sommet (objectif annuel) */
function ascentSVG(y, brut, last) {
  const goal = goalOf(y), W = 320, H = 170, L = 8, R = 312, T = 22, B = 150;
  let c = 0; const cum = brut.map(v => (c += v));
  const top = Math.max(goal, cum[11]) * 1.1;
  const X = i => L + (R - L) * (i + 1) / 12, Yv = v => B - (B - T) * v / top;
  const upto = Math.min(last, 11);
  const pts = [[L, B], ...cum.slice(0, upto + 1).map((v, i) => [X(i), Yv(v)])];
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = upto >= 0 ? line + ` L${X(upto).toFixed(1)} ${B} Z` : '';
  const camps = TIERS.filter(t => t < goal).map((t, i) => {
    const yy = Yv(t), name = CAMPS[TIERS.indexOf(t)];
    return `<line class="as-camp ${cum[11] >= t ? 'on' : ''}" x1="${L}" x2="${R}" y1="${yy}" y2="${yy}"/><text class="as-camp-t" x="${L + 2}" y="${yy - 4}">${name} · ${fmt(t)}</text>`;
  }).join('');
  const goalLine = `<line class="as-camp as-goal ${cum[11] >= goal ? 'on' : ''}" x1="${L}" x2="${R}" y1="${Yv(goal)}" y2="${Yv(goal)}"/><text class="as-camp-t" x="${L + 2}" y="${Yv(goal) - 4}">Sommet · ${fmt(goal)} ⚑</text>`;
  const now = upto >= 0 ? `<circle class="as-now" cx="${X(upto)}" cy="${Yv(cum[upto])}" r="5"/><text class="as-now-t" x="${Math.min(X(upto), R - 60)}" y="${Yv(cum[upto]) - 10}" text-anchor="middle">${fmt(cum[upto])}</text>` : '';
  const months = MONTHS.map((m, i) => i % 2 ? '' : `<text class="as-m" x="${X(i)}" y="${H - 4}" text-anchor="middle">${['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'août', 'sep', 'oct', 'nov', 'déc'][i]}</text>`).join('');
  const pct = goal ? Math.round((cum[upto] || 0) / goal * 100) : 0;
  return `<svg viewBox="0 0 ${W} ${H}" class="ascent" role="img" aria-label="Cumul ${y} : ${fmt(cum[upto] || 0)} unités sur ${fmt(goal)}">
    <defs><linearGradient id="asg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3bd5a" stop-opacity=".55"/><stop offset="1" stop-color="#e3bd5a" stop-opacity=".04"/></linearGradient></defs>
    ${camps}${goalLine}
    <line class="as-ideal" x1="${L}" y1="${B}" x2="${R}" y2="${Yv(goal)}"/>
    ${area ? `<path d="${area}" fill="url(#asg)"/><path class="as-line" d="${line}"/>` : ''}${now}${months}
  </svg><p class="ascent-sub">${upto < 0 ? 'L’ascension n’a pas encore commencé.' : `${pct} % de la montée · ${cum[upto] >= goal ? 'drapeau planté !' : `encore ${fmt(goal - cum[upto])} unités jusqu’au sommet`}`}</p>`;
}

function renderStats() {
  const y = state.year, list = dealsOf(y), brut = brutByMonth(y), last = lastMonthOf(y);
  if (state.sel == null || state.selYear !== y) { state.sel = defaultSel(y, brut); state.selYear = y; }
  const sel = state.sel;
  $('#stats-eyebrow').textContent = 'Année ' + y;
  document.querySelectorAll('#stats-seg button').forEach(b => b.classList.toggle('on', b.dataset.seg === state.seg));
  $('#stats-brut').hidden = state.seg !== 'brut';
  $('#stats-net').hidden = state.seg !== 'net';

  if (state.seg === 'brut') {
    const goals = Array.from({ length: 12 }, (_, m) => monthTarget(y, m));
    $('#ascent').innerHTML = ascentSVG(y, brut, last);
    $('#brut-chart').innerHTML = barChart([{ values: brut, cls: 'ch-bar' }], { goals, sel, label: 'Unités brutes par mois' });
    const t = goals[sel], v = brut[sel];
    $('#brut-readout').innerHTML = `<span class="ro-month">${cap1(MONTHS[sel])}</span>
      <span class="ro-item"><b>${fmt(v)}</b> brutes</span><span class="ro-item"><b>${fmt(t)}</b> objectif</span>
      <span class="ro-badge ${v >= t && t ? 'ok' : ''}">${t ? (v >= t ? 'atteint' : Math.round(v / t * 100) + ' %') : ''}</span>`;
    $('#brut-months').innerHTML = brut.map((v, m) => {
      const t = monthTarget(y, m), set = monthGoalSet(y, m) != null, ok = t && v >= t;
      return `<li class="mrow ${m > last ? 'future' : ''}" data-month="${m}">
        <span class="mrow-name">${cap1(MONTHS[m])}</span>
        <span class="mrow-bar"><i style="width:${t ? Math.min(100, v / t * 100) : 0}%" class="${ok ? 'done' : ''}"></i></span>
        <span class="mrow-val"><strong>${fmt(v)}</strong> / ${fmt(t)}${set ? '' : '<em>*</em>'}</span></li>`;
    }).join('') + `<li class="mrow-note">* objectif suggéré (objectif annuel ÷ 12). Touche un mois pour fixer le tien.</li>`;
    const total = sum(list) || 1;
    const hbars = (dict, key) => {
      if (!list.length) return `<div class="muted">Pas encore d'affaires en ${y}.</div>`;
      return Object.entries(dict).map(([k, v]) => ({ k, v, u: sum(list.filter(d => d[key] === k)), n: list.filter(d => d[key] === k).length }))
        .sort((a, b) => b.u - a.u)
        .map(r => `<div class="hbar"><div class="hbar-top"><span style="color:${r.v.color}">${icon(r.v.icon, 16)}<span style="color:var(--text)">${r.v.long || r.v.label}</span></span>
          <strong>${fmt(r.u)} <span class="muted">(${r.n})</span></strong></div>
          <div class="hbar-track"><i style="width:${(r.u / total) * 100}%;background:${r.v.color}"></i></div></div>`).join('');
    };
    $('#source-bars').innerHTML = hbars(SOURCES, 'source');
    $('#type-bars').innerHTML = hbars(TYPES, 'type');
  } else {
    const nets = Array.from({ length: 12 }, (_, m) => +netOf(y, m) || 0);
    const nt = netTotal(y);
    animateNumber($('#net-total'), nt);
    let b = 0; for (let m = 0; m < 12; m++) if (netOf(y, m) != null) b += brut[m];
    $('#net-ratio').innerHTML = b ? `<strong>${Math.round(nt / b * 100)}%</strong><small>des brutes des mêmes mois</small>` : '';
    $('#net-chart').innerHTML = barChart([{ values: brut, cls: 'ch-bar ghost' }, { values: nets, cls: 'ch-bar net' }], { sel, label: 'Unités nettes et brutes par mois' });
    const hasNet = netOf(y, sel) != null;
    $('#net-readout').innerHTML = `<span class="ro-month">${cap1(MONTHS[sel])}</span>
      <span class="ro-item"><b>${fmt(brut[sel])}</b> brutes</span>
      <span class="ro-item net">${hasNet ? `<b>${fmt(nets[sel])}</b> nettes` : 'nettes à saisir'}</span>
      <span class="ro-badge">${hasNet && brut[sel] ? Math.round(nets[sel] / brut[sel] * 100) + ' %' : ''}</span>`;
    $('#net-months').innerHTML = nets.map((v, m) => {
      const has = netOf(y, m) != null;
      return `<li class="mrow ${m > last ? 'future' : ''}" data-month="${m}">
        <span class="mrow-name">${cap1(MONTHS[m])}</span>
        <span class="mrow-sub">${fmt(brut[m])} brutes</span>
        <span class="mrow-val">${has ? `<strong>${fmt(v)}</strong> nettes` : (m <= last ? '<span class="todo">à saisir</span>' : '–')}</span></li>`;
    }).join('');
  }
}
document.addEventListener('click', e => {
  const h = e.target.closest('.ch-hit'); if (!h) return;
  state.sel = +h.dataset.cm; if (navigator.vibrate) navigator.vibrate(8); renderStats();
});
$('#stats-seg').addEventListener('click', e => {
  const b = e.target.closest('[data-seg]'); if (!b) return;
  state.seg = b.dataset.seg; localStorage.setItem(STATS_KEY, state.seg); renderStats();
});
document.addEventListener('click', e => {
  const r = e.target.closest('.mrow'); if (r) openMonth(state.year, +r.dataset.month);
});

/* ---------- Fiche d'un mois ---------- */
let mdraft = null;
function openMonth(y, m) {
  mdraft = { y, m };
  $('#msheet-title').textContent = `${cap1(MONTHS[m])} ${y}`;
  $('#msheet-summary').innerHTML = `<div class="ms-num">${fmt(brutByMonth(y)[m])}</div><div class="ms-sub">unités brutes réalisées</div>`;
  $('#m-goal').value = monthGoalSet(y, m) ?? '';
  $('#m-goal').placeholder = fmt(goalOf(y) / 12) + ' (suggéré)';
  $('#m-net').value = netOf(y, m) ?? '';
  showSheet('#msheet');
}
$('#msheet-cancel').addEventListener('click', hideSheets);
$('#msheet-save').addEventListener('click', () => {
  const k = mkey(mdraft.y, mdraft.m), g = num($('#m-goal').value), n = num($('#m-net').value);
  if (g == null) delete data.monthGoals[k]; else data.monthGoals[k] = g;
  if (n == null) delete data.net[k]; else data.net[k] = n;
  save(); hideSheets(); render(); toast('Mois enregistré');
});

/* ---------- Réglages ---------- */
function renderSettings() {
  const y = state.year;
  $('#s-goal-label').textContent = `Objectif ${y} (unités brutes)`;
  $('#s-goal').value = goalOf(y);
  let s = 0, n = 0;
  for (let m = 0; m < 12; m++) { const g = monthGoalSet(y, m); if (g != null) { s += g; n++; } }
  $('#s-goal-hint').textContent = n
    ? `Tes objectifs mensuels fixés (${n} mois) font ${fmt(s)} unités. Les autres mois prennent l'objectif annuel ÷ 12.`
    : `Les objectifs mensuels se fixent en touchant la carte du mois sur l'accueil, ou un mois dans Stats. Sans objectif fixé, un mois prend l'objectif annuel ÷ 12.`;
  const last = localStorage.getItem('cap-last-backup');
  $('#backup-hint').textContent = (last ? `Dernière sauvegarde : ${new Date(last).toLocaleDateString('fr-CH')}. ` : 'Aucune sauvegarde pour l’instant. ') +
    'Si tu effaces les données de Safari, tout part avec : fais-en une de temps en temps (Fichiers ou iCloud).';
  $('#version-line').textContent = 'Sommet · version ' + APP_VERSION;
  renderBadgeSetting();
}
$('#s-goal').addEventListener('change', e => {
  const v = num(e.target.value); data.settings.goals[state.year] = v ?? data.settings.defaultGoal; save(); toast('Enregistré'); renderSettings();
});
$('#year-select').addEventListener('change', e => { state.year = +e.target.value; localStorage.setItem(YEAR_KEY, state.year); render(); });

$('#btn-export').addEventListener('click', async () => {
  const name = `sommet-sauvegarde-${todayISO()}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  const done = () => { localStorage.setItem('cap-last-backup', new Date().toISOString()); renderSettings(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Sauvegarde Sommet' }); done(); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click(); done();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('#file-import').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.deals)) throw new Error();
    if (!confirm(`Remplacer tes données par cette sauvegarde (${d.deals.length} affaires) ?`)) return;
    localStorage.setItem(KEY, JSON.stringify(d)); data = load(); render(); toast('Sauvegarde importée');
  } catch (err) { toast('Ce fichier n’est pas une sauvegarde Sommet'); }
});
$('#btn-reset').addEventListener('click', () => {
  if (!confirm('Effacer toutes les affaires, objectifs et unités nettes de ce téléphone ? C’est définitif.')) return;
  localStorage.removeItem(KEY); data = load(); render(); toast('Tout est effacé');
});

/* ---------- Fiches (bottom sheets) ---------- */
let draft = null;
function showSheet(sel) {
  $(sel).hidden = false; $('#sheet-backdrop').hidden = false; document.body.style.overflow = 'hidden';
}
function hideSheets() {
  $('#sheet').hidden = true; $('#msheet').hidden = true; $('#sheet-backdrop').hidden = true;
  document.body.style.overflow = ''; draft = null; mdraft = null;
}
$('#sheet-backdrop').addEventListener('click', hideSheets);

/* ---------- Fiche d'une affaire ---------- */
function openSheet(existing) {
  draft = existing ? { ...existing } : { id: null, type: 'immo', source: 'agence', date: todayISO(), units: null, amount: null, note: '' };
  if (!existing && !draft.date.startsWith(String(state.year))) {
    draft.date = state.year > new Date().getFullYear() ? `${state.year}-01-01` : `${state.year}-12-31`;
  }
  $('#sheet-title').textContent = existing ? 'Modifier l’affaire' : 'Nouvelle affaire';
  $('#sheet-save').textContent = existing ? 'Enregistrer' : 'Ajouter';
  $('#sheet-delete').hidden = !existing;
  $('#d-units').value = draft.units ?? '';
  $('#d-amount').value = draft.amount ? fmt(draft.amount) : '';
  $('#d-date').value = draft.date;
  $('#d-note').value = draft.note || '';
  renderTypeGrid(); renderSources();
  showSheet('#sheet');
}
$('#btn-add').addEventListener('click', () => openSheet(null));
$('#sheet-cancel').addEventListener('click', hideSheets);

function renderTypeGrid() {
  $('#type-grid').innerHTML = Object.entries(TYPES).map(([k, t]) =>
    `<button class="type-btn ${draft.type === k ? 'on' : ''}" data-type="${k}"><span class="ti" style="background:${t.color}">${icon(t.icon, 20)}</span>${t.label}</button>`).join('');
  const t = TYPES[draft.type];
  $('#amount-group').hidden = !t.amount;
  if (t.amount) $('#d-amount-label').textContent = t.amount;
}
$('#type-grid').addEventListener('click', e => {
  const b = e.target.closest('[data-type]'); if (!b) return;
  draft.type = b.dataset.type; renderTypeGrid();
});
function renderSources() {
  $('#source-chips').innerHTML = Object.entries(SOURCES).map(([k, s]) =>
    `<button class="chip ${draft.source === k ? 'on' : ''}" data-source="${k}">${icon(s.icon, 15)}${s.label}</button>`).join('');
}
$('#source-chips').addEventListener('click', e => {
  const b = e.target.closest('[data-source]'); if (!b) return;
  draft.source = b.dataset.source; renderSources();
});
$('#d-amount').addEventListener('blur', e => { const v = num(e.target.value); e.target.value = v ? fmt(v) : ''; });

$('#sheet-save').addEventListener('click', () => {
  const units = num($('#d-units').value);
  if (!units || units <= 0) { toast('Indique le nombre d’unités'); $('#d-units').focus(); return; }
  const date = $('#d-date').value || todayISO();
  const year = +date.slice(0, 4), m = +date.slice(5, 7) - 1;
  const before = sum(dealsOf(year)), beforeMonth = brutByMonth(year)[m];
  const recordBefore = bestMonth().v, streakBefore = streak();
  const isNew = !draft.id;
  const rec = { id: draft.id || uid(), type: draft.type, source: draft.source, date, units: Math.round(units),
    amount: TYPES[draft.type].amount ? num($('#d-amount').value) : null, note: $('#d-note').value.trim() };
  if (isNew) data.deals.push(rec); else data.deals = data.deals.map(d => d.id === rec.id ? rec : d);
  save();
  const after = sum(dealsOf(year)), afterMonth = brutByMonth(year)[m], target = monthTarget(year, m);
  hideSheets();
  if (year !== state.year) { state.year = year; localStorage.setItem(YEAR_KEY, year); }
  render();
  const crossed = TIERS.filter(t => before < t && after >= t);
  const monthHit = target && beforeMonth < target && afterMonth >= target;
  const newRecord = recordBefore > 0 && afterMonth > recordBefore && beforeMonth <= recordBefore;
  const streakAfter = streak();
  if (crossed.length) { celebrate(true); toast(`${CAMPS[TIERS.indexOf(crossed[crossed.length - 1])]} atteint : ${fmt(crossed[crossed.length - 1])} unités !`); }
  else if (newRecord) { celebrate(true); toast(`Record d’altitude : ${fmt(afterMonth)} unités en ${MONTHS[m]} !`); }
  else if (monthHit) { celebrate(false); toast(streakAfter > 1 && streakAfter > streakBefore ? `Sommet ${de(m)} atteint · ${streakAfter} mois d'affilée !` : `Sommet ${de(m)} atteint !`); }
  else if (isNew && rec.type === 'immo') { celebrate(false); toast('Un dossier immobilier de plus !'); }
  else toast(isNew ? `+${fmt(rec.units)} unités` : 'Affaire modifiée');
  if (navigator.vibrate) navigator.vibrate(crossed.length || monthHit ? [30, 60, 30] : 20);
});
$('#sheet-delete').addEventListener('click', () => {
  if (!draft?.id) return;
  const id = draft.id; hideSheets(); deleteDeal(id);
});

/* ---------- Petits plaisirs ---------- */
let toastTimer, toastFn = null;
function toast(msg, actionLabel, fn) {
  const t = $('#toast'); $('#toast-msg').textContent = msg; t.hidden = false;
  const b = $('#toast-action'); b.hidden = !actionLabel; b.textContent = actionLabel || ''; toastFn = fn || null;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; toastFn = null; }, actionLabel ? 5000 : 2200);
}
$('#toast-action').addEventListener('click', () => { const f = toastFn; $('#toast').hidden = true; toastFn = null; if (f) f(); });

/* Encouragements : une phrase par jour, qui change selon le rythme */
const CHEERS = {
  ahead: ['Tu es devant la cordée. Garde le rythme.', 'Belle avance : profites-en pour semer les rendez-vous de demain.', 'Le sommet se rapproche. On ne lâche rien.', 'Bon moment pour demander une recommandation.', 'Pas après pas, ça monte.'],
  behind: ['Un dossier immobilier, et c’est un bon bout de pente en moins.', 'Une bonne semaine suffit à recoller à la cordée.', 'Qui pourrais-tu relancer aujourd’hui ?', 'En montagne aussi, tout se joue souvent dans la dernière montée.', 'Chaque rendez-vous est un pas de plus vers le sommet.'],
  future: ['L’ascension n’a pas commencé : prépare ton sac et tes rendez-vous.', 'Fixe ton objectif de janvier pour partir fort.', 'Nouvelle année, nouveau sommet.'],
};
function cheer(kind) {
  const list = CHEERS[kind], d = new Date();
  return list[(d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % list.length];
}

/* ---------- Séries et records ---------- */
function monthTotals() {
  const t = {};
  data.deals.forEach(d => { if (d.date) { const k = d.date.slice(0, 7); t[k] = (t[k] || 0) + (+d.units || 0); } });
  return t;
}
function bestMonth(uptoKey) {
  let best = { k: null, v: 0 };
  Object.entries(monthTotals()).forEach(([k, v]) => { if ((!uptoKey || k <= uptoKey) && v > best.v) best = { k, v }; });
  return best;
}
const keyLabel = k => { const [y, m] = k.split('-'); return `${MONTHS[+m - 1]} ${y}`; };
/* Mois d'affilée à l'objectif, en remontant depuis le mois passé (le mois en cours compte s'il est déjà atteint) */
function streak() {
  const t = monthTotals(), now = new Date();
  let y = now.getFullYear(), m = now.getMonth(), n = 0;
  const ok = (yy, mm) => { const g = monthTarget(yy, mm); return g > 0 && (t[mkey(yy, mm)] || 0) >= g; };
  if (ok(y, m)) n++;
  for (let i = 0; i < 240; i++) {
    m--; if (m < 0) { m = 11; y--; }
    if (!ok(y, m)) break;
    n++;
  }
  return n;
}
function renderBadges() {
  const s = streak(), best = bestMonth();
  let h = '';
  if (s > 0) h += `<div class="badge flame">${icon('flame', 18)}<span><strong>${s} mois</strong> d'affilée au sommet</span></div>`;
  if (best.v > 0) h += `<div class="badge gold">${icon('star', 18)}<span>Record d’altitude : <strong>${fmt(best.v)}</strong> en ${keyLabel(best.k)}</span></div>`;
  $('#badges').innerHTML = h;
  $('#badges').hidden = !h;
}

/* ---------- Rappels : bilan du 1er, nettes du 15 ---------- */
function prevMonth(d = new Date()) { const p = new Date(d.getFullYear(), d.getMonth() - 1, 1); return { y: p.getFullYear(), m: p.getMonth() }; }
/* Le décompte qui arrive le 15 concerne le mois précédent */
function netDue() {
  const now = new Date();
  const ref = now.getDate() >= 15 ? prevMonth(now) : prevMonth(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const t = monthTotals();
  if (netOf(ref.y, ref.m) != null || !t[mkey(ref.y, ref.m)]) return null;
  return ref;
}
function renderReminders() {
  const due = netDue(), r = $('#net-reminder');
  r.hidden = !due;
  if (due) {
    r.innerHTML = `<span class="nr-icon">${icon('wallet', 20)}</span><span><strong>Ton décompte est arrivé ?</strong><br>Saisis les unités nettes ${de(due.m)}.</span>${icon('chevronRight', 18)}`;
    r.onclick = () => openMonth(due.y, due.m);
  }
  const p = prevMonth(), t = $('#bilan-teaser'), has = monthTotals()[mkey(p.y, p.m)];
  const seen = localStorage.getItem('cap-bilan-' + mkey(p.y, p.m));
  t.hidden = !has || !seen || new Date().getDate() > 10;
  if (!t.hidden) {
    t.innerHTML = `<span class="nr-icon gold">${icon('mail', 20)}</span><span><strong>Ton bilan ${de(p.m)}</strong><br>Relire la lettre du 1er.</span>${icon('chevronRight', 18)}`;
    t.onclick = () => openBilan(p.y, p.m);
  }
}

/* ---------- La lettre du 1er : bilan du mois ---------- */
function openBilan(y, m) {
  const list = data.deals.filter(d => d.date && d.date.startsWith(mkey(y, m)));
  const v = sum(list), goal = monthTarget(y, m), pct = goal ? v / goal : 0;
  const pp = prevMonth(new Date(y, m, 1)), prevV = monthTotals()[mkey(pp.y, pp.m)] || 0;
  const delta = prevV ? Math.round((v - prevV) / prevV * 100) : null;
  const by = (dict, key) => {
    const r = Object.keys(dict).map(k => ({ k, u: sum(list.filter(d => d[key] === k)) })).sort((a, b) => b.u - a.u)[0];
    return r && r.u ? dict[r.k] : null;
  };
  const src = by(SOURCES, 'source'), typ = by(TYPES, 'type');
  const best = bestMonth(mkey(y, m)), isRecord = v > 0 && best.k === mkey(y, m);
  const immo = list.filter(d => d.type === 'immo').length;
  const net = netOf(y, m);
  const nm = new Date(y, m + 1, 1), ny = nm.getFullYear(), nmo = nm.getMonth();
  const nextGoal = monthTarget(ny, nmo), nextSet = monthGoalSet(ny, nmo) != null;
  const ytd = (() => { let s = 0; const t = monthTotals(); for (let i = 0; i <= m; i++) s += t[mkey(y, i)] || 0; return s; })();

  let title, msg;
  if (pct >= 1.2) { title = 'Au-dessus des nuages.'; msg = `Tu as dépassé ton objectif de ${Math.round((pct - 1) * 100)} %. Ce genre de mois se prépare : garde la même énergie pour ${MONTHS[nmo]}.`; }
  else if (pct >= 1) { title = 'Sommet atteint.'; msg = `Contrat rempli pour ${MONTHS[m]}. Prochaine course : ${MONTHS[nmo]}.`; }
  else if (pct >= .7) { title = 'Juste sous le sommet.'; msg = `Il manquait ${fmt(goal - v)} unités. Un rendez-vous de plus et le drapeau était planté. On remet ça en ${MONTHS[nmo]}.`; }
  else if (v > 0) { title = 'Un mois d’approche.'; msg = `Toutes les courses ne vont pas au sommet. Les rendez-vous d’aujourd’hui font les signatures de demain : remplis l’agenda de ${MONTHS[nmo]}.`; }
  else { title = 'Jour de repos au refuge.'; msg = `Aucune affaire enregistrée ${de(m)}. On rechausse les crampons en ${MONTHS[nmo]}.`; }

  const r = 52, c = 2 * Math.PI * r;
  $('#letter').innerHTML = `
    <button class="letter-close" id="letter-close" aria-label="Fermer">${icon('x', 20)}</button>
    <div class="letter-eyebrow">${icon('flag', 15)} Carnet de course · 1er ${MONTHS[nmo]} ${ny}</div>
    <h2 class="letter-title" id="bilan-title">${cap1(MONTHS[m])} ${y}</h2>
    <div class="letter-hero">
      <div class="letter-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${r}" class="lr-track"/>
        <circle cx="60" cy="60" r="${r}" class="lr-fill" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-target="${c * (1 - Math.min(pct, 1))}"/></svg>
        <div class="lr-label">${Math.round(pct * 100)}%</div></div>
      <div><div class="letter-num" id="letter-num">0</div><div class="letter-sub">unités brutes sur ${fmt(goal)}</div>
        ${isRecord ? `<div class="letter-record">${icon('star', 14)} Record personnel</div>` : ''}</div>
    </div>
    <p class="letter-lead"><strong>${title}</strong> ${msg}</p>
    <div class="letter-grid">
      <div><span>Affaires signées</span><strong>${list.length}</strong>${immo ? `<em>dont ${immo} dossier${immo > 1 ? 's' : ''} immo</em>` : ''}</div>
      <div><span>Vs ${MONTHS[pp.m]}</span><strong class="${delta == null ? '' : delta >= 0 ? 'up' : 'down'}">${delta == null ? '–' : (delta >= 0 ? '+' : '') + delta + ' %'}</strong></div>
      <div><span>Meilleure source</span><strong>${src ? esc(src.label) : '–'}</strong></div>
      <div><span>Meilleur type</span><strong>${typ ? esc(typ.long) : '–'}</strong></div>
    </div>
    <div class="letter-line"><span>Cumul ${y} à fin ${MONTHS[m]}</span><strong>${fmt(ytd)} / ${fmt(goalOf(y))}</strong></div>
    <div class="letter-line"><span>Unités nettes ${de(m)}</span><strong>${net != null ? fmt(net) : 'le 15 ' + MONTHS[nmo]}</strong></div>
    <div class="letter-next">
      <div><span>Objectif ${de(nmo)}</span><strong>${fmt(nextGoal)} unités${nextSet ? '' : ' <em>(suggéré)</em>'}</strong></div>
      <button class="letter-btn" id="letter-goal">${nextSet ? 'Modifier' : 'Fixer'}</button>
    </div>
    <div class="letter-sign">Bonne ascension,<br><span>Sommet</span></div>`;
  $('#bilan').hidden = false; document.body.style.overflow = 'hidden';
  localStorage.setItem('cap-bilan-' + mkey(y, m), '1');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const f = $('#letter .lr-fill'); if (f) f.style.strokeDashoffset = f.dataset.target;
    $('#letter-num').dataset.v = 0; animateNumber($('#letter-num'), v);
  }));
  if (pct >= 1) setTimeout(() => celebrate(pct >= 1.2 || isRecord), 450);
  $('#letter-close').onclick = closeBilan;
  $('#letter-goal').onclick = () => { closeBilan(); openMonth(ny, nmo); };
}
function closeBilan() { $('#bilan').hidden = true; document.body.style.overflow = ''; if (state.view === 'home') renderHome(); updateBadge(); }
$('#bilan').addEventListener('click', e => { if (e.target.id === 'bilan') closeBilan(); });
$('#m-bilan').addEventListener('click', () => { const { y, m } = mdraft; hideSheets(); openBilan(y, m); });
/* Le 1er (ou dès la première ouverture du mois), la lettre du mois écoulé s'ouvre toute seule */
function maybeShowBilan() {
  const p = prevMonth();
  if (!data.deals.length || localStorage.getItem('cap-bilan-' + mkey(p.y, p.m))) return;
  openBilan(p.y, p.m);
}

/* ---------- Mises à jour ---------- */
async function checkUpdate() {
  if (location.protocol !== 'https:') return;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const { version } = await r.json();
    $('#update-banner').hidden = !version || version === APP_VERSION;
  } catch (e) { /* hors ligne */ }
}
$('#update-banner').addEventListener('click', async () => {
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch (e) { /* rien */ }
  location.reload();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUpdate(); if (state.view === 'home') renderHome(); updateBadge(); } });

/* ---------- Pastille sur l'icône ----------
   Compte ce qui attend : la lettre du mois pas encore lue, les unités nettes à saisir.
   Sur iPhone, il faut que Sommet soit sur l'écran d'accueil et que les notifications soient autorisées. */
function pendingCount() {
  if (!data.deals.length) return 0;
  const p = prevMonth();
  let n = netDue() ? 1 : 0;
  if (!localStorage.getItem('cap-bilan-' + mkey(p.y, p.m)) && monthTotals()[mkey(p.y, p.m)]) n++;
  return n;
}
function updateBadge() {
  if (!('setAppBadge' in navigator)) return;
  const n = pendingCount();
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function renderBadgeSetting() {
  const label = $('#badge-label'), btn = $('#btn-badge');
  if (!('setAppBadge' in navigator) || !('Notification' in window)) {
    label.textContent = isStandalone() ? 'Pastille non disponible sur cet appareil' : 'Pastille : ouvre Sommet depuis l’écran d’accueil';
    btn.disabled = true; return;
  }
  btn.disabled = false;
  if (Notification.permission === 'granted') { label.textContent = 'Pastille sur l’icône activée'; btn.classList.add('on'); }
  else if (Notification.permission === 'denied') { label.textContent = 'Pastille refusée : à autoriser dans Réglages iPhone › Notifications › Sommet'; btn.disabled = true; }
  else label.textContent = 'Activer la pastille sur l’icône';
}
$('#btn-badge').addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') {
    try { await Notification.requestPermission(); } catch (e) { /* rien */ }
  }
  renderBadgeSetting(); updateBadge();
  if (Notification.permission === 'granted') {
    const n = pendingCount();
    toast(n ? `Pastille activée : ${n} chose${n > 1 ? 's' : ''} t'attend${n > 1 ? 'ent' : ''}` : 'Pastille activée');
  }
});

function animateNumber(el, to) {
  const from = +(el.dataset.v || 0); el.dataset.v = to;
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 700;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function celebrate(big) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = ['#e3bd5a', '#f6d77e', '#ffffff', '#eaf3ff', '#c9dcf2', '#b8891f'];
  const parts = Array.from({ length: big ? 160 : 70 }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .45,
    vx: (Math.random() - .5) * (big ? 14 : 9), vy: -Math.random() * (big ? 16 : 11) - 4,
    s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3,
    c: colors[(Math.random() * colors.length) | 0],
  }));
  const t0 = performance.now();
  const frame = now => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach(p => {
      p.vy += .42; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); ctx.restore();
    });
    if (now - t0 < 2600) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(frame);
}

/* ---------- Démarrage ---------- */
state.year = defaultYear();
hydrateIcons();
render();
setTimeout(() => {
  $('#splash').classList.add('gone');
  setTimeout(() => { $('#splash').remove(); maybeShowBilan(); }, 450);
}, 650);
checkUpdate();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
