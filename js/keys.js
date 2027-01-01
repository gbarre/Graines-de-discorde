// Keyboard and mouse reminders, shown to players who have them.
const ARTILLERY = [
  ['← →', 'Marcher'],
  ['↑ ↓', 'Viser'],
  ['Entrée', 'Sauter, ou planer avec le pissenlit'],
  ['Espace', 'Maintenir pour doser, relâcher pour tirer'],
  ['Tab', 'Ouvrir l’arsenal'],
  ['1 … 0', 'Choisir une arme'],
  ['F', 'Régler la mèche'],
  ['V', 'Passer de la 2D à la 2,5D'],
  ['Échap', 'Pause'],
  ['Souris', 'Glisser depuis son légume pour viser, ailleurs pour déplacer la vue'],
  ['Molette', 'Zoomer'],
];

const EVACUATION = [
  ['1 … 6', 'Choisir un métier'],
  ['Clic', 'Donner ce métier à une pousse'],
  ['Espace', 'Figer ou relancer le temps'],
  ['Flèches', 'Déplacer la vue'],
  ['Molette', 'Zoomer'],
  ['F', 'Accélérer'],
  ['R', 'Recommencer'],
  ['V', 'Passer de la 2D à la 2,5D'],
  ['Échap', 'Menu'],
];

const row = ([key, text]) => `<li><kbd>${key}</kbd><span>${text}</span></li>`;

export function keyList(evacuation, story) {
  if (evacuation) return EVACUATION.map(row).join('');
  const list = ARTILLERY.slice();
  if (story) list.splice(8, 0, ['R', 'Recommencer le niveau']);
  return list.map(row).join('');
}

// Short version, shown under the message while time is frozen.
export const frozenKeys = [
  ['Espace', 'relancer'], ['1 … 6', 'métier'], ['Flèches', 'vue'],
  ['R', 'recommencer'], ['Échap', 'menu'],
].map(([key, text]) => `<span><kbd>${key}</kbd> ${text}</span>`).join('');
