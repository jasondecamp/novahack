// @vitest-environment node
import {
  attributeNames, defaultCharacter, experienceFor, healthAt, levelFor, pointsPlaced, pointsToPlace, raceIds, races,
  roleIds, roles, skillIds, startingAttributes, startingSkills, trainingFor,
} from './character';
import type { Character } from './character';
import { creatureKinds } from './creatures';
import { createGame, fighting, getPlayer, sightReach, step } from './game';
import { itemKinds } from './items';
import type { Command } from './types';

const as = (race: Character['race'], role: Character['role'], placed: Character['placed'] = {}): Character =>
  ({ ...defaultCharacter, race, role, placed });
const waits = (count: number): Command[] => Array.from({ length: count }, () => ({ type: 'wait' }));

describe('starting attributes', () => {
  it('are ten each, leaned by race and role', () => {
    expect(startingAttributes(as('human', 'vanguard'))).toEqual({
      strength: 12, dexterity: 10, constitution: 11, intelligence: 10, wisdom: 10, charisma: 10,
    });
    expect(startingAttributes(as('automaton', 'sneak'))).toEqual({
      strength: 11, dexterity: 10, constitution: 12, intelligence: 10, wisdom: 10, charisma: 10,
    });
  });

  it('take the points the player places, and no more than there are', () => {
    const placed = { strength: 4, dexterity: 2 };
    expect(pointsPlaced(placed)).toBe(pointsToPlace);
    expect(startingAttributes(as('human', 'vanguard', placed))).toMatchObject({ strength: 16, dexterity: 12 });
    const greedy = startingAttributes(as('human', 'vanguard', { strength: 5, charisma: 5 }));
    expect(greedy).toMatchObject({ strength: 17, charisma: 11 });
  });

  it('never pass eighteen, and ignore points taken away', () => {
    expect(startingAttributes(as('draconian', 'vanguard', { strength: 6 })).strength).toBe(18);
    expect(startingAttributes(as('human', 'vanguard', { strength: -3 })).strength).toBe(12);
  });
});

describe('the tables', () => {
  it('give every race a letter of its own and traits that exist', () => {
    const glyphs = raceIds.map((id) => races[id].glyph);
    expect(new Set(glyphs).size).toBe(raceIds.length);
    raceIds.forEach((id) => expect(races[id].traits.length).toBeGreaterThan(0));
  });

  it('give every role a kit of real things, and caps no lower than where it starts', () => {
    roleIds.forEach((id) => {
      roles[id].kit.forEach((entry) => expect(itemKinds).toHaveProperty(entry.kind));
      const start = startingSkills(id);
      skillIds.forEach((skill) => expect(roles[id].caps[skill]).toBeGreaterThanOrEqual(start[skill]));
    });
  });

  it('give every shapeshifter shapes that are real creatures', () => {
    Object.values(creatureKinds).forEach((kind) => {
      ('shifts' in kind ? kind.shifts : []).forEach((form) => expect(creatureKinds).toHaveProperty(form));
    });
  });

  it('count experience and training by the square', () => {
    expect([1, 2, 3, 4].map(experienceFor)).toEqual([0, 20, 80, 180]);
    expect([0, 19, 20, 79, 80, 1e9].map(levelFor)).toEqual([1, 1, 2, 2, 3, 30]);
    expect([1, 2, 3].map(trainingFor)).toEqual([25, 100, 225]);
  });

  it('give more health for constitution, for level, and for being sturdy', () => {
    const attributes = startingAttributes(as('human', 'vanguard'));
    expect(healthAt(attributes, 1, [])).toBe(22);
    expect(healthAt(attributes, 3, [])).toBe(28);
    expect(healthAt(attributes, 1, ['sturdy'])).toBe(28);
    expect(healthAt({ ...attributes, constitution: 16 }, 2, [])).toBe(38);
  });
});

describe('a new character', () => {
  it('wears the letter of their race and starts with the kit of their role, in use', () => {
    const state = createGame({ seed: 4, character: as('xeno', 'sneak') });
    expect(getPlayer(state).glyph).toBe('X');
    expect(state.inventory.map((item) => [item.letter, item.kind])).toEqual([
      ['a', 'dagger'], ['b', 'paddedJacket'], ['c', 'pageOfPassage'], ['d', 'ration'],
    ]);
    expect(state.equipped).toEqual({ weapon: state.inventory[0]?.id, armour: state.inventory[1]?.id });
    expect(state.growth.skills).toMatchObject({ stealth: 1, blades: 1, armour: 0 });
    expect(new Set([...state.items, ...state.inventory].map((item) => item.id)).size).toBe(state.items.length + 4);
  });

  it('is the same every time for the same seed and choices, and differs by role in what the level holds', () => {
    expect(createGame({ seed: 4, character: as('xeno', 'sneak') })).toEqual(createGame({ seed: 4, character: as('xeno', 'sneak') }));
    const vanguard = createGame({ seed: 4, character: as('human', 'vanguard') });
    const sneak = createGame({ seed: 4, character: as('human', 'sneak') });
    expect(sneak.level.terrain).toEqual(vanguard.level.terrain);
    expect(sneak.items.map((item) => [item.x, item.y])).toEqual(vanguard.items.map((item) => [item.x, item.y]));
    const kinds = (seedCount: number, role: Character['role']) => Array.from({ length: seedCount }, (_, seed) =>
      createGame({ seed, character: as('human', role) }).items.map((item) => itemKinds[item.kind].class)).flat();
    const armed = (classes: string[]) => classes.filter((itemClass) => itemClass === 'weapon' || itemClass === 'armour').length;
    expect(armed(kinds(60, 'vanguard'))).toBeGreaterThan(armed(kinds(60, 'sneak')));
  });

  it('fights by their attributes, their skill, and what they hold', () => {
    const vanguard = createGame({ seed: 4, character: as('human', 'vanguard') });
    // A short sword does 3 to 7; strength 12 adds one, and basic skill with blades another.
    expect(fighting(vanguard, getPlayer(vanguard))).toEqual({ damage: [5, 9], accuracy: 3, evasion: 5 });
    const breacher = createGame({ seed: 4, character: as('human', 'breacher') });
    // Bare hands at basic skill do 2 to 6; strength 11 adds nothing.
    expect(fighting(breacher, getPlayer(breacher))).toEqual({ damage: [2, 6], accuracy: 3, evasion: 2 });
  });

  it('carries the traits of their race into play', () => {
    const health = (race: Character['race']) => getPlayer(createGame({ seed: 4, character: as(race, 'vanguard') })).maxHp;
    expect(health('automaton')).toBe(health('human') + 6 + 4);
    expect(getPlayer(createGame({ seed: 4, character: as('automaton', 'vanguard') })).speed).toBe(85);
    expect(sightReach(createGame({ seed: 4, character: as('xeno', 'vanguard') }))).toBe(10);
    expect(sightReach(createGame({ seed: 4, character: as('human', 'vanguard') }))).toBe(8);

    const evasion = (race: Character['race']) => {
      const state = createGame({ seed: 4, character: as(race, 'breacher') });
      return fighting(state, getPlayer(state)).evasion;
    };
    expect(evasion('draconian')).toBe(evasion('human') + 1 - 1);
    expect(evasion('xeno')).toBe(evasion('human') - 1);
  });

  it('mends by their traits: twice as fast, half as fast, or not at all', () => {
    const mendedIn = (race: Character['race']) => {
      const state = createGame({ seed: 4, character: as(race, 'vanguard') });
      state.actors = [getPlayer(state)];
      getPlayer(state).hp = 1;
      waits(40).forEach((command) => step(state, command));
      return getPlayer(state).hp - 1;
    };
    expect(mendedIn('human')).toBe(8);
    expect(mendedIn('draconian')).toBe(2);
    expect(mendedIn('revenant')).toBe(0);
  });

  it('places no more points than there are attributes to hold them', () => {
    const everything = Object.fromEntries(attributeNames.map((name) => [name, 9]));
    const total = Object.values(startingAttributes(as('human', 'vanguard', everything))).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(63 + pointsToPlace);
  });
});
