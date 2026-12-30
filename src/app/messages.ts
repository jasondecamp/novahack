import { creatureKind } from '../engine';
import type { GameEvent } from '../engine';

const nameOf = (kind: string) => creatureKind(kind)?.name ?? 'something';

/**
 * What the message log says about an event, or nothing if it needs no words.
 * `playerId` tells the player's blows from the ones they take.
 */
export const describeEvent = (event: GameEvent, playerId: number): string | undefined => {
  switch (event.type) {
    case 'blocked':
      return 'Something solid is in the way.';
    case 'terrainChanged':
      return 'The wall crumbles.';
    case 'resisted':
      return 'This wall will not break.';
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
    default:
      return undefined;
  }
};
