'use strict';

/* ================================================================
   Cap : suivi des unités brutes et nettes.
   Toutes les données restent dans le téléphone (localStorage).
   ================================================================ */

const KEY = 'cap-data-v1';
const YEAR_KEY = 'cap-year';
const STATS_KEY = 'cap-stats-seg';
const TIERS = [8000, 10000, 12000];
const APP_VERSION = '2026-12-14.3';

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

function renderHome() {
  const y = state.year, goal = goalOf(y), list = dealsOf(y), units = sum(list);
  $('#home-eyebrow').textContent = `Objectif ${y} : ${fmt(goal)} unités`;
  $('#hero-year').textContent = y;
  animateNumber($('#hero-units'), units);
  const net = netTotal(y);
  $('#hero-sub').textContent = net ? `${fmt(net)} unités nettes encaissées` : `${list.length} affaire${list.length > 1 ? 's' : ''} signée${list.length > 1 ? 's' : ''}`;
  $('#hero-ring').innerHTML = ringSVG(goal ? units / goal : 0, goal);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const f = $('#hero-ring .ring-fill'); if (f) f.style.strokeDashoffset = f.dataset.target;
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
      <span>${reached ? 'Objectif du mois atteint !' : 'encore ' + fmt(target - done)}</span></div>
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
      ? `<div class="pace-icon good">${icon('trendUp', 22)}</div><div><div class="pace-big">${fmt(diff)} unités d'avance</div><div class="pace-sub">Sur le rythme pour ${fmt(goal)}. Continue comme ça.</div></div>`
      : `<div class="pace-icon late">${icon('trendDown', 22)}</div><div><div class="pace-big">${fmt(-diff)} unités de retard</div><div class="pace-sub">Il te faut ${fmt(perMonth)} unités par mois jusqu'en décembre.</div></div>`;
  } else if (y > cy) {
    html = `<div class="pace-icon good">${icon('flag', 22)}</div><div><div class="pace-big">${fmt(goal / 12)} unités par mois</div><div class="pace-sub">C'est le rythme moyen pour atteindre ${fmt(goal)} en ${y}.</div></div>`;
  } else {
    const ok = units >= goal;
    html = `<div class="pace-icon ${ok ? 'good' : 'late'}">${icon(ok ? 'trophy' : 'flag', 22)}</div><div><div class="pace-big">${ok ? 'Objectif atteint' : 'Année terminée'}</div><div class="pace-sub">${fmt(units)} unités sur ${fmt(goal)}.</div></div>`;
  }
  $('#pace-card').innerHTML = html;

  // Paliers
  $('#tiers').innerHTML = TIERS.map(t => {
    const ok = units >= t, pr = Math.min(1, units / t);
    return `<div class="tier ${ok ? 'done' : ''}"><div class="tier-badge">${icon(ok ? 'trophy' : 'lock', 20)}</div>
      <div class="tier-num">${fmt(t)}</div><div class="tier-sub">${ok ? 'Atteint !' : 'encore ' + fmt(t - units)}</div>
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
  return `<li class="deal" data-id="${d.id}">
    <div class="deal-icon" style="background:${t.color}">${icon(t.icon, 20)}</div>
    <div class="deal-main"><div class="deal-title">${esc(t.long)}${d.note ? ' · ' + esc(d.note) : ''}</div>
      <div class="deal-sub">${esc(s.label)} · ${+dd} ${MSHORT[+mm - 1]} ${yy}${extra}</div></div>
    <div class="deal-units">${fmt(d.units)}<small>unités</small></div></li>`;
}
document.addEventListener('click', e => {
  const li = e.target.closest('.deal');
  if (li) openSheet(data.deals.find(d => d.id === li.dataset.id));
});

function renderDeals() {
  const y = state.year;
  $('#deals-eyebrow').textContent = 'Année ' + y;
  $('#f-type').innerHTML = `<option value="">Tous les types</option>` + Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${state.filterType === k ? 'selected' : ''}>${t.long}</option>`).join('');
  $('#f-source').innerHTML = `<option value="">Toutes les sources</option>` + Object.entries(SOURCES).map(([k, s]) => `<option value="${k}" ${state.filterSource === k ? 'selected' : ''}>${s.label}</option>`).join('');
  const list = dealsOf(y).filter(d => (!state.filterType || d.type === state.filterType) && (!state.filterSource || d.source === state.filterSource));
  $('#f-count').textContent = `${list.length} affaire${list.length > 1 ? 's' : ''}`;
  $('#f-total').textContent = fmt(sum(list)) + ' unités brutes';
  $('#deal-list').innerHTML = list.map(dealItem).join('');
  document.getElementById('deals-empty')?.remove();
  if (!list.length) $('#deal-list').insertAdjacentHTML('afterend', `<div class="empty" id="deals-empty">Rien à afficher.</div>`);
}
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
  $('#version-line').textContent = 'Cap · version ' + APP_VERSION;
}
$('#s-goal').addEventListener('change', e => {
  const v = num(e.target.value); data.settings.goals[state.year] = v ?? data.settings.defaultGoal; save(); toast('Enregistré'); renderSettings();
});
$('#year-select').addEventListener('change', e => { state.year = +e.target.value; localStorage.setItem(YEAR_KEY, state.year); render(); });

$('#btn-export').addEventListener('click', async () => {
  const name = `cap-sauvegarde-${todayISO()}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  const done = () => { localStorage.setItem('cap-last-backup', new Date().toISOString()); renderSettings(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Sauvegarde Cap' }); done(); return; } catch (e) { if (e.name === 'AbortError') return; }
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
  } catch (err) { toast('Ce fichier n’est pas une sauvegarde Cap'); }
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
  if (crossed.length) { celebrate(true); toast(`Palier ${fmt(crossed[crossed.length - 1])} atteint !`); }
  else if (monthHit) { celebrate(false); toast(`Objectif ${de(m)} atteint !`); }
  else if (isNew && rec.type === 'immo') { celebrate(false); toast('Un dossier immobilier de plus !'); }
  else toast(isNew ? `+${fmt(rec.units)} unités` : 'Affaire modifiée');
  if (navigator.vibrate) navigator.vibrate(crossed.length || monthHit ? [30, 60, 30] : 20);
});
$('#sheet-delete').addEventListener('click', () => {
  if (!draft?.id || !confirm('Supprimer cette affaire ?')) return;
  data.deals = data.deals.filter(d => d.id !== draft.id); save(); hideSheets(); render(); toast('Affaire supprimée');
});

/* ---------- Petits plaisirs ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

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
  const colors = ['#e3bd5a', '#f6d77e', '#257de0', '#00b894', '#f47230', '#ee7fac'];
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
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
