import type { CarriedEntry } from './gameStore';
import type { ItemVerb } from './keyMap';

/** Whether a verb can be applied to a thing the player carries. */
export const verbApplies = (verb: ItemVerb, item: CarriedEntry) => {
  switch (verb) {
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

/** What the game asks when a verb is waiting to be told which item. */
export const verbQuestion: Record<ItemVerb, string> = {
  inspect: 'Inspect which?',
  drink: 'Drink which?',
  read: 'Read which?',
  wield: 'Wield which?',
  wear: 'Wear which?',
  takeOff: 'Take off which?',
  apply: 'Use which?',
  throw: 'Throw which?',
  drop: 'Drop which?',
};

/** What the game says when the player carries nothing a verb applies to. */
export const verbNothing: Record<ItemVerb, string> = {
  inspect: 'You have nothing to inspect.',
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
 * which item a verb is for, which way to use a tool or to kick, or where to look.
 */
export type Pending =
  | { type: 'item'; verb: ItemVerb }
  | { type: 'direction'; item: number; use: 'dig' | 'throw' }
  | { type: 'direction'; use: 'kick' | 'close' | 'untrap' }
  | { type: 'look'; x: number; y: number };
