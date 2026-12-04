// L'arbitre d'une partie entre amis. Il tourne sur le téléphone de l'hôte :
// il garde l'état complet, applique les actions reçues, fait jouer les IA,
// déclenche le chrono et publie à chaque joueur sa vue filtrée.
// Aucune dépendance au réseau : la table (table.js) branche publish/save sur Firebase.

import { createGame, apply, pendingFor, timeoutAction } from './engine.js';
import { createBrain, decide, observe, line } from './ai.js';
import { viewFor } from './view.js';

// Durée approximative des animations sur les téléphones (ms), pour laisser
// à chacun le temps de voir ce qui se passe avant que l'IA rejoue.
export const PACE = {
  serviceStart: 1400, lift: 1600, tropSale: 1900, saved: 1400, plonge: 1900, menu: 2100,
  pause: 1700, coupdefeu: 1800, manique: 1300, maniqueLost: 1300, louche: 1100, gameOver: 2600,
  encore: 300, stop: 300,
};
export const LIMITS = { ready: 45000, announce: 60000, lift: 20000, choose: 10000, target: 20000, taste: 20000 };
export const TAKEOVER_MS = 15000; // un joueur hors ligne depuis 15 s est remplacé par une IA

export class Host {
  /**
   * seats : [{ key, name, cook, ai, level? }] dans l'ordre de la table ; key = identifiant du joueur.
   * opts : { hostKey, level, chrono, publish(views), save(snapshot), now(), timers, seed, rng }
   */
  constructor(seats, opts) {
    this.seats = seats.map((s) => ({ ...s }));
    this.opts = opts;
    this.now = opts.now || (() => Date.now());
    this.timers = opts.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) };
    this.rnd = opts.rng || Math.random;
    this.offlineSince = {};
    this.timer = null;
    this.deadline = null;
    this.busyUntil = 0;
    this.says = [];
    this.saySeq = 0;
    this.stopped = false;
    if (opts.snapshot) {
      const s = opts.snapshot;
      this.G = s.G;
      this.brains = s.brains;
      this.autoStop = s.autoStop || {};
      this.pacedSeq = this.G.seq;
    } else {
      this.G = createGame(this.seats.map((s) => ({ name: s.name, cook: s.cook, ai: !!s.ai, level: s.level })), { seed: opts.seed });
      this.brains = this.G.players.map((p) => (p.ai ? createBrain(this.G, p.id, p.level || opts.level || 'chef') : null));
      this.autoStop = {};
      this.pacedSeq = 0;
    }
  }

  pidOf(key) { return this.seats.findIndex((s) => s.key === key); }

  start() {
    this.publish();
    this.schedule();
  }

  stop() {
    this.stopped = true;
    if (this.timer) this.timers.clear(this.timer);
    this.timer = null;
  }

  /** Un joueur humain (key) envoie une action. Renvoie { ok, error? }. */
  act(key, action) {
    if (this.stopped) return { ok: false, error: 'Partie arrêtée' };
    const pid = this.pidOf(key);
    if (pid < 0) return { ok: false, error: 'Pas à cette table' };
    if (!action || typeof action.type !== 'string') return { ok: false, error: 'Action invalide' };
    let a;
    if (action.type === 'nextService') {
      if (key !== this.opts.hostKey) return { ok: false, error: "Seul l'hôte lance le service suivant" };
      a = { type: 'nextService' };
    } else {
      a = { ...action, player: pid };
      if (this.driverIsAI(pid) && !this.seats[pid].ai) delete this.offlineSince[key]; // il est revenu
    }
    return this.run(a);
  }

  /** Présence : le joueur key est-il connecté ? */
  setOnline(key, online) {
    if (online) {
      if (this.offlineSince[key] == null) return;
      delete this.offlineSince[key];
    } else {
      if (this.offlineSince[key] != null) return;
      this.offlineSince[key] = this.now();
    }
    this.schedule();
  }

  driverIsAI(pid) {
    const s = this.seats[pid];
    if (s.ai) return true;
    const since = this.offlineSince[s.key];
    return since != null && this.now() - since >= TAKEOVER_MS;
  }

  brain(pid) {
    if (!this.brains[pid]) this.brains[pid] = createBrain(this.G, pid, this.opts.level || 'chef');
    return this.brains[pid];
  }

  run(a) {
    const before = this.G.seq;
    const r = apply(this.G, a);
    if (!r.ok) return r;
    this.chatter(before);
    for (let i = 0; i < this.brains.length; i++) {
      const b = this.brains[i];
      if (!b) continue;
      const acc = observe(b, this.G);
      if (acc.length && this.seats[i].ai && this.rnd() < 0.5) this.say(i, line(b.cook, 'suspect', { name: this.G.players[acc[0]].name }));
    }
    this.publish();
    this.schedule();
    return r;
  }

  /** Les cuisiniers de l'ordinateur réagissent à ce qui vient d'arriver. */
  chatter(afterSeq) {
    const G = this.G;
    const isAI = (pid) => pid != null && this.seats[pid]?.ai;
    for (const ev of G.events) {
      if (ev.seq <= afterSeq) continue;
      const cook = (pid) => G.players[pid].cook;
      if (ev.type === 'lift' && ev.card.kind === 'truffe' && isAI(ev.player) && this.rnd() < 0.7) this.say(ev.player, line(cook(ev.player), 'truffe'));
      else if (ev.type === 'tropSale' && isAI(ev.player)) this.say(ev.player, line(cook(ev.player), 'sale'));
      else if (ev.type === 'menu' && isAI(ev.player)) this.say(ev.player, line(cook(ev.player), 'menu'));
      else if (ev.type === 'gameOver') {
        const w = G.players.find((p) => isAI(p.id) && p.role === G.winner);
        if (w && this.rnd() < 0.6) this.say(w.id, line(w.cook, 'win'));
      }
    }
  }

  say(pid, text) {
    if (!text) return;
    this.says.push({ seq: ++this.saySeq, pid, text });
    if (this.says.length > 6) this.says.shift();
  }

  /** Avance le « temps d'animation » d'après les événements publiés depuis la dernière fois. */
  pace() {
    let ms = 0;
    for (const ev of this.G.events) {
      if (ev.seq <= this.pacedSeq) continue;
      if (ev.private != null) continue;
      if (ev.type === 'louche' && ev.from === ev.to) continue;
      ms += PACE[ev.type] || 0;
    }
    this.pacedSeq = this.G.seq;
    this.busyUntil = Math.max(this.busyUntil, this.now()) + ms;
    return this.busyUntil;
  }

  schedule() {
    if (this.stopped) return;
    if (this.timer) this.timers.clear(this.timer);
    this.timer = null;
    this.deadline = null;
    const G = this.G;
    const ready = this.pace();
    const now = this.now();
    let next = null; // { at, fn }
    const later = (at, fn) => { if (!next || at < next.at) next = { at, fn }; };

    // Prochain passage en IA d'un joueur déconnecté.
    for (const [key, since] of Object.entries(this.offlineSince)) {
      const pid = this.pidOf(key);
      if (pid >= 0 && !this.driverIsAI(pid) && pendingFor(G, pid)) later(since + TAKEOVER_MS, () => this.schedule());
    }

    if (G.phase === 'peek' || G.phase === 'announce') {
      const waiting = G.players.filter((p) => pendingFor(G, p.id));
      const ais = waiting.filter((p) => this.driverIsAI(p.id));
      if (ais.length) {
        const p = ais[Math.floor(this.rnd() * ais.length)];
        const at = G.phase === 'peek' ? now : Math.max(ready, now) + 700 + this.rnd() * 900;
        later(at, () => this.aiMove(p.id));
      } else if (waiting.length && this.opts.chrono) {
        const limit = LIMITS[G.phase === 'peek' ? 'ready' : 'announce'];
        const key = `${G.phase}-${G.service}`;
        if (!this.phaseStart || this.phaseStart.key !== key) this.phaseStart = { key, at: Math.max(ready, now) };
        const at = this.phaseStart.at + limit;
        this.deadline = { at, pids: waiting.map((p) => p.id), kind: G.phase === 'peek' ? 'ready' : 'announce' };
        later(at, () => { for (const p of G.players) if (pendingFor(G, p.id)) this.timeout(p.id); });
      }
    } else if (G.phase === 'play' && G.turn) {
      const pid = G.turn.holder;
      const pend = pendingFor(G, pid);
      if (this.driverIsAI(pid)) {
        const think = pend.kind === 'lift' ? 900 + this.rnd() * 800 : 650 + this.rnd() * 550;
        later(Math.max(ready, now) + think, () => this.aiMove(pid));
      } else if (this.autoStop[pid] && pend.kind === 'choose') {
        later(Math.max(ready, now), () => { delete this.autoStop[pid]; this.run({ type: 'choose', player: pid, choice: 'stop' }); });
      } else if (this.opts.chrono) {
        const at = Math.max(ready, now) + LIMITS[pend.kind];
        this.deadline = { at, pids: [pid], kind: pend.kind };
        later(at, () => this.timeout(pid));
      }
    }
    if (next) {
      const { at, fn } = next;
      this.timer = this.timers.set(() => { this.timer = null; if (!this.stopped) fn(); }, Math.max(0, at - this.now()));
    }
    // Le chrono a pu changer : on republie seulement s'il a changé.
    const sig = JSON.stringify(this.deadline);
    if (sig !== this.lastDeadlineSig) { this.lastDeadlineSig = sig; this.publish(); }
  }

  aiMove(pid) {
    const G = this.G;
    const pend = pendingFor(G, pid);
    if (!pend) return this.schedule();
    if (pend.kind === 'ready') return this.run({ type: 'ready', player: pid });
    const b = this.brain(pid);
    observe(b, G);
    const a = decide(b, G) || timeoutAction(G, pid);
    if (a.type === 'choose' && this.seats[pid].ai && this.rnd() < 0.35) this.say(pid, line(b.cook, a.choice));
    const r = this.run(a);
    if (!r.ok) this.run(timeoutAction(G, pid));
  }

  timeout(pid) {
    const G = this.G;
    const a = timeoutAction(G, pid);
    if (!a) return this.schedule();
    if (a.type === 'lift') this.autoStop[pid] = true;
    this.run(a);
  }

  views() {
    const out = {};
    const extra = { deadline: this.deadline, says: this.says, seats: this.seats.map((s) => ({ key: s.key, ai: !!s.ai })) };
    this.seats.forEach((s, pid) => {
      if (s.ai) return;
      const v = viewFor(this.G, pid);
      Object.assign(v, extra);
      v.away = this.seats.map((x, i) => !x.ai && this.driverIsAI(i));
      out[s.key] = v;
    });
    return out;
  }

  publish() {
    if (this.opts.publish) this.opts.publish(this.views());
    if (this.opts.save) this.opts.save({ G: this.G, brains: this.brains, autoStop: this.autoStop });
  }
}
