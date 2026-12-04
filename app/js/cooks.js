// Les 8 cuisiniers : avatar, caractère de l'IA et répliques.
// risk : envie de dire ENCORE · suspicion : méfiance envers les annonces des autres
// bluff : talent pour mentir quand il est Gâte-Sauce · noise : part d'imprévu

export const COOKS = [
  {
    id: 'marcel', name: 'Chef Marcel', img: '01-chef-marcel', trait: 'théâtral',
    persona: { risk: 0.7, suspicion: 0.6, bluff: 0.6, noise: 0.1 },
    lines: {
      encore: ['Encore ! La cuisine, c\'est du panache !', 'On ne s\'arrête pas en si bon chemin !'],
      stop: ['Le chef a parlé : on envoie !', 'Ça suffit, c\'est parfait.'],
      truffe: ['Ah, la truffe ! Magnifique !', 'Voilà du grand art !'],
      sale: ['Sacrebleu ! Trop salé !', 'Mon assiette ! Ma belle assiette !'],
      suspect: ['{name}, ta sauce sent le roussi…'],
      menu: ['Un menu digne d\'une étoile !'],
      win: ['Ce soir, c\'est moi le chef !'],
    },
  },
  {
    id: 'lina', name: 'Lina', img: '02-lina', trait: 'vive',
    persona: { risk: 0.6, suspicion: 0.7, bluff: 0.7, noise: 0.1 },
    lines: {
      encore: ['Allez, vite, la suite !', 'Je suis lancée !'],
      stop: ['Je garde ça au chaud.', 'Stop, je sais m\'arrêter.'],
      truffe: ['Trouvée, et sans traîner !'],
      sale: ['Non mais quelle horreur…'],
      suspect: ['{name}, je te vois venir.'],
      menu: ['Et voilà le travail !'],
      win: ['Trop facile.'],
    },
  },
  {
    id: 'kenji', name: 'Kenji', img: '03-kenji', trait: 'casse-cou',
    persona: { risk: 0.85, suspicion: 0.5, bluff: 0.6, noise: 0.15 },
    lines: {
      encore: ['Plus de feu !', 'Encore une, facile !'],
      stop: ['Bon… je lève le pied.'],
      truffe: ['Boum, truffe !'],
      sale: ['Argh, cramé !'],
      suspect: ['{name} triche, c\'est sûr.'],
      menu: ['Grillé à la perfection !'],
      win: ['Qui c\'est le meilleur ?'],
    },
  },
  {
    id: 'fatou', name: 'Fatou', img: '04-fatou', trait: 'joyeuse',
    persona: { risk: 0.45, suspicion: 0.4, bluff: 0.4, noise: 0.12 },
    lines: {
      encore: ['Hop, une petite dernière !'],
      stop: ['On reste sage !'],
      truffe: ['Youpi, une truffe !'],
      sale: ['Oh non, ma jolie assiette !'],
      suspect: ['Hmm, {name}, c\'est bizarre…'],
      menu: ['Quel joli menu !'],
      win: ['On a réussi, tous ensemble !'],
    },
  },
  {
    id: 'tonio', name: 'Tonio', img: '05-tonio', trait: 'gaffeur',
    persona: { risk: 0.8, suspicion: 0.3, bluff: 0.3, noise: 0.3 },
    lines: {
      encore: ['Euh… encore ?', 'J\'y vais, j\'y vais !'],
      stop: ['Je pose tout avant de tout casser.'],
      truffe: ['Oh ! Une truffe ! C\'est moi qui l\'ai trouvée ?'],
      sale: ['Oups… pardon chef !'],
      suspect: ['{name}, t\'es louche… enfin je crois.'],
      menu: ['J\'ai rien cassé ! Menu complet !'],
      win: ['J\'ai gagné ? Pour de vrai ?'],
    },
  },
  {
    id: 'odette', name: 'Mamie Odette', img: '06-mamie-odette', trait: 'méfiante',
    persona: { risk: 0.3, suspicion: 0.95, bluff: 0.8, noise: 0.05 },
    lines: {
      encore: ['Bon, une dernière, mais je surveille.'],
      stop: ['À mon âge, on ne prend pas de risques.'],
      truffe: ['Je l\'avais flairée, celle-là.'],
      sale: ['De mon temps, on goûtait avant !'],
      suspect: ['{name}, je ne te crois pas une seconde.'],
      menu: ['Voilà ce qu\'on appelle de la cuisine.'],
      win: ['L\'expérience, mes petits.'],
    },
  },
  {
    id: 'rico', name: 'Rico', img: '07-rico', trait: 'blagueur',
    persona: { risk: 0.55, suspicion: 0.45, bluff: 0.5, noise: 0.12 },
    lines: {
      encore: ['Ça mousse, on continue !'],
      stop: ['Je rince et je range.'],
      truffe: ['Truffe ! Ça fait des bulles de joie !'],
      sale: ['Bon… ça part à la plonge.'],
      suspect: ['{name}, t\'as les mains sales ?'],
      menu: ['Assiette nickel !'],
      win: ['Tournée de bulles pour tout le monde !'],
    },
  },
  {
    id: 'zoe', name: 'Zoé', img: '08-zoe', trait: 'mystérieuse',
    persona: { risk: 0.6, suspicion: 0.6, bluff: 0.95, noise: 0.1 },
    lines: {
      encore: ['Pourquoi pas…'],
      stop: ['Je m\'arrête là, promis.'],
      truffe: ['Oh, quelle chance !'],
      sale: ['Oups… c\'était pas fait exprès.'],
      suspect: ['Moi ? Non, c\'est {name} qu\'il faut surveiller.'],
      menu: ['La petite nouvelle a du talent !'],
      win: ['Surprise !'],
    },
  },
];

export const COOK_BY_ID = Object.fromEntries(COOKS.map((c) => [c.id, c]));
export const avatarUrl = (cookId) => `img/avatars/${COOK_BY_ID[cookId].img}.webp`;

export const LEVELS = [
  { id: 'commis', name: 'Commis' },
  { id: 'chef', name: 'Chef' },
  { id: 'grand', name: 'Grand chef' },
];
