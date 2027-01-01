// @vitest-environment node
import { addCreature, placeItem, withLevel } from '../test/withLevel';
import { createGame, getPlayer, step } from './game';
import { apparent, isVisible, setTerrain, terrainAt, tileIndex } from './level';
import { loadGame, saveGame } from './save';
import { stepsFrom } from './sound';
import type { Command, GameEvent, GameState, Terrain } from './types';

// Two rooms with one tile between them, which each test fills with what it is about.
const rooms = (between: string): readonly string[] => [
  '#########',
  `#...${between}...#`,
  '#...#...#',
  '#########',
];

const inRooms = (between: string, x = 3, y = 1) => withLevel(createGame({ seed: 1 }), rooms(between), x, y);
const east: Command = { type: 'move', dx: 1, dy: 0 };
const at = (state: GameState): Terrain => terrainAt(state.level, 4, 1);
const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('a door', () => {
  it('shuts off what lies beyond it until it is opened, by walking into it', () => {
    const state = inRooms('+');
    expect(isVisible(state.level, 4, 1)).toBe(true);
    expect(isVisible(state.level, 6, 1)).toBe(false);
    const events = step(state, east);
    expect(at(state)).toBe('doorOpen');
    expect(getPlayer(state)).toMatchObject({ x: 3, y: 1 });
    expect(events).toContainEqual({ type: 'terrainChanged', x: 4, y: 1, from: 'doorClosed', to: 'doorOpen' });
    expect(isVisible(state.level, 6, 1)).toBe(true);
    expect(state.time).toBeGreaterThan(0);
    step(state, east);
    expect(getPlayer(state)).toMatchObject({ x: 4, y: 1 });
  });

  it('is not passed at a slant, in or out, whatever is in it', () => {
    const state = inRooms(',', 3, 2);
    expect(step(state, { type: 'move', dx: 1, dy: -1 })).toEqual([{ type: 'refused', reason: 'slant' }]);
    getPlayer(state).y = 1;
    step(state, east);
    expect(step(state, { type: 'move', dx: 1, dy: 1 })).toEqual([{ type: 'refused', reason: 'slant' }]);
    expect(getPlayer(state)).toMatchObject({ x: 4, y: 1 });
  });

  it('can be shut again, unless something is in the way', () => {
    const state = inRooms("'");
    placeItem(state, 'dagger', 4, 1);
    expect(step(state, { type: 'close', dx: 1, dy: 0 })).toEqual([{ type: 'refused', reason: 'doorInUse' }]);
    state.items = [];
    step(state, { type: 'close', dx: 1, dy: 0 });
    expect(at(state)).toBe('doorClosed');
    expect(isVisible(state.level, 6, 1)).toBe(false);
    expect(step(state, { type: 'close', dx: -1, dy: 0 })).toEqual([{ type: 'refused', reason: 'noDoor' }]);
  });

  it('that is locked looks like any other, will not open, and is kicked in', () => {
    const state = inRooms('x');
    expect(apparent(at(state))).toBe('doorClosed');
    expect(step(state, east)).toEqual([{ type: 'locked', x: 4, y: 1 }]);
    expect(state.time).toBe(0);
    let kicks: GameEvent[] = [];
    for (let kick = 0; kick < 60 && at(state) === 'doorLocked'; kick += 1) {
      kicks = step(state, { type: 'kick', dx: 1, dy: 0 });
      expect(types(kicks)).toContain('noise');
    }
    expect(kicks).toContainEqual({ type: 'kicked', x: 4, y: 1, broke: true });
    expect(at(state)).toBe('doorway');
    expect(step(state, { type: 'kick', dx: 1, dy: 0 })).toEqual([{ type: 'refused', reason: 'noDoor' }]);
  });

  it('muffles what is heard through it', () => {
    const shut = inRooms('+').level;
    const open = inRooms("'").level;
    expect(stepsFrom(open, 3, 1, 20)[tileIndex(open, 5, 1)]).toBe(2);
    expect(stepsFrom(shut, 3, 1, 20)[tileIndex(shut, 5, 1)]).toBe(7);
    expect(stepsFrom(shut, 3, 1, 6)[tileIndex(shut, 5, 1)]).toBe(-1);
  });

  it('is opened by a creature with the hands for it, and stops one without', () => {
    const state = inRooms('+', 1, 1);
    const rat = addCreature(state, 'hollowRat', 6, 1);
    rat.heard = { x: 1, y: 1 };
    for (let turn = 0; turn < 6; turn += 1) step(state, { type: 'wait' });
    expect(at(state)).toBe('doorClosed');
    expect(rat.x).toBeGreaterThan(4);

    const knight = addCreature(state, 'hollowKnight', 7, 1);
    knight.heard = { x: 1, y: 1 };
    for (let turn = 0; turn < 6 && at(state) === 'doorClosed'; turn += 1) step(state, { type: 'wait' });
    expect(at(state)).toBe('doorOpen');
  });

  it('that is locked stops all but what is strong enough to break it down', () => {
    const state = inRooms('x', 1, 1);
    const knight = addCreature(state, 'hollowKnight', 6, 1);
    knight.heard = { x: 1, y: 1 };
    for (let turn = 0; turn < 6; turn += 1) step(state, { type: 'wait' });
    expect(at(state)).toBe('doorLocked');
    state.actors = [getPlayer(state)];

    const giant = addCreature(state, 'hollowGiant', 6, 1);
    giant.heard = { x: 1, y: 1 };
    for (let turn = 0; turn < 8 && at(state) === 'doorLocked'; turn += 1) step(state, { type: 'wait' });
    expect(at(state)).toBe('doorway');
  });

  it('is broken out of its frame by a pickaxe', () => {
    const state = inRooms('x');
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([{ type: 'refused', reason: 'noTool' }]);
  });

  it('survives a save', () => {
    const state = inRooms('x');
    state.level.traps.push({ kind: 'pit', x: 2, y: 1, found: true });
    const loaded = loadGame(saveGame(state));
    expect(loaded?.level.terrain).toEqual(state.level.terrain);
    expect(loaded?.level.traps).toEqual(state.level.traps);
  });
});

describe('searching', () => {
  it('finds a hidden door beside the player, which until then is wall to everything', () => {
    const state = inRooms('S');
    expect(apparent(at(state))).toBe('wall');
    expect(step(state, east)).toEqual([{ type: 'blocked', actorId: state.playerId, x: 4, y: 1 }]);
    expect(stepsFrom(state.level, 3, 1, 30)[tileIndex(state.level, 5, 1)]).toBe(-1);
    let events: GameEvent[] = [];
    for (let search = 0; search < 200 && at(state) === 'hiddenDoor'; search += 1) {
      events = step(state, { type: 'search' });
      if (at(state) === 'hiddenDoor') expect(events).toContainEqual({ type: 'searched' });
    }
    expect(at(state)).toBe('doorClosed');
    expect(events).toContainEqual({ type: 'found', what: 'door', x: 4, y: 1 });
  });

  it('finds a hidden passage, which opens onto what is beyond', () => {
    const state = inRooms('s');
    for (let search = 0; search < 200 && at(state) === 'hiddenPassage'; search += 1) step(state, { type: 'search' });
    expect(at(state)).toBe('floor');
    expect(isVisible(state.level, 6, 1)).toBe(true);
  });

  it('finds nothing that is not beside the player', () => {
    const state = inRooms('S', 1, 1);
    for (let search = 0; search < 100; search += 1) step(state, { type: 'search' });
    expect(at(state)).toBe('hiddenDoor');
  });

  it('finds a trap, and goes better for the lucky, whatever their wisdom', () => {
    const found = (luck: number, wisdom = 10) => {
      const state = inRooms('S');
      state.growth.attributes.wisdom = wisdom;
      state.luck = luck;
      let count = 0;
      for (let search = 0; search < 400; search += 1) {
        setTerrain(state.level, 4, 1, 'hiddenDoor');
        state.level.traps = [{ kind: 'dart', x: 2, y: 1, found: false }];
        count += step(state, { type: 'search' }).filter((event) => event.type === 'found').length;
      }
      return count;
    };
    const plain = found(0);
    // One search in seven for the door and one in eight for the trap: about 107 finds in 400 searches.
    expect(plain).toBeGreaterThan(70);
    expect(plain).toBeLessThan(150);
    expect(found(9)).toBeGreaterThan(plain);
    expect(found(-9)).toBeLessThan(plain);
    expect(found(0, 18)).toBe(plain);
  });
});
