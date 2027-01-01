import { creatureIds, creatureKinds, toughnessRange } from './creatures';
import type { CreatureId, CreatureKind } from './creatures';
import { lastDepth } from './generate';
import { isVisible, terrainAt } from './level';
import { createStream, nextRandom, randomInt } from './rng';
import type { RngState, StreamName } from './rng';
import type { Actor, Level } from './types';

/**
 * How many times a newly made level is given a creature. A kind that keeps
 * company comes as several, so a level holds at least this many.
 */
export const creatureCount = (depth: number) => Math.min(16, 4 + Math.floor(depth * 1.5));

/** The members of a pack start within this many tiles of the first. */
const packSpread = 2;

/** No creature starts closer to the stairs up than this, so arriving is never an ambush. */
const clearance = 6;

/** The share of a new level's creatures that are asleep when the player first comes to it. */
const asleepShare = 0.5;

/** A creature of a kind, at full health and awake, standing on a tile. */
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
    asleep: false,
  };
};

/**
 * The kinds that can turn up on a level for a player of a level, by how
 * tough they are. If nothing is within the range, the weakest kinds are.
 */
export const kindsFor = (depth: number, playerLevel: number): CreatureId[] => {
  const { least, most } = toughnessRange(depth, playerLevel);
  const placed = creatureIds.filter((id) => creatureKinds[id].weight > 0);
  const fitting = placed.filter((id) => creatureKinds[id].toughness >= least && creatureKinds[id].toughness <= most);
  if (fitting.length > 0) return fitting;
  const weakest = Math.min(...placed.map((id) => creatureKinds[id].toughness));
  return placed.filter((id) => creatureKinds[id].toughness === weakest);
};

// Places one roll's worth of creatures: one of a kind chosen by how common
// it is, and its company if it keeps any. `open` is the tiles still free,
// and loses the ones taken.
const placeRoll = (rng: RngState, kinds: readonly CreatureId[], open: number[], width: number, firstId: number): Actor[] => {
  const total = kinds.reduce((sum, id) => sum + creatureKinds[id].weight, 0);
  if (total <= 0 || open.length === 0) return [];
  let roll = randomInt(rng, 0, total);
  const id = kinds.find((kind) => {
    roll -= creatureKinds[kind].weight;
    return roll < 0;
  });
  const [tile] = open.splice(randomInt(rng, 0, open.length), 1);
  if (id == null || tile == null) return [];
  const x = tile % width;
  const y = Math.floor(tile / width);
  const made = [makeCreature(firstId, id, x, y)];

  const { pack }: CreatureKind = creatureKinds[id];
  const others = pack == null ? 0 : randomInt(rng, pack[0], pack[1] + 1) - 1;
  for (let joined = 0; joined < others; joined += 1) {
    const near = open.filter((other) => (
      Math.max(Math.abs((other % width) - x), Math.abs(Math.floor(other / width) - y)) <= packSpread
    ));
    const beside = near[randomInt(rng, 0, near.length)];
    if (beside == null) break;
    open.splice(open.indexOf(beside), 1);
    made.push(makeCreature(firstId + made.length, id, beside % width, Math.floor(beside / width)));
  }
  return made;
};

type Populate = {
  seed: number;
  depth: number;
  /** The player's level of experience, which with the depth decides how tough the creatures are. */
  playerLevel: number;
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
 * Fills a level with creatures. What it holds follows from the seed, the
 * depth, and the player's level on first coming to it. Ids are counted up
 * from `firstId`. Half of a new level's creatures are asleep; those that
 * come when the glyph is taken are all awake. On the last level the
 * Atrament stands in the far room, awake.
 */
export const populateLevel = ({
  seed, depth, playerLevel, level, startX, startY, farX, farY, firstId, stream = `content:${depth}`, taken = [],
}: Populate): Actor[] => {
  const rng = createStream(seed, stream);
  const kinds = kindsFor(depth, playerLevel);
  const first = stream === `content:${depth}`;
  const guarded = depth === lastDepth && first;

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
  for (let rolled = 0; rolled < creatureCount(depth); rolled += 1) {
    const made = placeRoll(rng, kinds, open, level.width, firstId + actors.length);
    // A pack sleeps or wakes together.
    const asleep = first && nextRandom(rng) < asleepShare;
    made.forEach((creature) => {
      creature.asleep = asleep;
    });
    actors.push(...made);
  }
  return actors;
};

type Spawn = {
  /** The stream to draw from: play's, since when one comes depends on what the player does. */
  rng: RngState;
  depth: number;
  playerLevel: number;
  level: Level;
  taken: readonly { x: number; y: number }[];
  firstId: number;
};

/**
 * A creature, with its company if it keeps any, come to the level while the
 * player is on it: awake, and somewhere the player can't see.
 */
export const spawnCreature = ({ rng, depth, playerLevel, level, taken, firstId }: Spawn): Actor[] => {
  const open: number[] = [];
  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      if (terrainAt(level, x, y) !== 'floor' || isVisible(level, x, y)) continue;
      if (!taken.some((tile) => tile.x === x && tile.y === y)) open.push(y * level.width + x);
    }
  }
  return placeRoll(rng, kindsFor(depth, playerLevel), open, level.width, firstId);
};
