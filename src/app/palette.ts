/** A colour as it is drawn on the void's paper and on a branch's dark ground. */
type Grounded<Colours> = { paper: Colours; dark: Colours };

/**
 * The player's letter, by role: a fill and an outline, each in a variant for
 * either ground so it keeps its contrast (docs/PLAN.md, "Role colours").
 * Provisional, and expected to be tuned.
 */
export const roleColours = {
  Vanguard: { paper: { fill: '#2c5d99', outline: '#8a5f00' }, dark: { fill: '#7fb2e8', outline: '#f0c24a' } },
  Marksman: { paper: { fill: '#4c7a2e', outline: '#5e3f22' }, dark: { fill: '#9fd07a', outline: '#d3a674' } },
  Sage: { paper: { fill: '#6a35b8', outline: '#0b6b77' }, dark: { fill: '#b99af0', outline: '#5fd6e3' } },
  Cleric: { paper: { fill: '#fbfaf5', outline: '#a1281f' }, dark: { fill: '#ffffff', outline: '#ff7a6e' } },
  Sneak: { paper: { fill: '#5d6875', outline: '#1b2440' }, dark: { fill: '#aab4c0', outline: '#7f95dc' } },
  Breacher: { paper: { fill: '#c8321f', outline: '#3a2a00' }, dark: { fill: '#ff4545', outline: '#ffc94a' } },
  Wrangler: { paper: { fill: '#8f4f28', outline: '#2f4d1f' }, dark: { fill: '#d08a5a', outline: '#9cc47a' } },
} as const satisfies Record<string, Grounded<{ fill: string; outline: string }>>;

/**
 * The ring of light under the player: their god's colour. A player with no
 * god has a colour of their own, the void's graphite and bone.
 */
export const ringColours = {
  'No god': { paper: '#55524c', dark: '#e9e6dc' },
  Aelthara: { paper: '#a8850f', dark: '#e8c547' },
  Zenaris: { paper: '#0e8fa0', dark: '#4fd8ea' },
  Morrowgast: { paper: '#a11d16', dark: '#ff5548' },
  Corvane: { paper: '#c06a10', dark: '#ffa53d' },
  Harkwright: { paper: '#7d6a4a', dark: '#c9b08a' },
} as const satisfies Record<string, Grounded<string>>;

export type RoleName = keyof typeof roleColours;
export type GodName = keyof typeof ringColours;

export const roleNames = Object.keys(roleColours) as RoleName[];
export const godNames = Object.keys(ringColours) as GodName[];
