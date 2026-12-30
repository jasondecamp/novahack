import { getPlayer, isSeen, isVisible, terrainAt } from '../engine';
import type { Command, GameState, Step } from '../engine';

const steps: readonly Step[] = [-1, 0, 1];

const stepToward = (from: number, to: number): Step => (to > from ? 1 : to < from ? -1 : 0);

// The first step of the shortest walk from the player to the nearest tile
// that `wanted` accepts, over ground the player has seen. Other actors are
// walked around when they are in sight.
const firstStepTo = (state: GameState, wanted: (x: number, y: number) => boolean) => {
  const { level } = state;
  const player = getPlayer(state);
  const start = player.y * level.width + player.x;
  const cameFrom = new Map<number, number>([[start, start]]);
  const queue = [start];
  const occupied = new Set(
    state.actors
      .filter((actor) => actor !== player && isVisible(level, actor.x, actor.y))
      .map((actor) => actor.y * level.width + actor.x),
  );

  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head] ?? start;
    const x = at % level.width;
    const y = Math.floor(at / level.width);
    if (at !== start && wanted(x, y)) {
      let step = at;
      for (let previous = cameFrom.get(step); previous != null && previous !== start; previous = cameFrom.get(step)) {
        step = previous;
      }
      return { dx: stepToward(player.x, step % level.width), dy: stepToward(player.y, Math.floor(step / level.width)) };
    }
    for (const dy of steps) {
      for (const dx of steps) {
        const next = (y + dy) * level.width + x + dx;
        if (cameFrom.has(next) || occupied.has(next)) continue;
        if (!isSeen(level, x + dx, y + dy) || terrainAt(level, x + dx, y + dy) === 'wall') continue;
        cameFrom.set(next, at);
        queue.push(next);
      }
    }
  }
  return undefined;
};

/**
 * The first scripted player: it knows only what a player would (what is in
 * sight and what has been seen) and plays plainly. It fights whatever it
 * can see, takes the stairs down when it knows where they are, and explores
 * when it doesn't. It never retreats, rests, or climbs back up, so
 * it marks a floor for how a run goes, not a ceiling.
 */
export const chooseCommand = (state: GameState): Command => {
  const { level } = state;
  const player = getPlayer(state);

  const adjacent = state.actors.find((actor) =>
    actor !== player && Math.max(Math.abs(actor.x - player.x), Math.abs(actor.y - player.y)) === 1);
  if (adjacent != null) {
    return { type: 'move', dx: stepToward(player.x, adjacent.x), dy: stepToward(player.y, adjacent.y) };
  }

  // Anything in sight is fought, wherever it is: a creature left alone in a
  // corridor is a wall the player can't dig through.
  const foes = state.actors.filter((actor) => actor !== player && isVisible(level, actor.x, actor.y));
  const toFoe = firstStepTo(state, (x, y) =>
    foes.some((foe) => Math.max(Math.abs(foe.x - x), Math.abs(foe.y - y)) === 1));
  if (foes.length > 0 && toFoe != null) return { type: 'move', ...toFoe };

  if (terrainAt(level, player.x, player.y) === 'stairsDown') return { type: 'descend' };

  const toStairs = firstStepTo(state, (x, y) => terrainAt(level, x, y) === 'stairsDown');
  if (toStairs != null) return { type: 'move', ...toStairs };

  // The edge of what is known: seen ground beside ground never seen.
  const toFrontier = firstStepTo(state, (x, y) =>
    steps.some((dy) => steps.some((dx) => !isSeen(level, x + dx, y + dy))));
  if (toFrontier != null) return { type: 'move', ...toFrontier };

  return { type: 'wait' };
};
