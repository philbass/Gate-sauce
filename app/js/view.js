// Ce qu'un joueur a le droit de voir de la partie.
// L'hôte garde l'état complet ; chaque téléphone ne reçoit que sa « vue » :
// ses cartes du coup d'œil, ce qu'il a goûté en douce, son rôle, et tout ce qui est public.

const KEEP_EVENTS = 60;

/** Vue de la partie pour le joueur pid (copie, l'état d'origine n'est pas modifié). */
export function viewFor(state, pid) {
  const over = state.phase === 'over';
  const v = JSON.parse(JSON.stringify(state));
  delete v.rng;
  v.me = pid;
  if (!over) v.discardedRole = null;
  for (const p of v.players) {
    const mine = p.id === pid;
    // Personne ne sait quelle cloche cache quoi, pas même son propriétaire (elles sont mélangées).
    p.hand = p.hand.map((h) => ({ id: h.id, card: null }));
    if (!mine) {
      if (!over) p.role = null;
      p.dealt = [];
      p.peeks = {};
    }
  }
  v.events = v.events
    .filter((e) => e.private == null || e.private === pid)
    .slice(-KEEP_EVENTS);
  return v;
}
