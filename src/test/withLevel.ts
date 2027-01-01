import { attributeNames, getPlayer, letterFor, makeCreature, parseLevel, refreshSight, skillIds } from '../engine';
import type { Actor, Blessing, CarriedItem, CreatureId, GameState, Item, ItemId } from '../engine';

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

/**
 * Makes the player plain, so that a test's numbers don't depend on a race or
 * a role: nothing carried, no traits, no skill, every attribute ten, and 24
 * health. Barehanded, such a player does 1 to 4.
 */
export const makePlain = (state: GameState) => {
  const player = getPlayer(state);
  state.inventory = [];
  state.equipped = {};
  state.growth.traits = [];
  attributeNames.forEach((name) => {
    state.growth.attributes[name] = 10;
  });
  skillIds.forEach((id) => {
    state.growth.skills[id] = 0;
    state.growth.training[id] = 0;
  });
  player.speed = 100;
  player.hp = 24;
  player.maxHp = 24;
  return state;
};

/**
 * Swaps the game's level for one drawn in text, with a plain player at `x`,
 * `y` and nobody and nothing else on it.
 */
export const withLevel = (state: GameState, rows: readonly string[], x: number, y: number) => {
  state.level = parseLevel(rows);
  const player = getPlayer(makePlain(state));
  state.actors = [player];
  state.items = [];
  player.x = x;
  player.y = y;
  refreshSight(state);
  return state;
};

/** Puts a creature of a kind on the level, at full health and aware of the player, and returns it. */
export const addCreature = (state: GameState, kind: CreatureId, x: number, y: number): Actor => {
  const creature = makeCreature(state.nextActorId, kind, x, y);
  creature.readyAt = getPlayer(state).readyAt;
  creature.aware = true;
  state.nextActorId += 1;
  state.actors.push(creature);
  return creature;
};

type ItemOptions = { tier?: number; blessing?: Blessing } & Pick<Item, 'of' | 'died' | 'eaten'>;

const makeItem = (
  state: GameState, kind: ItemId, x: number, y: number, { tier = 0, blessing = 'uncursed', ...rest }: ItemOptions,
): Item => {
  const item: Item = { id: state.nextItemId, kind, tier, blessing, x, y, ...rest };
  state.nextItemId += 1;
  return item;
};

/** Lays a thing on the level and returns it. */
export const placeItem = (state: GameState, kind: ItemId, x: number, y: number, options: ItemOptions = {}): Item => {
  const item = makeItem(state, kind, x, y, options);
  state.items.push(item);
  return item;
};

/** Puts a thing in the player's pack, under the next free letter, and returns it. */
export const giveItem = (state: GameState, kind: ItemId, options: ItemOptions = {}): CarriedItem => {
  const player = getPlayer(state);
  const made = makeItem(state, kind, player.x, player.y, options);
  const item: CarriedItem = { ...made, letter: letterFor(state.inventory, made) ?? '?' };
  state.inventory.push(item);
  return item;
};
