# gemmes — les gemmes de tous les sous-projets

Lancer (modules ES → pas de `file://`) : `cd gemmes && python3 -m http.server 8000`, puis http://localhost:8000.
Clic sur une gemme → son effet de collecte → fondu → son écran « Bravo » → bouton retour.

Chaque dossier de `js/variants/<nom>/` est extrait d'un sous-projet (fichiers copiés tels quels quand c'était possible,
adaptations marquées `[gemmes]`) + un `index.js` qui expose le même contrat :
`{ id, label, bravo:{bg,html,css}, createGem(ctx), createVictory(ctx), init?, tilt?, victoryFov? }`.

| Dossier | Source | Gemme | Collecte | Bravo |
|---|---|---|---|---|
| astra-medium | astra-6.3-medium | octaèdre étiré, shader fresnel + reflet | monte, rétrécit, débris écartés | 3 SVG 2D qui flottent |
| astra-high | astra-6.3-high | rubis à facettes, arêtes par barycentriques, bande de lumière | rotation rapide + éclats octaédriques | 3 rubis, poussière d'or, halos |
| fable-medium | fable-5.2-medium | lathe 6 facettes, shader réfraction, halo à rayons GLSL | vers les yeux + burst GPU | 3 gemmes en arc + fontaine |
| fable-hard | fable-5.2-hard | 2 passes shader + aura + étincelles GPU | charge, explosion, vol vers le HUD | gemmes tournoyantes, rayons, confettis, titre SVG |
| haiku | haiku-5.5-medium | octaèdre étiré, shader simple | gonflement, burst rubis/or, vol HUD | 3 gemmes alignées + bursts |
| opus-medium | opus-5.5-medium | lathe 8 facettes (dérivées écran) | montée, implosion, Burst | 3 gemmes en orbite + aura + braises |
| opus-high | opus-5.5-high | fbm « réfraction » + cercle runique | spirale, implosion, ParticleSystem + onde de choc | trophées + cercle runique |
| opus-bis | opus-5.5-medium-bis | lathe + halo/cœur sprites | montée, flash, 160 particules + anneau | showcase devant la caméra |
| opus-xh | opus-5.5-extra-high | brillant dessiné à la main, bande qui monte | aspiration en spirale + SparkPool GPU | rangée en vague + starburst |
| sonnet-medium | sonnet-5.5-medium | cristal 6 facettes + veines + anneau runique | gonflement, flash, explosion HSL + onde | 3 gemmes en orbite |
| sonnet-bis | sonnet-5.5-medium-bis | tourbillon 3D, spéculaire | flash + vol en arc vers le HUD | 3 gemmes rebondissantes |
| by-step | sonnet-5.5-medium-by-step | tourbillon interne, éclats, fresnel | vol vers la caméra, burst + onde | 3 gemmes + rayons + confettis |

Non repris : `sonnet-5.5-medium-manual` (pas encore de gemmes). Décor de niveau, lumières de donjon, sons et HUD ne sont pas repris.
Le bloom, le tone mapping et l'échelle des points sont communs (`js/main.js`), le reste vient des variantes.
`fable-hard` et `opus-xh` sont des scripts classiques (`window.LC`) chargés isolément par `js/common.js`.
