# CLAUDE.md — Gâte-Sauce

Jeu d'ambiance mobile (appli web installable, en portrait) : 4 à 8 cuisiniers aux rôles cachés,
des truffes à trouver et un soufflé qui ne doit pas sortir. Ce fichier fait foi pour tout ce qui touche au code.
Le `README.md` décrit le jeu et les dossiers ; ici se trouvent les règles de travail.

## Façon de travailler avec Eric
- Français simple, sans jargon. Avancer pas à pas, avec une vérification à chaque étape.
- **Chaque changement passe par une branche et une Pull Request**, comme les 6 premiers (#1 à #6).
  Rien sur `main` sans l'accord d'Eric : une fusion qui touche `app/` met le jeu en ligne.
- Ne pas recopier un jeu existant (nom, personnages, illustrations) : s'inspirer des mécaniques seulement
  (Time Bomb, Wa Chat Bi, Flip 7).
- Style graphique : 3D glossy de Nezumi, personnages humains, piste « Cuisine en plein rush »
  (inox, flammes, orange vif).

## Où toucher quoi
| Pour… | Fichier |
|---|---|
| Une règle du jeu | `app/js/engine.js` (moteur sans affichage, utilisé par les deux modes) |
| Les cuisiniers de l'ordinateur | `app/js/ai.js` (niveaux Commis, Chef, Grand chef), `app/js/cooks.js` (caractères) |
| Les écrans, le déroulement d'une partie | `app/js/main.js`, `app/css/` |
| Le jeu entre amis | `app/js/host.js` (arbitre, sur le téléphone de l'hôte), `app/js/view.js` (ce que chaque joueur a le droit de voir), `app/js/table.js` (salon, synchronisation) |
| La sécurité de la base Firebase | `firebase/database.rules.json` (mise en place : `firebase/README.md`) |
| Les images | prompts dans `assets/prompts/`, validées dans `assets/final/`, allégées pour l'appli dans `app/img/` |

- **Version** : à changer à deux endroits en même temps, sinon les téléphones gardent l'ancienne version :
  `VERSION` dans `app/js/main.js` et `CACHE` dans `app/sw.js` (aujourd'hui 0.2.2).
- `app/js/vendor/` : Firebase et le générateur de QR code, figés. Ne pas modifier à la main : `npm run vendor`.
- `app/js/firebase-config.js` : identifiants publics du projet Firebase `gate-sauce` (ce n'est pas un secret ;
  la sécurité vient de la connexion anonyme et des règles). Aucune autre clé ne doit entrer dans le dépôt.

## Tester
- `npm test` : tests des règles et de l'arbitre (`tests/*.test.mjs`).
- `node tests/simulate.mjs 300` : 300 parties entre IA par niveau et par nombre de joueurs.
- `npm run serve` : l'appli sur http://localhost:8080.
- `npm run emu` puis `npm run e2e` : partie entre amis automatique contre les émulateurs Firebase (après `npm install`).
- Node.js n'est pas installé sur le serveur (constaté le 24 déc. 2026) : sans lui, les tests ne tournent que sur GitHub.
- Toute modification de règle : ajouter ou adapter un test dans `tests/engine.test.mjs`.

## Mise en ligne
- En ligne : https://philbass.github.io/Gate-sauce/ (dépôt **public**).
- `.github/workflows/pages.yml` : à chaque fusion dans `main` qui touche `app/`, lance les tests et 50 parties
  simulées, puis publie `app/`. Si les tests échouent, rien n'est publié.
- `.github/workflows/generate-images.yml` : à chaque changement dans `assets/prompts/`, Gemini dessine les images
  manquantes et les ajoute à la branche (`assets/images/`). La clé Gemini est un secret GitHub :
  Eric la colle lui-même, elle ne passe jamais par Claude.
- Après de nouvelles images : `python3 tools/build_app_images.py` refait les versions allégées de `app/img/`.
