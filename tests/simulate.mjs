// Simulation de parties entre IA : vérifie que tout se termine sans erreur
// et donne l'équilibre Brigade / Gâte-Sauce par niveau et nombre de joueurs.
// Usage : node tests/simulate.mjs [parties par case]
import { createGame, apply, pendingFor, timeoutAction } from '../app/js/engine.js';
import { createBrain, decide, observe } from '../app/js/ai.js';
import { COOKS } from '../app/js/cooks.js';

export function playAIGame(n, level, seed, levels = null) {
  const cooks = COOKS.slice().sort(() => Math.random() - 0.5);
  const s = createGame(Array.from({ length: n }, (_, i) => ({ name: cooks[i].name, cook: cooks[i].id, ai: true })), { seed });
  const brains = s.players.map((p) => createBrain(s, p.id, levels ? levels[p.id] : level));
  let steps = 0;
  while (s.phase !== 'over') {
    if (++steps > 5000) throw new Error('partie sans fin');
    if (s.phase === 'serviceEnd') { must(apply(s, { type: 'nextService' })); continue; }
    let acted = false;
    for (const b of brains) {
      if (!pendingFor(s, b.pid)) continue;
      const a = decide(b, s) || timeoutAction(s, b.pid);
      must(apply(s, a), a);
      brains.forEach((x) => observe(x, s));
      acted = true;
      checkInvariants(s);
      break;
    }
    if (!acted && s.phase !== 'over' && s.phase !== 'serviceEnd') throw new Error(`bloqué en phase ${s.phase}`);
  }
  return s;
}

function must(r, a) { if (!r.ok) throw new Error(`${r.error} ${JSON.stringify(a)}`); }

function checkInvariants(s) {
  const hidden = s.players.reduce((t, p) => t + p.hand.length, 0);
  if (s.phase === 'play') {
    const expected = (6 - s.service) * s.n - s.lifts;
    if (hidden !== expected) throw new Error(`cartes cachées ${hidden} ≠ ${expected}`);
    if (s.lifts >= s.n) throw new Error('minuteur dépassé');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const games = Number(process.argv[2] || 400);
  console.log(`${games} parties par case\n`);
  console.log('niveau      joueurs  Brigade  soufflé  temps  services  plats renvoyés/joueur');
  for (const level of ['commis', 'chef', 'grand']) {
    for (let n = 4; n <= 8; n++) {
      let b = 0, souffle = 0, temps = 0, services = 0, renv = 0;
      for (let g = 0; g < games; g++) {
        const s = playAIGame(n, level, g * 7919 + n);
        if (s.winner === 'B') b++;
        else if (s.winReason === 'souffle') souffle++;
        else temps++;
        services += s.service;
        renv += s.players.reduce((t, p) => t + p.renvoyes, 0) / n;
      }
      const pc = (x) => `${Math.round((100 * x) / games)} %`.padStart(7);
      console.log(`${level.padEnd(11)} ${String(n).padStart(4)}   ${pc(b)}  ${pc(souffle)}  ${pc(temps)}  ${(services / games).toFixed(2).padStart(6)}   ${(renv / games).toFixed(2)}`);
    }
  }
}
