import type { GameEvent } from '../engine';

/** What the message log says about an event, or nothing if it needs no words. */
export const describeEvent = (event: GameEvent): string | undefined => {
  switch (event.type) {
    case 'blocked':
      return 'Something solid is in the way.';
    case 'terrainChanged':
      return 'The wall crumbles.';
    case 'resisted':
      return 'This wall will not break.';
    case 'descended':
      return `You go down to level ${event.depth}.`;
    case 'noStairs':
      return 'There are no stairs here.';
    default:
      return undefined;
  }
};
