import { itemLetters } from '../engine';
import type { ItemClass } from '../engine';
import { classOrder } from './gameStore';
import type { CarriedEntry, FloorEntry } from './gameStore';
import { floorVerbs, verbApplies } from './itemVerbs';
import type { ItemVerb } from './keyMap';

/** One line of a menu: a thing, and the key that chooses it. */
export type MenuEntry = {
  /** The key that chooses it, as `KeyboardEvent.key` gives it. */
  key: string;
  id: number;
  from: 'pack' | 'floor';
  name: string;
  count: number;
  /** The weight its name is set in. */
  weight: number;
  /** What is added after the name: that it is in hand, or worn. */
  note?: string;
  /** In a menu where several can be chosen, whether this one is. */
  ticked?: boolean;
};

export type MenuGroup = { heading: string; entries: readonly MenuEntry[] };

const classHeadings: Record<ItemClass, string> = {
  weapon: 'Weapons',
  armour: 'Armour',
  food: 'Food',
  ink: 'Inks',
  page: 'Pages',
  tool: 'Tools',
  charge: 'Charges',
  glyph: 'The glyph',
};

const slotNotes = { weapon: 'in hand', armour: 'worn' } as const;

/** The keys that choose what lies on the floor, where the pack's letters choose what is carried. */
export const floorKeys = '123456789';

// Entries under a heading for each kind of thing, in the order the entries came in.
const byClass = <Entry extends { class: ItemClass }>(
  entries: readonly Entry[], make: (entry: Entry, index: number) => MenuEntry,
): MenuGroup[] => {
  const groups: { heading: string; entries: MenuEntry[] }[] = [];
  entries.forEach((entry, index) => {
    const heading = classHeadings[entry.class];
    const group = groups.find((made) => made.heading === heading);
    if (group == null) groups.push({ heading, entries: [make(entry, index)] });
    else group.entries.push(make(entry, index));
  });
  return groups;
};

/** What is carried, under a heading for each kind of thing, each chosen by its letter. */
export const packGroups = (inventory: readonly CarriedEntry[]): MenuGroup[] =>
  byClass(inventory, (item) => ({
    key: item.letter,
    id: item.id,
    from: 'pack',
    name: item.name,
    count: item.count,
    weight: item.weight,
    note: item.slot == null ? undefined : slotNotes[item.slot],
  }));

/** What lies where the player stands, under one heading, each chosen by a digit. Only as many as there are digits. */
export const floorGroup = (floor: readonly FloorEntry[]): MenuGroup[] => {
  const entries = floor.slice(0, floorKeys.length).map((item, index): MenuEntry => ({
    key: floorKeys.charAt(index),
    id: item.id,
    from: 'floor',
    name: item.name,
    count: item.count,
    weight: item.weight,
  }));
  return entries.length === 0 ? [] : [{ heading: 'On the floor', entries }];
};

/** A pile to pick from, by kind of thing as the pack is: each under a letter of its own, ticked or not. */
export const pileGroups = (floor: readonly FloorEntry[], ticked: readonly number[]): MenuGroup[] =>
  byClass([...floor].sort((a, b) => classOrder.indexOf(a.class) - classOrder.indexOf(b.class)).slice(0, itemLetters.length), (item, index) => ({
    key: itemLetters.charAt(index),
    id: item.id,
    from: 'floor',
    name: item.name,
    count: item.count,
    weight: item.weight,
    ticked: ticked.includes(item.id),
  }));

/** The key that chooses nothing at all: to wield it is to put the weapon away, as in NetHack. */
export const nothingKey = '-';

// Going unarmed, offered first to someone with a weapon in hand. The entry names the weapon that would be put away.
const bareHands = (inventory: readonly CarriedEntry[]): MenuGroup[] => {
  const inHand = inventory.find((item) => item.slot === 'weapon');
  if (inHand == null) return [];
  return [{ heading: 'Unarmed', entries: [{ key: nothingKey, id: inHand.id, from: 'pack', name: 'bare hands', count: 1, weight: 400 }] }];
};

/**
 * What a verb can be given: the things it suits, or with `all` everything
 * carried. What lies on the floor is offered to the verbs that take it, and
 * wielding is offered bare hands first.
 */
export const verbGroups = (
  verb: ItemVerb, inventory: readonly CarriedEntry[], floor: readonly FloorEntry[], all = false,
): MenuGroup[] => [
  ...(verb === 'wield' ? bareHands(inventory) : []),
  ...packGroups(inventory.filter((item) => all || verbApplies(verb, item))),
  ...(floorVerbs.includes(verb) ? floorGroup(floor.filter((item) => verbApplies(verb, item))) : []),
];

/** The entry a key chooses, if it chooses one. */
export const entryFor = (groups: readonly MenuGroup[], key: string) =>
  groups.flatMap((group) => group.entries).find((entry) => entry.key === key);
