// @vitest-environment node
import { playCommands } from '../test/playCommands';
import { addCreature, giveItem, testRoom, withLevel } from '../test/withLevel';
import { defaultCharacter } from './character';
import { createGame, fighting, getPlayer, holdsGlyph, step } from './game';
import { generateLevel, lastDepth } from './generate';
import { throwRange } from './items';
import { isVisible, terrainAt } from './level';
import { creatureCount } from './populate';
import type { Command, GameEvent, GameState } from './types';

const inRoom = (x = 1, y = 1, role: 'vanguard' | 'breacher' | 'sneak' = 'vanguard') =>
  withLevel(createGame({ seed: 1, character: { ...defaultCharacter, role } }), testRoom, x, y);
const east: Command = { type: 'move', dx: 1, dy: 0 };
const strikes = (count: number): Command[] => Array.from({ length: count }, () => east);
const waits = (count: number): Command[] => Array.from({ length: count }, () => ({ type: 'wait' }));

// Something to hit that won't die and won't hit back.
const dummy = (state: GameState) => {
  const husk = addCreature(state, 'husk', 2, 1);
  husk.hp = 1e6;
  husk.maxHp = 1e6;
  husk.speed = 1;
  return husk;
};

describe('experience', () => {
  it('comes from kills, and brings levels, health, and points to spend', () => {
    const state = inRoom();
    const rat = addCreature(state, 'hollowRat', 2, 1);
    rat.hp = 1;
    rat.speed = 1;
    state.growth.experience = 78;
    const events = playCommands(state, strikes(30));
    expect(events).toContainEqual({ type: 'gainedLevel', level: 3 });
    expect(state.growth).toMatchObject({ experience: 82, level: 3, skillPoints: 2, attributePoints: 0 });
    // Level 2 came first, and each level added three to the most health.
    expect(events.filter((event) => event.type === 'gainedLevel')).toHaveLength(2);
    expect(getPlayer(state).maxHp).toBe(30);
  });

  it('gives an attribute point at every fifth level, to place where the player chooses', () => {
    const state = inRoom();
    const rat = addCreature(state, 'hollowRat', 2, 1);
    rat.hp = 1;
    rat.speed = 1;
    state.growth.experience = 316;
    playCommands(state, strikes(30));
    expect(state.growth).toMatchObject({ level: 5, attributePoints: 1 });

    const before = getPlayer(state).maxHp;
    expect(step(state, { type: 'raise', attribute: 'constitution' })).toEqual([
      { type: 'attributeGrew', attribute: 'constitution', to: 11, chosen: true },
    ]);
    expect(state.growth.attributePoints).toBe(0);
    expect(getPlayer(state).maxHp).toBe(before + 2);
    expect(step(state, { type: 'raise', attribute: 'strength' })).toEqual([{ type: 'refused', reason: 'noPoints' }]);
  });

  it('takes no turn to choose how to grow', () => {
    const state = inRoom();
    state.growth.attributePoints = 1;
    step(state, { type: 'raise', attribute: 'strength' });
    expect(state.time).toBe(0);
  });
});

describe('skills', () => {
  it('train with use, say when they are ready, and advance only by choice', () => {
    const state = inRoom(1, 1, 'breacher');
    dummy(state);
    state.growth.skills.bareHands = 1;
    state.growth.training.bareHands = 25;
    state.growth.skillPoints = 1;
    const before = fighting(state, getPlayer(state)).damage;

    const events = playCommands(state, strikes(400));
    expect(events.filter((event) => event.type === 'skillReady')).toEqual([{ type: 'skillReady', skill: 'bareHands' }]);
    expect(state.growth.skills.bareHands).toBe(1);

    expect(step(state, { type: 'advance', skill: 'bareHands' })).toEqual([{ type: 'skillAdvanced', skill: 'bareHands', rank: 2 }]);
    expect(state.growth.skillPoints).toBe(0);
    const after = fighting(state, getPlayer(state)).damage;
    expect(after[0]).toBeGreaterThan(before[0]);
    expect(after[1]).toBeGreaterThan(before[1]);
  });

  it('cannot be advanced before they are used enough, without a point, or past what the role allows', () => {
    const state = inRoom(1, 1, 'vanguard');
    state.growth.skillPoints = 1;
    expect(step(state, { type: 'advance', skill: 'blades' })).toEqual([{ type: 'refused', reason: 'notReady' }]);
    state.growth.training.blades = 1000;
    state.growth.skillPoints = 0;
    expect(step(state, { type: 'advance', skill: 'blades' })).toEqual([{ type: 'refused', reason: 'noPoints' }]);
    // A Vanguard's bare hands stop at basic.
    state.growth.skillPoints = 5;
    state.growth.skills.bareHands = 1;
    state.growth.training.bareHands = 1000;
    expect(step(state, { type: 'advance', skill: 'bareHands' })).toEqual([{ type: 'refused', reason: 'notReady' }]);
  });

  it('make a weapon clumsy in unskilled hands', () => {
    const state = inRoom();
    const unarmed = fighting(state, getPlayer(state)).accuracy;
    const mace = giveItem(state, 'mace');
    step(state, { type: 'wield', item: mace.id });
    expect(fighting(state, getPlayer(state)).accuracy).toBe(unarmed - 2);
    state.growth.skills.blunt = 2;
    expect(fighting(state, getPlayer(state)).accuracy).toBe(unarmed + 2);
  });

  it('make the bare hands of a Breacher better with every third level', () => {
    const breacher = inRoom(1, 1, 'breacher');
    const vanguard = inRoom(1, 1, 'vanguard');
    [breacher, vanguard].forEach((state) => {
      state.growth.level = 9;
    });
    expect(fighting(breacher, getPlayer(breacher)).damage).toEqual([4, 7]);
    expect(fighting(vanguard, getPlayer(vanguard)).damage).toEqual([1, 4]);
  });
});

describe('attributes', () => {
  it('grow by themselves with use: strength from landing blows', () => {
    const state = inRoom();
    dummy(state);
    const events = playCommands(state, strikes(400));
    expect(events).toContainEqual({ type: 'attributeGrew', attribute: 'strength', to: 11, chosen: false });
    expect(state.growth.attributes.strength).toBe(11);
  });
});

describe('stealth', () => {
  const approach = (stealth: number) => {
    const state = inRoom(1, 1, 'sneak');
    state.growth.skills.stealth = stealth;
    const rat = addCreature(state, 'hollowRat', 8, 1);
    rat.aware = false;
    rat.speed = 1;
    return { state, rat };
  };

  it('lets a quiet player come nearer before a creature notices', () => {
    const loud = approach(0);
    step(loud.state, { type: 'wait' });
    loud.rat.readyAt = 0;
    playCommands(loud.state, waits(3));
    expect(loud.rat.aware).toBe(true);

    const quiet = approach(3);
    quiet.rat.readyAt = 0;
    playCommands(quiet.state, waits(3));
    expect(quiet.rat.aware).toBe(false);
    expect(isVisible(quiet.state.level, 8, 1)).toBe(true);
  });

  it('makes a blow against something unaware land, and land hard, and trains the skill', () => {
    const { state, rat } = approach(2);
    rat.x = 2;
    rat.hp = 1000;
    rat.maxHp = 1000;
    const events = step(state, east);
    expect(events[0]).toEqual({ type: 'ambushed', defenderId: rat.id });
    const blow = events.find((event) => event.type === 'attacked');
    // Bare hands do 1 to 4; unseen, with skilled stealth, four times that.
    expect(blow).toMatchObject({ hit: true });
    expect(blow?.type === 'attacked' && blow.damage % 4).toBe(0);
    expect(state.growth.training.stealth).toBe(5);
    expect(rat.aware).toBe(true);
    expect(step(state, east).some((event) => event.type === 'ambushed')).toBe(false);
  });
});

describe('blasting charges', () => {
  it('fly until a wall stops them, break the walls around where they burst, and hurt whoever is there', () => {
    const state = inRoom(4, 4);
    const charge = giveItem(state, 'blastingCharge');
    // The pillar fills columns 6 and 7 of rows 3 and 4; something stands just past it.
    const rat = addCreature(state, 'hollowRat', 6, 5);
    const events = step(state, { type: 'throw', item: charge.id, dx: 1, dy: 0 });
    expect(events[0]).toMatchObject({ type: 'thrown', fromX: 4, fromY: 4, toX: 5, toY: 4 });
    expect(events[1]).toEqual({ type: 'blasted', x: 5, y: 4, radius: 1 });
    expect(events.filter((event) => event.type === 'terrainChanged')).toHaveLength(2);
    [[6, 3], [6, 4]].forEach(([x = 0, y = 0]) => expect(terrainAt(state.level, x, y)).toBe('floor'));
    expect(state.actors).not.toContain(rat);
    expect(state.kills).toBe(1);
    expect(state.inventory).toEqual([]);
    expect(state.time).toBe(100);
    // The thrower is as near the burst as the rat was, and is caught in it too.
    expect(getPlayer(state).hp).toBeLessThanOrEqual(24 - 8);
    expect(getPlayer(state).hp).toBeGreaterThanOrEqual(24 - 14);
  });

  it('stop at the first creature in the way, and otherwise go as far as a throw goes', () => {
    const state = inRoom(2, 1);
    getPlayer(state).hp = 999;
    const far = giveItem(state, 'blastingCharge');
    expect(step(state, { type: 'throw', item: far.id, dx: 1, dy: 0 })).toContainEqual({ type: 'blasted', x: 7, y: 1, radius: 1 });
    const near = giveItem(state, 'blastingCharge');
    const rat = addCreature(state, 'hollowRat', 5, 1);
    expect(step(state, { type: 'throw', item: near.id, dx: 1, dy: 0 })).toContainEqual({ type: 'blasted', x: 5, y: 1, radius: 1 });
    expect(state.actors).not.toContain(rat);
  });

  it('can be the death of whoever throws one too near', () => {
    const state = inRoom(1, 1);
    getPlayer(state).hp = 5;
    const charge = giveItem(state, 'blastingCharge');
    step(state, { type: 'throw', item: charge.id, dx: -1, dy: 0 });
    expect(state.over).toEqual({ outcome: 'died', killedBy: 'blastingCharge' });
  });

  it('cannot break the edge of the level, and need a direction', () => {
    const state = inRoom(1, 1);
    const charge = giveItem(state, 'blastingCharge');
    expect(step(state, { type: 'throw', item: charge.id, dx: 0, dy: 0 })).toEqual([{ type: 'refused', reason: 'wrongKind' }]);
    step(state, { type: 'throw', item: charge.id, dx: -1, dy: 0 });
    expect(terrainAt(state.level, 0, 1)).toBe('wall');
  });
});

describe('throwing', () => {
  const east = { dx: 1, dy: 0 } as const;

  it('goes further the stronger the thrower and the lighter the thing, and never less than a tile', () => {
    expect(throwRange('dagger', 10)).toBe(5);
    expect(throwRange('dagger', 18)).toBe(9);
    expect(throwRange('pickaxe', 10)).toBe(3);
    expect(throwRange('platedCoat', 10)).toBe(1);
    expect(throwRange('platedCoat', 3)).toBe(1);
  });

  it('leaves the thing lying where its flight ends', () => {
    const state = inRoom(2, 1);
    const dagger = giveItem(state, 'dagger');
    const events = step(state, { type: 'throw', item: dagger.id, ...east });
    expect(events).toContainEqual(expect.objectContaining({ type: 'thrown', fromX: 2, fromY: 1, toX: 7, toY: 1 }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'landed', x: 7, y: 1 }));
    expect(state.inventory).toEqual([]);
    expect(state.items).toEqual([expect.objectContaining({ id: dagger.id, kind: 'dagger', x: 7, y: 1 })]);

    const coat = giveItem(state, 'platedCoat');
    step(state, { type: 'throw', item: coat.id, ...east });
    expect(state.items).toContainEqual(expect.objectContaining({ kind: 'platedCoat', x: 3, y: 1 }));
  });

  it('wounds with a weapon whoever is in the way, and drops at their feet', () => {
    const state = inRoom(2, 1);
    const rat = addCreature(state, 'hollowGiant', 4, 1);
    rat.aware = false;
    const dagger = giveItem(state, 'dagger');
    const events = step(state, { type: 'throw', item: dagger.id, ...east });
    const blow = events.find((event) => event.type === 'attacked' && event.attackerId === state.playerId);
    expect(blow).toMatchObject({ hit: true, x: 4, y: 1 });
    const damage = blow?.type === 'attacked' ? blow.damage : 0;
    expect(damage).toBeGreaterThanOrEqual(2);
    expect(damage).toBeLessThanOrEqual(5);
    expect(rat.hp).toBe(28 - damage);
    expect(state.items).toContainEqual(expect.objectContaining({ kind: 'dagger', x: 4, y: 1 }));
  });

  it('breaks an ink, and will not let go of a cursed thing in hand', () => {
    const state = inRoom(2, 1);
    const ink = giveItem(state, 'inkOfMending');
    expect(step(state, { type: 'throw', item: ink.id, ...east })).toContainEqual(expect.objectContaining({ type: 'shattered', x: 7, y: 1 }));
    expect(state.items).toEqual([]);

    const mace = giveItem(state, 'mace', { blessing: 'cursed' });
    step(state, { type: 'wield', item: mace.id });
    expect(step(state, { type: 'throw', item: mace.id, ...east })).toContainEqual(expect.objectContaining({ type: 'stuck' }));
    expect(state.inventory).toHaveLength(1);
  });
});

describe('the Atrament and the glyph', () => {
  const facing = () => {
    const state = inRoom();
    const atrament = addCreature(state, 'atrament', 2, 1);
    atrament.speed = 1;
    getPlayer(state).hp = 1e6;
    return { state, atrament };
  };

  // Strikes until something of a kind happens, and returns everything that did.
  const strikeUntil = (state: GameState, type: string) => {
    const events: GameEvent[] = [];
    for (let blows = 0; blows < 200 && !events.some((event) => event.type === type); blows += 1) events.push(...step(state, east));
    return events;
  };

  it('takes another shape with each third of its health it loses, and fights as that shape', () => {
    const { state, atrament } = facing();
    expect(fighting(state, atrament).damage).toEqual([4, 9]);
    atrament.hp = 47;
    expect(strikeUntil(state, 'shifted')).toContainEqual({ type: 'shifted', actorId: atrament.id, kind: 'atrament', form: 'hollowWolf' });
    expect(atrament).toMatchObject({ form: 'hollowWolf', glyph: 'd', kind: 'atrament' });
    expect(fighting(state, atrament).damage).toEqual([2, 5]);

    atrament.hp = 24;
    atrament.speed = 1;
    expect(strikeUntil(state, 'shifted')).toContainEqual({ type: 'shifted', actorId: atrament.id, kind: 'atrament', form: 'hollowGiant' });
    expect(fighting(state, atrament).damage).toEqual([4, 9]);
    expect(atrament.glyph).toBe('H');
  });

  it('leaves the glyph where it dies, and taking it rouses everything on the level', () => {
    const { state, atrament } = facing();
    const sleeper = addCreature(state, 'husk', 20, 8);
    sleeper.aware = false;
    atrament.hp = 1;
    strikeUntil(state, 'died');
    expect(state.actors).not.toContain(atrament);
    expect(state.items).toEqual([expect.objectContaining({ kind: 'glyph', x: 2, y: 1 })]);
    expect(holdsGlyph(state)).toBe(false);

    step(state, east);
    const events = step(state, { type: 'pickUp' });
    expect(events.map((event) => event.type)).toEqual(expect.arrayContaining(['pickedUp', 'glyphTaken']));
    expect(holdsGlyph(state)).toBe(true);
    expect(sleeper).toMatchObject({ aware: true, provoked: true });
  });

  it('is on the last level, which has no way further down', () => {
    const { level } = generateLevel(6, lastDepth);
    expect(level.terrain).not.toContain('stairsDown');
    expect(level.terrain).toContain('stairsUp');
    const state = createGame({ seed: 6, depth: lastDepth });
    expect(state.actors.filter((actor) => actor.kind === 'atrament')).toHaveLength(1);
  });
});

describe('getting out', () => {
  it('is refused to anyone without the glyph, and wins the game for whoever has it', () => {
    const state = inRoom(2, 6);
    expect(step(state, { type: 'ascend' })).toEqual([{ type: 'noWayOut' }]);
    giveItem(state, 'glyph');
    expect(step(state, { type: 'ascend' })).toEqual([{ type: 'escaped' }]);
    expect(state.over).toEqual({ outcome: 'won', ending: 'ascended' });
    expect(step(state, { type: 'wait' })).toEqual([]);
  });

  it('is through levels that have filled up again, once each, with everything hunting', () => {
    const state = createGame({ seed: 9, depth: 3 });
    const below = state.actors.length;
    const player = getPlayer(state);
    const stairs = { x: player.x, y: player.y };
    giveItem(state, 'glyph');

    step(state, { type: 'ascend' });
    expect(state.depth).toBe(2);
    expect(state.actors.length).toBeGreaterThanOrEqual(1 + creatureCount(2) * 2);
    expect(state.actors.filter((actor) => actor !== player).every((actor) => actor.aware)).toBe(true);
    expect(new Set(state.actors.map((actor) => `${actor.x},${actor.y}`)).size).toBe(state.actors.length);
    expect(new Set(state.actors.map((actor) => actor.id)).size).toBe(state.actors.length);

    // Going back down and up again does not fill either level a second time.
    const above = state.actors.length;
    Object.assign(player, { x: stairs.x, y: stairs.y });
    const down = state.level.terrain.indexOf('stairsDown');
    Object.assign(player, { x: down % state.level.width, y: Math.floor(down / state.level.width) });
    state.actors = state.actors.filter((actor) => actor === player || actor.x !== player.x || actor.y !== player.y);
    const kept = state.actors.length;
    // Nothing new is to come while this is counted.
    state.level.closed = true;
    Object.values(state.floors).forEach((floor) => {
      floor.level.closed = true;
    });
    step(state, { type: 'descend' });
    expect(state.depth).toBe(3);
    expect(state.actors.length).toBeLessThanOrEqual(below + creatureCount(3));
    step(state, { type: 'ascend' });
    if (state.depth === 2) expect(state.actors.length).toBeLessThanOrEqual(Math.max(above, kept));
  });

  it('brings creatures toward a player they cannot see', () => {
    const state = inRoom(1, 1);
    giveItem(state, 'glyph');
    // In the far corner of the room, well beyond sight.
    const wolf = addCreature(state, 'hollowWolf', 21, 8);
    wolf.aware = false;
    expect(isVisible(state.level, 21, 8)).toBe(false);
    playCommands(state, waits(6));
    expect(wolf.x).toBeLessThan(21);
  });
});
