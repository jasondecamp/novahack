import { combatKind, creatureKind, playerKind } from './creatures';
import { generateLevel } from './generate';
import { findTerrain, isFixed, isVisible, setTerrain, terrainAt } from './level';
import { populateLevel } from './populate';
import { createStream, nextRandom, randomInt } from './rng';
import { lookFrom, sightRadius } from './sight';
import type { Actor, Command, GameEvent, GameOptions, GameState, Step } from './types';

const normalSpeed = 100;
/** Game time a normal action takes for an actor of normal speed. */
const actionTime = 100;
/** The player mends one point of health in this much game time. */
const mendTime = 1000;

const timeFor = (actor: Actor) => Math.round((actionTime * normalSpeed) / actor.speed);

const actorAt = (state: GameState, x: number, y: number) =>
  state.actors.find((actor) => actor.x === x && actor.y === y);

const canStand = (state: GameState, x: number, y: number) =>
  terrainAt(state.level, x, y) !== 'wall' && actorAt(state, x, y) == null;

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

// Moves the player to another level. The one they leave is kept as it is,
// creatures and all, and nothing on it moves until they come back. A level
// they have been to before is brought back; one they haven't is made.
const changeLevel = (state: GameState, depth: number, from: 'above' | 'below') => {
  const player = getPlayer(state);
  state.floors[state.depth] = {
    level: state.level,
    actors: state.actors.filter((actor) => actor !== player),
  };

  const kept = state.floors[depth];
  if (kept != null) {
    delete state.floors[depth];
    state.level = kept.level;
    // Time stood still here, so nobody gets the turns they missed.
    kept.actors.forEach((actor) => {
      actor.readyAt = Math.max(actor.readyAt, player.readyAt);
    });
    state.actors = [player, ...kept.actors];
  } else {
    const { level, startX, startY } = generateLevel(state.seed, depth);
    const creatures = populateLevel(state.seed, depth, level, startX, startY, state.nextActorId);
    creatures.forEach((creature) => {
      creature.readyAt = player.readyAt;
    });
    state.nextActorId += creatures.length;
    state.level = level;
    state.actors = [player, ...creatures];
  }
  state.depth = depth;

  // The player stands on the stairs they came by. Anyone already there makes way.
  const stairs = findTerrain(state.level, from === 'above' ? 'stairsUp' : 'stairsDown') ?? { x: player.x, y: player.y };
  const inTheWay = state.actors.find((actor) => actor !== player && actor.x === stairs.x && actor.y === stairs.y);
  player.x = stairs.x;
  player.y = stairs.y;
  if (inTheWay != null) {
    for (let reach = 1; reach < Math.max(state.level.width, state.level.height); reach += 1) {
      let moved = false;
      for (let dy = -reach; dy <= reach && !moved; dy += 1) {
        for (let dx = -reach; dx <= reach && !moved; dx += 1) {
          if (!canStand(state, stairs.x + dx, stairs.y + dy)) continue;
          inTheWay.x = stairs.x + dx;
          inTheWay.y = stairs.y + dy;
          moved = true;
        }
      }
      if (moved) break;
    }
  }
  refreshSight(state);
};

/** Starts a game. Everything random about it follows from `seed`. */
export const createGame = (options: GameOptions): GameState => {
  const seed = options.seed >>> 0;
  const depth = Math.max(1, Math.floor(options.depth ?? 1));
  const { level, startX, startY } = generateLevel(seed, depth);
  const player: Actor = {
    id: 1,
    kind: 'player',
    glyph: '@',
    x: startX,
    y: startY,
    speed: playerKind.speed,
    readyAt: 0,
    hp: playerKind.hp,
    maxHp: playerKind.hp,
    provoked: false,
  };
  const creatures = populateLevel(seed, depth, level, startX, startY, player.id + 1);
  const state: GameState = {
    seed,
    streams: { play: createStream(seed, 'play') },
    time: 0,
    depth,
    level,
    actors: [player, ...creatures],
    floors: {},
    playerId: player.id,
    nextActorId: player.id + 1 + creatures.length,
    kills: 0,
  };
  refreshSight(state);
  return state;
};

// One actor strikes at another. A hit that kills removes a creature from the
// level, or ends the run if it was the player.
const attack = (state: GameState, attacker: Actor, defender: Actor, events: GameEvent[]) => {
  const rng = state.streams.play;
  const chance = 0.5 + (combatKind(attacker.kind).accuracy - combatKind(defender.kind).evasion) * 0.05;
  const hit = nextRandom(rng) < Math.min(0.95, Math.max(0.05, chance));
  const [least, most] = combatKind(attacker.kind).damage;
  const damage = hit ? randomInt(rng, least, most + 1) : 0;
  events.push({
    type: 'attacked',
    attackerId: attacker.id,
    attackerKind: attacker.kind,
    defenderId: defender.id,
    defenderKind: defender.kind,
    x: defender.x,
    y: defender.y,
    hit,
    damage,
  });
  if (!hit) return;

  defender.hp -= damage;
  defender.provoked = true;
  if (defender.hp > 0) return;
  events.push({ type: 'died', actorId: defender.id, kind: defender.kind, x: defender.x, y: defender.y });
  if (defender.id === state.playerId) {
    state.over = { killedBy: attacker.kind };
    return;
  }
  state.actors = state.actors.filter((actor) => actor !== defender);
  if (attacker.id === state.playerId) state.kills += 1;
};

const walk = (state: GameState, actor: Actor, x: number, y: number, events: GameEvent[]) => {
  events.push({ type: 'moved', actorId: actor.id, fromX: actor.x, fromY: actor.y, toX: x, toY: y });
  actor.x = x;
  actor.y = y;
};

// What the player's command does. Returns whether it took any time: walking
// into a wall, or asking for stairs that aren't there, takes none.
const act = (state: GameState, player: Actor, command: Command, events: GameEvent[]): boolean => {
  if (command.type === 'wait') {
    events.push({ type: 'waited', actorId: player.id });
    return true;
  }

  if (command.type === 'descend' || command.type === 'ascend') {
    const down = command.type === 'descend';
    if (terrainAt(state.level, player.x, player.y) !== (down ? 'stairsDown' : 'stairsUp')) {
      events.push({ type: 'noStairs', direction: down ? 'down' : 'up' });
      return false;
    }
    if (!down && state.depth === 1) {
      events.push({ type: 'noWayOut' });
      return false;
    }
    changeLevel(state, state.depth + (down ? 1 : -1), down ? 'above' : 'below');
    events.push({ type: 'arrived', depth: state.depth, from: down ? 'above' : 'below' });
    return true;
  }

  if (command.dx === 0 && command.dy === 0) return false;
  const x = player.x + command.dx;
  const y = player.y + command.dy;

  if (command.type === 'move') {
    const other = actorAt(state, x, y);
    if (other != null) {
      attack(state, player, other, events);
      return true;
    }
    if (terrainAt(state.level, x, y) === 'wall') {
      events.push({ type: 'blocked', actorId: player.id, x, y });
      return false;
    }
    walk(state, player, x, y, events);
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

const steps: readonly Step[] = [-1, 0, 1];

// A creature's turn. Sight is symmetric, so a creature sees the player
// exactly when the player sees it.
const takeTurn = (state: GameState, creature: Actor, player: Actor, events: GameEvent[]) => {
  const kind = creatureKind(creature.kind);
  const rng = state.streams.play;
  const distance = Math.max(Math.abs(player.x - creature.x), Math.abs(player.y - creature.y));
  const roused = kind?.behaviour !== 'still' || creature.provoked;
  const sees = roused && distance <= sightRadius && isVisible(state.level, creature.x, creature.y);
  const astray = kind?.behaviour === 'erratic' && nextRandom(rng) < 0.5;

  if (sees && !astray) {
    if (distance <= 1) {
      attack(state, creature, player, events);
      return;
    }
    // Step to whichever free tile is nearest the player, if any is nearer than here.
    let best: { x: number; y: number; score: number } | undefined;
    steps.forEach((dy) => steps.forEach((dx) => {
      const x = creature.x + dx;
      const y = creature.y + dy;
      if ((dx === 0 && dy === 0) || !canStand(state, x, y)) return;
      const score = Math.max(Math.abs(player.x - x), Math.abs(player.y - y)) * 2 + (dx !== 0 && dy !== 0 ? 1 : 0);
      if (best == null || score < best.score) best = { x, y, score };
    }));
    if (best != null && best.score < distance * 2 + 2) walk(state, creature, best.x, best.y, events);
    return;
  }

  // Out of sight, or astray: it drifts a step at random half the time. A
  // creature keeping still stays where it is.
  if (!roused || nextRandom(rng) < 0.5) return;
  const dx = steps[randomInt(rng, 0, 3)] ?? 0;
  const dy = steps[randomInt(rng, 0, 3)] ?? 0;
  if ((dx !== 0 || dy !== 0) && canStand(state, creature.x + dx, creature.y + dy)) {
    walk(state, creature, creature.x + dx, creature.y + dy, events);
  }
};

// Everyone else whose turn comes before the player's next one takes it now,
// earliest first.
const runOthers = (state: GameState, player: Actor, events: GameEvent[]) => {
  while (state.over == null) {
    let next: Actor | undefined;
    state.actors.forEach((actor) => {
      if (actor === player || actor.readyAt >= player.readyAt) return;
      if (next == null || actor.readyAt < next.readyAt || (actor.readyAt === next.readyAt && actor.id < next.id)) {
        next = actor;
      }
    });
    if (next == null) return;
    takeTurn(state, next, player, events);
    next.readyAt += timeFor(next);
  }
};

/**
 * Carries out one command for the player, changing `state` in place, then
 * lets everyone else act until it is the player's turn again. Returns what
 * happened, in order. Once the run is over, nothing happens.
 */
export const step = (state: GameState, command: Command): GameEvent[] => {
  const events: GameEvent[] = [];
  if (state.over != null) return events;
  const player = getPlayer(state);
  if (!act(state, player, command, events)) return events;

  const before = player.readyAt;
  player.readyAt += timeFor(player);
  runOthers(state, player, events);
  state.time = player.readyAt;
  if (state.over == null) {
    const mended = Math.floor(player.readyAt / mendTime) - Math.floor(before / mendTime);
    player.hp = Math.min(player.maxHp, player.hp + mended);
  }
  return events;
};
