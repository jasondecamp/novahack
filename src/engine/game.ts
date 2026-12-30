import { generateLevel } from './generate';
import { isFixed, setTerrain, terrainAt } from './level';
import { createStream } from './rng';
import { lookFrom } from './sight';
import type { Actor, Command, GameEvent, GameOptions, GameState } from './types';

const normalSpeed = 100;
/** Game time a normal action takes for an actor of normal speed. */
const actionTime = 100;

const timeFor = (actor: Actor) => Math.round((actionTime * normalSpeed) / actor.speed);

const actorAt = (state: GameState, x: number, y: number) =>
  state.actors.find((actor) => actor.x === x && actor.y === y);

export const getPlayer = (state: GameState): Actor => {
  const player = state.actors.find((actor) => actor.id === state.playerId);
  if (player == null) throw new Error('The game has no player.');
  return player;
};

/** Works out afresh what the player can see from where they stand. */
export const refreshSight = (state: GameState) => {
  const player = getPlayer(state);
  lookFrom(state.level, player.x, player.y);
};

// Puts the player on a newly made level. Nothing of the old level is kept:
// levels that stay as they were left arrive with the dungeon, in phase 4.
const enterLevel = (state: GameState, depth: number) => {
  const { level, startX, startY } = generateLevel(state.seed, depth);
  const player = getPlayer(state);
  player.x = startX;
  player.y = startY;
  state.level = level;
  state.depth = depth;
  state.actors = [player];
  refreshSight(state);
};

/** Starts a game. Everything random about it follows from `seed`. */
export const createGame = (options: GameOptions): GameState => {
  const seed = options.seed >>> 0;
  const depth = Math.max(1, Math.floor(options.depth ?? 1));
  const { level, startX, startY } = generateLevel(seed, depth);
  const player: Actor = { id: 1, glyph: '@', x: startX, y: startY, speed: normalSpeed, readyAt: 0 };
  const state: GameState = {
    seed,
    streams: { content: createStream(seed, 'content'), play: createStream(seed, 'play') },
    time: 0,
    depth,
    level,
    actors: [player],
    playerId: player.id,
  };
  refreshSight(state);
  return state;
};

// What the player's command does. Returns whether it took any time: walking
// into a wall, or asking for stairs that aren't there, takes none.
const act = (state: GameState, player: Actor, command: Command, events: GameEvent[]): boolean => {
  if (command.type === 'wait') {
    events.push({ type: 'waited', actorId: player.id });
    return true;
  }

  if (command.type === 'descend') {
    if (terrainAt(state.level, player.x, player.y) !== 'stairsDown') {
      events.push({ type: 'noStairs' });
      return false;
    }
    enterLevel(state, state.depth + 1);
    events.push({ type: 'descended', depth: state.depth });
    return true;
  }

  if (command.dx === 0 && command.dy === 0) return false;
  const x = player.x + command.dx;
  const y = player.y + command.dy;

  if (command.type === 'move') {
    if (terrainAt(state.level, x, y) === 'wall' || actorAt(state, x, y) != null) {
      events.push({ type: 'blocked', actorId: player.id, x, y });
      return false;
    }
    events.push({ type: 'moved', actorId: player.id, fromX: player.x, fromY: player.y, toX: x, toY: y });
    player.x = x;
    player.y = y;
    refreshSight(state);
    events.push({ type: 'sightChanged' });
    return true;
  }

  if (terrainAt(state.level, x, y) !== 'wall') return false;
  if (isFixed(state.level, x, y)) {
    events.push({ type: 'resisted', x, y });
    return true;
  }
  setTerrain(state.level, x, y, 'floor');
  events.push({ type: 'terrainChanged', x, y, from: 'wall', to: 'floor' });
  refreshSight(state);
  events.push({ type: 'sightChanged' });
  return true;
};

// Everyone else whose turn comes before the player's next one takes it now,
// earliest first. Until creatures have minds of their own, in phase 4, all
// any of them does is wait.
const runOthers = (state: GameState, player: Actor, events: GameEvent[]) => {
  for (;;) {
    let next: Actor | undefined;
    state.actors.forEach((actor) => {
      if (actor === player || actor.readyAt >= player.readyAt) return;
      if (next == null || actor.readyAt < next.readyAt || (actor.readyAt === next.readyAt && actor.id < next.id)) {
        next = actor;
      }
    });
    if (next == null) return;
    events.push({ type: 'waited', actorId: next.id });
    next.readyAt += timeFor(next);
  }
};

/**
 * Carries out one command for the player, changing `state` in place, then
 * lets everyone else act until it is the player's turn again. Returns what
 * happened, in order.
 */
export const step = (state: GameState, command: Command): GameEvent[] => {
  const player = getPlayer(state);
  const events: GameEvent[] = [];
  if (!act(state, player, command, events)) return events;

  player.readyAt += timeFor(player);
  runOthers(state, player, events);
  state.time = player.readyAt;
  return events;
};
