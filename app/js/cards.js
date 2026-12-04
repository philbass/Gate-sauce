// Catalogue des cartes de Gâte-Sauce (paquet original validé le 4 déc. 2026).

export const PLATS = [
  { value: 0, name: "Verre d'eau", img: 'plat-00-verre-d-eau', count: 2 },
  { value: 1, name: 'Tranche de pain', img: 'plat-01-tranche-de-pain', count: 3 },
  { value: 2, name: 'Radis', img: 'plat-02-radis', count: 3 },
  { value: 3, name: 'Soupe', img: 'plat-03-soupe', count: 3 },
  { value: 4, name: 'Œuf cocotte', img: 'plat-04-oeuf-cocotte', count: 5 },
  { value: 5, name: 'Croque-monsieur', img: 'plat-05-croque-monsieur', count: 5 },
  { value: 6, name: 'Quiche', img: 'plat-06-quiche', count: 5 },
  { value: 7, name: 'Ratatouille', img: 'plat-07-ratatouille', count: 7 },
  { value: 8, name: 'Bœuf bourguignon', img: 'plat-08-boeuf-bourguignon', count: 7 },
  { value: 9, name: 'Poulet rôti', img: 'plat-09-poulet-roti', count: 9 },
  { value: 10, name: 'Homard', img: 'plat-10-homard', count: 9 },
];

export const CONDIMENTS = [
  { key: 'fleur-de-sel', name: 'Fleur de sel', bonus: 2, img: 'condiment-fleur-de-sel', count: 2 },
  { key: 'beurre', name: 'Beurre', bonus: 3, img: 'condiment-beurre', count: 2 },
  { key: 'caviar', name: 'Caviar', bonus: 5, img: 'condiment-caviar', count: 1 },
];

export const SPECIALES = [
  { kind: 'sauce', name: 'Sauce du chef', img: 'sauce-du-chef', count: 1 },
  { kind: 'pause', name: 'La pause', img: 'coup-de-main-pause', count: 2 },
  { kind: 'coupdefeu', name: 'Coup de feu !', img: 'coup-de-main-coup-de-feu', count: 2 },
  { kind: 'manique', name: 'La manique', img: 'coup-de-main-manique', count: 2 },
];

export const TRUFFE = { kind: 'truffe', name: 'Truffe', img: 'truffe', folder: 'objets' };
export const SOUFFLE = { kind: 'souffle', name: 'Le soufflé', img: 'souffle', folder: 'objets' };

/** Le paquet commun (70 cartes) dans lequel l'appli pioche le reste des cloches. */
export function buildPool() {
  const pool = [];
  for (const p of PLATS) for (let i = 0; i < p.count; i++) pool.push({ kind: 'plat', value: p.value, name: p.name, img: p.img });
  for (const c of CONDIMENTS) for (let i = 0; i < c.count; i++) pool.push({ kind: 'condiment', key: c.key, bonus: c.bonus, name: c.name, img: c.img });
  for (const s of SPECIALES) for (let i = 0; i < s.count; i++) pool.push({ kind: s.kind, name: s.name, img: s.img });
  return pool;
}

/** Nombre d'exemplaires d'un plat de valeur v dans le paquet commun. */
export const PLAT_COUNT = Object.fromEntries(PLATS.map((p) => [p.value, p.count]));
export const POOL_SIZE = 70;

export function cardImage(card) {
  const folder = card.kind === 'truffe' || card.kind === 'souffle' ? 'objets' : 'cartes';
  return `img/${folder}/${card.img}.webp`;
}

/** Texte court d'une carte, pour le mémo et les récaps. */
export function cardLabel(card) {
  switch (card.kind) {
    case 'plat': return `${card.name} (${card.value})`;
    case 'condiment': return `${card.name} +${card.bonus}`;
    case 'sauce': return 'Sauce du chef ×2';
    default: return card.name;
  }
}

export function cardShort(card) {
  switch (card.kind) {
    case 'plat': return String(card.value);
    case 'condiment': return `+${card.bonus}`;
    case 'sauce': return '×2';
    case 'truffe': return 'truffe';
    case 'souffle': return 'soufflé';
    case 'pause': return 'pause';
    case 'coupdefeu': return 'coup de feu';
    case 'manique': return 'manique';
    default: return '?';
  }
}
