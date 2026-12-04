# Gâte-Sauce

Jeu d'ambiance mobile (PWA, portrait) : 4 à 8 cuisiniers, des rôles cachés, des truffes à trouver et un soufflé qui ne doit surtout pas sortir.

## Ce qui marche aujourd'hui (V1, jalon 1)

- **Mode « Contre l'IA »** : toi contre 3 à 7 cuisiniers de l'ordinateur, tout en local, hors ligne une fois l'appli ouverte.
- Toutes les règles v0.1 : rôles, coup d'œil, annonces, louche, ENCORE / STOP, truffes, soufflé, plats, condiments, sauce du chef, pause, coup de feu, manique, « Trop salé ! », menu dégustation, goûter en douce, plonge, 4 services, chef du soir, chrono.
- **IA** : 3 niveaux (Commis, Chef, Grand chef) et un caractère par cuisinier (Mamie Odette méfiante, Kenji casse-cou, Zoé bluffeuse…). Elle ne voit que ce qu'un vrai joueur verrait.
- **Mode « Entre amis »** (jalon 2) : un téléphone crée la table (code de 4 lettres + QR code), les autres la rejoignent, l'hôte complète avec des IA jusqu'à 8 cuisiniers. Temps réel par Firebase ; le téléphone de l'hôte fait l'arbitre et chacun ne reçoit que ce qu'il a le droit de voir. Rechargement de page et coupure réseau gérés (un joueur absent plus de 15 s est remplacé par une IA jusqu'à son retour). Mise en place : [firebase/README.md](firebase/README.md).

## Organisation

| Dossier | Contenu |
|---|---|
| `app/` | L'appli (HTML, CSS, JavaScript sans compilation) : c'est ce dossier qui est publié |
| `app/js/engine.js` | Le moteur de règles, sans affichage (servira aussi au multijoueur) |
| `app/js/ai.js`, `app/js/cooks.js` | Les cuisiniers de l'ordinateur |
| `app/js/main.js` | Les écrans et le déroulement d'une partie |
| `app/js/host.js`, `app/js/view.js` | L'arbitre du jeu entre amis (sur le téléphone de l'hôte) et la vue filtrée de chaque joueur |
| `app/js/table.js`, `app/js/firebase-config.js` | Le salon et la synchronisation Firebase |
| `app/js/vendor/` | Firebase et le générateur de QR code, figés (`npm run vendor` pour les refaire) |
| `firebase/` | Règles de sécurité de la base et guide de mise en place |
| `app/img/` | Images allégées (WebP), refaites par `python3 tools/build_app_images.py` |
| `assets/final/` | Les images validées en pleine définition |
| `tests/` | Tests du moteur et simulation de parties entre IA |

## Commandes

```bash
npm test                      # tests des règles
node tests/simulate.mjs 300   # 300 parties par niveau et par nombre de joueurs
npm run serve                 # appli sur http://localhost:8080
npm run emu                   # émulateurs Firebase (après npm install)
npm run e2e                   # partie entre amis automatique contre l'émulateur
```

## Mise en ligne

Le workflow `.github/workflows/pages.yml` publie `app/` sur GitHub Pages à chaque fusion dans `main`. À activer une fois dans **Settings › Pages › Source : GitHub Actions**.
