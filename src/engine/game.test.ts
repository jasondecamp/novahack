// @vitest-environment node
import { playCommands } from '../test/playCommands';
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { createGame, fighting, getPlayer, step as stepAloud } from './game';
import { generateLevel } from './generate';
import { itemKinds } from './items';
import { isVisible, terrainAt } from './level';
import { creatureCount } from './populate';
import type { Actor, Command, GameEvent, GameState } from './types';

// These tests are about what an action does, not how it sounds: sound.test.ts covers that.
const step = (state: GameState, command: Command): GameEvent[] =>
  stepAloud(state, command).filter((event) => event.type !== 'noise');

const route: Command[] = [
  { type: 'move', dx: 1, dy: 0 },
  { type: 'move', dx: 0, dy: 1 },
  { type: 'dig', dx: 1, dy: 0 },
  { type: 'wait' },
  { type: 'move', dx: -1, dy: -1 },
  { type: 'move', dx: 1, dy: 1 },
  { type: 'wait' },
  { type: 'wait' },
];

const inRoom = (x: number, y: number) => withLevel(createGame({ seed: 1 }), testRoom, x, y);
const waits = (count: number): Command[] => Array.from({ length: count }, () => ({ type: 'wait' }));

describe('createGame', () => {
  it('builds the same game from the same seed', () => {
    expect(createGame({ seed: 1234 })).toEqual(createGame({ seed: 1234 }));
  });

  it('starts the player on the stairs up, seeing where they stand, with creatures about but not near', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const state = createGame({ seed });
      const player = getPlayer(state);
      expect(terrainAt(state.level, player.x, player.y)).toBe('stairsUp');
      expect(isVisible(state.level, player.x, player.y)).toBe(true);
      const others = state.actors.filter((actor) => actor !== player);
      expect(others.length).toBeGreaterThanOrEqual(creatureCount(1));
      others.forEach((other) => {
        expect(terrainAt(state.level, other.x, other.y)).toBe('floor');
        expect(Math.max(Math.abs(other.x - player.x), Math.abs(other.y - player.y))).toBeGreaterThanOrEqual(6);
      });
      expect(new Set(state.actors.map((actor) => actor.id)).size).toBe(state.actors.length);
    }
  });
});

describe('step', () => {
  it('plays the same game from the same seed and commands', () => {
    const first = createGame({ seed: 77 });
    const second = createGame({ seed: 77 });
    expect(playCommands(first, route)).toEqual(playCommands(second, route));
    expect(first).toEqual(second);
  });

  it('continues identically after being saved and loaded partway', () => {
    const played = createGame({ seed: 77 });
    playCommands(played, route.slice(0, 3));
    const loaded = JSON.parse(JSON.stringify(played)) as GameState;
    expect(playCommands(loaded, route.slice(3))).toEqual(playCommands(played, route.slice(3)));
    expect(loaded).toEqual(played);
  });

  it('moves the player, reports it, and spends time', () => {
    const state = inRoom(1, 1);
    const events = step(state, { type: 'move', dx: 1, dy: 1 });
    expect(events).toEqual([
      { type: 'moved', actorId: 1, fromX: 1, fromY: 1, toX: 2, toY: 2 },
      { type: 'sightChanged' },
    ]);
    expect(getPlayer(state)).toMatchObject({ x: 2, y: 2 });
    expect(state.time).toBe(100);
  });

  it('stops at a wall without spending time', () => {
    const state = inRoom(1, 1);
    expect(step(state, { type: 'move', dx: -1, dy: 0 })).toEqual([{ type: 'blocked', actorId: 1, x: 0, y: 1 }]);
    expect(getPlayer(state)).toMatchObject({ x: 1, y: 1 });
    expect(state.time).toBe(0);
  });

  it('spends less time on an action the faster the actor is', () => {
    const state = inRoom(1, 1);
    getPlayer(state).speed = 200;
    step(state, { type: 'wait' });
    expect(state.time).toBe(50);
  });

  it('digs through a wall with a tool, slowly, and the way can then be walked and seen through', () => {
    const state = inRoom(14, 5);
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([{ type: 'refused', reason: 'noTool' }]);
    expect(state.time).toBe(0);
    giveItem(state, 'pickaxe');
    expect(isVisible(state.level, 17, 5)).toBe(false);
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([
      { type: 'terrainChanged', x: 15, y: 5, from: 'wall', to: 'floor' },
      { type: 'sightChanged' },
    ]);
    expect(isVisible(state.level, 17, 5)).toBe(true);
    expect(state.time).toBe(300);
    expect(step(state, { type: 'move', dx: 1, dy: 0 })[0]).toMatchObject({ type: 'moved', toX: 15, toY: 5 });
  });

  it('cannot dig through the boundary of the level', () => {
    const state = inRoom(1, 1);
    giveItem(state, 'pickaxe');
    expect(step(state, { type: 'dig', dx: 0, dy: -1 })).toEqual([{ type: 'resisted', x: 1, y: 0 }]);
    expect(terrainAt(state.level, 1, 0)).toBe('wall');
  });

  it('does nothing when asked to dig at open floor', () => {
    const state = inRoom(1, 1);
    giveItem(state, 'pickaxe');
    expect(step(state, { type: 'dig', dx: 1, dy: 0 })).toEqual([]);
    expect(state.time).toBe(0);
  });
});

describe('stairs', () => {
  it('takes no time to look for stairs that are not there', () => {
    const state = inRoom(1, 1);
    expect(step(state, { type: 'descend' })).toEqual([{ type: 'noStairs', direction: 'down' }]);
    expect(step(state, { type: 'ascend' })).toEqual([{ type: 'noStairs', direction: 'up' }]);
    expect(state.depth).toBe(1);
    expect(state.time).toBe(0);
  });

  it('will not lead out of the dungeon yet', () => {
    const state = inRoom(2, 6);
    expect(step(state, { type: 'ascend' })).toEqual([{ type: 'noWayOut' }]);
    expect(state.depth).toBe(1);
  });

  it('leads down to the next level, which the seed and depth alone decide', () => {
    const state = inRoom(17, 6);
    expect(step(state, { type: 'descend' })[0]).toEqual({ type: 'arrived', depth: 2, from: 'above' });
    const below = generateLevel(1, 2);
    expect(state.depth).toBe(2);
    expect(state.level.terrain).toEqual(below.level.terrain);
    expect(getPlayer(state)).toMatchObject({ x: below.startX, y: below.startY });
    expect(isVisible(state.level, below.startX, below.startY)).toBe(true);
    expect(state.actors.length).toBeGreaterThanOrEqual(1 + creatureCount(2));
    expect(state.time).toBe(100);
  });

  it('keeps a level as it was left, and brings the player back to the stairs they took', () => {
    const state = inRoom(14, 5);
    giveItem(state, 'pickaxe');
    const left = placeItem(state, 'shortSword', 3, 4);
    step(state, { type: 'dig', dx: 1, dy: 0 });
    const creature = addCreature(state, 'husk', 3, 3);
    playCommands(state, [{ type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: 1, dy: 1 }]);
    expect(getPlayer(state)).toMatchObject({ x: 17, y: 6 });

    step(state, { type: 'descend' });
    expect(state.floors[1]?.actors).toEqual([creature]);
    expect(state.floors[1]?.items).toEqual([left]);
    expect(state.actors).not.toContain(creature);
    expect(state.items).not.toContain(left);
    playCommands(state, waits(5));

    expect(step(state, { type: 'ascend' })).toEqual([{ type: 'arrived', depth: 1, from: 'below' }]);
    expect(state.depth).toBe(1);
    expect(getPlayer(state)).toMatchObject({ x: 17, y: 6 });
    expect(terrainAt(state.level, 15, 5)).toBe('floor');
    expect(state.actors).toContain(creature);
    expect(state.items).toEqual([left]);
    expect(state.floors[1]).toBeUndefined();
    expect(state.floors[2]).toBeDefined();
  });

  it('gives no one on a level the turns that passed while the player was away', () => {
    const state = inRoom(17, 6);
    const creature = addCreature(state, 'hollowRat', 2, 2);
    step(state, { type: 'descend' });
    playCommands(state, waits(30));
    const events = step(state, { type: 'ascend' });
    expect(events.filter((event) => event.type === 'moved')).toHaveLength(0);
    expect(creature.readyAt).toBeGreaterThanOrEqual(state.time - 200);
  });

  it('makes whoever stands on the stairs give way to the player', () => {
    const state = inRoom(17, 6);
    step(state, { type: 'descend' });
    const below = getPlayer(state);
    const stairs = { x: below.x, y: below.y };
    step(state, { type: 'ascend' });
    const squatter = state.floors[2]?.actors[0];
    if (squatter == null) throw new Error('Expected a creature on level 2.');
    Object.assign(squatter, stairs);
    step(state, { type: 'descend' });
    expect(getPlayer(state)).toMatchObject(stairs);
    expect(squatter).not.toMatchObject(stairs);
    expect(Math.max(Math.abs(squatter.x - stairs.x), Math.abs(squatter.y - stairs.y))).toBe(1);
  });
});

describe('the scheduler', () => {
  // A placeholder keeps still, so its turns show only in the time it has used.
  const withOther = (speed: number) => {
    const state = inRoom(1, 1);
    const other = addCreature(state, 'husk', 20, 8);
    other.speed = speed;
    return { state, other };
  };

  it('gives an actor twice as fast as the player two turns to each of theirs', () => {
    const { state, other } = withOther(200);
    playCommands(state, waits(10));
    expect(other.readyAt / 50).toBe(20);
  });

  it('gives an actor half as fast one turn to every two', () => {
    const { state, other } = withOther(50);
    playCommands(state, waits(10));
    expect(other.readyAt / 200).toBe(5);
  });

  it('gives no one a turn when the player does nothing', () => {
    const { state, other } = withOther(200);
    expect(step(state, { type: 'move', dx: -1, dy: 0 })).toEqual([{ type: 'blocked', actorId: 1, x: 0, y: 1 }]);
    expect(other.readyAt).toBe(0);
  });

  it('lets no actor fall behind the clock', () => {
    const { state, other } = withOther(130);
    playCommands(state, waits(25));
    expect(state.time).toBe(2500);
    expect(other.readyAt).toBeGreaterThanOrEqual(state.time);
  });
});

describe('creatures', () => {
  it('come for the player on sight and attack when they arrive', () => {
    const state = inRoom(1, 1);
    const orphan = addCreature(state, 'hollowRat', 6, 1);
    const events = playCommands(state, waits(12));
    expect(Math.max(Math.abs(orphan.x - 1), Math.abs(orphan.y - 1))).toBe(1);
    expect(events.some((event) => event.type === 'attacked' && event.attackerId === orphan.id)).toBe(true);
  });

  it('keep still until hurt, if that is their way, and hunt from then on', () => {
    const state = inRoom(1, 1);
    const placeholder = addCreature(state, 'husk', 2, 1);
    const quiet = playCommands(state, waits(10));
    expect(quiet.every((event) => event.type === 'waited')).toBe(true);
    expect(placeholder).toMatchObject({ x: 2, y: 1, provoked: false });

    let events = step(state, { type: 'move', dx: 1, dy: 0 });
    for (let blows = 0; !placeholder.provoked && blows < 40; blows += 1) events = step(state, { type: 'move', dx: 1, dy: 0 });
    expect(placeholder.provoked).toBe(true);
    events = [...events, ...playCommands(state, waits(4))];
    expect(events.some((event) => event.type === 'attacked' && event.attackerId === placeholder.id)).toBe(true);
  });

  it('do not act on what they cannot see', () => {
    const state = inRoom(1, 1);
    // Inside the walled alcove, out of the player's sight.
    const widow = addCreature(state, 'hollowWolf', 18, 5);
    const events = playCommands(state, waits(20));
    expect(events.some((event) => event.type === 'attacked')).toBe(false);
    expect(widow.x).toBeGreaterThanOrEqual(16);
    expect(widow.x).toBeLessThanOrEqual(18);
  });

  it('never share a tile with each other or the player', () => {
    const state = createGame({ seed: 3 });
    for (let turn = 0; turn < 150 && state.over == null; turn += 1) {
      step(state, { type: 'wait' });
      const tiles = state.actors.map((actor) => `${actor.x},${actor.y}`);
      expect(new Set(tiles).size).toBe(tiles.length);
      state.actors.forEach((actor) => expect(terrainAt(state.level, actor.x, actor.y)).not.toBe('wall'));
    }
  });
});

describe('combat', () => {
  it('attacks by walking into a creature, and removes one that dies', () => {
    const state = inRoom(1, 1);
    const typo = addCreature(state, 'voidbug', 2, 1);
    typo.speed = 1;
    const first = step(state, { type: 'move', dx: 1, dy: 0 });
    expect(first[0]).toMatchObject({ type: 'attacked', attackerId: 1, defenderId: typo.id, x: 2, y: 1 });
    expect(getPlayer(state)).toMatchObject({ x: 1, y: 1 });
    expect(state.time).toBe(100);

    let events = first;
    for (let blows = 0; state.actors.includes(typo) && blows < 60; blows += 1) events = step(state, { type: 'move', dx: 1, dy: 0 });
    expect(events).toContainEqual({ type: 'died', actorId: typo.id, kind: 'voidbug', x: 2, y: 1 });
    expect(state.actors).toEqual([getPlayer(state)]);
    expect(state.kills).toBe(1);
  });

  it('fights with what the player has in hand and on', () => {
    const blows = (arm: (state: GameState) => void) => {
      const state = inRoom(1, 1);
      arm(state);
      const blot = addCreature(state, 'hollowGiant', 2, 1);
      blot.hp = 100000;
      getPlayer(state).hp = 100000;
      const events = playCommands(state, Array.from({ length: 400 }, () => ({ type: 'move' as const, dx: 1 as const, dy: 0 as const })));
      const dealt = events.flatMap((event) => (event.type === 'attacked' && event.attackerId === 1 && event.hit ? [event.damage] : []));
      const taken = events.filter((event) => event.type === 'attacked' && event.attackerId !== 1 && event.hit).length;
      return { least: Math.min(...dealt), most: Math.max(...dealt), taken };
    };
    const bare = blows(() => undefined);
    expect(bare).toMatchObject({ least: 1, most: 4 });

    // A legendary guillotine blade: 5 to 11, and four more for its tier.
    const armed = blows((state) => {
      const blade = giveItem(state, 'greatsword', { tier: 4 });
      step(state, { type: 'wield', item: blade.id });
    });
    expect(armed).toMatchObject({ least: 9, most: 15 });

    // A disintegrating bone folder: 2 to 5 less four, but never less than one.
    const failing = blows((state) => {
      const folder = giveItem(state, 'dagger', { tier: -4 });
      step(state, { type: 'wield', item: folder.id });
    });
    expect(failing).toMatchObject({ least: 1, most: 1 });

    const armoured = blows((state) => {
      const slipcase = giveItem(state, 'platedCoat', { tier: 4, blessing: 'blessed' });
      step(state, { type: 'wear', item: slipcase.id });
    });
    expect(armoured.taken).toBeLessThan(bare.taken / 2);
  });

  it('hurts only on a hit, by an amount within the range of the attacker', () => {
    const state = inRoom(1, 1);
    const blot = addCreature(state, 'hollowGiant', 2, 1);
    blot.hp = 1000;
    const blows = playCommands(state, Array.from({ length: 60 }, () => ({ type: 'move' as const, dx: 1 as const, dy: 0 as const })))
      .flatMap((event) => (event.type === 'attacked' && event.attackerId === 1 ? [event] : []));
    expect(blows.some((blow) => blow.hit)).toBe(true);
    expect(blows.some((blow) => !blow.hit)).toBe(true);
    blows.forEach((blow) => {
      if (blow.hit) {
        expect(blow.damage).toBeGreaterThanOrEqual(1);
        expect(blow.damage).toBeLessThanOrEqual(4);
      } else {
        expect(blow.damage).toBe(0);
      }
    });
    expect(1000 - blot.hp).toBe(blows.reduce((sum, blow) => sum + blow.damage, 0));
  });

  it('mends the player a point of health for every thousand of time', () => {
    const state = inRoom(1, 1);
    getPlayer(state).hp = 10;
    playCommands(state, waits(30));
    expect(getPlayer(state).hp).toBe(13);
    playCommands(state, waits(300));
    expect(getPlayer(state).hp).toBe(24);
  });

  it('ends the run when the player dies, after which nothing happens', () => {
    const state = inRoom(1, 1);
    getPlayer(state).hp = 1;
    addCreature(state, 'spectre', 2, 1);
    const events = playCommands(state, waits(40));
    expect(events).toContainEqual({ type: 'died', actorId: 1, kind: 'player', x: 1, y: 1 });
    expect(events[events.length - 1]).toMatchObject({ type: 'died', actorId: 1 });
    expect(state.over).toEqual({ outcome: 'died', killedBy: 'spectre' });
    const frozen = JSON.stringify(state);
    expect(step(state, { type: 'wait' })).toEqual([]);
    expect(JSON.stringify(state)).toBe(frozen);
  });
});

describe('the passing of time', () => {
  it('mends a creature a point of health for every two thousand of time', () => {
    const state = inRoom(1, 1);
    const husk = addCreature(state, 'husk', 20, 8);
    husk.aware = false;
    husk.provoked = false;
    husk.hp = 4;
    playCommands(state, waits(45));
    expect(husk.hp).toBe(6);
  });

  it('brings new creatures to a level now and then, awake and out of sight, but never to a closed one', () => {
    const closed = inRoom(1, 1);
    playCommands(closed, waits(400));
    expect(closed.actors).toHaveLength(1);

    const open = inRoom(1, 1);
    open.level.closed = false;
    Object.assign(getPlayer(open), { hp: 100000000, maxHp: 100000000 });
    let before = open.actors.length;
    let came = 0;
    for (let turn = 0; turn < 700 && open.over == null; turn += 1) {
      step(open, { type: 'wait' });
      const added = open.actors.slice(before);
      came += added.length;
      before = open.actors.length;
      added.forEach((creature) => expect(creature.asleep).toBe(false));
    }
    // One turn in seventy: about ten rolls in seven hundred turns.
    expect(came).toBeGreaterThan(2);
    expect(came).toBeLessThan(60);
  });

  it('brings them far more often once the glyph is taken', () => {
    const count = (hunted: boolean) => {
      const state = createGame({ seed: 1 });
      Object.assign(getPlayer(state), { hp: 100000000, maxHp: 100000000 });
      if (hunted) giveItem(state, 'glyph');
      let rolls = 0;
      let ids = state.nextActorId;
      for (let turn = 0; turn < 1400; turn += 1) {
        step(state, { type: 'wait' });
        if (state.nextActorId !== ids) rolls += 1;
        ids = state.nextActorId;
      }
      return rolls;
    };
    expect(count(true)).toBeGreaterThan(count(false) * 1.5);
  });

  it('gives the creatures of a level something for the time the player was away', () => {
    const state = createGame({ seed: 4 });
    state.level.closed = true;
    const player = getPlayer(state);
    const there = state.actors.filter((actor) => actor !== player);
    there.forEach((creature) => {
      creature.hp = 1;
    });
    const sleeper = there.find((creature) => creature.asleep);
    const waker = there.find((creature) => !creature.asleep && creature.kind !== 'husk');
    const places = new Map(there.map((creature) => [creature.id, `${creature.x},${creature.y}`]));
    const down = state.level.terrain.indexOf('stairsDown');
    Object.assign(player, { x: down % state.level.width, y: Math.floor(down / state.level.width) });

    step(state, { type: 'descend' });
    state.level.closed = true;
    Object.assign(player, { hp: 100000000, maxHp: 100000000 });
    playCommands(state, waits(60));
    step(state, { type: 'ascend' });
    expect(state.depth).toBe(1);

    const back = state.actors.filter((actor) => actor !== player);
    back.forEach((creature) => expect(creature.hp).toBe(Math.min(creature.maxHp, 1 + 3)));
    expect(sleeper).toBeDefined();
    expect(waker).toBeDefined();
    if (sleeper != null) expect(`${sleeper.x},${sleeper.y}`).toBe(places.get(sleeper.id));
    if (waker != null) expect(`${waker.x},${waker.y}`).not.toBe(places.get(waker.id));
    expect(new Set(state.actors.map((actor) => `${actor.x},${actor.y}`)).size).toBe(state.actors.length);
  });
});

describe('what creatures leave and take', () => {
  const inRoom = () => withLevel(createGame({ seed: 1 }), testRoom, 2, 2);
  const kill = (state: GameState, creature: Actor) => {
    creature.hp = 1;
    getPlayer(state).hp = 999;
    getPlayer(state).maxHp = 999;
    state.growth.attributes.dexterity = 18;
    const events: GameEvent[] = [];
    for (let blow = 0; blow < 60 && state.actors.includes(creature); blow += 1) {
      events.push(...step(state, { type: 'move', dx: 1, dy: 0 }));
    }
    return events;
  };

  it('leaves a thing of its own about one kill in six, and nothing on a level drawn by hand', () => {
    const kinds: string[] = [];
    let drops = 0;
    for (let seed = 1; seed <= 120; seed += 1) {
      const state = withLevel(createGame({ seed }), testRoom, 2, 2);
      delete state.level.closed;
      const events = kill(state, addCreature(state, 'hollowWolf', 3, 2));
      // Its remains are another matter.
      const left = events.filter((event) => event.type === 'left' && event.item.kind !== 'remains');
      left.forEach((event) => {
        if (event.type !== 'left') return;
        kinds.push(event.item.kind);
        expect(state.items).toContain(event.item);
        expect(event.item).toMatchObject({ x: 3, y: 2 });
      });
      drops += left.length;
    }
    expect(drops).toBeGreaterThan(8);
    expect(drops).toBeLessThan(36);

    const closed = inRoom();
    const events = kill(closed, addCreature(closed, 'hollowWolf', 3, 2));
    expect(events.some((event) => event.type === 'left')).toBe(false);
    expect(kinds.length).toBe(drops);
  });

  it('leaves only an ink or a page when the creature was too small to carry more', () => {
    for (let seed = 1; seed <= 120; seed += 1) {
      const state = withLevel(createGame({ seed }), testRoom, 2, 2);
      delete state.level.closed;
      kill(state, addCreature(state, 'hollowRat', 3, 2));
      state.items.filter((item) => item.kind !== 'remains').forEach((item) => expect(['ink', 'page']).toContain(itemKinds[item.kind].class));
    }
  });

  it('goes for a thing it likes when it has nothing else to do, takes it, and fights with it', () => {
    const state = inRoom();
    const knight = addCreature(state, 'hollowKnight', 12, 8);
    knight.aware = false;
    const sword = placeItem(state, 'greatsword', 15, 8, { tier: 2 });
    placeItem(state, 'inkOfMending', 12, 8);
    const before = fighting(state, knight);
    let events: GameEvent[] = [];
    for (let turn = 0; turn < 8 && knight.carrying == null; turn += 1) events = step(state, { type: 'wait' });
    expect(knight.carrying).toEqual([sword]);
    expect(state.items.map((item) => item.kind)).toEqual(['inkOfMending']);
    expect(events).toContainEqual({ type: 'taken', actorId: knight.id, kind: 'hollowKnight', item: sword, x: 15, y: 8 });
    expect(before.damage).toEqual([5, 10]);
    expect(fighting(state, knight).damage).toEqual([7, 13]);

    // Armour turns blows from it as it would from the player.
    knight.carrying = [sword, { ...placeItem(state, 'mailShirt', 1, 8) }];
    expect(fighting(state, knight).evasion).toBe(before.evasion + 3);
  });

  it('leaves a thing alone while it has the player to fight, and takes no more than it can carry', () => {
    const state = inRoom();
    const knight = addCreature(state, 'hollowKnight', 5, 2);
    placeItem(state, 'dagger', 6, 2);
    getPlayer(state).hp = 999;
    for (let turn = 0; turn < 4; turn += 1) step(state, { type: 'wait' });
    expect(knight.carrying).toBeUndefined();

    const laden = inRoom();
    const giant = addCreature(laden, 'hollowGiant', 12, 8);
    giant.aware = false;
    giant.carrying = [placeItem(laden, 'club', 0, 0), placeItem(laden, 'club', 0, 0), placeItem(laden, 'club', 0, 0)];
    laden.items = [];
    placeItem(laden, 'dagger', 13, 8);
    for (let turn = 0; turn < 6; turn += 1) step(laden, { type: 'wait' });
    expect(giant.carrying).toHaveLength(3);
  });

  it('starts some of the kinds that use weapons with gear that suits them, the same for the same seed', () => {
    const carried = (seed: number) => {
      const state = createGame({ seed, depth: 8 });
      return state.actors.flatMap((actor) => (actor.carrying ?? []).map((item) => `${actor.kind}:${item.kind}`));
    };
    expect(carried(3)).toEqual(carried(3));
    const all = Array.from({ length: 30 }, (_, seed) => carried(seed)).flat();
    expect(all.length).toBeGreaterThan(10);
    const suits: Record<string, string[]> = {
      husk: ['dagger', 'club', 'paddedJacket'],
      hollowGiant: ['club', 'mace'],
      hollowKnight: ['shortSword', 'mace', 'greatsword', 'mailShirt', 'platedCoat'],
    };
    all.forEach((entry) => {
      const [kind = '', item = ''] = entry.split(':');
      expect(suits[kind]).toContain(item);
    });
    // Every thing has an id of its own, apart from everything else in the game.
    const state = createGame({ seed: 3, depth: 8 });
    const ids = [...state.items, ...state.inventory, ...state.actors.flatMap((actor) => actor.carrying ?? [])].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.max(...ids)).toBeLessThan(state.nextItemId);
  });

  it('leaves everything it had picked up where it dies', () => {
    const state = inRoom();
    const knight = addCreature(state, 'hollowKnight', 3, 2);
    const dagger = placeItem(state, 'dagger', 9, 9);
    state.items = [];
    knight.carrying = [dagger];
    const events = kill(state, knight);
    expect(events).toContainEqual({ type: 'left', item: dagger, x: 3, y: 2 });
    expect(state.items).toEqual([{ ...dagger, x: 3, y: 2 }]);
  });
});
