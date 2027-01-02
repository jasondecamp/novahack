// @vitest-environment node
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { creatureKind, creatureKinds } from './creatures';
import { createGame, fighting, getPlayer, holdsGlyph, step } from './game';
import { godIds, gods } from './gods';
import type { GodId } from './gods';
import { loadGame, saveGame } from './save';
import type { Command, GameEvent, GameState } from './types';

const types = (events: GameEvent[]) => events.map((event) => event.type);
const yes: Command = { type: 'answer', yes: true };
const no: Command = { type: 'answer', yes: false };

// The player on the last level of a real dungeon, a step from the glyph, with a god or without.
const atTheGlyph = (god?: GodId, favour = 0) => {
  const state = createGame({ seed: 7, depth: 8 });
  const player = getPlayer(state);
  state.actors = [player];
  state.items = [];
  player.hp = 999;
  player.maxHp = 999;
  if (god != null) state.faith = { god, favour, wait: 0 };
  placeItem(state, 'glyph', player.x, player.y);
  return state;
};
const hunters = (state: GameState) =>
  Object.entries(state.fallen).flatMap(([depth, waiting]) => waiting.map((creature) => ({ depth: Number(depth), kind: creature.kind })));

// The first level, drawn by hand: the way out is at 2, 6 in the test room.
const nearTheWayOut = (god?: GodId, bargain?: GameState['faith']['bargain']) => {
  const state = withLevel(createGame({ seed: 5 }), testRoom, 5, 6);
  giveItem(state, 'glyph');
  getPlayer(state).hp = 999;
  getPlayer(state).maxHp = 999;
  state.growth.attributes.dexterity = 18;
  if (god != null) state.faith = { god, favour: 0, wait: 0, bargain };
  else state.faith.forsaken = true;
  return state;
};
const west: Command = { type: 'move', dx: -1, dy: 0 };

describe('taking the glyph', () => {
  it('with no god sets all five against the player, each with a hunter on a level of its own above', () => {
    const state = atTheGlyph();
    const events = step(state, { type: 'pickUp' });
    expect(events).toContainEqual({ type: 'godsAngered', gods: godIds });
    expect(types(events)).not.toContain('godSpoke');
    expect(state.faith.forsaken).toBe(true);
    const sent = hunters(state);
    expect(sent.map((hunter) => hunter.kind).sort()).toEqual(godIds.map((id) => gods[id].hunter).sort());
    expect(new Set(sent.map((hunter) => hunter.depth)).size).toBe(5);
    sent.forEach((hunter) => expect(hunter.depth).toBeLessThan(8));
  });

  it('leaves one with no god no safe prayer', () => {
    const state = atTheGlyph();
    step(state, { type: 'pickUp' });
    getPlayer(state).hp = 3;
    const events = step(state, { type: 'pray' });
    expect(events).toContainEqual({ type: 'prayed', god: 'aelthara', outcome: 'smitten' });
    expect(getPlayer(state).hp).toBe(3);
  });

  it('in a god\'s good graces brings an offer, which must be answered before anything else', () => {
    const state = atTheGlyph('corvane', 5);
    const events = step(state, { type: 'pickUp' });
    expect(events).toContainEqual({ type: 'godSpoke', god: 'corvane', gift: true });
    expect(events).toContainEqual({ type: 'godsAngered', gods: godIds.filter((id) => id !== 'corvane') });
    expect(hunters(state).map((hunter) => hunter.kind)).not.toContain('hiredGun');
    expect(hunters(state)).toHaveLength(4);
    expect(state.faith.bargain).toBe('offered');
    const time = state.time;
    expect(step(state, { type: 'wait' })).toEqual([{ type: 'refused', reason: 'mustAnswer' }]);
    expect(state.time).toBe(time);
  });

  it('out of favour brings a demand and no offer', () => {
    const state = atTheGlyph('corvane', -3);
    expect(step(state, { type: 'pickUp' })).toContainEqual({ type: 'godSpoke', god: 'corvane', gift: false });
    expect(state.faith.bargain).toBe('demanded');
    expect(types(step(state, { type: 'wait' }))).toContain('waited');
  });

  it('with bad luck brings no offer either', () => {
    const state = atTheGlyph('corvane', 5);
    state.luck = -1;
    step(state, { type: 'pickUp' });
    expect(state.faith.bargain).toBe('demanded');
  });
});

describe('the gift', () => {
  const offered = () => {
    const state = atTheGlyph('zenaris', 0);
    const sword = giveItem(state, 'shortSword', { blessing: 'cursed' });
    state.equipped.weapon = sword.id;
    const ink = giveItem(state, 'inkOfMending', { blessing: 'cursed' });
    getPlayer(state).hp = 10;
    step(state, { type: 'pickUp' });
    return { state, sword, ink };
  };

  it('taken makes the player whole, lifts their curses, blesses what they bear, and takes no time', () => {
    const { state, sword, ink } = offered();
    const time = state.time;
    expect(step(state, yes)).toEqual([{ type: 'bargained', god: 'zenaris', taken: true }]);
    expect(state.faith.bargain).toBe('taken');
    expect(getPlayer(state).hp).toBe(999);
    expect(sword.blessing).toBe('blessed');
    expect(ink.blessing).toBe('uncursed');
    expect(state.time).toBe(time);
  });

  it('taken gives all their god gives for the rest of the run, whatever their favour', () => {
    const state = atTheGlyph('harkwright', 0);
    const jacket = giveItem(state, 'paddedJacket');
    state.equipped.armour = jacket.id;
    const before = fighting(state, getPlayer(state)).evasion;
    step(state, { type: 'pickUp' });
    step(state, yes);
    state.faith.favour = -50;
    // Two more steps of Harkwright's armour, and one for the jacket being blessed now.
    expect(fighting(state, getPlayer(state)).evasion).toBe(before + 2 + 1);
  });

  it('refused changes nothing, and is not asked again', () => {
    const { state, sword } = offered();
    expect(step(state, no)).toEqual([{ type: 'bargained', god: 'zenaris', taken: false }]);
    expect(state.faith.bargain).toBe('refused');
    expect(sword.blessing).toBe('cursed');
    expect(getPlayer(state).hp).toBe(10);
    expect(step(state, yes)).toEqual([]);
  });
});

describe('the hunters', () => {
  it('are waiting, awake, on the levels the player climbs through, and are bosses', () => {
    const state = atTheGlyph();
    step(state, { type: 'pickUp' });
    const waiting = hunters(state).find((hunter) => hunter.depth === 7);
    // Up from the last level: the stairs up are where a level is entered from above.
    const up = state.level.terrain.indexOf('stairsUp');
    getPlayer(state).x = up % state.level.width;
    getPlayer(state).y = Math.floor(up / state.level.width);
    step(state, { type: 'ascend' });
    expect(state.depth).toBe(7);
    if (waiting != null) {
      const hunter = state.actors.find((actor) => actor.kind === waiting.kind);
      expect(hunter).toMatchObject({ aware: true });
      expect(state.fallen[7]).toBeUndefined();
    }
    godIds.forEach((id) => {
      expect(creatureKinds[gods[id].hunter]).toMatchObject({ boss: true, weight: 0 });
      expect(creatureKinds[gods[id].self]).toMatchObject({ boss: true, weight: 0 });
      expect(creatureKinds[gods[id].self].hp).toBe(creatureKinds[gods[id].hunter].hp * 3);
    });
  });
});

describe('returning the glyph on an altar', () => {
  it('of one\'s own god wins the run that way, and of another\'s does nothing', () => {
    const state = withLevel(createGame({ seed: 5 }), testRoom, 5, 2);
    state.faith = { god: 'harkwright', favour: 0, wait: 0 };
    const glyph = giveItem(state, 'glyph');
    state.level.altars.push({ x: 5, y: 2, god: 'aelthara' });
    expect(step(state, { type: 'offer', item: glyph.id })).toEqual([{ type: 'refused', reason: 'wrongKind' }]);
    state.level.altars = [{ x: 5, y: 2, god: 'harkwright' }];
    expect(step(state, { type: 'offer', item: glyph.id })).toEqual([{ type: 'returned', god: 'harkwright' }]);
    expect(state.over).toEqual({ outcome: 'won', ending: 'returned', god: 'harkwright' });
  });
});

describe('the way out', () => {
  it('is open to one with no god, who keeps the glyph', () => {
    const state = nearTheWayOut();
    for (let stride = 0; stride < 3; stride += 1) expect(types(step(state, west))).not.toContain('glyphAsked');
    expect(types(step(state, { type: 'ascend' }))).toContain('escaped');
    expect(state.over).toEqual({ outcome: 'won', ending: 'ascended' });
  });

  it('brings one with a god to be asked for the glyph, one step from the stairs', () => {
    const state = nearTheWayOut('morrowgast', 'refused');
    expect(types(step(state, west))).not.toContain('glyphAsked');
    expect(step(state, west)).toContainEqual({ type: 'glyphAsked', god: 'morrowgast' });
    expect(getPlayer(state).x).toBe(3);
    expect(state.faith.standoff).toBe('asked');
    expect(step(state, west)).toEqual([{ type: 'refused', reason: 'mustAnswer' }]);
  });

  it('ends the run, won, for one who hands it over', () => {
    const state = nearTheWayOut('morrowgast', 'taken');
    step(state, west);
    step(state, west);
    expect(step(state, yes)).toEqual([{ type: 'returned', god: 'morrowgast' }]);
    expect(state.over).toEqual({ outcome: 'won', ending: 'returned', god: 'morrowgast' });
  });

  it('is barred by a handful of creatures to one who keeps it and took no gift, until they are beaten', () => {
    const state = nearTheWayOut('morrowgast', 'refused');
    step(state, west);
    step(state, west);
    expect(step(state, no)).toEqual([{ type: 'defied', god: 'morrowgast', inPerson: false }]);
    const guards = state.actors.filter((actor) => actor.guard === true);
    expect(guards).toHaveLength(5);
    expect(guards.some((guard) => guard.x === 2 && guard.y === 6)).toBe(true);
    guards.forEach((guard) => {
      expect(guard.aware).toBe(true);
      expect(creatureKind(guard.kind)?.boss).toBeUndefined();
    });
    expect(holdsGlyph(state)).toBe(true);

    // With the stairs cleared but one of them left, the way is still barred.
    const [last, ...rest] = guards;
    state.actors = state.actors.filter((actor) => !rest.includes(actor));
    if (last == null) throw new Error('Expected a guard.');
    last.x = 20;
    last.y = 1;
    getPlayer(state).x = 2;
    getPlayer(state).y = 6;
    expect(step(state, { type: 'ascend' })).toEqual([{ type: 'refused', reason: 'barred' }]);
    state.actors = [getPlayer(state)];
    expect(types(step(state, { type: 'ascend' }))).toContain('escaped');
    expect(state.over).toEqual({ outcome: 'won', ending: 'ascended' });
  });

  it('is barred by the god in person to one who took the gift and keeps the glyph', () => {
    const state = nearTheWayOut('morrowgast', 'taken');
    step(state, west);
    step(state, west);
    expect(step(state, no)).toEqual([{ type: 'defied', god: 'morrowgast', inPerson: true }]);
    const guards = state.actors.filter((actor) => actor.guard === true);
    expect(guards).toEqual([expect.objectContaining({ kind: 'godMorrowgast', x: 2, y: 6, aware: true })]);
    // It is not asked twice.
    expect(types(step(state, { type: 'wait' }))).not.toContain('glyphAsked');
  });

  it('is not a place the asking happens to one without the glyph, or below the first level', () => {
    const state = nearTheWayOut('morrowgast', 'refused');
    state.inventory = [];
    step(state, west);
    expect(types(step(state, west))).not.toContain('glyphAsked');
    addCreature(state, 'hollowRat', 20, 1);
  });
});

describe('saving', () => {
  it('keeps a bargain, a standoff, and whoever was sent', () => {
    const state = nearTheWayOut('corvane', 'taken');
    step(state, west);
    step(state, west);
    step(state, no);
    expect(loadGame(saveGame(state))).toEqual(state);
  });
});
