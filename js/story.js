// Story mode: chapters, levels and star rules. Data only, no DOM.
// Map operations are in world pixels: land follows a height line, rock is
// indestructible, hole and pit dig into what precedes them.

const INF = Infinity;
const BASIC = { pois: INF, grenade: INF, mais: INF };

export const CHAPTERS = [
  { name: 'Le carré des radis', from: 0 },
  { name: 'Sous la terre', from: 4 },
  { name: 'Le château de compost', from: 9 },
];

export const PEOPLE = {
  raymond: { name: 'Raymond', team: 0 },
  rosine: { name: 'Rosine', team: 0 },
  baron: { name: 'Baron Navarin', team: 1, crown: true },
};

export const LEVELS = [
  {
    id: 'racines', name: 'Premières racines', theme: 0, puzzle: true,
    goal: 'reach', par: 0,
    intro: [
      ['rosine', 'Debout, Raymond ! Les navets ont volé la Graine d’or. Sans elle, pas de printemps.'],
      ['raymond', 'Toute la graine ?'],
      ['rosine', 'Ils ont semé des éclats en filant. Suis la piste. Marche, saute, et évite la mare : les radis coulent.'],
    ],
    hint: 'Maintenez la direction pendant le saut pour vous hisser sur les rebords.',
    us: [[400, 680]],
    seedAt: [1290, 592],
    map: [
      ['land', [[320, 900], [345, 700], [600, 700], [602, 655], [770, 655]]],
      ['land', [[840, 660], [1000, 660], [1060, 700], [1130, 700], [1132, 655],
        [1200, 655], [1202, 610], [1360, 610], [1400, 900]]],
    ],
  },
  {
    id: 'pois', name: 'Petits pois', theme: 0, puzzle: true, goal: 'bugs',
    par: 3, gives: 'pois',
    intro: [
      ['rosine', 'Des pucerons sur la piste ! Le baron les a lâchés pour nous ralentir.'],
      ['raymond', 'J’ai un pois-roquette et de mauvaises intentions.'],
    ],
    hint: 'Plus la cible est loin, plus il faut viser haut et charger longtemps.',
    us: [[420, 680]],
    bugs: [[700, 680], [940, 580], [1160, 450]],
    ammo: { pois: 6 },
    map: [
      ['land', [[300, 900], [330, 700], [780, 700], [860, 600], [1020, 600],
        [1100, 730], [1230, 730], [1270, 900]]],
      ['rock', 1125, 470, 70, 300],
    ],
  },
  {
    id: 'grenade', name: 'Grenade au menu', theme: 1, puzzle: true,
    goal: 'bugs', par: 2, gives: 'grenade',
    intro: [
      ['raymond', 'Ils se sont mis sous un abri en pierre. Mes pois ricochent comme des… pois.'],
      ['rosine', 'La pierre ne casse pas. Prends une grenade : ça rebondit, ça roule, et ça éclate quand la mèche est finie.'],
    ],
    hint: 'Visez le mur du fond : la grenade revient en roulant dans la pente. La mèche se règle de 1 à 5 secondes.',
    us: [[430, 680]],
    bugs: [[850, 700], [940, 690]],
    ammo: { grenade: 5 },
    map: [
      ['land', [[300, 900], [330, 700], [700, 700], [760, 726], [860, 724],
        [1120, 655], [1180, 655], [1230, 900]]],
      ['rock', 700, 520, 40, 260],
      ['rock', 740, 590, 260, 26],
      ['rock', 1120, 440, 44, 260],
    ],
  },
  {
    id: 'bagarre', name: 'Première bagarre', seed: 'persil-7', goal: 'foes',
    par: 8, gives: 'mais', level: 'facile',
    intro: [
      ['baron', 'Halte, racine ! Cette graine finira dans mon potage royal.'],
      ['rosine', 'Deux navets en vue. Tiens, un fusil à maïs : deux tirs bien droits par tour. Cette fois, ils répliquent !'],
    ],
    hint: 'Une ligne de vue dégagée ? Le fusil à maïs. Un relief entre vous ? Le pois ou la grenade.',
    us: [{}, {}], them: [{ hp: 60 }, { hp: 60 }],
    ammo: BASIC, foeAmmo: BASIC,
  },
  {
    id: 'truelle', name: 'Coup de truelle', theme: 3, puzzle: true,
    goal: 'reach', par: 3, gives: 'truelle',
    intro: [
      ['raymond', 'La piste s’arrête devant une falaise.'],
      ['rosine', 'Alors on passe dessous. La truelle creuse dans la direction visée. Mais pas dans la pierre !'],
    ],
    hint: 'Une dalle barre la route tout droit. Creusez d’abord vers le haut, puis passez par-dessus.',
    us: [[440, 680]],
    seedAt: [1000, 634],
    ammo: { truelle: 5 },
    map: [
      ['land', [[320, 900], [350, 700], [560, 700], [562, 330], [800, 290],
        [1200, 330], [1260, 900]]],
      ['pit', 960, 610, 135, 52],
      ['rock', 690, 645, 34, 190],
      ['rock', 560, 420, 560, 30],
    ],
  },
  {
    id: 'poireau', name: 'Au bord de la mare', theme: 1, puzzle: true,
    goal: 'foes', par: 3, gives: 'poireau',
    intro: [
      ['rosine', 'Trois sentinelles endormies, juste au bord de l’eau…'],
      ['raymond', 'Et moi, un poireau. C’est presque trop facile.'],
    ],
    hint: 'Collez-vous au navet, côté terre, et visez vers le large. Un coup par navet.',
    us: [[860, 680]],
    them: [[722, 680], [1180, 680], [980, 620]],
    ammo: { poireau: 3 },
    map: [
      ['land', [[690, 900], [702, 700], [1200, 700], [1212, 900]]],
      ['dirt', 920, 654, 120, 50],
    ],
  },
  {
    id: 'clochette', name: 'La clochette', theme: 3, puzzle: true,
    goal: 'reach', par: 2, wind: -0.45,
    intro: [
      ['raymond', 'Une porte. Et pas de poignée.'],
      ['rosine', 'Mais une clochette ! Fais-la tinter de loin. Attention, le vent souffle vers la gauche.'],
    ],
    hint: 'Une explosion toute proche suffit à sonner. Le vent repousse le pois : visez un peu plus loin que la cloche.',
    us: [[430, 680]],
    seedAt: [1480, 672],
    bells: [[740, 452, 0], [1130, 470, 1]],
    gates: [{ x: 880, y: 590, w: 34, h: 110 }, { x: 1360, y: 590, w: 34, h: 110 }],
    ammo: { pois: 3, grenade: 2 },
    map: [
      ['land', [[300, 900], [330, 700], [1560, 700], [1600, 900]]],
      ['rock', 872, 240, 50, 350],
      ['rock', 1352, 240, 50, 350],
      ['rock', 690, 410, 100, 30],
      ['rock', 1060, 428, 160, 30],
      ['rock', 1060, 458, 26, 90],
      ['rock', 840, 700, 110, 200],
      ['rock', 1320, 700, 110, 200],
    ],
  },
  {
    id: 'chaine', name: 'Réaction en chaîne', theme: 4, puzzle: true,
    goal: 'bugs', par: 1,
    intro: [
      ['rosine', 'Cinq pucerons, et seulement deux pois.'],
      ['raymond', 'Et des sacs d’engrais un peu partout. Tu sais ce qu’on dit de l’engrais…'],
      ['rosine', 'Oui. Recule.'],
    ],
    hint: 'Un sac allume ses voisins, et le souffle les pousse. Attaquez la file par un bout plutôt qu’au hasard.',
    us: [[420, 680]],
    bags: [[770, 680], [870, 680], [970, 680], [1070, 680]],
    bugs: [[720, 680], [820, 680], [920, 680], [1020, 680], [1120, 680]],
    ammo: { pois: 2 },
    map: [
      ['land', [[300, 900], [330, 700], [1230, 700], [1270, 900]]],
    ],
  },
  {
    id: 'galeries', name: 'Embuscade souterraine', seed: 'a1', goal: 'foes',
    par: 12, gives: 'citrouille', level: 'facile',
    intro: [
      ['baron', 'Vous voilà dans mes galeries. On y entre radis, on en sort soupe !'],
      ['rosine', 'Ils sont trois. J’ai piégé une citrouille : tu la poses, tu cours, et tu ne te retournes pas.'],
    ],
    hint: 'La citrouille explose en 4 secondes et fait de gros dégâts : gardez-la pour deux navets groupés.',
    us: [{}, {}, {}], them: [{ hp: 80 }, { hp: 80 }, { hp: 80 }],
    ammo: { ...BASIC, truelle: 3, poireau: 2, citrouille: 2 },
    foeAmmo: { ...BASIC, poireau: 1 },
  },
  {
    id: 'pissenlit', name: 'Porté par le vent', theme: 1, puzzle: true,
    goal: 'reach', par: 2, gives: 'pissenlit',
    intro: [
      ['raymond', 'Le château est de l’autre côté. Et je ne sais toujours pas nager.'],
      ['rosine', 'Accroche-toi à un pissenlit : maintiens Saut pour monter, et dirige-toi. Il ne tient que quelques secondes.'],
    ],
    hint: 'Posez-vous sur l’îlot pour reprendre un pissenlit, puis montez tout de suite, avant d’avancer vers le mur.',
    us: [[420, 630]],
    seedAt: [1470, 572],
    ammo: { pissenlit: 3 },
    map: [
      ['land', [[300, 900], [330, 650], [540, 650], [560, 900]]],
      ['blob', 930, 640, 110, 44],
      ['rock', 1250, 380, 40, 580],
      ['land', [[1290, 600], [1540, 600], [1580, 900]]],
    ],
  },
  {
    id: 'pasteque', name: 'Gare aux pépins', theme: 0, puzzle: true,
    goal: 'bugs', par: 1, gives: 'pasteque',
    intro: [
      ['rosine', 'Toute une colonie, bien étalée. Une grenade n’y suffira pas.'],
      ['raymond', 'Une pastèque, alors. Elle éclate, puis ses pépins éclatent aussi.'],
    ],
    hint: 'Faites-la éclater au milieu de la cuvette : les pépins retombent des deux côtés.',
    us: [[430, 660]],
    bugs: [[900, 700], [960, 715], [1020, 720], [1080, 715], [1140, 700]],
    ammo: { pasteque: 3 },
    map: [
      ['land', [[300, 900], [330, 680], [780, 680], [1020, 740], [1260, 680],
        [1330, 680], [1360, 900]]],
    ],
  },
  {
    id: 'pluie', name: 'Jour de pluie', theme: 3, puzzle: true, goal: 'reach',
    par: 2, gives: 'noix', also: 'bouture', sun: true,
    intro: [
      ['rosine', 'La cloche est au fond d’un puits, et la graine dans une cabane, par-delà la mare.'],
      ['raymond', 'Une pluie de noix pour l’une, une bouture pour l’autre ?'],
      ['rosine', 'Voilà ! Touche la carte pour choisir l’endroit. La bouture, elle, a besoin de soleil : rien au-dessus de ta tête.'],
    ],
    hint: 'Les noix tombent à la verticale : visez pile au-dessus du puits. Déplacez la vue pour trouver la cabane.',
    us: [[400, 680]],
    seedAt: [1500, 662],
    bells: [[690, 740, 0]],
    gates: [{ x: 1380, y: 600, w: 30, h: 90 }],
    ammo: { noix: 2, bouture: 1 },
    map: [
      ['land', [[300, 900], [330, 700], [560, 700], [820, 700], [860, 900]]],
      ['rock', 590, 480, 40, 480],
      ['rock', 750, 480, 40, 480],
      ['hole', 630, 480, 120, 300],
      ['land', [[1160, 900], [1190, 690], [1590, 690], [1630, 900]]],
      ['rock', 1370, 560, 210, 40],
      ['rock', 1550, 560, 30, 130],
      ['rock', 1370, 690, 210, 30],
    ],
  },
  {
    id: 'remparts', name: 'Les remparts', theme: 2, puzzle: true,
    goal: 'reach', par: 3,
    intro: [
      ['rosine', 'Les remparts du château. Il va falloir tout se rappeler.'],
      ['raymond', 'Creuser, sonner, voler. Dans cet ordre ?'],
      ['rosine', 'Regarde bien avant de te lancer. Une fois de l’autre côté, pas de retour.'],
    ],
    hint: 'Creusez le bouchon de terre, sonnez la cloche depuis la rive, puis seulement envolez-vous.',
    us: [[400, 680]],
    seedAt: [1480, 632],
    bells: [[1010, 400, 0]],
    gates: [{ x: 1300, y: 550, w: 34, h: 110 }],
    ammo: { truelle: 2, pois: 2, pissenlit: 1 },
    first: 'truelle',
    map: [
      ['land', [[300, 900], [330, 700], [780, 700], [800, 900]]],
      ['rock', 540, 260, 90, 360],
      ['dirt', 540, 620, 90, 80],
      ['rock', 540, 700, 90, 200],
      ['rock', 960, 350, 100, 30],
      ['land', [[1120, 900], [1140, 660], [1540, 660], [1580, 900]]],
      ['rock', 1290, 200, 54, 350],
      ['rock', 1270, 660, 110, 240],
      ['rock', 1540, 400, 30, 500],
      ['rock', 1344, 400, 200, 26],
    ],
  },
  {
    id: 'baron', name: 'Le baron Navarin', seed: 'd4', goal: 'foes', par: 14,
    level: 'moyen',
    intro: [
      ['baron', 'Assez ! La Graine d’or est à moi. Et moi, je suis très, très gros.'],
      ['raymond', 'Plus c’est gros, plus c’est facile à viser.'],
      ['rosine', 'Tout l’arsenal est à toi, Raymond. Pour le printemps !'],
    ],
    outro: [
      ['baron', 'Vaincu… par une garniture…'],
      ['rosine', 'La Graine d’or est entière. On la plante où ?'],
      ['raymond', 'Ici. Et on laisse une place pour les navets. Petits.'],
    ],
    hint: 'Le baron est lourd à abattre. Poussez-le vers la mare, ou gardez noix et pastèques pour lui.',
    us: [{}, {}, {}, {}],
    them: [{ hp: 180, r: 18, crown: true, name: 'Baron Navarin' }, { hp: 80 }, { hp: 80 }],
    ammo: {
      ...BASIC, truelle: 3, poireau: 3, citrouille: 1, pissenlit: 2,
      pasteque: 2, noix: 1, bouture: 1,
    },
    foeAmmo: { ...BASIC, poireau: 2, noix: 1 },
  },
];

export const GOALS = {
  reach: 'Atteindre l’éclat de graine',
  bugs: 'Éliminer les pucerons',
  foes: 'Éliminer les navets',
};

// Three stars: finished, within par, unharmed.
export function starRules(level) {
  if (level.rules) return level.rules;
  let par = `${level.par} tours ou moins`;
  if (level.puzzle) {
    par = level.par
      ? `${level.par} ${level.par > 1 ? 'objets utilisés' : 'objet utilisé'} au plus`
      : 'Arriver au bout';
  }
  return [
    GOALS[level.goal],
    par,
    level.puzzle ? 'Sans une égratignure' : 'Sans perdre un radis',
  ];
}

export function starsFor(level, game) {
  const own = game.units.filter((u) => u.team === 0);
  const count = level.puzzle ? game.used : Math.ceil(game.turn / 2);
  return [
    true,
    count <= level.par,
    level.puzzle ? game.harm <= 0 : own.every((u) => u.hp > 0),
  ];
}
