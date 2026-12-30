import { isFixed, parseLevel, setTerrain, terrainAt } from './level';
import { createStream, randomInt } from './rng';
import { firstRoom } from './room';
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

/** Starts a game. Everything random about it follows from `seed`. */
export const createGame = ({ seed }: GameOptions): GameState => {
  const level = parseLevel(firstRoom);
  const streams = {
    layout: createStream(seed, 'layout'),
    content: createStream(seed, 'content'),
    play: createStream(seed, 'play'),
  };

  const open: number[] = [];
  level.terrain.forEach((terrain, index) => {
    if (terrain === 'floor') open.push(index);
  });
  const start = open[randomInt(streams.content, 0, open.length)] ?? 0;

  const player: Actor = {
    id: 1,
    glyph: '@',
    x: start % level.width,
    y: Math.floor(start / level.width),
    speed: normalSpeed,
  };
  return { seed: seed >>> 0, streams, time: 0, level, actors: [player], playerId: player.id };
};

/**
 * Carries out one command for the player, changing `state` in place, and
 * returns what happened. An action that does nothing (walking into a wall)
 * takes no time.
 */
export const step = (state: GameState, command: Command): GameEvent[] => {
  const player = getPlayer(state);
  const events: GameEvent[] = [];

  if (command.type === 'wait') {
    state.time += timeFor(player);
    events.push({ type: 'waited', actorId: player.id });
    return events;
  }

  const x = player.x + command.dx;
  const y = player.y + command.dy;
  if (command.dx === 0 && command.dy === 0) return events;

  if (command.type === 'move') {
    if (terrainAt(state.level, x, y) === 'wall' || actorAt(state, x, y) != null) {
      events.push({ type: 'blocked', actorId: player.id, x, y });
      return events;
    }
    events.push({ type: 'moved', actorId: player.id, fromX: player.x, fromY: player.y, toX: x, toY: y });
    player.x = x;
    player.y = y;
    state.time += timeFor(player);
    return events;
  }

  if (terrainAt(state.level, x, y) !== 'wall') return events;
  if (isFixed(state.level, x, y)) {
    events.push({ type: 'resisted', x, y });
  } else {
    setTerrain(state.level, x, y, 'floor');
    events.push({ type: 'terrainChanged', x, y, from: 'wall', to: 'floor' });
  }
  state.time += timeFor(player);
  return events;
};
