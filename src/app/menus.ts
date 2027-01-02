import { itemLetters } from '../engine';
import type { ItemClass } from '../engine';
import { classOrder } from './gameStore';
import type { CarriedEntry, FloorEntry } from './gameStore';
import { floorVerbs, verbApplies } from './itemVerbs';
import type { Tick } from './itemVerbs';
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
  /** How many of a ticked stack are chosen, if not all of them. */
  part?: number;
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

// Whether an entry is ticked, and how much of it.
const tickOf = (ticked: readonly Tick[], id: number) => {
  const tick = ticked.find((made) => made.id === id);
  return { ticked: tick != null, part: tick?.count };
};

/** What is carried, under a heading for each kind of thing, each chosen by its letter. With `ticked`, several can be chosen. */
export const packGroups = (inventory: readonly CarriedEntry[], ticked?: readonly Tick[]): MenuGroup[] =>
  byClass(inventory, (item) => ({
    ...(ticked == null ? {} : tickOf(ticked, item.id)),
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
export const pileGroups = (floor: readonly FloorEntry[], ticked: readonly Tick[]): MenuGroup[] =>
  byClass([...floor].sort((a, b) => classOrder.indexOf(a.class) - classOrder.indexOf(b.class)).slice(0, itemLetters.length), (item, index) => ({
    key: itemLetters.charAt(index),
    id: item.id,
    from: 'floor',
    name: item.name,
    count: item.count,
    weight: item.weight,
    ...tickOf(ticked, item.id),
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

/** A line several can be chosen from: a stack carried, or one lying underfoot. */
type Stack = Pick<FloorEntry, 'id' | 'ids' | 'count' | 'blessing'>;

/**
 * The ticks after a line is chosen. With a number typed first, that many of
 * the stack are ticked, or all of it if there are no more than that; without
 * one, the line is ticked if it was not and cleared if it was.
 */
export const tickEntry = (ticked: readonly Tick[], entry: Pick<Stack, 'id' | 'count'>, count?: number): Tick[] => {
  const others = ticked.filter((tick) => tick.id !== entry.id);
  if (count == null) return others.length < ticked.length ? others : [...others, { id: entry.id }];
  return [...others, count < entry.count ? { id: entry.id, count } : { id: entry.id }];
};

/** The ways to tick many lines at once by how the gods regard them, as in NetHack: what is known blessed, cursed, or neither, and what is not known. */
export const regards = [
  { key: 'B', does: 'blessed', suits: (entry: Stack) => entry.blessing === 'blessed' },
  { key: 'C', does: 'cursed', suits: (entry: Stack) => entry.blessing === 'cursed' },
  { key: 'U', does: 'uncursed', suits: (entry: Stack) => entry.blessing === 'uncursed' },
  { key: 'X', does: 'unknown', suits: (entry: Stack) => entry.blessing == null },
] as const;

/** The ticks with every line that suits added, whole. */
export const tickWhere = (ticked: readonly Tick[], entries: readonly Stack[], suits: (entry: Stack) => boolean): Tick[] => {
  const added = entries.filter(suits).map((entry) => entry.id);
  return [...ticked.filter((tick) => !added.includes(tick.id)), ...added.map((id) => ({ id }))];
};

/** The things the ticks stand for, one id each: as many of each stack as its tick says. */
export const tickedIds = (ticked: readonly Tick[], entries: readonly Stack[]): number[] =>
  entries.flatMap((entry) => {
    const tick = ticked.find((made) => made.id === entry.id);
    return tick == null ? [] : entry.ids.slice(0, tick.count ?? entry.ids.length);
  });

/** The largest number that can be typed before a command. */
const countLimit = 9999;

/** A number being typed, with one more digit on the end. Nought alone is no number at all. */
export const growCount = (count: number | undefined, digit: string): number | undefined => {
  const next = Math.min(countLimit, (count ?? 0) * 10 + Number(digit));
  return next === 0 ? undefined : next;
};
