// Moteur de règles de Gâte-Sauce.
// Pur JavaScript, sans DOM : l'état est un objet simple (sérialisable en JSON),
// modifié par apply(state, action). Le même moteur servira à l'hôte du multijoueur.

import { buildPool, TRUFFE, SOUFFLE } from './cards.js';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
export const SERVICES = 4;
export const MENU_SIZE = 6;
export const MENU_BONUS = 12;
export const RENVOI_PENALTY = 10;
export const PLONGE_AT = 3;
export const COUP_DE_FEU_LIFTS = 3;
export const TASTE_COUNT = 2;

// Rôles tirés : à 4 et 7 joueurs, un rôle de plus que de joueurs, l'un est écarté.
export const ROLE_POOLS = {
  4: 'BBBGG', 5: 'BBBGG', 6: 'BBBBGG', 7: 'BBBBBGGG', 8: 'BBBBBGGG',
};

// ---------- Hasard reproductible (mulberry32, état dans state.rng) ----------
export function random(state) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- Outils sur l'assiette ----------
export const isPlat = (c) => c.kind === 'plat';
export function hasManique(plate) { return plate.some((c) => c.kind === 'manique'); }
export function distinctPlats(plate) { return new Set(plate.filter(isPlat).map((c) => c.value)).size; }
export function plateScore(plate) {
  let plats = 0, bonus = 0, sauce = false;
  for (const c of plate) {
    if (c.kind === 'plat') plats += c.value;
    else if (c.kind === 'condiment') bonus += c.bonus;
    else if (c.kind === 'sauce') sauce = true;
  }
  return plats * (sauce ? 2 : 1) + bonus;
}
export const handSize = (service) => 6 - service;

// ---------- Création ----------
/**
 * players : [{ name, cook, ai, level? }] (4 à 8)
 * options : { seed }
 */
export function createGame(players, options = {}) {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error('4 à 8 joueurs');
  const state = {
    v: 1,
    n,
    rng: (options.seed ?? Math.floor(Math.random() * 2 ** 31)) | 0,
    service: 1,
    lifts: 0,
    found: 0,
    totalTruffes: n,
    phase: 'peek',
    turn: null,
    louche: 0,
    discardedRole: null,
    seen: [], // toutes les cartes soulevées depuis le début (info publique)
    winner: null,
    winReason: null,
    events: [],
    seq: 0,
    players: players.map((p, i) => ({
      id: i,
      name: p.name,
      cook: p.cook,
      ai: !!p.ai,
      level: p.level || null,
      role: null,
      hand: [], // cloches cachées : [{ id, card }]
      revealed: [], // cartes soulevées chez ce joueur pendant ce service
      plate: [],
      points: 0,
      renvoyes: 0,
      paused: false,
      plonge: false,
      ready: false,
      announce: null, // { truffes, souffle }
      dealt: [], // ce que le joueur a vu au coup d'œil (son mémo)
      peeks: {}, // cloches goûtées en douce : { cardId: card }
      gain: 0, // points marqués pendant ce service
      notes: [], // faits marquants du service (pour le récap)
      menus: 0,
    })),
  };
  const pool = shuffle(state, ROLE_POOLS[n].split(''));
  if (pool.length > n) state.discardedRole = pool.pop();
  pool.forEach((r, i) => { state.players[i].role = r; });
  state.louche = Math.floor(random(state) * n);
  deal(state, null);
  emit(state, { type: 'gameStart', louche: state.louche });
  return state;
}

function emit(state, ev) {
  ev.seq = ++state.seq;
  state.events.push(ev);
  if (state.events.length > 400) state.events.splice(0, state.events.length - 400);
  return ev;
}

function deal(state, cards) {
  const n = state.n;
  if (!cards) {
    const pool = shuffle(state, buildPool());
    cards = [];
    for (let i = 0; i < n; i++) cards.push({ ...TRUFFE });
    cards.push({ ...SOUFFLE });
    while (cards.length < 5 * n) cards.push(pool.pop());
  }
  shuffle(state, cards);
  const size = handSize(state.service);
  // Identifiants opaques, nouveaux à chaque service : ils ne disent rien du contenu.
  const ids = shuffle(state, cards.map((_, i) => `s${state.service}c${i}`));
  state.players.forEach((p, i) => {
    p.hand = cards.slice(i * size, (i + 1) * size).map((card, k) => ({ id: ids[i * size + k], card }));
    p.dealt = p.hand.map((h) => h.card);
    p.revealed = [];
    p.announce = null;
    p.ready = false;
    p.peeks = {};
    p.gain = 0;
    p.notes = [];
  });
  state.lifts = 0;
  state.turn = null;
  state.phase = 'peek';
}

// ---------- Questions ----------
export const canHold = (p) => !p.paused && !p.plonge;
export const inGame = canHold; // « en jeu » pour la pause et le coup de feu

export function currentActor(state) {
  if (state.phase === 'play' && state.turn) return state.turn.holder;
  return null;
}

/** Ce que le joueur pid doit faire maintenant, ou null. */
export function pendingFor(state, pid) {
  const p = state.players[pid];
  switch (state.phase) {
    case 'peek': return p.ready ? null : { kind: 'ready' };
    case 'announce': return p.announce ? null : { kind: 'announce', max: p.hand.length };
    case 'play': {
      const t = state.turn;
      if (!t || t.holder !== pid) return null;
      return { kind: t.step, targetKind: t.targetKind, forced: t.forced, tasteLeft: t.tasteLeft };
    }
    default: return null;
  }
}

export function legalLifts(state, pid) {
  const out = [];
  for (const o of state.players) {
    if (o.id === pid) continue;
    for (const h of o.hand) out.push({ owner: o.id, cardId: h.id });
  }
  return out;
}

export function legalTargets(state, pid, kind) {
  const ps = state.players;
  if (kind === 'pause' || kind === 'coupdefeu') return ps.filter(inGame).map((p) => p.id);
  if (kind === 'manique') return ps.filter((p) => p.id !== pid && inGame(p) && !hasManique(p.plate)).map((p) => p.id);
  return [];
}

export function legalTastes(state, pid) {
  const me = state.players[pid];
  return legalLifts(state, pid).filter((l) => !me.peeks[l.cardId]);
}

export function finalScore(p) { return p.points - RENVOI_PENALTY * p.renvoyes; }

// ---------- Actions ----------
/** Applique une action. Renvoie { ok: true } ou { ok: false, error }. */
export function apply(state, action) {
  try {
    const fn = HANDLERS[action.type];
    if (!fn) throw new Error(`Action inconnue : ${action.type}`);
    fn(state, action);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function must(cond, msg) { if (!cond) throw new Error(msg); }

const HANDLERS = {
  ready(state, { player }) {
    must(state.phase === 'peek', 'Pas le moment');
    state.players[player].ready = true;
    if (state.players.every((p) => p.ready)) {
      state.phase = 'announce';
      emit(state, { type: 'announcePhase' });
    }
  },

  announce(state, { player, truffes, souffle }) {
    must(state.phase === 'announce', 'Pas le moment des annonces');
    const p = state.players[player];
    must(!p.announce, 'Déjà annoncé');
    must(Number.isInteger(truffes) && truffes >= 0 && truffes <= p.hand.length, 'Annonce invalide');
    p.announce = { truffes, souffle: !!souffle };
    emit(state, { type: 'announce', player, truffes, souffle: !!souffle });
    if (state.players.every((x) => x.announce)) {
      state.phase = 'play';
      if (!canHold(state.players[state.louche])) state.louche = nextHolderFrom(state, state.louche, state.louche);
      state.turn = newTurn(state.louche);
      emit(state, { type: 'serviceStart', service: state.service, holder: state.louche });
    }
  },

  lift(state, { player, owner, cardId }) {
    const t = state.turn;
    must(state.phase === 'play' && t && t.step === 'lift', 'Pas le moment de soulever');
    must(t.holder === player, "Ce n'est pas ton tour");
    must(owner !== player, 'Pas chez soi');
    const o = state.players[owner];
    const idx = o.hand.findIndex((h) => h.id === cardId);
    must(idx >= 0, 'Cloche introuvable');
    const [{ card }] = o.hand.splice(idx, 1);
    o.revealed.push(card);
    state.seen.push(card);
    for (const p of state.players) delete p.peeks[cardId];
    state.lifts++;
    t.lastOwner = owner;
    t.liftsThisTurn++;
    if (t.forced > 0) t.forced--;
    const ev = emit(state, { type: 'lift', player, owner, cardId, card, lifts: state.lifts, forced: t.forcedMode });
    resolveCard(state, player, card, ev);
  },

  choose(state, { player, choice }) {
    const t = state.turn;
    must(state.phase === 'play' && t && t.step === 'choose', 'Pas le moment de choisir');
    must(t.holder === player, "Ce n'est pas ton tour");
    if (choice === 'encore') {
      t.step = 'lift';
      emit(state, { type: 'encore', player });
    } else {
      emit(state, { type: 'stop', player });
      state.players[player].notes.push('stop');
      endTurn(state);
    }
  },

  target(state, { player, target }) {
    const t = state.turn;
    must(state.phase === 'play' && t && t.step === 'target', 'Pas le moment de choisir un joueur');
    must(t.holder === player, "Ce n'est pas ton tour");
    must(legalTargets(state, player, t.targetKind).includes(target), 'Joueur non valable');
    const kind = t.targetKind;
    t.targetKind = null;
    const tp = state.players[target];
    if (kind === 'pause') {
      const pts = plateScore(tp.plate);
      tp.points += pts;
      tp.gain += pts;
      tp.plate = [];
      tp.paused = true;
      tp.notes.push('pause');
      emit(state, { type: 'pause', player, target, points: pts });
      if (target === player) return endTurn(state);
      return afterEffect(state);
    }
    if (kind === 'coupdefeu') {
      emit(state, { type: 'coupdefeu', player, target });
      state.louche = target;
      state.turn = newTurn(target);
      state.turn.forcedMode = true;
      state.turn.forced = COUP_DE_FEU_LIFTS;
      return;
    }
    if (kind === 'manique') {
      tp.plate.push(t.pendingCard);
      t.pendingCard = null;
      emit(state, { type: 'manique', player, target });
      return afterEffect(state);
    }
  },

  taste(state, { player, owner, cardId }) {
    const t = state.turn;
    must(state.phase === 'play' && t && t.step === 'taste', 'Pas le moment de goûter');
    must(t.holder === player, "Ce n'est pas ton tour");
    must(owner !== player, 'Pas chez soi');
    const h = state.players[owner].hand.find((x) => x.id === cardId);
    must(h, 'Cloche introuvable');
    const me = state.players[player];
    must(!me.peeks[cardId], 'Déjà goûtée');
    me.peeks[cardId] = h.card;
    t.tasteLeft--;
    emit(state, { type: 'taste', player, owner, cardId, private: player });
    if (t.tasteLeft <= 0 || legalTastes(state, player).length === 0) endTurn(state);
  },

  nextService(state) {
    must(state.phase === 'serviceEnd', 'Pas le moment');
    const hidden = [];
    for (const p of state.players) for (const h of p.hand) hidden.push(h.card);
    state.service++;
    deal(state, hidden);
    if (!canHold(state.players[state.louche])) state.louche = nextHolderFrom(state, state.louche, state.louche);
    emit(state, { type: 'deal', service: state.service });
  },
};

function newTurn(holder) {
  return { holder, step: 'lift', forced: 0, forcedMode: false, targetKind: null, tasteLeft: 0, lastOwner: null, liftsThisTurn: 0, pendingCard: null };
}

const timerDone = (state) => state.lifts >= state.n;

function resolveCard(state, pid, card, ev) {
  const me = state.players[pid];
  const t = state.turn;
  switch (card.kind) {
    case 'truffe':
      state.found++;
      ev.found = state.found;
      if (state.found >= state.totalTruffes) return gameOver(state, 'B', 'truffes', pid);
      return afterEffect(state);
    case 'souffle':
      return gameOver(state, 'G', 'souffle', pid, ev.owner);
    case 'plat': {
      const dup = me.plate.find((c) => c.kind === 'plat' && c.value === card.value);
      if (dup) {
        if (hasManique(me.plate)) {
          me.plate.splice(me.plate.findIndex((c) => c.kind === 'manique'), 1);
          ev.saved = true;
          emit(state, { type: 'saved', player: pid, card });
          return afterEffect(state);
        }
        const lost = plateScore(me.plate);
        const plateCards = me.plate;
        me.plate = [];
        me.renvoyes++;
        me.notes.push('sale');
        ev.tropSale = true;
        emit(state, { type: 'tropSale', player: pid, card, lost, plate: plateCards, renvoyes: me.renvoyes });
        if (me.renvoyes >= PLONGE_AT && !me.plonge) {
          me.plonge = true;
          emit(state, { type: 'plonge', player: pid });
        }
        return endTurn(state);
      }
      me.plate.push(card);
      if (distinctPlats(me.plate) >= MENU_SIZE) {
        const pts = plateScore(me.plate) + MENU_BONUS;
        me.points += pts;
        me.gain += pts;
        me.menus++;
        me.notes.push('menu');
        emit(state, { type: 'menu', player: pid, points: pts, plate: me.plate });
        me.plate = [];
        if (timerDone(state) || legalTastes(state, pid).length === 0) return endTurn(state);
        t.step = 'taste';
        t.tasteLeft = TASTE_COUNT;
        return;
      }
      return afterEffect(state);
    }
    case 'condiment':
    case 'sauce':
      me.plate.push(card);
      return afterEffect(state);
    case 'manique': {
      if (!hasManique(me.plate)) {
        me.plate.push(card);
        return afterEffect(state);
      }
      const eligible = legalTargets(state, pid, 'manique');
      if (eligible.length === 0 || timerDone(state)) {
        emit(state, { type: 'maniqueLost', player: pid });
        return afterEffect(state);
      }
      if (eligible.length === 1) {
        state.players[eligible[0]].plate.push(card);
        emit(state, { type: 'manique', player: pid, target: eligible[0] });
        return afterEffect(state);
      }
      t.step = 'target';
      t.targetKind = 'manique';
      t.pendingCard = card;
      return;
    }
    case 'pause':
    case 'coupdefeu':
      if (timerDone(state)) return afterEffect(state);
      t.step = 'target';
      t.targetKind = card.kind;
      return;
    default:
      return afterEffect(state);
  }
}

function afterEffect(state) {
  const t = state.turn;
  if (timerDone(state)) return endTurn(state);
  if (t.forcedMode) {
    if (t.forced > 0) { t.step = 'lift'; return; }
    return endTurn(state);
  }
  t.step = 'choose';
}

function nextHolderFrom(state, start, fallback) {
  const n = state.n;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (canHold(state.players[i])) return i;
  }
  return fallback;
}

function endTurn(state) {
  const t = state.turn;
  const from = t.holder;
  const to = t.lastOwner == null ? from : nextHolderFrom(state, t.lastOwner, from);
  state.louche = to;
  emit(state, { type: 'louche', from, to, owner: t.lastOwner });
  if (timerDone(state)) return endService(state);
  state.turn = newTurn(to);
}

function endService(state) {
  const banks = [];
  for (const p of state.players) {
    if (!p.paused && p.plate.length) {
      const pts = plateScore(p.plate);
      p.points += pts;
      p.gain += pts;
      banks.push({ player: p.id, points: pts });
    }
    p.plate = [];
  }
  state.turn = null;
  emit(state, { type: 'serviceEnd', service: state.service, banks });
  for (const p of state.players) p.paused = false;
  if (state.service >= SERVICES) return gameOver(state, 'G', 'temps');
  state.phase = 'serviceEnd';
}

function gameOver(state, winner, reason, by = null, owner = null) {
  state.phase = 'over';
  state.winner = winner;
  state.winReason = reason;
  state.turn = null;
  const team = state.players.filter((p) => p.role === winner);
  let best = null;
  for (const p of team) if (!best || finalScore(p) > finalScore(best)) best = p;
  state.chef = best ? best.id : null;
  emit(state, { type: 'gameOver', winner, reason, by, owner, chef: state.chef });
}

// ---------- Chrono écoulé ----------
/** Action jouée par l'appli quand le temps est écoulé (règle : cloche au hasard, puis STOP). */
export function timeoutAction(state, pid) {
  const pend = pendingFor(state, pid);
  if (!pend) return null;
  const pick = (arr) => arr[Math.floor(random(state) * arr.length)];
  switch (pend.kind) {
    case 'ready': return { type: 'ready', player: pid };
    case 'announce': return { type: 'announce', player: pid, truffes: 0, souffle: false };
    case 'lift': { const l = pick(legalLifts(state, pid)); return { type: 'lift', player: pid, ...l }; }
    case 'choose': return { type: 'choose', player: pid, choice: 'stop' };
    case 'target': return { type: 'target', player: pid, target: pick(legalTargets(state, pid, pend.targetKind)) };
    case 'taste': { const l = pick(legalTastes(state, pid)); return { type: 'taste', player: pid, ...l }; }
    default: return null;
  }
}
