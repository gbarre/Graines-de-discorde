# Graines de discorde

Jeu de navigateur au potager : des radis, des navets et beaucoup trop
d'explosifs. Il se joue au clavier, à la souris ou au doigt.

**Jouer :** <https://gbarre.github.io/Graines-de-discorde/>

## Modes de jeu

- **Partie libre** : artillerie au tour par tour sur un terrain destructible,
  contre l'ordinateur ou à deux sur le même écran.
- **Histoire** : 14 niveaux, entre puzzles et batailles, pour découvrir les
  armes.
- **Évacuation** : 50 niveaux où l'on distribue des métiers à une troupe qui
  avance toute seule, puis un mode sans fin.

Tous les modes se jouent en 2D ou en 2,5D, au choix et en pleine partie.

## Graines

Une graine est un simple texte, comme `courge-88`. La même graine redonne
toujours le même niveau. En partie libre, elle s'ajoute à l'adresse, ce qui
permet de partager un terrain :

```text
https://gbarre.github.io/Graines-de-discorde/#courge-88
```

La progression est enregistrée dans le navigateur. Elle ne suit pas d'un
appareil à l'autre.

## Développement

Le jeu est en HTML, CSS et modules JavaScript, sans étape de construction.
Node.js ne sert qu'au serveur local et aux contrôles.

La vue 2,5D utilise [Three.js](https://threejs.org/), chargé depuis jsDelivr
seulement si l'on choisit cette vue. Sa version et l'empreinte de chaque
fichier sont figées dans `index.html`. Pour en changer, mettez à jour `three`
puis lancez `npm run integrity`.

```bash
npm ci
npm start      # http://localhost:8080
npm run lint
npm test       # nécessite Google Chrome et un accès à jsDelivr
```

| Fichier | Rôle |
| --- | --- |
| `js/main.js` | Menus, commandes, caméra et boucle principale |
| `js/keys.js` | Récapitulatif des commandes au clavier et à la souris |
| `js/game.js` | Règles, physique et armes |
| `js/world.js` | Terrain : génération, dessin et destruction |
| `js/render.js` | Dessin des personnages, des décors et des effets |
| `js/ai.js` | Adversaire ordinateur |
| `js/story.js`, `js/storyui.js` | Mode histoire |
| `js/evac.js`, `js/evacui.js` | Mode Évacuation |
| `js/evaclevels.js` | Niveaux d'évacuation |
| `js/evacgen.js` | Générateur de niveaux et robot qui les vérifie |
| `js/view3d.js` | Vue 2,5D : lumière, caméra et animation |
| `js/terrain3d.js`, `js/tracked.js` | Terrain destructible en volume |
| `js/models3d.js`, `js/arms3d.js` | Légumes, jardin et armes en volume |
| `js/scenery3d.js` | Champignons, pots et panneaux, entamés par les explosions |
| `js/rng.js`, `js/audio.js` | Hasard à graine et sons |

## Publication

L'action **Contrôle et publication** se lance à chaque push. Elle vérifie le
code, puis fait rejouer les niveaux générés par le robot. Si tout passe sur
`main`, elle met le jeu en ligne sur GitHub Pages. En cas d'échec, la version
déjà publiée reste en place.

## Licence

Ce projet est distribué sous [licence MIT](LICENSE), © 2027 Guillaume Barré.
