// @vitest-environment node
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { createGame, getPlayer, hungerStage, step } from './game';
import { describeItem, mealOf, stacksWith } from './items';
import { parseLevel } from './level';
import { loadGame, saveGame } from './save';
import type { Command, GameEvent, GameState } from './types';

const inRoom = (x = 2, y = 2) => withLevel(createGame({ seed: 1 }), testRoom, x, y);
const wait: Command = { type: 'wait' };
const types = (events: GameEvent[]) => events.map((event) => event.type);
const turns = (state: GameState) => state.time / 100;

// A corridor with a corner in it: from the far end, the near end is out of sight.
const corner: readonly string[] = [
  '##########',
  '#.......##',
  '#######.##',
  '#######.##',
  '#######.##',
  '##########',
];

describe('hunger', () => {
  it('starts the player fed, and takes one from them a turn', () => {
    const state = inRoom();
    expect(state.nutrition).toBe(900);
    expect(hungerStage(state.nutrition)).toBe('fed');
    step(state, wait);
    step(state, wait);
    expect(state.nutrition).toBe(898);
    // What takes no time costs nothing.
    step(state, { type: 'pickUp' });
    expect(state.nutrition).toBe(898);
  });

  it('goes by the time that passes, not by how much the player does in it', () => {
    const state = inRoom();
    getPlayer(state).speed = 200;
    step(state, wait);
    step(state, wait);
    expect(state.nutrition).toBe(899);
  });

  it('has its stages at NetHack\'s figures', () => {
    expect([1001, 1000, 150, 149, 50, 49, 0, -1].map(hungerStage)).toEqual([
      'satiated', 'fed', 'fed', 'hungry', 'hungry', 'weak', 'weak', 'fainting',
    ]);
  });

  it('tells the player when how fed they are changes, and only then', () => {
    const state = inRoom();
    state.nutrition = 151;
    expect(step(state, wait)).toEqual([{ type: 'waited', actorId: state.playerId }]);
    expect(step(state, wait)).toContainEqual({ type: 'hunger', stage: 'hungry', from: 'fed' });
    expect(types(step(state, wait))).not.toContain('hunger');
    state.nutrition = 50;
    expect(step(state, wait)).toContainEqual({ type: 'hunger', stage: 'weak', from: 'hungry' });
  });

  it('makes the weak less strong', () => {
    const state = inRoom();
    state.growth.attributes.strength = 14;
    const fed = step(state, { type: 'throw', item: giveItem(state, 'dagger').id, dx: 1, dy: 0 });
    state.nutrition = 10;
    const weak = step(state, { type: 'throw', item: giveItem(state, 'dagger').id, dx: 1, dy: 0 });
    const flown = (events: GameEvent[]) => events.flatMap((event) => (event.type === 'thrown' ? [event.toX - event.fromX] : []));
    expect(flown(fed)).toEqual([7]);
    expect(flown(weak)).toEqual([6]);
  });

  it('has the fainting pass out now and then, the rest of the level going on without them', () => {
    const state = inRoom();
    state.nutrition = -150;
    let fainted: GameEvent | undefined;
    for (let turn = 0; turn < 40 && fainted == null; turn += 1) {
      fainted = step(state, wait).find((event) => event.type === 'fainted');
    }
    // Sixteen chances in thirty-five a turn, at this depth of hunger, and out for ten turns and a tenth of the depth.
    expect(fainted).toMatchObject({ type: 'fainted', turns: 25 });
    expect(turns(state)).toBeGreaterThan(25);
    expect(state.over).toBeUndefined();
  });

  it('starves whoever goes on long enough, sooner the weaker their constitution', () => {
    const state = inRoom();
    state.growth.attributes.constitution = 10;
    state.nutrition = -399;
    getPlayer(state).hp = 999;
    const events: GameEvent[] = [];
    for (let turn = 0; turn < 5 && state.over == null; turn += 1) events.push(...step(state, wait));
    expect(state.over).toEqual({ outcome: 'died', killedBy: 'starvation' });
    expect(events).toContainEqual({ type: 'died', actorId: state.playerId, kind: 'player', x: 2, y: 2 });
  });
});

describe('eating', () => {
  it('takes a meal\'s turns in one go, feeding as it goes, and the food is gone', () => {
    const state = inRoom();
    state.nutrition = 100;
    const ration = giveItem(state, 'ration');
    const events = step(state, { type: 'eat', item: ration.id });
    expect(types(events)).toEqual(['eating', 'noise', 'ate', 'hunger']);
    expect(events.at(-1)).toEqual({ type: 'hunger', stage: 'fed', from: 'hungry' });
    expect(turns(state)).toBe(5);
    expect(state.nutrition).toBe(100 + 800 - 5);
    expect(state.inventory).toEqual([]);
  });

  it('eats what lies underfoot where it lies, and nothing that is not food', () => {
    const state = inRoom();
    const apple = placeItem(state, 'apple', 2, 2);
    expect(types(step(state, { type: 'eat', item: apple.id }))).toContain('ate');
    expect(state.items).toEqual([]);
    expect(state.inventory).toEqual([]);

    const far = placeItem(state, 'apple', 3, 2);
    expect(step(state, { type: 'eat', item: far.id })).toEqual([{ type: 'refused', reason: 'notCarried' }]);
    expect(step(state, { type: 'eat', item: giveItem(state, 'dagger').id })).toEqual([{ type: 'refused', reason: 'wrongKind' }]);
    expect(turns(state)).toBe(1);
  });

  it('is broken off when something comes into view, and the rest is kept to go back to', () => {
    const state = withLevel(createGame({ seed: 1 }), corner, 1, 1);
    state.nutrition = 100;
    giveItem(state, 'ration');
    const ration = giveItem(state, 'ration');
    const wolf = addCreature(state, 'hollowWolf', 7, 4);
    wolf.heard = { x: 1, y: 1 };
    wolf.aware = false;

    const events = step(state, { type: 'eat', item: ration.id });
    expect(events).toContainEqual({ type: 'interrupted', what: 'eat', by: 'seen' });
    expect(types(events)).not.toContain('ate');
    expect(ration.eaten).toBeGreaterThan(0);
    expect(ration.eaten).toBeLessThan(5);
    expect(state.nutrition).toBeGreaterThan(100);
    // What is left is a thing of its own, under its own letter.
    expect(describeItem(ration, state.lore)).toBe('partly eaten ration');
    expect(state.inventory.map((item) => item.letter)).toEqual(['a', 'b']);
    expect(stacksWith(ration, ration)).toBe(false);

    // Going back to it takes only the turns that were left. The wolf is already in view, so it does not break in again by being there.
    state.actors = [getPlayer(state)];
    const eaten = ration.eaten ?? 0;
    const before = turns(state);
    const again = step(state, { type: 'eat', item: ration.id });
    expect(again[0]).toMatchObject({ type: 'eating', resumed: true });
    expect(types(again)).toContain('ate');
    expect(turns(state) - before).toBe(5 - eaten);
  });

  it('is not broken off by a creature that was in view when it began, until that creature strikes', () => {
    const state = inRoom();
    state.nutrition = 100;
    const ration = giveItem(state, 'ration');
    const husk = addCreature(state, 'husk', 6, 2);
    husk.provoked = false;
    expect(types(step(state, { type: 'eat', item: ration.id }))).toContain('ate');

    state.nutrition = 100;
    const next = giveItem(state, 'ration');
    getPlayer(state).hp = 999;
    const rat = addCreature(state, 'hollowRat', 3, 2);
    const events = step(state, { type: 'eat', item: next.id });
    expect(state.actors).toContain(rat);
    expect(events).toContainEqual({ type: 'interrupted', what: 'eat', by: 'attacked' });
    expect(next.eaten).toBe(1);
  });

  it('stops when the player is full, and chokes one who eats on past that', () => {
    // A ration on a full stomach: the fourth mouthful of five is one too many.
    const state = inRoom();
    const ration = giveItem(state, 'ration');
    const events = step(state, { type: 'eat', item: ration.id });
    expect(events).toContainEqual({ type: 'interrupted', what: 'eat', by: 'full' });
    expect(events.at(-1)).toEqual({ type: 'hunger', stage: 'satiated', from: 'fed' });
    expect(ration.eaten).toBe(4);
    expect(state.nutrition).toBe(900 + 640 - 4);

    let choked = 0;
    let lived = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const glutton = withLevel(createGame({ seed }), testRoom, 2, 2);
      glutton.nutrition = 1990;
      const outcome = step(glutton, { type: 'eat', item: giveItem(glutton, 'ration').id }).find((event) => event.type === 'choked');
      if (outcome?.type !== 'choked') continue;
      choked += 1;
      if (outcome.survived) {
        lived += 1;
        expect(glutton.over).toBeUndefined();
        expect(glutton.nutrition).toBeLessThan(1500);
      } else {
        expect(glutton.over).toEqual({ outcome: 'died', killedBy: 'choking' });
      }
    }
    expect(choked).toBe(60);
    expect(lived).toBeLessThan(12);
  });
});

describe('remains', () => {
  const kill = (state: GameState, kind: Parameters<typeof addCreature>[1]) => {
    const creature = addCreature(state, kind, 3, 2);
    creature.hp = 1;
    getPlayer(state).hp = 999;
    state.growth.attributes.dexterity = 18;
    for (let blow = 0; blow < 60 && state.actors.includes(creature); blow += 1) step(state, { type: 'move', dx: 1, dy: 0 });
    return state.items.filter((item) => item.kind === 'remains');
  };
  const open = (seed: number) => {
    const state = withLevel(createGame({ seed }), testRoom, 2, 2);
    delete state.level.closed;
    return state;
  };

  it('are left about one death in two, one in three by the small, and never by what has no body', () => {
    const count = (kind: Parameters<typeof addCreature>[1]) => {
      let left = 0;
      for (let seed = 1; seed <= 120; seed += 1) left += kill(open(seed), kind).length;
      return left;
    };
    const wolves = count('hollowWolf');
    const rats = count('hollowRat');
    expect(wolves).toBeGreaterThan(45);
    expect(wolves).toBeLessThan(75);
    expect(rats).toBeGreaterThan(25);
    expect(rats).toBeLessThan(55);
    expect(count('spectre')).toBe(0);
    expect(count('hollowKnight')).toBe(0);
    expect(kill(inRoom(), 'hollowWolf')).toEqual([]);
  });

  it('are named for what they were, feed as it would, and take longer the bigger it was', () => {
    const state = inRoom();
    const rat = placeItem(state, 'remains', 2, 2, { of: 'hollowRat', died: 0 });
    const giant = placeItem(state, 'remains', 2, 2, { of: 'hollowGiant', died: 0 });
    expect(describeItem(rat, state.lore)).toBe('hollow rat remains');
    expect(mealOf(rat)).toEqual({ nutrition: 250, turns: 3 });
    expect(mealOf(giant)).toEqual({ nutrition: 750, turns: 38 });
    expect(mealOf(giveItem(state, 'dagger'))).toBeUndefined();
    expect(stacksWith(rat, rat)).toBe(false);
  });

  it('do what the creature was when eaten to the end: a wolf\'s quicken, a giant\'s strengthen', () => {
    const state = inRoom();
    const wolf = placeItem(state, 'remains', 2, 2, { of: 'hollowWolf', died: 0 });
    const events = step(state, { type: 'eat', item: wolf.id });
    expect(events).toContainEqual({ type: 'ate', item: wolf, x: 2, y: 2, effect: 'quicken' });
    expect(state.effects.quickUntil).toBe(state.time + 2000);

    const giant = placeItem(state, 'remains', 2, 2, { of: 'hollowGiant', died: state.time });
    state.nutrition = 100;
    step(state, { type: 'eat', item: giant.id });
    expect(state.growth.attributes.strength).toBe(11);
    expect(state.items).toEqual([]);
  });

  it('go off with age: fresh ones are safe, old ones hurt, and the oldest are spat out', () => {
    const eatAt = (age: number, seed: number) => {
      const state = withLevel(createGame({ seed }), testRoom, 2, 2);
      state.time = age * 100;
      getPlayer(state).readyAt = state.time;
      const rat = placeItem(state, 'remains', 2, 2, { of: 'hollowRat', died: 0 });
      return { state, events: step(state, { type: 'eat', item: rat.id }) };
    };
    for (let seed = 1; seed <= 30; seed += 1) {
      // Under forty turns old nothing can be wrong; past a hundred and seventy-four it is always tainted.
      expect(types(eatAt(39, seed).events)).not.toContain('sickened');
      const old = eatAt(180, seed);
      const sick = old.events.find((event) => event.type === 'sickened');
      expect(sick).toMatchObject({ tainted: true });
      expect(types(old.events)).not.toContain('ate');
      expect(old.state.items).toEqual([]);
      expect(getPlayer(old.state).hp).toBeLessThanOrEqual(24 - 6);
    }
    // In between it is a matter of luck, and what has only gone off is still eaten.
    const between = Array.from({ length: 30 }, (_, index) => eatAt(100, index + 1).events);
    const off = between.filter((events) => events.some((event) => event.type === 'sickened' && !event.tainted));
    expect(off.length).toBeGreaterThan(0);
    off.forEach((events) => expect(types(events)).toContain('ate'));
  });

  it('can kill', () => {
    const state = inRoom();
    state.time = 30000;
    getPlayer(state).readyAt = 30000;
    getPlayer(state).hp = 3;
    const rat = placeItem(state, 'remains', 2, 2, { of: 'hollowRat', died: 0 });
    step(state, { type: 'eat', item: rat.id });
    expect(state.over).toEqual({ outcome: 'died', killedBy: 'taintedRemains' });
  });

  it('are as fresh as the death that left them, and safe to eat straight away', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const state = open(seed);
      const [remains] = kill(state, 'husk');
      if (remains == null) continue;
      expect(remains.died).toBeGreaterThanOrEqual(0);
      getPlayer(state).x = remains.x;
      getPlayer(state).y = remains.y;
      expect(types(step(state, { type: 'eat', item: remains.id }))).not.toContain('sickened');
    }
  });

  it('are called faded once they are old enough to be bad beyond doubt, and not before', () => {
    const state = inRoom();
    const lying = placeItem(state, 'remains', 5, 5, { of: 'hollowRat', died: 0 });
    const held = giveItem(state, 'remains', { of: 'hollowWolf', died: 0 });
    state.time = 17300;
    getPlayer(state).readyAt = 17300;
    step(state, wait);
    expect(describeItem(lying, state.lore)).toBe('hollow rat remains');
    step(state, wait);
    expect(describeItem(lying, state.lore)).toBe('faded hollow rat remains');
    expect(describeItem(held, state.lore)).toBe('faded hollow wolf remains');
    // Whatever is called faded is tainted, whatever the luck.
    getPlayer(state).hp = 999;
    expect(step(state, { type: 'eat', item: held.id })).toContainEqual(expect.objectContaining({ type: 'sickened', tainted: true }));
  });

  it('rot away to nothing after two hundred and fifty turns, on the floor, in the pack, and on a level left behind', () => {
    const state = inRoom();
    const lying = placeItem(state, 'remains', 5, 5, { of: 'hollowRat', died: 0 });
    const held = giveItem(state, 'remains', { of: 'hollowWolf', died: 0 });
    state.time = 24900;
    getPlayer(state).readyAt = 24900;
    expect(types(step(state, wait))).not.toContain('rotted');
    const events = step(state, wait);
    expect(events).toContainEqual({ type: 'rotted', item: lying, x: 5, y: 5, carried: false });
    expect(events).toContainEqual({ type: 'rotted', item: held, x: 2, y: 2, carried: true });
    expect(state.items).toEqual([]);
    expect(state.inventory).toEqual([]);

    const away = createGame({ seed: 3 });
    const player = getPlayer(away);
    away.level = parseLevel(['#####', '#.>.#', '#####']);
    away.actors = [player];
    player.x = 2;
    player.y = 1;
    away.items = [];
    placeItem(away, 'remains', 1, 1, { of: 'hollowRat', died: 0 });
    placeItem(away, 'apple', 1, 1);
    step(away, { type: 'descend' });
    away.time = 30000;
    player.readyAt = 30000;
    step(away, { type: 'ascend' });
    expect(away.items.map((item) => item.kind)).toEqual(['apple']);
  });
});

describe('digging', () => {
  it('is broken off like a meal, and taken up again where it was left', () => {
    const state = withLevel(createGame({ seed: 1 }), corner, 1, 1);
    giveItem(state, 'pickaxe');
    const wolf = addCreature(state, 'hollowWolf', 7, 3);
    wolf.aware = false;
    wolf.heard = { x: 1, y: 1 };
    const events = step(state, { type: 'dig', dx: 0, dy: 1 });
    expect(events.at(-1)).toEqual({ type: 'interrupted', what: 'dig', by: 'seen' });
    expect(types(events)).not.toContain('terrainChanged');
    const done = state.digging?.done ?? 0;
    expect(state.digging).toEqual({ x: 1, y: 2, done });
    expect(done).toBeGreaterThan(0);

    state.actors = [getPlayer(state)];
    const before = turns(state);
    expect(types(step(state, { type: 'dig', dx: 0, dy: 1 }))).toContain('terrainChanged');
    expect(turns(state) - before).toBe(3 - done);
    expect(state.digging).toBeUndefined();
  });

  it('starts afresh at another wall', () => {
    const state = inRoom(5, 2);
    giveItem(state, 'pickaxe');
    state.digging = { x: 6, y: 1, done: 2 };
    step(state, { type: 'dig', dx: 1, dy: 1 });
    expect(turns(state)).toBe(3);
    expect(state.digging).toBeUndefined();
  });
});

describe('saving', () => {
  it('keeps how fed the player is, a meal half eaten, and a wall half dug', () => {
    const state = inRoom();
    state.nutrition = 321;
    state.digging = { x: 3, y: 2, done: 1 };
    giveItem(state, 'ration', { eaten: 2 });
    placeItem(state, 'remains', 4, 4, { of: 'hollowWolf', died: 12 });
    const loaded = loadGame(saveGame(state));
    expect(loaded).toEqual(state);
  });
});
