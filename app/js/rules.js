// Règles résumées, affichées dans l'appli (source : « Gâte-Sauce — règles du jeu v0.1 »).
export function rulesHtml() {
  return `
  <p>Ce soir, un critique gastronomique dîne au restaurant. <b>La Brigade</b> doit trouver toutes les <b>truffes</b> cachées sous les cloches avant la fin du 4e service. Mais des <b>Gâte-Sauce</b> se sont glissés parmi les cuisiniers : ils veulent faire sortir <b>le soufflé</b>, ou faire traîner jusqu'à ce que le critique reparte.</p>
  <h2>Qui gagne ?</h2>
  <ul>
    <li><b>La Brigade</b> gagne dès que toutes les truffes sont trouvées (une par joueur).</li>
    <li><b>Les Gâte-Sauce</b> gagnent si le soufflé sort, ou si le 4e service se termine avant.</li>
    <li>Dans l'équipe gagnante, le meilleur score devient <b>le chef du soir</b>.</li>
  </ul>
  <h2>Un service</h2>
  <ol>
    <li><b>Dressage.</b> 5 cloches chacun au 1er service, puis 4, 3 et 2.</li>
    <li><b>Coup d'œil.</b> Tu vois tes cloches quelques secondes, puis elles se referment et se mélangent. Ton mémo te rappelle ce que tu as.</li>
    <li><b>Annonces.</b> Chacun dit combien il a de truffes et s'il a le soufflé. Mentir est permis.</li>
    <li><b>Aux fourneaux.</b> Celui qui a <b>la louche</b> soulève une cloche chez un autre joueur, puis choisit <b>ENCORE</b> (il en soulève une autre) ou <b>STOP</b>. La louche passe alors au propriétaire de la dernière cloche soulevée (s'il est en pause ou à la plonge, au suivant).</li>
    <li><b>Fin du service</b> quand on a soulevé autant de cloches qu'il y a de joueurs : c'est le minuteur du four.</li>
  </ol>
  <h2>Sous les cloches</h2>
  <ul>
    <li><b>Truffe</b> : une de trouvée pour la Brigade.</li>
    <li><b>Soufflé</b> : il explose, les Gâte-Sauce gagnent.</li>
    <li><b>Plats (0 à 10)</b> : ils vont dans ton assiette et rapportent leur valeur.</li>
    <li><b>Condiments</b> (fleur de sel +2, beurre +3, caviar +5) : des points en plus, sans risque.</li>
    <li><b>Sauce du chef</b> : double la valeur des plats de ton assiette.</li>
    <li><b>La pause</b> : choisis un joueur (toi compris). Il marque son assiette et sort de la cuisine jusqu'à la fin du service.</li>
    <li><b>Coup de feu !</b> : choisis un joueur (toi compris). Il prend la louche et doit soulever 3 cloches d'affilée.</li>
    <li><b>La manique</b> : te protège du prochain « Trop salé ! ». Une seule par joueur.</li>
  </ul>
  <h2>Trop salé !</h2>
  <p>Deux fois le même plat dans ton assiette : tout part à la poubelle, tu prends un <b>plat renvoyé</b> (−10 points en fin de partie) et ton tour s'arrête. Au 3e, tu pars <b>à la plonge</b> : tu ne peux plus recevoir la louche. Avec une manique, seuls le doublon et la manique partent, et tu continues.</p>
  <h2>Menu dégustation</h2>
  <p>6 plats différents dans ton assiette : tu marques ton assiette + 12 points, elle est vidée, et tu peux <b>goûter en douce</b> 2 cloches (les regarder en secret). Puis ton tour s'arrête.</p>
  <h2>Les points</h2>
  <p>À la fin de chaque service, chaque assiette encore en jeu est comptée : plats (×2 avec la sauce) + condiments. Score final = points − 10 par plat renvoyé.</p>
  <h2>Chrono</h2>
  <p>20 secondes pour choisir une cloche, 10 secondes pour ENCORE ou STOP. Temps écoulé : l'appli soulève une cloche au hasard, puis fait STOP. Le chrono se coupe dans les Paramètres.</p>
  <div style="height:20px"></div>`;
}
