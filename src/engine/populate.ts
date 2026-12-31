import { creatureIds, creatureKinds } from './creatures';
import type { CreatureId } from './creatures';
import { lastDepth } from './generate';
import { terrainAt } from './level';
import { createStream, randomInt } from './rng';
import type { StreamName } from './rng';
import type { Actor, Level } from './types';

/** How many creatures a newly made level holds. */
export const creatureCount = (depth: number) => Math.min(14, 3 + depth);

/** No creature starts closer to the stairs up than this, so arriving is never an ambush. */
const clearance = 6;

/** A creature of a kind, at full health, standing on a tile. */
export const makeCreature = (id: number, kind: CreatureId, x: number, y: number): Actor => {
  const row = creatureKinds[kind];
  return {
    id,
    kind,
    glyph: row.glyph,
    x,
    y,
    speed: row.speed,
    readyAt: 0,
    hp: row.hp,
    maxHp: row.hp,
    provoked: false,
    aware: false,
  };
};

type Populate = {
  seed: number;
  depth: number;
  level: Level;
  /** The stairs up, which creatures are kept clear of. */
  startX: number;
  startY: number;
  /** A tile in the far room, where the guardian stands on the last level. */
  farX: number;
  farY: number;
  firstId: number;
  /** Which stream to draw from: a level is filled once when it is made, and again if the glyph is taken. */
  stream?: StreamName;
  /** Tiles that are already taken. */
  taken?: readonly { x: number; y: number }[];
};

/**
 * Fills a level with creatures. What it holds follows from the seed and the
 * depth alone, as the layout does, so a level is the same whenever and
 * however it is reached. Ids are counted up from `firstId`. On the last
 * level the Atrament stands in the far room.
 */
export const populateLevel = ({
  seed, depth, level, startX, startY, farX, farY, firstId, stream = `content:${depth}`, taken = [],
}: Populate): Actor[] => {
  const rng = createStream(seed, stream);
  const kinds = creatureIds.filter((id) => creatureKinds[id].weight > 0 && creatureKinds[id].minDepth <= depth);
  const total = kinds.reduce((sum, id) => sum + creatureKinds[id].weight, 0);
  const guarded = depth === lastDepth && stream === `content:${depth}`;

  const open: number[] = [];
  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      const far = Math.max(Math.abs(x - startX), Math.abs(y - startY)) >= clearance;
      const free = !taken.some((tile) => tile.x === x && tile.y === y) && !(guarded && x === farX && y === farY);
      if (far && free && terrainAt(level, x, y) === 'floor') open.push(y * level.width + x);
    }
  }

  const actors: Actor[] = [];
  if (guarded) actors.push(makeCreature(firstId, 'atrament', farX, farY));
  for (let made = 0; made < creatureCount(depth) && open.length > 0 && total > 0; made += 1) {
    let roll = randomInt(rng, 0, total);
    const id = kinds.find((kind) => {
      roll -= creatureKinds[kind].weight;
      return roll < 0;
    });
    const [tile] = open.splice(randomInt(rng, 0, open.length), 1);
    if (id == null || tile == null) continue;
    actors.push(makeCreature(firstId + actors.length, id, tile % level.width, Math.floor(tile / level.width)));
  }
  return actors;
};
