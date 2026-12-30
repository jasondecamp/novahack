import type { Command } from '../engine';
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
    default:
      return true;
  }
};

export const verbCommand = (verb: ItemVerb, item: CarriedEntry): Command => ({ type: verb, item: item.id });

/** What the game asks when a verb is waiting to be told which item. */
export const verbQuestion: Record<ItemVerb, string> = {
  drink: 'Drink which?',
  read: 'Read which?',
  wield: 'Wield which?',
  wear: 'Wear which?',
  takeOff: 'Take off which?',
  drop: 'Drop which?',
};

/** What the game says when the player carries nothing a verb applies to. */
export const verbNothing: Record<ItemVerb, string> = {
  drink: 'You have nothing to drink.',
  read: 'You have nothing to read.',
  wield: 'You have nothing to wield.',
  wear: 'You have nothing to wear.',
  takeOff: 'You have nothing in use to take off.',
  drop: 'You have nothing to drop.',
};
