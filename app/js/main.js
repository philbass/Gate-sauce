// Gâte-Sauce : écrans et déroulement du mode « Contre l'IA ».
import {
  createGame, apply, pendingFor, legalTargets, legalTastes, timeoutAction, plateScore,
  distinctPlats, hasManique, finalScore, MENU_SIZE, SERVICES, PLONGE_AT, handSize,
} from './engine.js';
import { createBrain, decide, observe, line } from './ai.js';
import { COOKS, COOK_BY_ID, LEVELS, avatarUrl } from './cooks.js';
import { cardImage, cardLabel, cardShort } from './cards.js';
import { play, buzz, configure, unlock } from './sound.js';
import { rulesHtml } from './rules.js';

const VERSION = '0.1.0';
const $app = document.getElementById('app');
const $layer = document.getElementById('layer');

// ---------- Réglages (gardés sur le téléphone) ----------
const DEFAULTS = { name: 'Toi', cook: 'marcel', level: 'chef', opponents: 4, sound: true, vibrate: true, chrono: true };
function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('gs-settings') || '{}') }; } catch { return { ...DEFAULTS }; }
}
function saveSettings() { try { localStorage.setItem('gs-settings', JSON.stringify(settings)); } catch { /* stockage indisponible */ } }
const settings = loadSettings();
configure(settings);

// ---------- État de l'interface ----------
let screen = 'home';
let G = null; // état du moteur
let brains = [];
const ME = 0;
let lastSeq = 0;
let ui = freshUi();
function freshUi() {
  return { peekLeft: 0, peekTimer: null, ann: null, bubbles: {}, deadline: null, autoStop: false, busy: false, lastOwner: null, sheet: null, confirmQuit: false };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = (id) => G.players[id];
const nameOf = (id) => (id === ME ? 'toi' : P(id).name);
const NameOf = (id) => (id === ME ? 'Toi' : P(id).name);
const listName = (p) => (p.id !== ME ? p.name : (p.name.toLowerCase() === 'toi' ? 'Toi' : `${p.name} (toi)`));
const av = (cook, size, extra = '') => `<img class="av" src="${avatarUrl(cook)}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px;${extra}">`;
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const CLOCHE = 'img/objets/cloche.webp';
const LOUCHE = 'img/objets/louche.webp';
const TRUFFE_IMG = 'img/objets/truffe.webp';

const ICON = {
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F4F7FB" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  play: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="#FFFFFF" stroke="#9C3A06" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  book: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFC23D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 12h5"/></svg>',
  gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2EC4B6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  minus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4F7FB" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4F7FB" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>',
  eye: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9FB0CC" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  timer: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF6B1A" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F4F7FB" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

const TOQUE = (role) => role === 'B'
  ? '<svg width="92" height="80" viewBox="0 0 92 80" aria-hidden="true"><ellipse cx="46" cy="74" rx="30" ry="5" fill="rgba(8,49,45,.25)"/><rect x="22" y="44" width="48" height="26" rx="6" fill="#F4F7FB" stroke="#CFE3E0" stroke-width="2"/><path d="M22 50h48" stroke="#CFE3E0" stroke-width="2"/><circle cx="28" cy="34" r="17" fill="#FFFFFF"/><circle cx="46" cy="24" r="21" fill="#FFFFFF"/><circle cx="64" cy="34" r="17" fill="#FFFFFF"/></svg>'
  : '<svg width="92" height="80" viewBox="0 0 92 80" aria-hidden="true"><ellipse cx="46" cy="74" rx="30" ry="5" fill="rgba(80,8,20,.3)"/><g transform="rotate(-16 46 46)"><rect x="22" y="44" width="48" height="26" rx="6" fill="#B5172B" stroke="#7E1220" stroke-width="2"/><path d="M22 50h48" stroke="#7E1220" stroke-width="2"/><circle cx="28" cy="34" r="17" fill="#E0283C"/><circle cx="46" cy="24" r="21" fill="#F2525F"/><circle cx="64" cy="34" r="17" fill="#E0283C"/></g></svg>';

// ---------- Rendu ----------
let rendered = null;
function render() {
  const fn = SCREENS[screen] || SCREENS.home;
  const prev = $app.querySelector('.screen');
  const keep = rendered === screen && prev ? prev.scrollTop : 0;
  $app.innerHTML = fn();
  rendered = screen;
  const sc = $app.querySelector('.screen');
  if (sc && keep) sc.scrollTop = keep;
  tickChrono();
}

const SCREENS = {
  home: () => `
  <div class="screen home">
    <div class="shade"></div>
    <h1 style="margin:0"><img class="logo" src="img/accueil/logo.webp" alt="Gâte-Sauce"></h1>
    <div class="actions">
      <button class="btn fl big" data-act="go" data-to="jouer">${ICON.play} JOUER</button>
      <div class="grid2">
        <button class="btn sec" data-act="go" data-to="rules">${ICON.book} Règles</button>
        <button class="btn sec" data-act="go" data-to="settings">${ICON.gear} Paramètres</button>
      </div>
    </div>
    <p class="foot">4 à 8 joueurs · un téléphone chacun</p>
  </div>`,

  jouer: () => `
  <div class="screen">
    <div class="topbar"><button class="btn sec ic" data-act="go" data-to="home" aria-label="Retour à l'accueil">${ICON.back}</button><h1>Jouer</h1></div>
    <section class="mode friends">
      <div class="row between">
        <div><h2 style="color:var(--menthe-light)">Entre amis</h2><p class="muted small">4 à 8 joueurs, chacun son téléphone</p></div>
        <div class="row" style="gap:0;padding-left:12px">${['lina', 'kenji', 'fatou'].map((c) => av(c, 44, 'border:3px solid #22305A;margin-left:-12px')).join('')}</div>
      </div>
      <p class="soon">Bientôt : la table en ligne avec code et QR code arrive à l'étape suivante.</p>
    </section>
    <section class="mode ai">
      <div><h2 style="color:var(--beurre)">Contre l'IA</h2><p class="muted small">Seul face aux cuisiniers de l'ordinateur</p></div>
      <div class="field"><span style="font-weight:700;font-size:16px">Ton cuisinier</span>
        <div class="cooks">${COOKS.map((c) => `<button data-act="cook" data-id="${c.id}" aria-pressed="${settings.cook === c.id}" aria-label="${esc(c.name)}">${av(c.id, 52)}<span>${esc(c.name.replace('Chef ', '').replace('Mamie ', ''))}</span></button>`).join('')}</div>
      </div>
      <div class="row between">
        <span style="font-weight:700;font-size:16px">Adversaires</span>
        <div class="stepper">
          <button class="btn sec ic" data-act="opp" data-d="-1" aria-label="Un adversaire de moins" style="width:40px;height:40px;min-height:40px">${ICON.minus}</button>
          <span class="val">${settings.opponents}</span>
          <button class="btn sec ic" data-act="opp" data-d="1" aria-label="Un adversaire de plus" style="width:40px;height:40px;min-height:40px">${ICON.plus}</button>
        </div>
      </div>
      <div class="field"><span style="font-weight:700;font-size:16px">Niveau des cuisiniers</span>
        <div class="seg">${LEVELS.map((l) => `<button data-act="level" data-id="${l.id}" aria-pressed="${settings.level === l.id}">${l.name}</button>`).join('')}</div>
      </div>
      <button class="btn bu" data-act="start" style="min-height:58px;font-size:24px">Lancer la partie</button>
    </section>
  </div>`,

  rules: () => `
  <div class="screen rules">
    <div class="topbar"><button class="btn sec ic" data-act="go" data-to="${G && G.phase !== 'over' ? 'board' : 'home'}" aria-label="Retour">${ICON.back}</button><h1>Règles</h1></div>
    ${rulesHtml()}
  </div>`,

  settings: () => `
  <div class="screen">
    <div class="topbar"><button class="btn sec ic" data-act="go" data-to="home" aria-label="Retour à l'accueil">${ICON.back}</button><h1>Paramètres</h1></div>
    <div class="field"><label for="pname">Ton prénom</label><input id="pname" maxlength="14" value="${esc(settings.name)}" autocomplete="off"></div>
    ${toggle('sound', 'Sons', 'Petits bruitages de cuisine')}
    ${toggle('vibrate', 'Vibrations', 'Le téléphone vibre sur « Trop salé ! » et l\'explosion')}
    ${toggle('chrono', 'Chrono', '20 s pour choisir une cloche, 10 s pour ENCORE ou STOP')}
    <div class="grow"></div>
    <p class="center muted small">Gâte-Sauce · version ${VERSION}</p>
  </div>`,

  role: () => {
    const me = P(ME);
    const n = G.n;
    const open = ui.peekLeft > 0;
    const pct = Math.max(0, (ui.peekLeft / PEEK_SECONDS) * 100);
    const txt = me.role === 'B'
      ? `Trouve les ${n} truffes avant la fin du ${SERVICES}e service. Méfie-toi : des Gâte-Sauce sont parmi vous.`
      : `Fais sortir le soufflé, ou tiens jusqu'à la fin du ${SERVICES}e service sans que les ${n} truffes soient trouvées.`;
    return `
  <div class="screen">
    <div class="row between"><span class="svc">Service ${G.service} / ${SERVICES}</span><span class="muted" style="font-weight:700">Dressage</span></div>
    <div class="role-card ${me.role}" data-hold="role">
      <div class="hidden-txt">${TOQUE('B').replace('#FFFFFF', '#9FB0CC')}<span>Garde le doigt appuyé ici<br>pour voir ton rôle secret</span></div>
      <div class="reveal">
        ${TOQUE(me.role)}
        <span class="kicker" style="font-size:14px">Ton rôle secret</span>
        <h1>${me.role === 'B' ? 'La Brigade' : 'Gâte-Sauce'}</h1>
        <p>${txt}</p>
        <span class="row small" style="gap:6px;font-weight:800;margin-top:4px">${ICON.eye} Lâche le doigt pour cacher</span>
      </div>
    </div>
    <div class="panel" style="display:flex;flex-direction:column;gap:10px">
      <div class="row between"><h2 style="font-size:22px">Coup d'œil</h2><span style="font-weight:800;color:var(--beurre)">${open ? `${Math.ceil(ui.peekLeft)} s` : 'refermées'}</span></div>
      <p class="muted small">${open ? 'Retiens ce qu\'il y a sous tes cloches. Elles vont se refermer et se mélanger.' : 'Tes cloches sont refermées et mélangées. Ton mémo te rappelle ce que tu as.'}</p>
      <div class="peek-grid" style="grid-template-columns:repeat(${Math.max(me.dealt.length, 2)},minmax(0,1fr))">
        ${me.dealt.map((c) => open ? tile(c) : `<div class="tile"><div class="pic closed"><img src="${CLOCHE}" alt="Cloche fermée"></div><span>&nbsp;</span></div>`).join('')}
      </div>
      <div class="bar"><div style="width:${pct}%"></div></div>
      ${open ? '' : `<div class="memo">${ICON.lock}<span>Mon mémo : ${memoText(me)}</span></div>`}
    </div>
    <div class="grow"></div>
    <button class="btn fl big" data-act="ready">${open ? 'C\'est retenu !' : 'Aux annonces !'}</button>
  </div>`;
  },

  announce: () => {
    const me = P(ME);
    const max = me.hand.length;
    const a = ui.ann;
    const done = !!me.announce;
    return `
  <div class="screen">
    <div class="row between"><span class="svc">Service ${G.service} / ${SERVICES}</span><span class="muted" style="font-weight:700">Annonces</span></div>
    <div><h1 style="font-size:32px">Qu'as-tu en cuisine ?</h1><p class="muted">Tout le monde verra ton annonce. Tu as le droit de mentir.</p></div>
    <div class="memo">${ICON.lock}<span>Mon mémo : ${memoText(me)}</span></div>
    <section class="panel" style="display:flex;flex-direction:column;gap:10px">
      <div class="row"><img src="${TRUFFE_IMG}" alt="" style="width:44px;height:44px;border-radius:12px;object-fit:cover"><h2 style="font-size:22px">Truffes</h2></div>
      <div class="picks" style="grid-template-columns:repeat(${max + 1},minmax(0,1fr))">
        ${Array.from({ length: max + 1 }, (_, v) => `<button class="pick" data-act="annT" data-v="${v}" aria-pressed="${a.t === v}" ${done ? 'disabled' : ''}>${v}</button>`).join('')}
      </div>
    </section>
    <section class="panel" style="display:flex;flex-direction:column;gap:10px">
      <div class="row"><img src="img/objets/souffle.webp" alt="" style="width:44px;height:44px;border-radius:12px;object-fit:cover"><h2 style="font-size:22px">Le soufflé ?</h2></div>
      <div class="picks" style="grid-template-columns:1fr 1fr">
        <button class="pick no" data-act="annS" data-v="0" aria-pressed="${!a.s}" ${done ? 'disabled' : ''}>Non</button>
        <button class="pick yes" data-act="annS" data-v="1" aria-pressed="${a.s}" ${done ? 'disabled' : ''}>Oui</button>
      </div>
    </section>
    <div class="others">
      ${G.players.filter((p) => p.id !== ME).map((p) => `<div class="row">${av(p.cook, 34)}<span style="flex:1;font-weight:800;font-size:15px">${esc(p.name)}</span>${p.announce ? `<span class="say">${annText(p.announce)}</span>` : '<span class="wait">réfléchit…</span>'}</div>`).join('')}
    </div>
    <div class="grow"></div>
    <button class="btn fl big" data-act="announce" ${done ? 'disabled' : ''}>${done ? 'En attente des autres…' : 'Annoncer'}</button>
  </div>`;
  },

  board: () => boardHtml(),
  serviceEnd: () => serviceEndHtml(),
  over: () => overHtml(),
};

function toggle(key, label, sub) {
  return `<button class="toggle" data-act="toggle" data-key="${key}" aria-pressed="${!!settings[key]}"><span>${label}<small>${sub}</small></span><span class="sw"></span></button>`;
}

function tile(c) {
  const cls = c.kind === 'truffe' ? 'mission' : c.kind === 'souffle' ? 'bomb' : '';
  const badge = c.kind === 'plat' ? `<span class="badge">${c.value}</span>` : c.kind === 'condiment' ? `<span class="badge">+${c.bonus}</span>` : c.kind === 'sauce' ? '<span class="badge">×2</span>' : '';
  return `<div class="tile"><div class="pic ${cls}"><img src="${cardImage(c)}" alt="">${badge}</div><span>${esc(shortName(c))}</span></div>`;
}
function shortName(c) {
  const map = { 'Tranche de pain': 'Pain', 'Œuf cocotte': 'Œuf', 'Croque-monsieur': 'Croque', 'Bœuf bourguignon': 'Bourguignon', 'Poulet rôti': 'Poulet', "Verre d'eau": 'Eau', 'Fleur de sel': 'Fl. de sel', 'Sauce du chef': 'Sauce ×2', 'Coup de feu !': 'Coup de feu', 'La manique': 'Manique', 'La pause': 'Pause', 'Le soufflé': 'Soufflé' };
  return map[c.name] || c.name;
}
function memoText(p) {
  // Les cloches déjà soulevées chez moi sont barrées.
  const left = [...p.revealed];
  return p.dealt.map((c) => {
    const i = left.findIndex((r) => r.kind === c.kind && r.value === c.value && r.key === c.key);
    const t = esc(cardShort(c));
    if (i >= 0) { left.splice(i, 1); return `<s>${t}</s>`; }
    return t;
  }).join(', ');
}
function annText(a) { return `${plural(a.truffes, 'truffe')} · ${a.souffle ? 'soufflé !' : 'pas de soufflé'}`; }
function miniCard(c) {
  const b = c.kind === 'plat' ? `<b>${c.value}</b>` : c.kind === 'condiment' ? `<b>+${c.bonus}</b>` : c.kind === 'sauce' ? '<b>×2</b>' : '';
  return `<span class="mini" title="${esc(cardLabel(c))}"><img src="${cardImage(c)}" alt="${esc(cardLabel(c))}">${b}</span>`;
}

// ---------- Plateau ----------
function seatOrder() { return Array.from({ length: G.n - 1 }, (_, k) => (ME + 1 + k) % G.n); }

function boardHtml() {
  const me = P(ME);
  const t = G.turn;
  const pend = pendingFor(G, ME);
  const myTurn = !!pend && !ui.busy;
  const canLift = myTurn && pend.kind === 'lift';
  const tasting = myTurn && pend.kind === 'taste';
  const dots = Array.from({ length: G.n }, (_, i) => `<span class="dot ${i < G.lifts ? 'on' : ''}"></span>`).join('');
  const holder = t ? t.holder : G.louche;
  return `
  <div class="screen board">
    <div class="hud">
      <button class="btn sec ic" data-act="quit" aria-label="Quitter la partie" style="width:36px;height:36px;min-height:36px;border-radius:12px">${ICON.close}</button>
      <span class="svc" style="font-size:19px">Service ${G.service}/${SERVICES}</span>
      <div class="pill dots" role="img" aria-label="Minuteur du four : ${G.n - G.lifts} cloches avant la fin du service">${ICON.timer}${dots}</div>
      <div class="pill" role="img" aria-label="${G.found} truffes trouvées sur ${G.totalTruffes}"><img src="${TRUFFE_IMG}" alt="" style="width:22px;height:22px;border-radius:6px;object-fit:cover"><span style="font-family:var(--title);font-size:18px">${G.found}/${G.totalTruffes}</span></div>
    </div>
    ${bannerHtml(pend, holder)}
    <div class="table">
      ${seatOrder().map((id) => seatHtml(P(id), { canLift, tasting, holder })).join('')}
    </div>
    ${myAreaHtml(me, holder)}
    <div class="grow"></div>
    <div class="actions-bar">
      ${myTurn && pend.kind === 'choose' ? `<div class="two"><button class="btn fl" data-act="encore">ENCORE</button><button class="btn mi" data-act="stop">STOP</button></div>` : ''}
      <div class="chrono" id="chrono"></div>
    </div>
    ${ui.sheet ? sheetHtml() : ''}
    ${ui.confirmQuit ? quitHtml() : ''}
  </div>`;
}

function bannerHtml(pend, holder) {
  if (pend && !ui.busy) {
    const t = G.turn;
    const txt = {
      lift: t.forcedMode ? [`Coup de feu ! Encore ${t.forced} cloche${t.forced > 1 ? 's' : ''}`, 'Soulève sans t\'arrêter, chez qui tu veux.'] : ['À toi, tu as la louche !', 'Touche une cloche chez un autre cuisinier.'],
      choose: ['ENCORE ou STOP ?', ui.lastOwner != null ? `Si tu t'arrêtes, la louche passe à ${NameOf(nextHolderPreview())}.` : ''],
      target: [targetTitle(pend.targetKind), 'Choisis un cuisinier.'],
      taste: ['Goûter en douce', `Touche ${pend.tasteLeft} cloche${pend.tasteLeft > 1 ? 's' : ''} pour regarder dessous, en secret.`],
    }[pend.kind] || ['', ''];
    return `<div class="banner"><img src="${pend.kind === 'taste' ? 'img/cartes/plat-03-soupe.webp' : LOUCHE}" alt="" style="transform:rotate(-20deg)"><div style="flex:1"><div class="t1">${txt[0]}</div><div class="t2">${txt[1]}</div></div></div>`;
  }
  const h = P(holder);
  return `<div class="banner idle">${av(h.cook, 40)}<div style="flex:1"><div class="t1">${holder === ME ? 'Tu as la louche' : `${esc(h.name)} a la louche`}</div><div class="t2">${G.turn?.forcedMode ? 'Coup de feu ! 3 cloches d\'affilée.' : 'Observe bien qui soulève quoi…'}</div></div><img src="${LOUCHE}" alt="" style="transform:rotate(-20deg)"></div>`;
}

function nextHolderPreview() {
  const n = G.n;
  for (let k = 0; k < n; k++) {
    const i = (ui.lastOwner + k) % n;
    if (!P(i).paused && !P(i).plonge) return i;
  }
  return ME;
}

function seatHtml(p, { canLift, tasting, holder }) {
  const me = P(ME);
  const ann = p.announce;
  const status = [];
  if (p.paused) status.push('<span class="chip warn">en pause</span>');
  if (p.plonge) status.push('<span class="chip warn">à la plonge</span>');
  const plateVal = plateScore(p.plate);
  const bubble = ui.bubbles[p.id] ? `<div class="bubble">${esc(ui.bubbles[p.id])}</div>` : '';
  const cloches = p.hand.map((h) => {
    const peek = me.peeks[h.id];
    const live = canLift || (tasting && !peek);
    const act = tasting ? 'taste' : 'lift';
    return `<button class="clo ${live ? 'live' : ''}" ${live ? `data-act="${act}" data-owner="${p.id}" data-card="${h.id}"` : 'disabled'} aria-label="Cloche de ${esc(p.name)}${peek ? ` (tu as goûté : ${esc(cardLabel(peek))})` : ''}"><img class="c" src="${CLOCHE}" alt="">${peek ? `<img class="peek" src="${cardImage(peek)}" alt="">` : ''}</button>`;
  }).join('');
  return `
  <div class="seat ${p.id === holder ? 'hot' : ''} ${p.paused || p.plonge ? 'out' : ''}">
    ${bubble}
    <div class="who">${av(p.cook, 36)}<div style="min-width:0">
      <div class="name">${esc(p.name)}</div>
      <div class="chips">${ann ? `<span class="chip" aria-label="${plural(ann.truffes, 'truffe')} annoncée${ann.truffes > 1 ? 's' : ''}"><img class="ci" src="${TRUFFE_IMG}" alt="">${ann.truffes}</span><span class="chip ${ann.souffle ? 'warn' : ''}" aria-label="soufflé annoncé : ${ann.souffle ? 'oui' : 'non'}"><img class="ci" src="img/objets/souffle.webp" alt="">${ann.souffle ? 'oui' : 'non'}</span>` : ''}</div>
    </div></div>
    <div class="cloches">${cloches}${p.revealed.map(miniCard).join('')}</div>
    <div class="chips">${status.join('')}<span class="chip gold">assiette ${plateVal}</span><span class="chip">total ${p.points}</span>${hasManique(p.plate) ? '<span class="chip mint">manique</span>' : ''}${p.renvoyes ? `<span class="chip warn">renvoyé ×${p.renvoyes}</span>` : ''}</div>
  </div>`;
}

function myAreaHtml(me, holder) {
  const plateVal = plateScore(me.plate);
  const d = distinctPlats(me.plate);
  return `
  <section class="seat mine ${holder === ME ? 'hot' : ''}">
    ${ui.bubbles[ME] ? `<div class="bubble">${esc(ui.bubbles[ME])}</div>` : ''}
    <div class="row between">
      <div class="row" style="gap:8px">${av(me.cook, 34)}<h2 style="font-size:19px">Mon assiette</h2><span class="tag ${me.role}" style="font-size:11px">${me.role === 'B' ? 'Brigade' : 'Gâte-Sauce'}</span></div>
      <span class="pts">${plateVal} pts</span>
    </div>
    <div class="plate">${me.plate.length ? me.plate.map((c) => `<div class="card" title="${esc(cardLabel(c))}"><img src="${cardImage(c)}" alt="${esc(cardLabel(c))}">${c.kind === 'plat' ? `<span class="badge">${c.value}</span>` : c.kind === 'condiment' ? `<span class="badge">+${c.bonus}</span>` : c.kind === 'sauce' ? '<span class="badge">×2</span>' : ''}</div>`).join('') : '<span class="empty">Vide pour l\'instant</span>'}</div>
    <div class="chips"><span class="chip gold">menu ${d}/${MENU_SIZE}</span>${hasManique(me.plate) ? '<span class="chip mint">manique</span>' : ''}<span class="chip ${me.renvoyes ? 'warn' : ''}">renvoyés ${me.renvoyes}/${PLONGE_AT}</span><span class="chip">total ${me.points}</span>${me.paused ? '<span class="chip warn">en pause</span>' : ''}${me.plonge ? '<span class="chip warn">à la plonge</span>' : ''}${me.announce ? `<span class="chip">annonce : ${plural(me.announce.truffes, 'truffe')}, soufflé ${me.announce.souffle ? 'oui' : 'non'}</span>` : ''}</div>
    <div class="memo" style="padding:6px 10px">${ICON.lock}<span>Mes cloches : ${memoText(me)}</span></div>
    <div class="cloches">${me.hand.map(() => `<span class="clo"><img class="c" src="${CLOCHE}" alt="Ma cloche"></span>`).join('')}${me.revealed.map(miniCard).join('')}</div>
  </section>`;
}

function targetTitle(kind) {
  return { pause: 'La pause : qui sort de la cuisine ?', coupdefeu: 'Coup de feu ! Qui soulève 3 cloches ?', manique: 'Tu as déjà une manique : à qui la donner ?' }[kind] || 'Choisis un cuisinier';
}

function sheetHtml() {
  const pend = pendingFor(G, ME);
  if (!pend || pend.kind !== 'target') return '';
  const kind = pend.targetKind;
  const opts = legalTargets(G, ME, kind);
  const sub = {
    pause: 'Il marque son assiette tout de suite et ne peut plus recevoir la louche jusqu\'à la fin du service. Toi aussi, si tu veux mettre tes points à l\'abri (ton tour s\'arrête).',
    coupdefeu: 'Il prend la louche et doit soulever 3 cloches d\'affilée, sans STOP. Toi compris.',
    manique: 'Elle le protégera de son prochain « Trop salé ! ».',
  }[kind];
  return `<div class="sheet-wrap"><div class="sheet" role="dialog" aria-label="${esc(targetTitle(kind))}">
    <h2>${targetTitle(kind)}</h2><p class="muted small">${sub}</p>
    <div class="opts">${opts.map((id) => `<button class="opt" data-act="target" data-id="${id}">${av(P(id).cook, 40)}<span>${esc(NameOf(id))}<small>assiette ${plateScore(P(id).plate)}</small></span></button>`).join('')}</div>
  </div></div>`;
}

function quitHtml() {
  return `<div class="sheet-wrap"><div class="sheet" role="dialog" aria-label="Quitter la partie">
    <h2>Quitter la partie ?</h2><p class="muted small">La partie en cours sera perdue.</p>
    <div class="opts"><button class="btn sec" data-act="quitNo">Rester</button><button class="btn fl" data-act="quitYes">Quitter</button></div>
  </div></div>`;
}

// ---------- Fin de service / partie ----------
const NOTE = { menu: 'Menu dégustation !', sale: 'Trop salé !', pause: 'En pause', stop: 'Stop prudent' };
function noteOf(p) {
  if (p.plonge) return 'À la plonge';
  for (const k of ['menu', 'sale', 'pause', 'stop']) if (p.notes.includes(k)) return NOTE[k];
  return p.gain ? 'Assiette servie' : '—';
}

function serviceEndHtml() {
  const rows = G.players.slice().sort((a, b) => b.gain - a.gain);
  return `
  <div class="screen">
    <div class="center"><span class="kicker" style="color:var(--beurre)">Ding ! Le minuteur sonne</span><h1 style="font-size:36px;margin-top:2px">Fin du service ${G.service}</h1></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div class="stat"><img src="${TRUFFE_IMG}" alt=""><div><div class="n" style="color:var(--menthe-light)">${G.found} / ${G.totalTruffes}</div><div class="small muted" style="font-weight:700">truffes trouvées</div></div></div>
      <div class="stat"><img src="img/objets/souffle.webp" alt=""><div><div class="n" style="color:var(--beurre)">${SERVICES - G.service}</div><div class="small muted" style="font-weight:700">service${SERVICES - G.service > 1 ? 's' : ''} restant${SERVICES - G.service > 1 ? 's' : ''}</div></div></div>
    </div>
    <section class="recap">
      <div class="r head"><span></span><span>Cuisinier</span><span style="text-align:right">Points</span><span style="text-align:center">Renv.</span></div>
      ${rows.map((p) => `<div class="r">${av(p.cook, 40)}<div style="min-width:0"><div style="font-weight:800;font-size:15px;line-height:1.1">${esc(listName(p))}</div><div class="small muted" style="font-size:12px">${noteOf(p)}</div></div><span class="num">${p.gain}</span><span class="renv ${p.renvoyes ? 'bad' : ''}">${p.renvoyes}</span></div>`).join('')}
    </section>
    <p class="center muted">Service ${G.service + 1} : ${plural(handSize(G.service + 1), 'cloche')} chacun. Les cloches restantes sont remélangées.</p>
    <div class="grow"></div>
    <button class="btn fl big" data-act="next">Service suivant</button>
  </div>`;
}

function overHtml() {
  const ev = [...G.events].reverse().find((e) => e.type === 'gameOver');
  const w = G.winner;
  const me = P(ME);
  const won = me.role === w;
  const img = G.winReason === 'souffle' ? 'img/objets/souffle-explose.webp' : G.winReason === 'truffes' ? TRUFFE_IMG : 'img/objets/souffle.webp';
  const kicker = G.winReason === 'souffle' ? `Le soufflé a explosé chez ${esc(nameOf(ev.owner))} !`
    : G.winReason === 'truffes' ? `${esc(NameOf(ev.by))} trouve la dernière truffe !` : 'Le 4e service est terminé';
  const sub = w === 'B' ? 'Le critique se régale : le restaurant décroche son étoile.'
    : G.winReason === 'souffle' ? 'Le critique est reparti sans goûter. Pas d\'étoile ce soir.' : 'Le critique est reparti avant la dernière truffe. Pas d\'étoile ce soir.';
  const rows = G.players.slice().sort((a, b) => (b.role === w) - (a.role === w) || finalScore(b) - finalScore(a));
  const chef = G.chef != null ? P(G.chef) : null;
  const bg = w === 'B' ? 'radial-gradient(circle at 50% 18%, #1E6A64 0%, #1A3A4A 40%, #151E33 100%)' : 'radial-gradient(circle at 50% 18%, #6A1E2A 0%, #33182F 40%, #151E33 100%)';
  return `
  <div class="screen" style="background:${bg}">
    <div class="center" style="display:flex;flex-direction:column;align-items:center;gap:4px">
      <img src="${img}" alt="" style="width:104px;height:104px;border-radius:24px;object-fit:cover;filter:drop-shadow(0 0 24px rgba(255,194,61,.5))">
      <span class="kicker" style="color:var(--beurre)">${kicker}</span>
      <h1 style="font-size:38px;line-height:1.05;color:#fff;text-shadow:0 3px 0 ${w === 'B' ? '#17867C' : '#9E1527'}">${w === 'B' ? 'La Brigade gagne' : 'Les Gâte-Sauce gagnent'}</h1>
      <span class="small" style="color:#FFE3E6">${sub}</span>
      <span style="font-family:var(--title);font-size:22px;color:${won ? 'var(--menthe-light)' : '#FF8A96'};margin-top:4px">${won ? 'Tu as gagné !' : 'Tu as perdu…'}</span>
    </div>
    ${chef ? `<div class="chef-card">${av(chef.cook, 56)}<div style="flex:1"><div class="kicker" style="font-size:13px;letter-spacing:1px">Chef du soir</div><div style="font-family:var(--title);font-size:24px;line-height:1.1">${esc(listName(chef))} · ${finalScore(chef)} pts</div></div></div>` : ''}
    <h2 style="font-size:20px">Les rôles révélés</h2>
    <div style="display:flex;flex-direction:column;gap:6px">
      ${rows.map((p) => `<div class="row" style="padding:4px 10px;border-radius:16px;background:rgba(36,52,92,.85)">${av(p.cook, 38)}<span style="flex:1;font-weight:800;font-size:15px">${esc(listName(p))}</span><span class="tag ${p.role}">${p.role === 'B' ? 'Brigade' : 'Gâte-Sauce'}</span><span style="width:54px;text-align:right;font-family:var(--title);font-size:18px;color:var(--beurre)">${finalScore(p)}</span></div>`).join('')}
    </div>
    <p class="center muted small">Score = points des assiettes − 10 par plat renvoyé.</p>
    <div class="grow"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <button class="btn sec" data-act="home">Accueil</button>
      <button class="btn fl" data-act="start">Rejouer</button>
    </div>
  </div>`;
}

// ---------- Déroulement ----------
const PEEK_SECONDS = 8;

function startGame() {
  unlock();
  const others = COOKS.filter((c) => c.id !== settings.cook).sort(() => Math.random() - 0.5).slice(0, settings.opponents);
  const players = [
    { name: (settings.name || 'Toi').trim() || 'Toi', cook: settings.cook, ai: false },
    ...others.map((c) => ({ name: c.name, cook: c.id, ai: true, level: settings.level })),
  ];
  G = createGame(players);
  brains = G.players.map((p) => (p.ai ? createBrain(G, p.id, settings.level) : null));
  lastSeq = G.seq;
  ui = freshUi();
  enterPeek();
}

function enterPeek() {
  for (const b of brains) if (b) doApply({ type: 'ready', player: b.pid });
  lastSeq = G.seq;
  screen = 'role';
  ui.peekLeft = PEEK_SECONDS;
  clearInterval(ui.peekTimer);
  ui.peekTimer = setInterval(() => {
    ui.peekLeft -= 0.25;
    if (screen !== 'role') { clearInterval(ui.peekTimer); return; }
    if (ui.peekLeft <= 0) { clearInterval(ui.peekTimer); ui.peekLeft = 0; play('whoosh'); render(); return; }
    const bar = $app.querySelector('.bar > div');
    if (bar) bar.style.width = `${(ui.peekLeft / PEEK_SECONDS) * 100}%`;
    const s = $app.querySelector('.panel .row span');
    if (s) s.textContent = `${Math.ceil(ui.peekLeft)} s`;
  }, 250);
  render();
}

function enterAnnounce() {
  clearInterval(ui.peekTimer);
  const me = P(ME);
  const t = me.hand.filter((h) => h.card.kind === 'truffe').length;
  ui.ann = { t, s: me.hand.some((h) => h.card.kind === 'souffle') };
  screen = 'announce';
  render();
  // Les IA annoncent l'une après l'autre.
  const ais = brains.filter(Boolean).sort(() => Math.random() - 0.5);
  ais.forEach((b, i) => {
    setTimeout(() => {
      if (!G || G.phase !== 'announce' || P(b.pid).announce) return;
      doApply(decide(b, G));
      afterAnnounce();
    }, 700 + i * 650 + Math.random() * 500);
  });
}

function afterAnnounce() {
  lastSeq = Math.max(lastSeq, G.events.filter((e) => e.type === 'announce').reduce((m, e) => Math.max(m, e.seq), lastSeq));
  if (G.phase === 'play') {
    screen = 'board';
    render();
    pump();
  } else if (screen === 'announce') render();
}

function doApply(action) {
  if (!action) return false;
  const r = apply(G, action);
  if (!r.ok) { console.warn('Action refusée', action, r.error); return false; }
  for (const b of brains) {
    if (!b) continue;
    const acc = observe(b, G);
    if (acc.length && Math.random() < 0.6) say(b.pid, line(P(b.pid).cook, 'suspect', { name: NameOf(acc[0]) === 'Toi' ? P(ME).name : NameOf(acc[0]) }));
  }
  return true;
}

let pumping = false;
async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      if (!G) return;
      await playEvents();
      if (!G) return;
      if (G.phase === 'over') { stopChrono(); screen = 'over'; render(); return; }
      if (G.phase === 'serviceEnd') { stopChrono(); screen = 'serviceEnd'; render(); return; }
      if (G.phase !== 'play') return;
      const holder = G.turn.holder;
      if (holder === ME) {
        const pend = pendingFor(G, ME);
        if (ui.autoStop && pend.kind === 'choose') { ui.autoStop = false; doApply({ type: 'choose', player: ME, choice: 'stop' }); continue; }
        ui.autoStop = false;
        ui.sheet = pend.kind === 'target';
        screen = 'board';
        startChrono(pend.kind);
        render();
        return;
      }
      ui.sheet = null;
      render();
      const pend = pendingFor(G, holder);
      await sleep(pend.kind === 'lift' ? 900 + Math.random() * 700 : 650 + Math.random() * 500);
      if (!G) return;
      const b = brains[holder];
      const a = decide(b, G) || timeoutAction(G, holder);
      if (a.type === 'choose' && Math.random() < 0.35) say(holder, line(P(holder).cook, a.choice));
      doApply(a);
    }
  } finally {
    pumping = false;
  }
}

async function humanAct(action) {
  if (ui.busy) return;
  stopChrono();
  ui.sheet = null;
  if (!doApply(action)) { render(); return; }
  pump();
}

// ---------- Animations des événements ----------
async function playEvents() {
  const evs = G.events.filter((e) => e.seq > lastSeq);
  for (const ev of evs) {
    lastSeq = ev.seq;
    if (ev.private != null && ev.private !== ME) continue;
    ui.busy = true;
    try { await animate(ev); } finally { ui.busy = false; }
  }
}

function layer(html, ms, { click = false } = {}) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center';
    el.innerHTML = html;
    $layer.appendChild(el);
    const done = () => { el.classList.add('fade-out'); setTimeout(() => { el.remove(); resolve(); }, 220); };
    if (click) {
      el.querySelector('[data-close]')?.addEventListener('click', () => { play('tap'); done(); }, { once: true });
    } else {
      el.addEventListener('click', done, { once: true });
      setTimeout(done, ms);
    }
  });
}
const toast = (html, ms, cls = '', img = '') => layer(`<div class="toast ${cls}">${img ? `<img src="${img}" alt="">` : ''}<span>${html}</span></div>`, ms);

function say(pid, text) {
  if (!text) return;
  ui.bubbles[pid] = text;
  if (screen === 'board') render();
  setTimeout(() => { if (ui.bubbles[pid] === text) { delete ui.bubbles[pid]; if (screen === 'board' && !ui.busy) render(); } }, 2600);
}

async function animate(ev) {
  const speed = 1;
  switch (ev.type) {
    case 'serviceStart': {
      render();
      await toast(`${ev.holder === ME ? 'Tu commences' : `${esc(P(ev.holder).name)} commence`} avec la louche.`, 1300, '', LOUCHE);
      break;
    }
    case 'lift': {
      ui.lastOwner = ev.owner;
      render();
      const c = ev.card;
      play('lift');
      let cls = '', title = esc(cardLabel(c)), sub = '';
      const by = ev.player === ME ? 'Tu soulèves' : `${esc(P(ev.player).name)} soulève`;
      const chez = ev.owner === ME ? 'chez toi' : `chez ${esc(P(ev.owner).name)}`;
      if (c.kind === 'truffe') { cls = 'truffe'; title = 'Une truffe !'; sub = `${G.found >= G.totalTruffes ? 'La dernière !' : `${ev.found} / ${G.totalTruffes} trouvées`}`; }
      else if (c.kind === 'souffle') { cls = 'danger'; title = 'Le soufflé !'; sub = 'Il va exploser…'; }
      else if (ev.tropSale) { cls = 'danger'; sub = 'Déjà dans l\'assiette…'; }
      else if (ev.saved) { cls = 'gold'; sub = 'Doublon ! La manique protège l\'assiette.'; }
      else if (c.kind === 'plat') sub = ev.player === ME ? 'Dans ton assiette' : `Dans l'assiette de ${esc(P(ev.player).name)}`;
      else if (c.kind === 'condiment') { cls = 'gold'; sub = `+${c.bonus} points, sans risque`; }
      else if (c.kind === 'sauce') { cls = 'gold'; sub = 'Double la valeur des plats de l\'assiette'; }
      else if (c.kind === 'pause') sub = 'Quelqu\'un va sortir de la cuisine…';
      else if (c.kind === 'coupdefeu') { cls = 'danger'; sub = '3 cloches d\'affilée pour quelqu\'un !'; }
      else if (c.kind === 'manique') { cls = 'gold'; sub = 'Protège du prochain « Trop salé ! »'; }
      const badge = c.kind === 'plat' ? `<span class="badge">${c.value}</span>` : c.kind === 'condiment' ? `<span class="badge">+${c.bonus}</span>` : c.kind === 'sauce' ? '<span class="badge">×2</span>' : '';
      setTimeout(() => {
        if (c.kind === 'truffe') { play('truffe'); buzz(40); }
        else if (c.kind === 'souffle' || ev.tropSale) play('sale');
        else play('plat');
      }, 250);
      await layer(`<div class="reveal-card ${cls}"><span class="k">${by} une cloche ${chez}</span><div class="big"><img src="${cardImage(c)}" alt="">${badge}</div><h2>${title}</h2><span class="sub">${sub}</span></div>`, (ev.player === ME ? 1150 : 1500) * speed);
      if (c.kind === 'truffe' && ev.player !== ME && Math.random() < 0.7) say(ev.player, line(P(ev.player).cook, 'truffe'));
      break;
    }
    case 'tropSale': {
      buzz([120, 60, 200]);
      render();
      if (ev.player === ME) {
        const me = P(ME);
        const dup = ev.plate.find((c) => c.kind === 'plat' && c.value === ev.card.value) || ev.card;
        await layer(`<div class="full sale">
          <span class="kicker" style="color:#FFB3BC">Cloche soulevée chez ${esc(nameOf(ui.lastOwner ?? ME))}</span>
          <div class="duo">
            <div class="card" style="transform:rotate(-8deg);box-shadow:0 0 0 3px #3E5384,0 12px 24px rgba(0,0,0,.4)"><img src="${cardImage(dup)}" alt=""><span class="badge">${dup.value}</span></div>
            <div class="card" style="transform:rotate(7deg) translateY(-10px);box-shadow:0 0 0 4px #E0283C,0 0 40px rgba(224,40,60,.7)"><img src="${cardImage(ev.card)}" alt=""><span class="badge">${ev.card.value}</span></div>
          </div>
          <h1 class="huge">Trop salé !</h1>
          <p style="font-size:18px;font-weight:700;line-height:1.35">Deux fois ${esc(ev.card.name.toLowerCase())} dans la même assiette.<br>Tout part à la poubelle.</p>
          <div class="box">
            <div class="row"><span>Assiette perdue</span><span class="neg">−${ev.lost} pts</span></div>
            <div class="row"><span>Plat renvoyé</span><span class="neg">${ev.renvoyes} / ${PLONGE_AT}</span></div>
            <p class="small muted">Chaque plat renvoyé coûte 10 points en fin de partie. Au 3e, direction la plonge ! Une manique t'aurait protégé.</p>
          </div>
          <div class="row" style="gap:10px"><img src="${LOUCHE}" alt="" style="width:36px;height:36px;border-radius:10px;object-fit:cover"><span style="font-weight:800">${me.plonge ? 'Tu pars à la plonge !' : 'Ton tour s\'arrête.'}</span></div>
          <div class="grow"></div>
          <button class="btn sec" data-close style="width:100%;min-height:60px;font-size:24px">Continuer</button>
        </div>`, 0, { click: true });
      } else {
        say(ev.player, line(P(ev.player).cook, 'sale'));
        await toast(`Trop salé ! ${esc(P(ev.player).name)} perd son assiette (${ev.lost} pts).`, 1600, 'red', cardImage(ev.card));
      }
      break;
    }
    case 'saved':
      await toast(ev.player === ME ? 'Ta manique sauve ton assiette !' : `La manique sauve l'assiette de ${esc(P(ev.player).name)} !`, 1300, 'mint', 'img/cartes/coup-de-main-manique.webp');
      break;
    case 'plonge':
      await toast(`${ev.player === ME ? 'Tu pars' : `${esc(P(ev.player).name)} part`} à la plonge : plus de louche jusqu'à la fin de la partie.`, 1800, 'red', avatarUrl(P(ev.player).cook));
      break;
    case 'menu':
      play('menu'); buzz([40, 40, 40]);
      if (ev.player !== ME) say(ev.player, line(P(ev.player).cook, 'menu'));
      await toast(`Menu dégustation ! ${ev.player === ME ? 'Tu marques' : `${esc(P(ev.player).name)} marque`} ${ev.points} points${ev.player === ME ? '. Goûte 2 cloches en douce.' : ' et goûte 2 cloches en douce.'}`, 2000, 'gold', 'img/cartes/plat-10-homard.webp');
      break;
    case 'pause':
      {
        const who = ev.player === ME ? 'Tu' : esc(P(ev.player).name);
        const txt = ev.target === ev.player
          ? `${who} ${ev.player === ME ? 'te mets' : 'se met'} en pause`
          : `${who} ${ev.player === ME ? 'mets' : 'met'} ${ev.target === ME ? 'toi' : esc(P(ev.target).name)} en pause`;
        await toast(`${txt} : +${ev.points} pts à l'abri.`, 1600, '', 'img/cartes/coup-de-main-pause.webp');
      }
      break;
    case 'coupdefeu':
      play('sale');
      await toast(`Coup de feu ! ${ev.target === ME ? 'Tu dois' : `${esc(P(ev.target).name)} doit`} soulever 3 cloches d'affilée.`, 1700, 'red', 'img/cartes/coup-de-main-coup-de-feu.webp');
      break;
    case 'manique':
      await toast(ev.target === ME ? 'Tu reçois la manique.' : `La manique va à ${esc(P(ev.target).name)}.`, 1200, 'mint', 'img/cartes/coup-de-main-manique.webp');
      break;
    case 'maniqueLost':
      await toast('Personne ne peut prendre la manique : elle part à la poubelle.', 1200, '', 'img/cartes/coup-de-main-manique.webp');
      break;
    case 'taste': {
      if (ev.player !== ME) break;
      const c = P(ME).peeks[ev.cardId];
      if (!c) break;
      render();
      await layer(`<div class="reveal-card"><span class="k">En douce, chez ${esc(P(ev.owner).name)}</span><div class="big"><img src="${cardImage(c)}" alt=""></div><h2>${esc(cardLabel(c))}</h2><span class="sub">Toi seul le sais.</span></div>`, 1400);
      break;
    }
    case 'encore':
    case 'stop':
      if (ev.player !== ME) await sleep(350);
      break;
    case 'louche':
      if (ev.from !== ev.to && G.phase === 'play') {
        render();
        await toast(ev.to === ME ? 'La louche est pour toi !' : `La louche passe à ${esc(P(ev.to).name)}.`, 1000, '', LOUCHE);
      }
      break;
    case 'serviceEnd':
      play('ding'); buzz(60);
      render();
      break;
    case 'gameOver': {
      if (ev.reason === 'souffle') {
        play('boom'); buzz([300, 100, 300]);
        await layer(`<div class="full boom" style="justify-content:center"><img class="boom-img" src="img/objets/souffle-explose.webp" alt=""><h1 class="huge">BOUM !</h1><p style="font-size:18px;font-weight:800">Le soufflé explose chez ${esc(nameOf(ev.owner))} !</p></div>`, 2200);
      } else if (ev.reason === 'truffes') {
        await toast('La dernière truffe est trouvée !', 1600, 'mint', TRUFFE_IMG);
      } else {
        await toast('Fin du 4e service : le critique s\'en va.', 1600, 'red', 'img/objets/souffle.webp');
      }
      const won = P(ME).role === G.winner;
      play(won ? 'win' : 'lose');
      for (const p of G.players) if (p.ai && p.role === G.winner && Math.random() < 0.5) { say(p.id, line(p.cook, 'win')); break; }
      break;
    }
    default: break;
  }
}

// ---------- Chrono ----------
let chronoTimer = null;
function startChrono(kind) {
  stopChrono();
  if (!settings.chrono) return;
  ui.deadline = Date.now() + (kind === 'choose' ? 10 : 20) * 1000;
  ui.deadlineKind = kind;
  chronoTimer = setInterval(tickChrono, 250);
}
function stopChrono() { clearInterval(chronoTimer); chronoTimer = null; ui.deadline = null; }
function tickChrono() {
  const el = document.getElementById('chrono');
  if (!ui.deadline) { if (el) el.textContent = ''; return; }
  const left = Math.ceil((ui.deadline - Date.now()) / 1000);
  if (left <= 0) {
    stopChrono();
    const a = timeoutAction(G, ME);
    if (a) {
      if (a.type === 'lift') ui.autoStop = true;
      toast('Temps écoulé ! L\'appli joue pour toi.', 1200, 'red');
      humanAct(a);
    }
    return;
  }
  if (el) {
    el.textContent = `${left} s pour choisir`;
    el.classList.toggle('urgent', left <= 5);
  }
}

// ---------- Interactions ----------
const ACTIONS = {
  go: (d) => { play('tap'); screen = d.to; render(); },
  home: () => { G = null; stopChrono(); screen = 'home'; render(); },
  cook: (d) => { settings.cook = d.id; saveSettings(); play('tap'); render(); },
  opp: (d) => { settings.opponents = Math.max(3, Math.min(7, settings.opponents + Number(d.d))); saveSettings(); play('tap'); render(); },
  level: (d) => { settings.level = d.id; saveSettings(); play('tap'); render(); },
  toggle: (d) => { settings[d.key] = !settings[d.key]; saveSettings(); configure(settings); play('tap'); render(); },
  start: () => { play('tap'); startGame(); },
  ready: () => {
    play('tap');
    doApply({ type: 'ready', player: ME });
    if (G.phase === 'announce') enterAnnounce();
  },
  annT: (d) => { ui.ann.t = Number(d.v); play('tap'); render(); },
  annS: (d) => { ui.ann.s = d.v === '1'; play('tap'); render(); },
  announce: () => {
    play('tap');
    doApply({ type: 'announce', player: ME, truffes: ui.ann.t, souffle: ui.ann.s });
    afterAnnounce();
  },
  lift: (d) => humanAct({ type: 'lift', player: ME, owner: Number(d.owner), cardId: d.card }),
  taste: (d) => humanAct({ type: 'taste', player: ME, owner: Number(d.owner), cardId: d.card }),
  encore: () => { play('tap'); humanAct({ type: 'choose', player: ME, choice: 'encore' }); },
  stop: () => { play('tap'); humanAct({ type: 'choose', player: ME, choice: 'stop' }); },
  target: (d) => { play('tap'); humanAct({ type: 'target', player: ME, target: Number(d.id) }); },
  next: () => {
    play('tap');
    doApply({ type: 'nextService' });
    lastSeq = G.seq;
    ui.lastOwner = null;
    enterPeek();
  },
  quit: () => { ui.confirmQuit = true; render(); },
  quitNo: () => { ui.confirmQuit = false; render(); },
  quitYes: () => { ui.confirmQuit = false; ACTIONS.home(); },
};

$app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) fn(el.dataset);
});

$app.addEventListener('input', (e) => {
  if (e.target.id === 'pname') { settings.name = e.target.value.slice(0, 14); saveSettings(); }
});

// Rôle secret : visible seulement tant que le doigt reste appuyé.
const holdOn = (e) => { const el = e.target.closest('[data-hold]'); if (el) { el.classList.add('shown'); e.preventDefault(); } };
const holdOff = () => { $app.querySelectorAll('[data-hold].shown').forEach((el) => el.classList.remove('shown')); };
$app.addEventListener('pointerdown', holdOn);
$app.addEventListener('pointerup', holdOff);
$app.addEventListener('pointercancel', holdOff);
$app.addEventListener('pointerleave', holdOff);
$app.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold]')) e.preventDefault(); });

render();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
