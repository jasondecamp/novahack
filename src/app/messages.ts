import { creatureKind, describeItem, itemKinds } from '../engine';
import type { GameEvent, GameState } from '../engine';

const nameOf = (kind: string) => creatureKind(kind)?.name ?? 'something';

const nothingHappens = 'Nothing seems to happen.';

/**
 * What the message log says about an event, or nothing if it needs no words.
 * The state tells the player's blows from the ones they take, and gives
 * things the names the player knows them by.
 */
export const describeEvent = (event: GameEvent, state: GameState): string | undefined => {
  const { playerId, lore } = state;
  switch (event.type) {
    case 'blocked':
      return 'Something solid is in the way.';
    case 'terrainChanged':
      return 'The wall is rubbed out.';
    case 'resisted':
      return 'This wall will not be rubbed out.';
    case 'attacked':
      if (event.attackerId === playerId) {
        return event.hit
          ? `You hit the ${nameOf(event.defenderKind)} for ${event.damage}.`
          : `You miss the ${nameOf(event.defenderKind)}.`;
      }
      return event.hit
        ? `The ${nameOf(event.attackerKind)} hits you for ${event.damage}.`
        : `The ${nameOf(event.attackerKind)} misses you.`;
    case 'died':
      return event.actorId === playerId ? 'You die.' : `The ${nameOf(event.kind)} is no more.`;
    case 'arrived':
      return event.from === 'above' ? `You go down to level ${event.depth}.` : `You climb back to level ${event.depth}.`;
    case 'noStairs':
      return `There are no stairs ${event.direction} here.`;
    case 'noWayOut':
      return 'The way out is not for you yet.';
    case 'pickedUp': {
      const picked = `You pick up the ${describeItem(event.item, lore)} (${event.letter}).`;
      // A tool is no use to someone who doesn't know how it is used.
      return itemKinds[event.item.kind].class === 'tool'
        ? `${picked} Hold Shift and a direction to rub out a wall with it.`
        : picked;
    }
    case 'dropped':
      return `You drop the ${describeItem(event.item, lore)}.`;
    case 'equipped':
      return event.slot === 'weapon'
        ? `You take the ${describeItem(event.item, lore)} in hand.`
        : `You put on the ${describeItem(event.item, lore)}.`;
    case 'unequipped':
      return event.slot === 'weapon'
        ? `You put away the ${describeItem(event.item, lore)}.`
        : `You take off the ${describeItem(event.item, lore)}.`;
    case 'stuck':
      return `The ${describeItem(event.item, lore)} will not come away. It is cursed.`;
    case 'identified':
      return `That was ${/^[aeiou]/.test(itemKinds[event.kind].name) ? 'an' : 'a'} ${itemKinds[event.kind].name}.`;
    case 'whisked':
      return 'You are somewhere else.';
    case 'used':
      switch (event.effect) {
        case 'mend':
          return event.amount > 0 ? `The ink knits you together. You mend ${event.amount}.` : `You drink the ink. ${nothingHappens}`;
        case 'blot':
          return `The ink sours in you. You lose ${event.amount}.`;
        case 'quicken':
          return event.amount > 0 ? 'The world slows down around you.' : 'You feel yourself dragging.';
        case 'vigour':
          return event.amount > 0 ? 'You feel more substantial.' : 'You feel thinner.';
        case 'contents':
          return event.amount > 0 ? 'The level lays itself out before you.' : 'You forget where you have been.';
        case 'errata':
          return event.amount > 0 ? 'Something you carry has been corrected.' : `You read the page. ${nothingHappens}`;
        case 'pageBreak':
          return 'The page ends here.';
        default:
          return 'This page is blank.';
      }
    case 'refused':
      switch (event.reason) {
        case 'nothingHere':
          return 'There is nothing here to pick up.';
        case 'handsFull':
          return 'You can carry no more.';
        case 'noTool':
          return 'You have nothing to rub it out with.';
        case 'notWorn':
          return 'You are not using that.';
        default:
          return 'That will not work.';
      }
    default:
      return undefined;
  }
};
