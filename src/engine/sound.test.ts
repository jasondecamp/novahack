// @vitest-environment node
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { createGame, getPlayer, refreshSight, step } from './game';
import { parseLevel, tileIndex } from './level';
import { loudness, quietened, stepsFrom } from './sound';
import type { Actor, Command, GameEvent, GameState } from './types';

// Two rooms joined by a corridor along the bottom. The wall between them is
// one tile thick, so what is near across it is far by the way round.
const twoRooms: readonly string[] = [
  '#####################',
  '#.........#.........#',
  '#.........#.........#',
  '#.........#.........#',
  '#.........#.........#',
  '#.........#.........#',
  '#...................#',
  '#####################',
];

const inRoom = (x = 2, y = 2) => withLevel(createGame({ seed: 1 }), testRoom, x, y);

/** A creature that has not noticed the player. */
const unaware = (state: GameState, x: number, y: number, kind: Parameters<typeof addCreature>[1] = 'hollowRat') => {
  const creature = addCreature(state, kind, x, y);
  creature.aware = false;
  return creature;
};

const noises = (events: GameEvent[]) => events.filter((event) => event.type === 'noise');
const east: Command = { type: 'move', dx: 1, dy: 0 };
const distance = (a: Actor, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

describe('stepsFrom', () => {
  it('counts steps along open ground, round walls and not through them', () => {
    const level = parseLevel(twoRooms);
    const steps = stepsFrom(level, 9, 1, 30);
    expect(steps[tileIndex(level, 9, 1)]).toBe(0);
    expect(steps[tileIndex(level, 7, 1)]).toBe(2);
    expect(steps[tileIndex(level, 10, 1)]).toBe(-1);
    expect(steps[tileIndex(level, 11, 1)]).toBe(10);
  });

  it('goes no further than it is told to', () => {
    const level = parseLevel(twoRooms);
    const steps = stepsFrom(level, 9, 1, 4);
    expect(steps[tileIndex(level, 5, 1)]).toBe(4);
    expect(steps[tileIndex(level, 4, 1)]).toBe(-1);
    expect(steps[tileIndex(level, 11, 1)]).toBe(-1);
  });
});

describe('noise', () => {
  it('is made by a step, a blow, breaking a wall, and a charge, each louder than the last', () => {
    expect(loudness.step).toBeLessThan(loudness.fight);
    expect(loudness.fight).toBeLessThan(loudness.dig);
    expect(loudness.dig).toBeLessThan(loudness.blast);

    const state = inRoom();
    expect(noises(step(state, east))).toEqual([{ type: 'noise', x: 3, y: 2, reach: loudness.step }]);
    expect(noises(step(state, { type: 'wait' }))).toEqual([]);

    giveItem(state, 'pickaxe');
    expect(noises(step(state, { type: 'dig', dx: 0, dy: -1 }))).toEqual([]);
    getPlayer(state).y = 1;
    expect(noises(step(state, { type: 'dig', dx: 0, dy: -1 }))).toEqual([
      { type: 'noise', x: 3, y: 1, reach: loudness.dig },
    ]);

    const charge = giveItem(state, 'blastingCharge');
    expect(noises(step(state, { type: 'blast', item: charge.id, dx: 1, dy: 0 }))).toEqual([
      { type: 'noise', x: 5, y: 1, reach: loudness.blast },
    ]);
  });

  it('is made by a blow, where it lands', () => {
    const state = inRoom();
    addCreature(state, 'husk', 3, 2);
    expect(noises(step(state, east))[0]).toEqual({ type: 'noise', x: 3, y: 2, reach: loudness.fight });
  });

  it('is made, a little, by handling things', () => {
    const state = inRoom();
    placeItem(state, 'dagger', 2, 2);
    expect(noises(step(state, { type: 'pickUp' }))).toEqual([{ type: 'noise', x: 2, y: 2, reach: loudness.handle }]);
    expect(noises(step(state, { type: 'pickUp' }))).toEqual([]);
  });

  it('is quieter the more stealthy the player, down to a least', () => {
    expect(quietened(6, 0)).toBe(6);
    expect(quietened(6, 4)).toBe(2);
    expect(quietened(3, 4)).toBe(1);

    const state = inRoom();
    state.growth.skills.stealth = 3;
    expect(noises(step(state, east))).toEqual([{ type: 'noise', x: 3, y: 2, reach: loudness.step - 3 }]);
  });
});

describe('hearing', () => {
  it('turns a creature toward a sound it is near enough to hear, without its noticing the player', () => {
    const state = withLevel(createGame({ seed: 1 }), twoRooms, 8, 1);
    const creature = unaware(state, 12, 5);
    giveItem(state, 'pickaxe');
    // A step is too quiet to carry round into the next room. Breaking a wall is not.
    step(state, { type: 'move', dx: 1, dy: 0 });
    expect(creature.heard).toBeUndefined();
    step(state, { type: 'dig', dx: 0, dy: -1 });
    expect(creature.heard).toEqual({ x: 9, y: 1 });
    expect(creature.aware).toBe(false);
  });

  it('does not reach a creature too far off by the way round', () => {
    const state = withLevel(createGame({ seed: 1 }), twoRooms, 8, 1);
    const beyond = unaware(state, 11, 1);
    step(state, { type: 'move', dx: 1, dy: 0 });
    expect(beyond.heard).toBeUndefined();
  });

  it('brings the creature to where the sound was, by the way round', () => {
    const state = withLevel(createGame({ seed: 1 }), twoRooms, 8, 1);
    const creature = unaware(state, 12, 5, 'hollowWolf');
    giveItem(state, 'pickaxe');
    step(state, { type: 'move', dx: 1, dy: 0 });
    step(state, { type: 'dig', dx: 0, dy: -1 });
    expect(creature.heard).toEqual({ x: 9, y: 1 });
    const before = stepsFrom(state.level, 9, 1, 40)[tileIndex(state.level, 12, 5)] ?? -1;
    const after = stepsFrom(state.level, 9, 1, 40)[tileIndex(state.level, creature.x, creature.y)] ?? -1;
    expect(after).toBeLessThan(before);
  });

  it('is forgotten once the creature gets there and finds nothing', () => {
    const state = withLevel(createGame({ seed: 1 }), twoRooms, 1, 1);
    const creature = unaware(state, 15, 3);
    creature.heard = { x: 17, y: 3 };
    step(state, { type: 'wait' });
    step(state, { type: 'wait' });
    step(state, { type: 'wait' });
    expect(creature.heard).toBeUndefined();
  });

  it('leaves a creature keeping still where it is', () => {
    const state = inRoom();
    const husk = unaware(state, 5, 2, 'husk');
    husk.provoked = false;
    step(state, east);
    expect(husk.heard).toEqual({ x: 3, y: 2 });
    step(state, { type: 'wait' });
    expect(husk).toMatchObject({ x: 5, y: 2 });
  });

  it('sends a creature that has lost sight of the player to where it last saw them', () => {
    const state = withLevel(createGame({ seed: 1 }), twoRooms, 8, 3);
    const creature = addCreature(state, 'hollowRat', 3, 3);
    step(state, { type: 'wait' });
    expect(creature.heard).toEqual({ x: 8, y: 3 });

    // The player is gone, without a sound, to where it can't see them.
    const player = getPlayer(state);
    player.x = 15;
    player.y = 1;
    refreshSight(state);
    for (let turn = 0; turn < 5; turn += 1) step(state, { type: 'wait' });
    expect(distance(creature, { x: 8, y: 3 })).toBeLessThanOrEqual(2);
    expect(creature.heard).toBeUndefined();
  });
});

describe('sleeping', () => {
  const asleep = (state: GameState, x: number, y: number, kind: Parameters<typeof addCreature>[1] = 'hollowRat') => {
    const creature = unaware(state, x, y, kind);
    creature.asleep = true;
    return creature;
  };

  it('is deaf and blind to the player, however near and however long', () => {
    const state = inRoom();
    const creature = asleep(state, 5, 2);
    step(state, east);
    for (let turn = 0; turn < 20; turn += 1) step(state, { type: 'wait' });
    expect(creature).toMatchObject({ x: 5, y: 2, asleep: true, aware: false });
    expect(creature.heard).toBeUndefined();
  });

  it('sleeps through a fight beside it and a wall broken', () => {
    const state = inRoom();
    const creature = asleep(state, 6, 2);
    addCreature(state, 'husk', 3, 2);
    step(state, east);
    getPlayer(state).y = 1;
    giveItem(state, 'pickaxe');
    step(state, { type: 'dig', dx: 0, dy: -1 });
    expect(creature.asleep).toBe(true);
  });

  it('is woken by a blast it is near enough to hear, and goes to it', () => {
    const state = inRoom();
    const creature = asleep(state, 12, 2);
    const charge = giveItem(state, 'blastingCharge');
    step(state, { type: 'blast', item: charge.id, dx: 1, dy: 0 });
    expect(creature.asleep).toBe(false);
    expect(creature.heard).toBeDefined();
  });

  it('is woken by something dying near it, and not by one dying far off round the walls', () => {
    const state = withLevel(createGame({ seed: 1 }), twoRooms, 8, 1);
    const near = asleep(state, 5, 3);
    const far = asleep(state, 11, 1);
    const rat = addCreature(state, 'hollowRat', 9, 1);
    rat.hp = 1;
    getPlayer(state).hp = 999;
    state.growth.attributes.dexterity = 18;
    let events: GameEvent[] = [];
    for (let blow = 0; blow < 40 && state.actors.includes(rat); blow += 1) events = step(state, east);
    expect(state.actors).not.toContain(rat);
    expect(noises(events)).toContainEqual({ type: 'noise', x: 9, y: 1, reach: loudness.death });
    expect(near.asleep).toBe(false);
    expect(far.asleep).toBe(true);
  });

  it('is woken by a blow, which lands unseen', () => {
    const state = inRoom();
    const creature = asleep(state, 3, 2, 'hollowGiant');
    const events = step(state, east);
    expect(events).toContainEqual({ type: 'ambushed', defenderId: creature.id });
    expect(creature).toMatchObject({ asleep: false, aware: true });
  });
});
