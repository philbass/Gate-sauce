# Gâte-Sauce

Jeu d'ambiance mobile (PWA, portrait) : 4 à 8 cuisiniers, des rôles cachés, des truffes à trouver et un soufflé qui ne doit surtout pas sortir.

## Ce qui marche aujourd'hui (V1, jalon 1)

- **Mode « Contre l'IA »** : toi contre 3 à 7 cuisiniers de l'ordinateur, tout en local, hors ligne une fois l'appli ouverte.
- Toutes les règles v0.1 : rôles, coup d'œil, annonces, louche, ENCORE / STOP, truffes, soufflé, plats, condiments, sauce du chef, pause, coup de feu, manique, « Trop salé ! », menu dégustation, goûter en douce, plonge, 4 services, chef du soir, chrono.
- **IA** : 3 niveaux (Commis, Chef, Grand chef) et un caractère par cuisinier (Mamie Odette méfiante, Kenji casse-cou, Zoé bluffeuse…). Elle ne voit que ce qu'un vrai joueur verrait.
- À venir : le jeu **entre amis** (salon avec code et QR code, temps réel).

## Organisation

| Dossier | Contenu |
|---|---|
| `app/` | L'appli (HTML, CSS, JavaScript sans compilation) : c'est ce dossier qui est publié |
| `app/js/engine.js` | Le moteur de règles, sans affichage (servira aussi au multijoueur) |
| `app/js/ai.js`, `app/js/cooks.js` | Les cuisiniers de l'ordinateur |
| `app/js/main.js` | Les écrans et le déroulement d'une partie |
| `app/img/` | Images allégées (WebP), refaites par `python3 tools/build_app_images.py` |
| `assets/final/` | Les images validées en pleine définition |
| `tests/` | Tests du moteur et simulation de parties entre IA |

## Commandes

```bash
npm test                      # tests des règles
node tests/simulate.mjs 300   # 300 parties par niveau et par nombre de joueurs
npm run serve                 # appli sur http://localhost:8080
```

## Mise en ligne

Le workflow `.github/workflows/pages.yml` publie `app/` sur GitHub Pages à chaque fusion dans `main`. À activer une fois dans **Settings › Pages › Source : GitHub Actions**.
