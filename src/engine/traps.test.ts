// @vitest-environment node
import { addCreature, testRoom, withLevel } from '../test/withLevel';
import { createGame, getPlayer, step } from './game';
import { generateLevel, lastDepth } from './generate';
import { canStride, isDoor, isShut, isSolid, terrainAt, trapAt } from './level';
import { trapIds, trapKinds } from './traps';
import type { TrapId } from './traps';
import type { Command, GameEvent, GameState, Level } from './types';

const east: Command = { type: 'move', dx: 1, dy: 0 };

// A plain room with the player at 2,2 and a trap on the tile to the east.
const withTrap = (kind: TrapId, found = false) => {
  const state = withLevel(createGame({ seed: 1 }), testRoom, 2, 2);
  state.level.traps.push({ kind, x: 3, y: 2, found });
  return state;
};

const sprung = (events: GameEvent[]) => events.find((event) => event.type === 'sprung');

describe('a trap', () => {
  it('lies hidden until it is stepped on, hurts whoever does, and is known from then on', () => {
    const state = withTrap('dart');
    const events = step(state, east);
    const event = sprung(events);
    expect(event).toMatchObject({ actorId: state.playerId, trap: 'dart', x: 3, y: 2 });
    const damage = event?.type === 'sprung' ? event.damage : 0;
    expect(damage).toBeGreaterThanOrEqual(1);
    expect(damage).toBeLessThanOrEqual(3);
    expect(getPlayer(state).hp).toBe(24 - damage);
    expect(trapAt(state.level, 3, 2)?.found).toBe(true);
  });

  it('can be the death of the player', () => {
    const state = withTrap('fallingRock');
    getPlayer(state).hp = 1;
    step(state, east);
    expect(state.over).toEqual({ outcome: 'died', killedBy: 'fallingRock' });
  });

  it('of falling rock is spent once it has fallen', () => {
    const state = withTrap('fallingRock');
    getPlayer(state).hp = 999;
    step(state, east);
    expect(state.level.traps).toEqual([]);
  });

  it('that is a pit or a snare holds whoever is in it, who can do nothing but strain until free', () => {
    const state = withTrap('snare');
    step(state, east);
    const held = getPlayer(state).held ?? 0;
    expect(held).toBeGreaterThanOrEqual(4);
    expect(held).toBeLessThanOrEqual(7);
    for (let turn = 1; turn < held; turn += 1) {
      expect(step(state, east)).toContainEqual({ type: 'held', actorId: state.playerId, kind: 'player', freed: false });
    }
    expect(step(state, east)).toContainEqual({ type: 'held', actorId: state.playerId, kind: 'player', freed: true });
    expect(getPlayer(state)).toMatchObject({ x: 3, y: 2 });
    step(state, east);
    expect(getPlayer(state)).toMatchObject({ x: 4, y: 2 });
  });

  it('that is a creaking board wakes what sleeps within earshot', () => {
    const state = withTrap('creakingBoard');
    const sleeper = addCreature(state, 'husk', 14, 2);
    sleeper.asleep = true;
    sleeper.aware = false;
    expect(step(state, east)).toContainEqual({ type: 'noise', x: 3, y: 2, reach: trapKinds.creakingBoard.noise });
    expect(sleeper.asleep).toBe(false);
  });

  it('that is a trap door drops the player to the level below, away from the stairs', () => {
    const state = withTrap('trapDoor');
    const events = step(state, east);
    expect(state.depth).toBe(2);
    expect(events).toContainEqual({ type: 'arrived', depth: 2, from: 'above', fell: true });
    expect(terrainAt(state.level, getPlayer(state).x, getPlayer(state).y)).toBe('floor');
    expect(state.floors[1]?.level.traps).toEqual([{ kind: 'trapDoor', x: 3, y: 2, found: true }]);
  });

  it('that displaces puts the player somewhere else on the level', () => {
    const state = withTrap('displacement');
    const events = step(state, east);
    expect(events.map((event) => event.type)).toContain('whisked');
    expect(state.depth).toBe(1);
    expect(getPlayer(state)).not.toMatchObject({ x: 3, y: 2 });
  });

  it('is sprung by a creature as well, which a trap door takes off the level', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 2, 2);
    getPlayer(state).hp = 999;
    const wolf = addCreature(state, 'hollowWolf', 6, 2);
    state.level.traps.push({ kind: 'trapDoor', x: 5, y: 2, found: false }, { kind: 'trapDoor', x: 5, y: 1, found: false }, { kind: 'trapDoor', x: 5, y: 3, found: false });
    const events = step(state, { type: 'wait' });
    expect(sprung(events)).toMatchObject({ actorId: wolf.id, kind: 'hollowWolf', trap: 'trapDoor' });
    expect(state.actors).not.toContain(wolf);
    expect(state.level.traps.some((trap) => trap.found)).toBe(true);

    // It is on the level below from then on, and is met there.
    expect(state.fallen[2]).toEqual([wolf]);
    state.level.traps = [{ kind: 'trapDoor', x: 3, y: 2, found: false }];
    step(state, east);
    expect(state.depth).toBe(2);
    expect(state.actors).toContain(wolf);
    expect(state.fallen[2]).toBeUndefined();
    expect(terrainAt(state.level, wolf.x, wolf.y)).toBe('floor');
  });

  it('that the player knows of is stepped over now and then, and otherwise goes off as before', () => {
    let avoided = 0;
    for (let trial = 0; trial < 200; trial += 1) {
      const state = withTrap('creakingBoard', true);
      state.streams.play = createGame({ seed: trial }).streams.play;
      if (step(state, east).some((event) => event.type === 'avoided')) avoided += 1;
    }
    // One time in five.
    expect(avoided).toBeGreaterThan(20);
    expect(avoided).toBeLessThan(65);
  });
});

describe('taking a trap apart', () => {
  const untrap: Command = { type: 'untrap', dx: 1, dy: 0 };

  it('is only for a trap the player has found, of a kind that comes apart', () => {
    expect(step(withTrap('dart'), untrap)).toEqual([{ type: 'refused', reason: 'noTrap' }]);
    expect(step(withTrap('pit', true), untrap)).toEqual([{ type: 'refused', reason: 'cantDisarm' }]);
    expect(trapIds.filter((id) => 'disarms' in trapKinds[id])).toEqual(['dart', 'creakingBoard', 'snare']);
  });

  it('may take several tries, and a fumble may set it off', () => {
    const state = withTrap('dart', true);
    getPlayer(state).hp = 999;
    state.growth.attributes.dexterity = 3;
    const events: GameEvent[] = [];
    for (let attempt = 0; attempt < 300 && state.level.traps.length > 0; attempt += 1) events.push(...step(state, untrap));
    expect(state.level.traps).toEqual([]);
    expect(events).toContainEqual({ type: 'disarmed', trap: 'dart', x: 3, y: 2, failed: true });
    expect(events).toContainEqual({ type: 'disarmed', trap: 'dart', x: 3, y: 2, failed: false });
    expect(sprung(events)).toMatchObject({ actorId: state.playerId, trap: 'dart' });
    expect(getPlayer(state)).toMatchObject({ x: 2, y: 2 });
  });
});

// Every tile that can be reached from a start without a search: shut doors
// open or break, but what is hidden stays wall, and no doorway is taken at a slant.
const reachable = (level: Level, startX: number, startY: number) => {
  const reached = new Set<number>([startY * level.width + startX]);
  const queue = [[startX, startY]];
  for (let next = queue.shift(); next != null; next = queue.shift()) {
    const [x = 0, y = 0] = next;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const index = (y + dy) * level.width + x + dx;
        if (reached.has(index) || isSolid(terrainAt(level, x + dx, y + dy)) || !canStride(level, x, y, x + dx, y + dy)) continue;
        reached.add(index);
        queue.push([x + dx, y + dy]);
      }
    }
  }
  return reached;
};

describe('a generated level', () => {
  const made = Array.from({ length: 80 }, (_, seed) => generateLevel(seed, 1 + (seed % lastDepth)));
  const count = (state: { level: Level }, wanted: (terrain: Level['terrain'][number]) => boolean) =>
    state.level.terrain.filter(wanted).length;

  it('sometimes hides the only way to the stairs down, as NetHack does', () => {
    const open = made.filter(({ level, startX, startY, farX, farY }) =>
      reachable(level, startX, startY).has(farY * level.width + farX));
    expect(open.length).toBeLessThan(made.length);
    expect(open.length).toBeGreaterThan(made.length / 2);
  });

  it('sets doors where a corridor meets a room, of every sort, with wall to both sides', () => {
    made.forEach(({ level }) => {
      level.terrain.forEach((terrain, index) => {
        if (!isDoor(terrain) && terrain !== 'hiddenDoor') return;
        const x = index % level.width;
        const y = Math.floor(index / level.width);
        const solid = (dx: number, dy: number) => isSolid(terrainAt(level, x + dx, y + dy));
        expect((solid(-1, 0) && solid(1, 0)) || (solid(0, -1) && solid(0, 1))).toBe(true);
      });
    });
    const all = (wanted: Level['terrain'][number]) => made.reduce((sum, level) => sum + count(level, (terrain) => terrain === wanted), 0);
    const doors = all('doorway') + all('doorOpen') + all('doorClosed') + all('doorLocked') + all('hiddenDoor');
    // Two doorways in three are empty.
    expect(all('doorway') / doors).toBeGreaterThan(0.5);
    expect(all('doorway') / doors).toBeLessThan(0.75);
    expect(all('doorClosed')).toBeGreaterThan(all('doorLocked'));
    expect(all('doorOpen')).toBeGreaterThan(0);
    expect(all('doorLocked')).toBeGreaterThan(0);
    expect(all('hiddenDoor')).toBeGreaterThan(0);
  });

  it('hides nothing on the first two levels', () => {
    made.filter((_, seed) => seed % lastDepth < 2).forEach((level) => {
      expect(count(level, (terrain) => terrain === 'hiddenDoor' || terrain === 'hiddenPassage')).toBe(0);
    });
  });

  it('lays traps on bare floor, unfound, and no trap door where there is nothing below', () => {
    const traps = made.flatMap(({ level }) => level.traps.map((trap) => ({ trap, level })));
    expect(traps.length).toBeGreaterThan(made.length / 2);
    traps.forEach(({ trap, level }) => {
      expect(trap.found).toBe(false);
      expect(terrainAt(level, trap.x, trap.y)).toBe('floor');
    });
    expect(new Set(traps.map(({ trap }) => trap.kind)).size).toBe(trapIds.length);
    for (let seed = 0; seed < 30; seed += 1) {
      expect(generateLevel(seed, lastDepth).level.traps.some((trap) => trap.kind === 'trapDoor')).toBe(false);
    }
  });

  it('gives about a room in three a closet: one tile, with one way in', () => {
    const closets = made.flatMap(({ level, closets: held }) => held.map((closet) => ({ closet, level })));
    expect(closets.length).toBeGreaterThan(made.length);
    closets.forEach(({ closet: { x, y }, level }) => {
      expect(terrainAt(level, x, y)).toBe('floor');
      let ways = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const terrain = terrainAt(level, x + dx, y + dy);
          if (dx === 0 && dy === 0) continue;
          if (terrain !== 'wall') {
            ways += 1;
            expect(dx).toBe(0);
            expect(isShut(terrain) || terrain === 'doorway' || terrain === 'hiddenDoor').toBe(true);
          }
        }
      }
      expect(ways).toBe(1);
    });
  });

  it('puts something in every closet', () => {
    const state: GameState = createGame({ seed: 9 });
    generateLevel(9, 1).closets.forEach(({ x, y }) => {
      expect(state.items.some((item) => item.x === x && item.y === y)).toBe(true);
    });
  });
});
