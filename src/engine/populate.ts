import { creatureIds, creatureKinds } from './creatures';
import { terrainAt } from './level';
import { createStream, randomInt } from './rng';
import type { Actor, Level } from './types';

/** How many creatures a newly made level holds. */
export const creatureCount = (depth: number) => Math.min(14, 3 + depth);

/** No creature starts closer to the stairs up than this, so arriving is never an ambush. */
const clearance = 6;

/**
 * Fills a newly made level with creatures. What it holds follows from the
 * seed and the depth alone, as the layout does, so a level is the same
 * whenever and however it is reached. Ids are counted up from `firstId`.
 */
export const populateLevel = (
  seed: number,
  depth: number,
  level: Level,
  startX: number,
  startY: number,
  firstId: number,
): Actor[] => {
  const rng = createStream(seed, `content:${depth}`);
  const kinds = creatureIds.filter((id) => creatureKinds[id].minDepth <= depth);
  const total = kinds.reduce((sum, id) => sum + creatureKinds[id].weight, 0);

  const open: number[] = [];
  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      const far = Math.max(Math.abs(x - startX), Math.abs(y - startY)) >= clearance;
      if (far && terrainAt(level, x, y) === 'floor') open.push(y * level.width + x);
    }
  }

  const actors: Actor[] = [];
  for (let made = 0; made < creatureCount(depth) && open.length > 0 && total > 0; made += 1) {
    let roll = randomInt(rng, 0, total);
    const id = kinds.find((kind) => {
      roll -= creatureKinds[kind].weight;
      return roll < 0;
    });
    const [tile] = open.splice(randomInt(rng, 0, open.length), 1);
    if (id == null || tile == null) continue;
    const kind = creatureKinds[id];
    actors.push({
      id: firstId + actors.length,
      kind: id,
      glyph: kind.glyph,
      x: tile % level.width,
      y: Math.floor(tile / level.width),
      speed: kind.speed,
      readyAt: 0,
      hp: kind.hp,
      maxHp: kind.hp,
      provoked: false,
    });
  }
  return actors;
};
