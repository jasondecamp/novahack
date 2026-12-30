import { creatureKinds, getPlayer, parseLevel, refreshSight } from '../engine';
import type { Actor, CreatureId, GameState } from '../engine';

/** A plain room for tests that need to know exactly where the walls are. */
export const testRoom: readonly string[] = [
  '########################',
  '#......................#',
  '#......................#',
  '#.....##...............#',
  '#.....##.......#####...#',
  '#..............#...#...#',
  '#.<............#.>.#...#',
  '#..............#####...#',
  '#......................#',
  '########################',
];

/** Swaps the game's level for one drawn in text, with the player at `x`, `y` and nobody else on it. */
export const withLevel = (state: GameState, rows: readonly string[], x: number, y: number) => {
  state.level = parseLevel(rows);
  const player = getPlayer(state);
  state.actors = [player];
  player.x = x;
  player.y = y;
  refreshSight(state);
  return state;
};

/** Puts a creature of a kind on the level, at full health, and returns it. */
export const addCreature = (state: GameState, kind: CreatureId, x: number, y: number): Actor => {
  const row = creatureKinds[kind];
  const creature: Actor = {
    id: state.nextActorId,
    kind,
    glyph: row.glyph,
    x,
    y,
    speed: row.speed,
    readyAt: getPlayer(state).readyAt,
    hp: row.hp,
    maxHp: row.hp,
    provoked: false,
  };
  state.nextActorId += 1;
  state.actors.push(creature);
  return creature;
};
