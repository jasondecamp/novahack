import type { ItemClass, ItemId } from '../engine';
import type { ItemVerb } from './keyMap';

/** Whether a verb can be applied to a thing: one the player carries, or one lying where they stand. */
export const verbApplies = (verb: ItemVerb, item: { class: ItemClass; kind: ItemId; slot?: 'weapon' | 'armour' }) => {
  switch (verb) {
    case 'offer':
      return item.kind === 'remains';
    case 'eat':
      return item.class === 'food';
    case 'drink':
      return item.class === 'ink';
    case 'read':
      return item.class === 'page';
    case 'wield':
      return item.class === 'weapon' && item.slot == null;
    case 'wear':
      return item.class === 'armour' && item.slot == null;
    case 'takeOff':
      return item.slot != null;
    case 'apply':
      return item.class === 'tool';
    default:
      return true;
  }
};

/** The verbs that take a thing lying where the player stands as well as one they carry. */
export const floorVerbs: readonly ItemVerb[] = ['offer', 'eat', 'drink', 'read', 'wield', 'wear'];

/** What the game asks when a verb is waiting to be told which item. */
export const verbQuestion: Record<ItemVerb, string> = {
  eat: 'Eat which?',
  offer: 'Offer which?',
  drink: 'Drink which?',
  read: 'Read which?',
  wield: 'Wield which?',
  wear: 'Wear which?',
  takeOff: 'Take off which?',
  apply: 'Use which?',
  throw: 'Throw which?',
  drop: 'Drop which?',
};

/** What the game says when there is nothing a verb applies to. */
export const verbNothing: Record<ItemVerb, string> = {
  eat: 'You have nothing to eat.',
  offer: 'You have no remains to offer.',
  drink: 'You have nothing to drink.',
  read: 'You have nothing to read.',
  wield: 'You have nothing to wield.',
  wear: 'You have nothing to wear.',
  takeOff: 'You have nothing in use to take off.',
  apply: 'You have nothing to use.',
  throw: 'You have nothing to throw.',
  drop: 'You have nothing to drop.',
};

/**
 * What the map is waiting to be told, when a command needs more than one key:
 * which item a verb is for, what to take from a pile, which way to use a tool
 * or to kick, or where to look. Looking through the pack waits too, and so
 * does looking closely at one thing in it or on the floor.
 */
export type Pending =
  /** `all` once the player has asked to be shown everything, whether or not the verb suits it. */
  | { type: 'item'; verb: ItemVerb; all: boolean }
  /** The ids of the floor's entries ticked so far. */
  | { type: 'pile'; ticked: readonly number[] }
  | { type: 'pack' }
  /** A prayer, which is asked about first: it is not a thing to do by a slip of the hand. */
  | { type: 'pray' }
  | { type: 'thing'; from: 'pack' | 'floor'; id: number }
  | { type: 'direction'; item: number; use: 'dig' | 'throw' }
  | { type: 'direction'; use: 'kick' | 'close' | 'untrap' }
  | { type: 'look'; x: number; y: number };
