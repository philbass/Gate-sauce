import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, apply, pendingFor, legalLifts, legalTargets, legalTastes, timeoutAction,
  plateScore, finalScore,
} from '../app/js/engine.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ name: `J${i}`, cook: 'marcel', ai: true }));
const C = {
  plat: (v) => ({ kind: 'plat', value: v, name: `P${v}`, img: '' }),
  truffe: () => ({ kind: 'truffe', name: 'Truffe', img: '' }),
  souffle: () => ({ kind: 'souffle', name: 'Soufflé', img: '' }),
  manique: () => ({ kind: 'manique', name: 'Manique', img: '' }),
  pause: () => ({ kind: 'pause', name: 'Pause', img: '' }),
  feu: () => ({ kind: 'coupdefeu', name: 'Coup de feu', img: '' }),
  sauce: () => ({ kind: 'sauce', name: 'Sauce', img: '' }),
  cond: (b) => ({ kind: 'condiment', bonus: b, name: 'C', img: '' }),
};

function ok(s, a) { const r = apply(s, a); assert.ok(r.ok, r.error); }

/** Partie à n joueurs, déjà en phase de jeu, avec la louche à `holder`. */
function inPlay(n = 4, holder = 0, seed = 1) {
  const s = createGame(players(n), { seed });
  for (let i = 0; i < n; i++) ok(s, { type: 'ready', player: i });
  s.louche = holder;
  for (let i = 0; i < n; i++) ok(s, { type: 'announce', player: i, truffes: 0, souffle: false });
  return s;
}
function setHand(s, pid, cards) { s.players[pid].hand = cards.map((card, k) => ({ id: `t${pid}_${k}`, card })); }
const lift = (s, player, owner, k) => ok(s, { type: 'lift', player, owner, cardId: `t${owner}_${k}` });

test('distribution : paquet et rôles', () => {
  for (let n = 4; n <= 8; n++) {
    for (let seed = 1; seed < 30; seed++) {
      const s = createGame(players(n), { seed });
      const all = s.players.flatMap((p) => p.hand.map((h) => h.card));
      assert.equal(all.length, 5 * n);
      assert.equal(all.filter((c) => c.kind === 'truffe').length, n);
      assert.equal(all.filter((c) => c.kind === 'souffle').length, 1);
      const g = s.players.filter((p) => p.role === 'G').length;
      const expected = { 4: [1, 2], 5: [2], 6: [2], 7: [2, 3], 8: [3] }[n];
      assert.ok(expected.includes(g), `n=${n} : ${g} Gâte-Sauce`);
      assert.equal(new Set(s.players.flatMap((p) => p.hand.map((h) => h.id))).size, 5 * n);
    }
  }
});

test('truffe : compteur, la Brigade gagne quand tout est trouvé', () => {
  const s = inPlay(4, 0);
  s.found = 3;
  setHand(s, 1, [C.truffe(), C.plat(1), C.plat(2), C.plat(3), C.plat(4)]);
  lift(s, 0, 1, 0);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'B');
});

test('soufflé : les Gâte-Sauce gagnent', () => {
  const s = inPlay(4, 0);
  setHand(s, 2, [C.souffle(), C.plat(1), C.plat(2), C.plat(3), C.plat(4)]);
  lift(s, 0, 2, 0);
  assert.equal(s.winner, 'G');
  assert.equal(s.winReason, 'souffle');
});

test('ENCORE / STOP et passage de la louche au propriétaire', () => {
  const s = inPlay(5, 0);
  setHand(s, 3, [C.plat(5), C.plat(6), C.plat(7), C.plat(8), C.plat(9)]);
  lift(s, 0, 3, 0);
  assert.equal(pendingFor(s, 0).kind, 'choose');
  ok(s, { type: 'choose', player: 0, choice: 'encore' });
  lift(s, 0, 3, 1);
  ok(s, { type: 'choose', player: 0, choice: 'stop' });
  assert.equal(s.turn.holder, 3);
  assert.equal(plateScore(s.players[0].plate), 11);
});

test('Trop salé : assiette perdue, ticket, fin du tour ; 3e ticket = plonge', () => {
  const s = inPlay(5, 0);
  setHand(s, 1, [C.plat(5), C.plat(5), C.plat(7), C.plat(8), C.plat(9)]);
  s.players[0].renvoyes = 2;
  lift(s, 0, 1, 0);
  ok(s, { type: 'choose', player: 0, choice: 'encore' });
  lift(s, 0, 1, 1);
  assert.equal(s.players[0].plate.length, 0);
  assert.equal(s.players[0].renvoyes, 3);
  assert.ok(s.players[0].plonge);
  assert.equal(s.turn.holder, 1);
  assert.equal(finalScore(s.players[0]), -30);
});

test('La manique protège : seuls le doublon et la manique partent', () => {
  const s = inPlay(5, 0);
  setHand(s, 1, [C.manique(), C.plat(4), C.plat(4), C.plat(8), C.plat(9)]);
  lift(s, 0, 1, 0);
  ok(s, { type: 'choose', player: 0, choice: 'encore' });
  lift(s, 0, 1, 1);
  ok(s, { type: 'choose', player: 0, choice: 'encore' });
  lift(s, 0, 1, 2);
  assert.equal(s.players[0].renvoyes, 0);
  assert.deepEqual(s.players[0].plate.map((c) => c.value), [4]);
  assert.equal(pendingFor(s, 0).kind, 'choose');
});

test('Menu dégustation : +12, assiette vidée, goûter 2 cloches, fin du tour', () => {
  const s = inPlay(8, 0);
  for (let o = 1; o <= 7; o++) setHand(s, o, [C.plat(o), C.plat(9), C.plat(9), C.plat(9), C.plat(9)]);
  s.players[0].plate = [C.plat(10), C.plat(0), C.plat(1), C.plat(2), C.sauce(), C.cond(3)];
  // 4 plats différents dans l'assiette ; on ajoute 3 puis 4 → 6 différents
  lift(s, 0, 3, 0);
  ok(s, { type: 'choose', player: 0, choice: 'encore' });
  lift(s, 0, 4, 0);
  const p = s.players[0];
  assert.equal(p.points, (10 + 0 + 1 + 2 + 3 + 4) * 2 + 3 + 12);
  assert.equal(p.plate.length, 0);
  assert.equal(pendingFor(s, 0).kind, 'taste');
  const t = legalTastes(s, 0);
  ok(s, { type: 'taste', player: 0, owner: t[0].owner, cardId: t[0].cardId });
  ok(s, { type: 'taste', player: 0, owner: t[1].owner, cardId: t[1].cardId });
  assert.equal(Object.keys(p.peeks).length, 2);
  assert.equal(s.turn.holder, 4);
});

test('La pause : marque l\'assiette, sort de la cuisine, la louche l\'évite', () => {
  const s = inPlay(5, 0);
  setHand(s, 1, [C.pause(), C.plat(1), C.plat(2), C.plat(3), C.plat(4)]);
  s.players[2].plate = [C.plat(7)];
  lift(s, 0, 1, 0);
  assert.equal(pendingFor(s, 0).kind, 'target');
  ok(s, { type: 'target', player: 0, target: 1 });
  assert.ok(s.players[1].paused);
  ok(s, { type: 'choose', player: 0, choice: 'stop' });
  // dernière cloche chez 1 (en pause) → la louche va au premier joueur à sa gauche qui peut jouer
  assert.equal(s.turn.holder, 2);
  assert.ok(!legalTargets(s, 2, 'pause').includes(1));
});

test('La pause sur soi : fin du tour', () => {
  const s = inPlay(5, 0);
  setHand(s, 1, [C.pause(), C.plat(1), C.plat(2), C.plat(3), C.plat(4)]);
  s.players[0].plate = [C.plat(9)];
  lift(s, 0, 1, 0);
  ok(s, { type: 'target', player: 0, target: 0 });
  assert.equal(s.players[0].points, 9);
  assert.equal(s.turn.holder, 1);
});

test('Coup de feu : 3 cloches d\'affilée sans STOP, puis la louche passe', () => {
  const s = inPlay(6, 0);
  setHand(s, 1, [C.feu(), C.plat(1), C.plat(2), C.plat(3), C.plat(4)]);
  setHand(s, 3, [C.plat(5), C.plat(6), C.plat(7), C.plat(8), C.plat(9)]);
  lift(s, 0, 1, 0);
  ok(s, { type: 'target', player: 0, target: 2 });
  assert.equal(s.turn.holder, 2);
  lift(s, 2, 3, 0);
  assert.equal(pendingFor(s, 2).kind, 'lift');
  lift(s, 2, 3, 1);
  lift(s, 2, 1, 1);
  assert.equal(s.turn.holder, 1);
  assert.equal(s.players[2].plate.length, 3);
});

test('Fin de service : minuteur = nombre de joueurs, cartes remélangées, une de moins', () => {
  const s = inPlay(4, 0);
  let guard = 0;
  while (s.phase === 'play' && guard++ < 100) {
    const a = timeoutAction(s, s.turn.holder);
    if (s.players.some((p) => p.hand.some((h) => h.card.kind === 'souffle')) && a.type === 'lift') {
      const card = s.players[a.owner].hand.find((h) => h.id === a.cardId).card;
      if (card.kind === 'souffle' || card.kind === 'truffe') {
        const safe = legalLifts(s, s.turn.holder).find((l) => !['souffle', 'truffe'].includes(s.players[l.owner].hand.find((h) => h.id === l.cardId).card.kind));
        Object.assign(a, safe);
      }
    }
    ok(s, a);
  }
  assert.equal(s.phase, 'serviceEnd');
  assert.equal(s.lifts, 4);
  ok(s, { type: 'nextService' });
  assert.equal(s.service, 2);
  assert.ok(s.players.every((p) => p.hand.length === 4));
});
