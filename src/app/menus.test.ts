// @vitest-environment node
import type { CarriedEntry, FloorEntry } from './gameStore';
import {
  entryFor, floorGroup, growCount, packGroups, pileGroups, regards, tickEntry, tickWhere, tickedIds, verbGroups,
} from './menus';

const carried = (letter: string, name: string, itemClass: CarriedEntry['class'], slot?: CarriedEntry['slot']): CarriedEntry => ({
  id: letter.charCodeAt(0), letter, name, kind: 'dagger', class: itemClass, slot, weight: 400, count: 1, ids: [letter.charCodeAt(0)], blessing: undefined,
});

const lying = (id: number, name: string, itemClass: FloorEntry['class'], count = 1, blessing?: FloorEntry['blessing']): FloorEntry => ({
  id, ids: Array.from({ length: count }, (_, index) => id + index * 100), name, kind: 'dagger', class: itemClass, weight: 400, count, blessing,
});

const pack = [
  carried('c', 'dagger', 'weapon', 'weapon'),
  carried('a', 'mace', 'weapon'),
  carried('b', 'red ink', 'ink'),
];
const floor = [lying(2, 'blue ink', 'ink', 2), lying(1, 'club', 'weapon'), lying(3, 'torn page', 'page')];

const keys = (groups: ReturnType<typeof packGroups>) =>
  groups.map((group) => `${group.heading}: ${group.entries.map((entry) => entry.key).join('')}`);

describe('menus', () => {
  it('lists the pack under a heading for each kind of thing, by letter, noting what is in use', () => {
    const groups = packGroups(pack);
    expect(keys(groups)).toEqual(['Weapons: ca', 'Inks: b']);
    expect(groups[0]?.entries[0]).toMatchObject({ name: 'dagger', note: 'in hand', from: 'pack' });
    expect(groups[0]?.entries[1]?.note).toBeUndefined();
  });

  it('lists the floor under one heading, by number, and only as many as there are numbers', () => {
    expect(keys(floorGroup(floor))).toEqual(['On the floor: 123']);
    expect(floorGroup(floor)[0]?.entries[0]?.name).toBe('blue ink');
    expect(floorGroup([])).toEqual([]);
    const heap = Array.from({ length: 12 }, (_, index) => lying(index, `thing ${index}`, 'weapon'));
    expect(floorGroup(heap)[0]?.entries).toHaveLength(9);
  });

  it('lists a pile by kind, by letters of its own in the order shown, with what is ticked', () => {
    const groups = pileGroups(floor, [{ id: 2 }]);
    expect(keys(groups)).toEqual(['Weapons: a', 'Inks: b', 'Pages: c']);
    expect(groups.flatMap((group) => group.entries).map((entry) => entry.name)).toEqual(['club', 'blue ink', 'torn page']);
    expect(groups.flatMap((group) => group.entries).map((entry) => entry.ticked)).toEqual([false, true, false]);
  });

  it('offers a verb what suits it, the floor included only for the verbs that take it', () => {
    expect(keys(verbGroups('drink', pack, floor))).toEqual(['Inks: b', 'On the floor: 1']);
    expect(verbGroups('drink', pack, floor)[1]?.entries[0]).toMatchObject({ id: 2, count: 2 });
    // What is in hand is not offered to be wielded again.
    expect(keys(verbGroups('wield', pack, floor))).toEqual(['Unarmed: -', 'Weapons: a', 'On the floor: 1']);
    // Bare hands are offered first to someone armed, naming the weapon to put away, and not to someone who isn't.
    expect(verbGroups('wield', pack, floor)[0]?.entries[0]).toMatchObject({ name: 'bare hands', id: 'c'.charCodeAt(0) });
    expect(keys(verbGroups('wield', pack.slice(1), []))).toEqual(['Weapons: a']);
    expect(keys(verbGroups('drop', pack, floor))).toEqual(['Weapons: ca', 'Inks: b']);
    expect(keys(verbGroups('takeOff', pack, floor))).toEqual(['Weapons: c']);
    expect(verbGroups('read', pack, [])).toEqual([]);
  });

  it('offers a verb everything carried when asked, and still only what suits of the floor', () => {
    expect(keys(verbGroups('drink', pack, floor, true))).toEqual(['Weapons: ca', 'Inks: b', 'On the floor: 1']);
  });

  it('finds the entry a key chooses', () => {
    const groups = verbGroups('drink', pack, floor);
    expect(entryFor(groups, 'b')?.name).toBe('red ink');
    expect(entryFor(groups, '1')?.name).toBe('blue ink');
    expect(entryFor(groups, 'z')).toBeUndefined();
  });

  it('ticks a line and clears it, or ticks as many of a stack as the number typed, and no more than there are', () => {
    const stack = { id: 2, count: 6 };
    expect(tickEntry([], stack)).toEqual([{ id: 2 }]);
    expect(tickEntry([{ id: 2 }, { id: 1 }], stack)).toEqual([{ id: 1 }]);
    expect(tickEntry([], stack, 4)).toEqual([{ id: 2, count: 4 }]);
    expect(tickEntry([{ id: 2, count: 4 }], stack, 8)).toEqual([{ id: 2 }]);
  });

  it('ticks every line the gods regard one way, and names one id for each thing ticked', () => {
    const heap = [lying(1, 'club', 'weapon', 1, 'cursed'), lying(2, 'blue ink', 'ink', 3), lying(3, 'mace', 'weapon', 1, 'cursed')];
    const suits = (key: string) => regards.find((regard) => regard.key === key)?.suits ?? (() => false);
    expect(tickWhere([{ id: 2, count: 2 }], heap, suits('C'))).toEqual([{ id: 2, count: 2 }, { id: 1 }, { id: 3 }]);
    expect(tickWhere([], heap, suits('X'))).toEqual([{ id: 2 }]);
    expect(tickWhere([], heap, suits('B'))).toEqual([]);
    expect(tickedIds([{ id: 2, count: 2 }, { id: 3 }], heap)).toEqual([2, 102, 3]);
    expect(tickedIds([{ id: 2 }], heap)).toEqual([2, 102, 202]);
  });

  it('makes a number of the digits typed, and none of nought', () => {
    expect(growCount(undefined, '8')).toBe(8);
    expect(growCount(8, '0')).toBe(80);
    expect(growCount(undefined, '0')).toBeUndefined();
    expect(growCount(9999, '9')).toBe(9999);
  });
});
