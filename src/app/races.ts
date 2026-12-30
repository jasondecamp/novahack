/** The letter each race's player wears on the map (docs/PLAN.md, "Races"). */
export const raceGlyphs = {
  Human: '@',
  Draconian: 'D',
  Xeno: 'X',
  Revenant: 'R',
  Automaton: 'A',
} as const;

export type RaceName = keyof typeof raceGlyphs;

export const raceNames = Object.keys(raceGlyphs) as RaceName[];
