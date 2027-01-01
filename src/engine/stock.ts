import { inkColours, itemIds, itemKinds, pageHeadings } from './items';
import type { Blessing, Item, ItemId, Lore } from './items';
import { terrainAt } from './level';
import { createStream, nextRandom, randomInt } from './rng';
import type { RngState } from './rng';
import type { Level } from './types';

/** How many things a newly made level holds. */
export const itemCount = (depth: number) => Math.min(10, 4 + Math.floor(depth / 2));

const shuffled = <Value>(values: readonly Value[], rng: RngState) => {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = randomInt(rng, 0, index + 1);
    const held = result[index];
    const swapped = result[other];
    if (held != null && swapped != null) {
      result[index] = swapped;
      result[other] = held;
    }
  }
  return result;
};

/**
 * Deals this run's looks to its inks and pages: which colour is which ink,
 * which heading which page. The seed alone decides, and nothing is known yet.
 */
export const createLore = (seed: number): Lore => {
  const rng = createStream(seed, 'lore');
  const colours = shuffled(inkColours, rng);
  const headings = shuffled(pageHeadings, rng);
  const looks: Lore['looks'] = {};
  itemIds.filter((id) => itemKinds[id].class === 'ink').forEach((id, index) => {
    looks[id] = colours[index];
  });
  itemIds.filter((id) => itemKinds[id].class === 'page').forEach((id, index) => {
    looks[id] = headings[index];
  });
  return { looks, known: {} };
};

/** One in ten things is blessed and three in twenty cursed. */
export const rollBlessing = (rng: RngState): Blessing => {
  const roll = nextRandom(rng);
  if (roll < 0.1) return 'blessed';
  return roll < 0.25 ? 'cursed' : 'uncursed';
};

// Most equipment is common. What isn't is likelier to be the worse for wear
// near the surface and likelier to be fine work further in.
const rollTier = (rng: RngState, depth: number) => {
  if (nextRandom(rng) < 0.5) return 0;
  const better = nextRandom(rng) < Math.min(0.75, 0.25 + depth * 0.05);
  let steps = 1;
  while (steps < 4 && nextRandom(rng) < 0.35) steps += 1;
  return better ? steps : -steps;
};

// The kinds that can turn up at a depth, and how likely each is for a role.
// Weights are counted in tenths so that the sums stay whole.
const kindsAt = (depth: number, favours: Record<string, number>, light = false) => {
  const kinds = itemIds.filter((id) => {
    const kind = itemKinds[id];
    return kind.weight > 0 && kind.minDepth <= depth && (!light || kind.class === 'ink' || kind.class === 'page');
  });
  const weightOf = (id: ItemId) => Math.round(itemKinds[id].weight * (favours[itemKinds[id].class] ?? 1) * 10);
  return { kinds, weightOf, total: kinds.reduce((sum, id) => sum + weightOf(id), 0) };
};

const rollKind = (rng: RngState, { kinds, weightOf, total }: ReturnType<typeof kindsAt>) => {
  let roll = randomInt(rng, 0, total);
  return kinds.find((id) => {
    roll -= weightOf(id);
    return roll < 0;
  });
};

const isEquipment = (kind: ItemId) => itemKinds[kind].class === 'weapon' || itemKinds[kind].class === 'armour';

/**
 * What a creature leaves behind on dying, when it leaves anything: a thing
 * such as the level itself might have held. From a `light` creature, too
 * small to carry much, it is only ever an ink or a page.
 */
export const rollDrop = (
  rng: RngState,
  depth: number,
  favours: Record<string, number> = {},
  light = false,
): Pick<Item, 'kind' | 'tier' | 'blessing'> | undefined => {
  const kind = rollKind(rng, kindsAt(depth, favours, light));
  if (kind == null) return undefined;
  return { kind, tier: isEquipment(kind) ? rollTier(rng, depth) : 0, blessing: rollBlessing(rng) };
};

/**
 * Scatters things over a newly made level. Where they lie follows from the
 * seed and the depth; what they are is tilted by the player's role, so two
 * roles on one seed walk the same halls and find different things. Each of
 * the level's `closets` holds something besides. Ids are counted up from
 * `firstId`.
 */
export const stockLevel = (
  seed: number,
  depth: number,
  level: Level,
  firstId: number,
  favours: Record<string, number> = {},
  closets: readonly { x: number; y: number }[] = [],
): Item[] => {
  const rng = createStream(seed, `items:${depth}`);
  // A role tilts what turns up toward its own kind of thing.
  const table = kindsAt(depth, favours);

  const open: number[] = [];
  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      if (terrainAt(level, x, y) === 'floor') open.push(y * level.width + x);
    }
  }

  const items: Item[] = [];
  const lay = (x: number, y: number) => {
    const kind = rollKind(rng, table);
    if (kind == null) return;
    items.push({
      id: firstId + items.length,
      kind,
      tier: isEquipment(kind) ? rollTier(rng, depth) : 0,
      blessing: rollBlessing(rng),
      x,
      y,
    });
  };
  for (let made = 0; made < itemCount(depth) && open.length > 0; made += 1) {
    const tile = open[randomInt(rng, 0, open.length)];
    if (tile != null) lay(tile % level.width, Math.floor(tile / level.width));
  }
  // A closet holds a thing, and one time in three another (NetHack's figure).
  closets.forEach(({ x, y }) => {
    lay(x, y);
    if (randomInt(rng, 0, 3) === 0) lay(x, y);
  });
  return items;
};
