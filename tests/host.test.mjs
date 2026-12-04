import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, TAKEOVER_MS } from '../app/js/host.js';
import { viewFor } from '../app/js/view.js';
import { createGame, apply, pendingFor, legalLifts } from '../app/js/engine.js';

/** Horloge et minuteurs simulés : le temps n'avance que quand on le demande. */
function fakeClock() {
  let t = 1_000_000;
  let id = 0;
  const q = new Map();
  return {
    now: () => t,
    timers: {
      set: (fn, ms) => { q.set(++id, { at: t + ms, fn }); return id; },
      clear: (k) => q.delete(k),
    },
    /** Exécute le prochain minuteur. Renvoie false s'il n'y en a plus. */
    step() {
      let best = null;
      for (const [k, v] of q) if (!best || v.at < best[1].at) best = [k, v];
      if (!best) return false;
      q.delete(best[0]);
      t = Math.max(t, best[1].at);
      best[1].fn();
      return true;
    },
    advance(ms) { t += ms; },
  };
}

const seats = (humans, ais) => [
  ...Array.from({ length: humans }, (_, i) => ({ key: `h${i}`, name: `Humain ${i}`, cook: ['marcel', 'lina', 'kenji', 'fatou'][i], ai: false })),
  ...Array.from({ length: ais }, (_, i) => ({ key: `ia${i}`, name: `IA ${i}`, cook: ['tonio', 'odette', 'rico', 'zoe'][i], ai: true, level: 'chef' })),
];

test('la vue cache les rôles et les cartes des autres', () => {
  const s = createGame(seats(4, 0), { seed: 3 });
  const v = viewFor(s, 1);
  assert.equal(v.me, 1);
  assert.equal(v.rng, undefined);
  assert.ok(v.players[1].role);
  assert.equal(v.players[1].dealt.length, 5);
  for (const p of v.players) {
    assert.ok(p.hand.every((h) => h.card === null && h.id));
    if (p.id !== 1) { assert.equal(p.role, null); assert.equal(p.dealt.length, 0); }
  }
  assert.equal(s.players[0].hand[0].card != null, true, "l'état d'origine n'est pas touché");
});

test('à la fin de la partie, la vue montre les rôles', () => {
  const s = createGame(seats(4, 0), { seed: 3 });
  s.phase = 'over';
  const v = viewFor(s, 0);
  assert.ok(v.players.every((p) => p.role));
});

test('les goûters en douce restent privés', () => {
  const s = createGame(seats(4, 0), { seed: 5 });
  s.events.push({ type: 'taste', player: 2, private: 2, seq: 999 });
  assert.ok(viewFor(s, 2).events.some((e) => e.seq === 999));
  assert.ok(!viewFor(s, 1).events.some((e) => e.seq === 999));
});

test('une partie entière avec deux humains absents (chrono) et deux IA va au bout', () => {
  const clk = fakeClock();
  let views = null;
  const h = new Host(seats(2, 2), { hostKey: 'h0', chrono: true, level: 'chef', now: clk.now, timers: clk.timers, seed: 7, publish: (v) => { views = v; } });
  h.start();
  assert.deepEqual(Object.keys(views).sort(), ['h0', 'h1'], 'une vue par humain, aucune pour les IA');
  let guard = 0;
  while (h.G.phase !== 'over' && guard++ < 5000) {
    if (h.G.phase === 'serviceEnd') { assert.ok(h.act('h0', { type: 'nextService' }).ok); continue; }
    assert.ok(clk.step(), `bloqué en phase ${h.G.phase}`);
  }
  assert.equal(h.G.phase, 'over');
  assert.ok(['B', 'G'].includes(h.G.winner));
});

test("seul l'hôte lance le service suivant, et un joueur ne peut pas jouer à la place d'un autre", () => {
  const clk = fakeClock();
  const h = new Host(seats(4, 0), { hostKey: 'h0', chrono: false, now: clk.now, timers: clk.timers, seed: 2 });
  h.start();
  for (let i = 0; i < 4; i++) assert.ok(h.act(`h${i}`, { type: 'ready', player: 0 }).ok);
  assert.equal(h.G.phase, 'announce');
  assert.ok(h.G.players.every((p) => p.ready));
  for (let i = 0; i < 4; i++) assert.ok(h.act(`h${i}`, { type: 'announce', player: 3, truffes: 1, souffle: false }).ok);
  assert.equal(h.G.phase, 'play');
  const holder = h.G.turn.holder;
  const other = (holder + 1) % 4;
  const lift = legalLifts(h.G, other)[0];
  assert.equal(h.act(`h${other}`, { type: 'lift', ...lift }).ok, false, "ce n'est pas son tour");
  assert.equal(h.act('inconnu', { type: 'ready' }).ok, false);
  h.G.phase = 'serviceEnd';
  assert.equal(h.act('h1', { type: 'nextService' }).ok, false);
});

test('sans chrono, un joueur déconnecté est remplacé par une IA après 15 s', () => {
  const clk = fakeClock();
  const h = new Host(seats(4, 0), { hostKey: 'h0', chrono: false, now: clk.now, timers: clk.timers, seed: 4 });
  h.start();
  for (let i = 0; i < 3; i++) h.act(`h${i}`, { type: 'ready' });
  assert.equal(h.G.phase, 'peek');
  assert.equal(clk.step(), false, 'personne ne joue à sa place tant qu\'il est là');
  h.setOnline('h3', false);
  assert.ok(clk.step());
  assert.ok(clk.now() >= 1_000_000 + TAKEOVER_MS);
  while (h.G.phase === 'peek' && clk.step());
  assert.equal(h.G.phase, 'announce');
  assert.ok(pendingFor(h.G, 3), "l'IA annonce un peu après");
  h.setOnline('h3', true);
  assert.ok(!h.driverIsAI(3), 'il reprend la main en revenant');
});

test("après un « temps écoulé » sur une cloche, le joueur s'arrête (STOP)", () => {
  const clk = fakeClock();
  const h = new Host(seats(4, 0), { hostKey: 'h0', chrono: true, now: clk.now, timers: clk.timers, seed: 9 });
  h.start();
  for (let i = 0; i < 4; i++) h.act(`h${i}`, { type: 'ready' });
  for (let i = 0; i < 4; i++) h.act(`h${i}`, { type: 'announce', truffes: 0, souffle: false });
  const holder = h.G.turn.holder;
  assert.equal(h.deadline.pids[0], holder);
  const lifts = h.G.lifts;
  clk.step();
  assert.equal(h.G.lifts, lifts + 1);
  if (h.G.phase === 'play' && h.G.turn.holder === holder && pendingFor(h.G, holder)?.kind === 'choose') {
    clk.step();
    assert.notEqual(h.G.turn?.holder === holder && pendingFor(h.G, holder)?.kind === 'choose', true);
  }
});

test("l'hôte reprend une partie sauvegardée", () => {
  const clk = fakeClock();
  let snap = null;
  const h = new Host(seats(1, 3), { hostKey: 'h0', chrono: true, now: clk.now, timers: clk.timers, seed: 11, save: (s) => { snap = JSON.parse(JSON.stringify(s)); } });
  h.start();
  for (let k = 0; k < 6; k++) clk.step();
  h.stop();
  const h2 = new Host(seats(1, 3), { hostKey: 'h0', chrono: true, now: clk.now, timers: clk.timers, snapshot: snap });
  h2.start();
  assert.equal(h2.G.seq, snap.G.seq);
  let guard = 0;
  while (h2.G.phase !== 'over' && guard++ < 5000) {
    if (h2.G.phase === 'serviceEnd') { h2.act('h0', { type: 'nextService' }); continue; }
    assert.ok(clk.step());
  }
  assert.equal(h2.G.phase, 'over');
});

test('apply reste la seule porte : une action invalide est refusée sans casser la partie', () => {
  const clk = fakeClock();
  const h = new Host(seats(4, 0), { hostKey: 'h0', chrono: false, now: clk.now, timers: clk.timers, seed: 1 });
  h.start();
  assert.equal(h.act('h1', null).ok, false);
  assert.equal(h.act('h1', { type: 'hack' }).ok, false);
  assert.equal(h.act('h1', { type: 'announce', truffes: 99 }).ok, false);
  assert.ok(apply);
});
