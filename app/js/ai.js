// Cuisiniers de l'ordinateur.
// Chaque IA ne lit que ce qu'un vrai joueur saurait : son rôle, ses propres cloches,
// les annonces, les cloches soulevées (publiques) et ce qu'elle a goûté en douce.

import {
  pendingFor, legalLifts, legalTargets, legalTastes, plateScore, distinctPlats,
  hasManique, ROLE_POOLS, MENU_SIZE, handSize, PLONGE_AT,
} from './engine.js';
import { PLAT_COUNT, POOL_SIZE } from './cards.js';
import { COOK_BY_ID } from './cooks.js';

const LEVEL = {
  commis: { noise: 0.5, susp: 0, count: false, smartPeek: false, smartBluff: false },
  chef: { noise: 0.2, susp: 0.6, count: true, smartPeek: true, smartBluff: false },
  grand: { noise: 0.06, susp: 1, count: true, smartPeek: true, smartBluff: true },
};

const rnd = () => Math.random();
const pick = (a) => a[Math.floor(rnd() * a.length)];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const logit = (p) => Math.log(p / (1 - p));

export function createBrain(state, pid, level = 'chef') {
  return {
    pid,
    level,
    cook: state.players[pid].cook,
    susp: new Array(state.n).fill(0),
    accused: {},
    seq: 0,
    rt: new Array(state.n).fill(0), // truffes sorties chez chacun ce service
    lifted: new Array(state.n).fill(0), // cloches soulevées chez chacun ce service
  };
}

function persona(brain) { return COOK_BY_ID[brain.cook]?.persona || { risk: 0.5, suspicion: 0.5, bluff: 0.5, noise: 0.1 }; }
function cfg(brain) { return LEVEL[brain.level] || LEVEL.chef; }

/** Probabilité, vue par cette IA, que le joueur o soit un Gâte-Sauce. */
export function pGS(brain, state, o) {
  const me = state.players[brain.pid];
  const pool = ROLE_POOLS[state.n];
  const G = [...pool].filter((r) => r === 'G').length;
  const L = pool.length;
  const prior = clamp((me.role === 'G' ? G - 1 : G) / (L - 1), 0.02, 0.98);
  return sigmoid(logit(prior) + 2.2 * brain.susp[o]);
}
const trust = (brain, state, o) => 1 - pGS(brain, state, o);

// ---------- Observation ----------
/** Met à jour la méfiance. Renvoie la liste des joueurs nouvellement soupçonnés. */
export function observe(brain, state) {
  const c = cfg(brain);
  const k = c.susp * (0.5 + persona(brain).suspicion);
  const accuse = [];
  for (const ev of state.events) {
    if (ev.seq <= brain.seq) continue;
    brain.seq = ev.seq;
    if (ev.type === 'serviceStart') {
      brain.rt.fill(0);
      brain.lifted.fill(0);
      continue;
    }
    if (!k) continue;
    const bump = (o, d) => { if (o !== brain.pid) brain.susp[o] = clamp(brain.susp[o] + d * k, -1, 3); };
    if (ev.type === 'lift') {
      const o = ev.owner;
      const ann = state.players[o].announce;
      const lifter = ev.player;
      const hiddenBefore = handSize(state.service) - brain.lifted[o];
      // Ce que trahit le choix du joueur qui a la louche.
      if (lifter !== brain.pid && ann) {
        const claimS = ann.souffle && hiddenBefore > 0;
        if (claimS && trust(brain, state, o) > 0.45) bump(lifter, 0.3 * Math.min(1, 2 / hiddenBefore));
        const claimLeft = ann.truffes - brain.rt[o];
        const othersClaim = state.players.some((p) => p.id !== lifter && p.id !== o && p.announce
          && p.announce.truffes - brain.rt[p.id] > 0 && (handSize(state.service) - brain.lifted[p.id]) > 0);
        if (claimLeft <= 0 && othersClaim) bump(lifter, 0.08);
        if (claimLeft > 0) bump(lifter, -0.04);
      }
      brain.lifted[o]++;
      if (ev.card.kind === 'truffe') brain.rt[o]++;
      // Ce que révèle la cloche sur l'annonce de son propriétaire.
      if (ann && o !== brain.pid) {
        const hiddenAfter = handSize(state.service) - brain.lifted[o];
        if (brain.rt[o] > ann.truffes) bump(o, 0.6);
        else if (ann.truffes - brain.rt[o] > hiddenAfter) bump(o, 0.45);
        if (ann.souffle && hiddenAfter === 0) bump(o, 0.5);
      }
    } else if (ev.type === 'taste' && ev.player === brain.pid) {
      const o = ev.owner;
      const card = state.players[brain.pid].peeks[ev.cardId];
      const ann = state.players[o].announce;
      if (card && ann) {
        if (card.kind === 'souffle' && !ann.souffle) bump(o, 1.0);
        if (card.kind === 'truffe') {
          const knownT = Object.entries(state.players[brain.pid].peeks)
            .filter(([id, cc]) => cc.kind === 'truffe' && state.players[o].hand.some((h) => h.id === id)).length;
          if (brain.rt[o] + knownT > ann.truffes) bump(o, 0.8);
        }
      }
    }
  }
  if (k) {
    for (let o = 0; o < state.n; o++) {
      if (o !== brain.pid && !brain.accused[o] && pGS(brain, state, o) > 0.75) {
        brain.accused[o] = true;
        accuse.push(o);
      }
    }
  }
  return accuse;
}

// ---------- Estimations ----------
function seenCounts(state, me) {
  const seen = {};
  let nonMission = 0;
  const add = (card) => {
    if (card.kind === 'truffe' || card.kind === 'souffle') return;
    nonMission++;
    if (card.kind === 'plat') seen[card.value] = (seen[card.value] || 0) + 1;
  };
  state.seen.forEach(add);
  me.hand.forEach((h) => add(h.card));
  return { seen, unseenPool: Math.max(1, POOL_SIZE - nonMission) };
}

/** Liste des cloches soulevables avec les probabilités estimées (truffe, soufflé, trop salé). */
export function candidates(brain, state) {
  const me = state.players[brain.pid];
  const c = cfg(brain);
  const myT = me.hand.filter((h) => h.card.kind === 'truffe').length;
  const myS = me.hand.some((h) => h.card.kind === 'souffle');
  const peeks = me.peeks;
  const others = state.players.filter((p) => p.id !== me.id && p.hand.length);
  let knownT = 0, knownS = false;
  const info = others.map((o) => {
    const known = o.hand.filter((h) => peeks[h.id]);
    const kT = known.filter((h) => peeks[h.id].kind === 'truffe').length;
    const kS = known.some((h) => peeks[h.id].kind === 'souffle');
    knownT += kT; if (kS) knownS = true;
    return { o, u: o.hand.length - known.length, kT };
  });
  const Tunk = Math.max(0, state.totalTruffes - state.found - myT - knownT);
  const Sunk = myS || knownS ? 0 : 1;
  const U = info.reduce((s, x) => s + x.u, 0) || 1;
  for (const x of info) {
    const ann = x.o.announce || { truffes: 0, souffle: false };
    const tr = c.susp ? trust(brain, state, x.o.id) : 0.6;
    const revealedT = x.o.revealed.filter((cc) => cc.kind === 'truffe').length;
    const claimT = clamp(ann.truffes - revealedT - x.kT, 0, x.u);
    x.rawT = tr * claimT + (1 - tr) * x.u * Tunk / U;
    const claimS = ann.souffle ? 1 : 0;
    x.rawS = tr * claimS + (1 - tr) * x.u / U + 0.02 * x.u / U;
    x.trust = tr;
  }
  const sumT = info.reduce((s, x) => s + x.rawT, 0);
  const sumS = info.reduce((s, x) => s + x.rawS, 0);
  const { seen, unseenPool } = seenCounts(state, me);
  const plateVals = new Set(me.plate.filter((cc) => cc.kind === 'plat').map((cc) => cc.value));
  let dupShare = 0;
  if (c.count) {
    for (const v of plateVals) dupShare += Math.max(0, PLAT_COUNT[v] - (seen[v] || 0)) / unseenPool;
  } else {
    dupShare = plateVals.size * 0.08;
  }
  const out = [];
  for (const x of info) {
    const eT = sumT > 0 ? Math.min(x.u, x.rawT * Tunk / sumT) : 0;
    const eS = sumS > 0 ? x.rawS * Sunk / sumS : 0;
    for (const h of x.o.hand) {
      const kc = peeks[h.id];
      let pT, pS, pDup;
      if (kc) {
        pT = kc.kind === 'truffe' ? 1 : 0;
        pS = kc.kind === 'souffle' ? 1 : 0;
        pDup = kc.kind === 'plat' && plateVals.has(kc.value) ? 1 : 0;
      } else {
        pT = x.u ? eT / x.u : 0;
        pS = x.u ? Math.min(0.95, eS / x.u) : 0;
        pDup = Math.max(0, 1 - pT - pS) * dupShare;
      }
      out.push({ owner: x.o.id, cardId: h.id, pT, pS, pDup, trust: x.trust, known: kc || null });
    }
  }
  return out;
}

function liftValue(brain, state, cand) {
  const me = state.players[brain.pid];
  const p = persona(brain);
  const loss = (plateScore(me.plate) + 10) / 20;
  if (me.role === 'B') {
    // La louche ira au propriétaire de cette cloche : mieux vaut un cuisinier de confiance.
    const danger = 4 + (1 - p.risk) * 4;
    const souffleKnown = state.players.some((o) => o.id !== me.id && o.announce?.souffle && o.hand.length);
    const handoff = (souffleKnown ? 2.5 : 0.8) * (cand.trust - 0.5) * (cfg(brain).susp ? 1 : 0.3);
    return cand.pT - danger * cand.pS + handoff - loss * cand.pDup;
  }
  return 3 * cand.pS - cand.pT + 0.1 * (1 - cand.trust) - loss * cand.pDup;
}

function bestLift(brain, state, withNoise) {
  const c = cfg(brain);
  const noise = c.noise + persona(brain).noise;
  let best = null, bestV = -Infinity;
  for (const cand of candidates(brain, state)) {
    const v = liftValue(brain, state, cand) + (withNoise ? (rnd() - 0.5) * noise : 0);
    if (v > bestV) { bestV = v; best = cand; }
  }
  return best;
}

// ---------- Décisions ----------
function decideAnnounce(brain, state) {
  const me = state.players[brain.pid];
  const c = cfg(brain);
  const p = persona(brain);
  const size = me.hand.length;
  const t = me.hand.filter((h) => h.card.kind === 'truffe').length;
  const s = me.hand.some((h) => h.card.kind === 'souffle');
  let truffes = t, souffle = s;
  if (me.role === 'B' && s) {
    // Dire qu'on a le soufflé protège la Brigade… mais montre aux Gâte-Sauce où il est.
    const honesty = { commis: 0.9, chef: 0.75, grand: 0.7 }[brain.level] ?? 0.6;
    souffle = rnd() < honesty * (1.2 - p.bluff * 0.4);
  }
  if (me.role === 'G') {
    if (!c.susp) {
      if (rnd() < 0.5) { truffes = 0; souffle = false; }
    } else if (!c.smartBluff) {
      souffle = false;
      truffes = t > 0 ? (rnd() < 0.5 ? 0 : t - 1) : (rnd() < 0.25 ? 1 : 0);
    } else if (s) {
      souffle = false;
      truffes = rnd() < p.bluff * 0.6 ? Math.min(size - 1, t + 1) : Math.max(0, t - 1);
    } else if (t > 0) {
      if (rnd() < p.bluff * 0.4) { truffes = 0; souffle = true; } else truffes = rnd() < 0.5 ? 0 : t - 1;
    } else {
      truffes = rnd() < 0.2 ? 1 : 0;
      souffle = false;
    }
  }
  return { type: 'announce', player: brain.pid, truffes: clamp(truffes, 0, size), souffle };
}

function decideEncore(brain, state) {
  const me = state.players[brain.pid];
  const c = cfg(brain);
  const p = persona(brain);
  const best = bestLift(brain, state, false);
  if (!best) return 'stop';
  const plateVal = plateScore(me.plate);
  const distinct = distinctPlats(me.plate);
  const sauce = me.plate.some((cc) => cc.kind === 'sauce');
  const lossDup = hasManique(me.plate) ? 0 : plateVal + 10 + (me.renvoyes >= PLONGE_AT - 1 ? 25 : 0);
  const pNon = Math.max(0, 1 - best.pT - best.pS);
  const pGood = Math.max(0, pNon - best.pDup);
  const menuGain = distinct === MENU_SIZE - 1 ? pGood * 0.6 * (12 + 6) : 0;
  const pointsEV = pGood * 5.3 * (sauce ? 2 : 1) * 0.9 - best.pDup * lossDup + menuGain;
  let roleEV = me.role === 'B' ? best.pT * 12 - best.pS * 80 : -best.pT * 10 + best.pS * 40 + 1.5;
  if (me.role === 'B' && c.susp) {
    // Si je m'arrête, la louche part chez le propriétaire de la dernière cloche.
    const next = state.turn?.lastOwner;
    if (next != null && next !== me.id) roleEV += Math.max(0, pGS(brain, state, next) - 0.4) * 15;
  }
  const bias = (p.risk - 0.5) * 6;
  const noise = (rnd() - 0.5) * 10 * (c.noise + p.noise);
  return pointsEV + roleEV + bias + noise > 0 ? 'encore' : 'stop';
}

function decideTarget(brain, state, kind) {
  const me = state.players[brain.pid];
  const c = cfg(brain);
  const p = persona(brain);
  const elig = legalTargets(state, brain.pid, kind);
  if (!elig.length) return null;
  const others = elig.filter((o) => o !== brain.pid);
  const plateVal = plateScore(me.plate);
  const byP = (arr, sign) => arr.slice().sort((a, b) => sign * (pGS(brain, state, b) - pGS(brain, state, a)))[0];
  if (!c.susp && others.length) {
    if (kind === 'pause' && elig.includes(brain.pid) && plateVal >= 15) return brain.pid;
    return pick(others);
  }
  if (kind === 'pause') {
    if (elig.includes(brain.pid) && plateVal >= 10 + p.risk * 14) return brain.pid;
    if (!others.length) return brain.pid;
    return me.role === 'B' ? byP(others, 1) : byP(others, -1);
  }
  if (kind === 'coupdefeu') {
    const selfOk = elig.includes(brain.pid) && plateVal < (me.role === 'B' ? 8 : 10) + p.risk * 6;
    if (selfOk || !others.length) return brain.pid;
    return me.role === 'B' ? byP(others, -1) : byP(others, 1);
  }
  // manique : à un allié probable
  return me.role === 'B' ? byP(elig, -1) : byP(elig, 1);
}

function decideTaste(brain, state) {
  const legal = legalTastes(state, brain.pid);
  if (!legal.length) return null;
  const c = cfg(brain);
  const me = state.players[brain.pid];
  if (!c.smartPeek) return pick(legal);
  const cands = candidates(brain, state).filter((x) => !x.known);
  if (!cands.length) return pick(legal);
  let best = null, bestV = -Infinity;
  for (const x of cands) {
    const g = pGS(brain, state, x.owner);
    const v = me.role === 'B' ? x.pT * 2 + x.pS * 2 + g * 0.5 : x.pS * 3 + x.pT;
    const vv = v + rnd() * 0.05;
    if (vv > bestV) { bestV = vv; best = x; }
  }
  return { owner: best.owner, cardId: best.cardId };
}

/** L'action que cette IA veut jouer maintenant, ou null. */
export function decide(brain, state) {
  const pend = pendingFor(state, brain.pid);
  if (!pend) return null;
  const pid = brain.pid;
  switch (pend.kind) {
    case 'ready': return { type: 'ready', player: pid };
    case 'announce': return decideAnnounce(brain, state);
    case 'lift': {
      const b = bestLift(brain, state, true) || pick(legalLifts(state, pid));
      return { type: 'lift', player: pid, owner: b.owner, cardId: b.cardId };
    }
    case 'choose': return { type: 'choose', player: pid, choice: decideEncore(brain, state) };
    case 'target': return { type: 'target', player: pid, target: decideTarget(brain, state, pend.targetKind) };
    case 'taste': { const t = decideTaste(brain, state); return t && { type: 'taste', player: pid, ...t }; }
    default: return null;
  }
}

export function line(cookId, kind, vars = {}) {
  const arr = COOK_BY_ID[cookId]?.lines?.[kind];
  if (!arr || !arr.length) return null;
  return pick(arr).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
