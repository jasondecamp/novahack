import { creatureKind } from '../engine';
import type { Actor, GameState, Item } from '../engine';

/**
 * Living typography (docs/PLAN.md): what the state of a thing does to the
 * type it is drawn in. These are the rules, apart from any one view, so that
 * every view that can vary its type says the same thing with it.
 *
 * - **Weight is worth.** A thing is heavier the better its quality.
 * - **An outline is emptiness.** The hollow are drawn with nothing inside.
 * - **Grey is asleep.** A sleeping creature is drained of colour until it wakes.
 *
 * Health and attention are not shown in type: a slant for a creature that
 * had noticed the player, and a letter that thinned as it was hurt, were
 * tried and read as noise.
 */
export type Type = {
  /** The font weight, from 100 to 800. */
  weight: number;
  look: 'plain' | 'hollow' | 'spectral' | 'ink';
  /** Drained of colour: a creature that sleeps. */
  faded?: boolean;
};

/** The weight of a creature's letter, and of the player's, which is heavier than anything else's. */
const weights = { creature: 600, player: 800 } as const;

/** How an actor is set: the player, or a creature. */
export const actorType = (state: GameState, actor: Actor): Type => {
  if (actor.id === state.playerId) return { weight: weights.player, look: 'plain' };
  const kind = creatureKind(actor.kind);
  return {
    weight: kind?.look === 'ink' ? 800 : weights.creature,
    look: kind?.look ?? 'plain',
    faded: actor.asleep,
  };
};

/** How a thing is set, floating over the floor or in the pack. */
export const itemType = (item: Pick<Item, 'tier'>): Type => ({
  weight: Math.min(800, Math.max(100, 400 + item.tier * 100)),
  look: 'plain',
});
