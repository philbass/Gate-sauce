# Firebase : la cuisine en ligne du jeu entre amis

Le mode « Entre amis » passe par **Firebase Realtime Database** (offre gratuite Spark).
Le téléphone qui crée la table est l'**arbitre** : il fait tourner le moteur de règles et les IA,
et envoie à chaque joueur uniquement ce qu'il a le droit de voir. Firebase ne fait que transporter.

## Mise en place (une seule fois)

1. <https://console.firebase.google.com> › **Créer un projet** (`gate-sauce`), sans Google Analytics.
2. **Créer › Authentication** › Commencer › **Mode de connexion** › activer **Anonyme**.
3. **Créer › Realtime Database** › Créer › emplacement **Belgique (europe-west1)** › mode verrouillé.
4. Onglet **Règles** de la Realtime Database : remplacer tout le contenu par celui de
   [`database.rules.json`](database.rules.json), puis **Publier**.
5. Roue dentée › **Paramètres du projet** › Vos applications › **</>** (Web) › surnom `Gâte-Sauce` › Enregistrer.
6. Copier le bloc `firebaseConfig` dans [`app/js/firebase-config.js`](../app/js/firebase-config.js)
   (à la place de `null`). Ces valeurs sont publiques par nature : c'est la connexion anonyme
   et les règles qui protègent les données.

## Ce que garantissent les règles

| Qui | Peut lire | Peut écrire |
|---|---|---|
| Tout téléphone connecté | le salon d'une table dont il connaît le code (réglages, places, présence) | sa propre place, tant que la partie n'a pas commencé ; sa présence |
| Un joueur | **sa** vue de la partie (son rôle, ses cartes vues, ses goûters) | des actions dans **sa** boîte d'envoi, pendant la partie |
| L'hôte | tout ce qui concerne sa table | tout ce qui concerne sa table |

Personne ne peut lister les tables, lire la vue d'un autre joueur ou l'état complet de la partie.
Une table abandonnée depuis 12 h peut être recréée par quelqu'un d'autre avec le même code.

## Tester sans Firebase en ligne

```bash
npm install
npm run emu      # émulateurs Firebase (base + connexion anonyme), règles comprises
npm run serve    # appli sur http://localhost:8080
# puis ouvrir http://localhost:8080/?emu=127.0.0.1 dans plusieurs navigateurs
npm run e2e      # ou : partie automatique à 3 humains + 2 IA (Playwright)
```
