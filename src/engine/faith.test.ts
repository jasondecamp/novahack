// @vitest-environment node
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { fighting, createGame, getPlayer, step } from './game';
import { generateLevel } from './generate';
import { devotionOf, godIds, gods } from './gods';
import type { GodId } from './gods';
import { describeItem } from './items';
import { loadGame, saveGame } from './save';
import type { Command, GameEvent, GameState } from './types';

const pray: Command = { type: 'pray' };
const wait: Command = { type: 'wait' };
const inRoom = (seed = 1) => withLevel(createGame({ seed }), testRoom, 2, 2);
const outcome = (events: GameEvent[]) => events.flatMap((event) => (event.type === 'prayed' ? [event.outcome] : []));

// A worshipper in good standing, with a prayer due.
const worshipper = (god: GodId = 'aelthara', seed = 1) => {
  const state = inRoom(seed);
  state.faith = { god, favour: 0, wait: 0 };
  return state;
};
const withAltar = (state: GameState, god: GodId) => {
  const player = getPlayer(state);
  state.level.altars.push({ x: player.x, y: player.y, god });
  return state;
};

describe('luck', () => {
  it('starts at nothing, keeps within ten either way, and wears off a point every six hundred turns', () => {
    const state = inRoom();
    expect(state.luck).toBe(0);
    state.luck = -3;
    getPlayer(state).readyAt = 59900;
    state.time = 59900;
    step(state, wait);
    expect(state.luck).toBe(-2);
    step(state, wait);
    expect(state.luck).toBe(-2);

    state.luck = 2;
    getPlayer(state).readyAt = 119900;
    step(state, wait);
    expect(state.luck).toBe(1);
  });

  it('wears off twice as fast for one out of favour', () => {
    const state = worshipper();
    state.faith.favour = -5;
    state.luck = 4;
    getPlayer(state).readyAt = 29900;
    step(state, wait);
    expect(state.luck).toBe(3);
  });

  it('tilts the kicking in of a door', () => {
    const kicks = (luck: number) => {
      let broke = 0;
      for (let seed = 1; seed <= 150; seed += 1) {
        const state = withLevel(createGame({ seed }), ['#####', '#.+.#', '#####'], 1, 1);
        state.luck = luck;
        if (step(state, { type: 'kick', dx: 1, dy: 0 }).some((event) => event.type === 'kicked' && event.broke)) broke += 1;
      }
      return broke;
    };
    expect(kicks(10)).toBeGreaterThan(kicks(0));
    expect(kicks(-10)).toBeLessThan(kicks(0));
  });
});

describe('altars', () => {
  it('stand on about one level in two, on open floor, each to one of the five', () => {
    let levels = 0;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed += 1) {
      const { level } = generateLevel(seed, 3);
      expect(level.altars.length).toBeLessThanOrEqual(1);
      level.altars.forEach((altar) => {
        levels += 1;
        seen.add(altar.god);
        expect(level.terrain[altar.y * level.width + altar.x]).toBe('floor');
        expect(level.traps.some((trap) => trap.x === altar.x && trap.y === altar.y)).toBe(false);
      });
    }
    expect(levels).toBeGreaterThan(15);
    expect(levels).toBeLessThan(45);
    expect([...seen].sort()).toEqual([...godIds].sort());
  });

  it('show how the gods regard a thing dropped on one, and the thing is known by it from then on', () => {
    const state = withAltar(inRoom(), 'zenaris');
    const cursed = giveItem(state, 'dagger', { blessing: 'cursed' });
    const events = step(state, { type: 'drop', item: cursed.id });
    expect(events.map((event) => event.type)).toEqual(['dropped', 'judged', 'noise']);
    const [lying] = state.items;
    expect(lying).toMatchObject({ judged: true, blessing: 'cursed' });
    expect(describeItem(lying ?? cursed, state.lore)).toBe('cursed dagger');

    // Picked up again, it is still known; and one not yet judged does not go under its letter.
    step(state, { type: 'pickUp' });
    expect(describeItem(state.inventory[0] ?? cursed, state.lore)).toBe('cursed dagger');
    const ink = giveItem(state, 'inkOfMending');
    step(state, { type: 'drop', item: ink.id });
    step(state, { type: 'pickUp' });
    const other = giveItem(state, 'inkOfMending');
    expect(other.letter).not.toBe(state.inventory.find((item) => item.id === ink.id)?.letter);

    // Off an altar, nothing is shown.
    state.level.altars = [];
    expect(step(state, { type: 'drop', item: other.id }).map((event) => event.type)).toEqual(['dropped', 'noise']);
  });

  it('keeps everything about a thing that is dropped', () => {
    const state = inRoom();
    const remains = giveItem(state, 'remains', { of: 'hollowWolf', died: 0 });
    step(state, { type: 'drop', item: remains.id });
    expect(state.items[0]).toMatchObject({ kind: 'remains', of: 'hollowWolf', died: 0 });
    expect(state.items[0]).not.toHaveProperty('letter');
  });
});

describe('prayer', () => {
  it('takes three turns', () => {
    const state = worshipper();
    step(state, pray);
    expect(state.time).toBe(300);
  });

  it('mends one who is badly hurt and fills one who is starving, and then must wait', () => {
    const hurt = worshipper();
    getPlayer(hurt).hp = 3;
    expect(step(hurt, pray)).toContainEqual({ type: 'prayed', god: 'aelthara', outcome: 'granted', fixed: 'health' });
    expect(getPlayer(hurt).hp).toBe(24);
    expect(hurt.faith.wait).toBeGreaterThanOrEqual(47);
    expect(hurt.faith.wait).toBeLessThanOrEqual(1000);

    const starving = worshipper();
    starving.nutrition = 20;
    expect(outcome(step(starving, pray))).toEqual(['granted']);
    expect(starving.nutrition).toBeGreaterThan(890);
  });

  it('is answered for one in trouble with under two hundred turns still to wait, and for one in none only when there are none', () => {
    const inNeed = worshipper();
    inNeed.faith.wait = 199;
    getPlayer(inNeed).hp = 3;
    expect(outcome(step(inNeed, pray))).toEqual(['granted']);

    const fine = worshipper();
    expect(outcome(step(fine, pray))).toEqual(['pleased']);

    const greedy = worshipper();
    greedy.faith.wait = 1;
    expect(outcome(step(greedy, pray))).toEqual(['smitten']);

    const tooSoon = worshipper();
    tooSoon.faith.wait = 200;
    getPlayer(tooSoon).hp = 3;
    expect(outcome(step(tooSoon, pray))).toEqual(['smitten']);
  });

  it('smites the unlucky and those out of favour: luck and favour go, what is in use is cursed, and something comes', () => {
    const unlucky = worshipper();
    unlucky.luck = -1;
    expect(outcome(step(unlucky, pray))).toEqual(['smitten']);

    const state = worshipper();
    state.faith.favour = -1;
    const sword = giveItem(state, 'shortSword');
    state.equipped.weapon = sword.id;
    getPlayer(state).hp = 999;
    const events = step(state, pray);
    expect(outcome(events)).toEqual(['smitten']);
    expect(state.luck).toBe(-3);
    expect(state.faith.favour).toBe(-6);
    expect(sword.blessing).toBe('cursed');
    expect(events).toContainEqual({ type: 'bound', item: sword, slot: 'weapon' });
    expect(state.actors).toHaveLength(2);
    const [, sent] = state.actors;
    expect(Math.max(Math.abs((sent?.x ?? 0) - 2), Math.abs((sent?.y ?? 0) - 2))).toBeLessThanOrEqual(2);
    expect(sent?.aware).toBe(true);
  });

  it('on an altar makes one with no god that god\'s own, at once', () => {
    const state = withAltar(inRoom(), 'morrowgast');
    getPlayer(state).hp = 2;
    const events = step(state, pray);
    expect(events).toContainEqual({ type: 'joined', god: 'morrowgast' });
    expect(outcome(events)).toEqual(['granted']);
    expect(state.faith).toMatchObject({ god: 'morrowgast', favour: 0 });
  });

  it('on a rival\'s altar is to go over to the rival, and the god left behind smites', () => {
    const state = withAltar(worshipper('aelthara'), 'corvane');
    state.faith.favour = 30;
    getPlayer(state).hp = 999;
    const events = step(state, pray);
    expect(events).toContainEqual({ type: 'prayed', god: 'aelthara', outcome: 'smitten' });
    expect(events).toContainEqual({ type: 'joined', god: 'corvane', from: 'aelthara' });
    expect(state.faith).toMatchObject({ god: 'corvane', favour: 0 });
    expect(state.luck).toBe(-3);
  });

  it('by one with no god is not heard for the first three hundred turns', () => {
    const state = inRoom();
    expect(state.faith).toEqual({ favour: 0, wait: 300 });
    expect(outcome(step(state, pray))).toEqual(['ignored']);
    expect(state.faith.god).toBeUndefined();
  });

  it('by one with no god is heard mostly by their role\'s god, now and then by another or by none, and mostly granted', () => {
    const tally = { own: 0, other: 0, ignored: 0, granted: 0, laughed: 0 };
    for (let seed = 1; seed <= 400; seed += 1) {
      const state = inRoom(seed);
      state.faith.wait = 0;
      getPlayer(state).hp = 3;
      const events = step(state, pray);
      const [told] = events.filter((event) => event.type === 'prayed');
      if (told?.type !== 'prayed') throw new Error('Expected a prayer.');
      if (told.god == null) tally.ignored += 1;
      else if (told.god === 'aelthara') tally.own += 1;
      else tally.other += 1;
      if (told.outcome === 'granted') {
        tally.granted += 1;
        expect(state.faith.god).toBe(told.god);
        expect(getPlayer(state).hp).toBe(24);
      } else {
        expect(state.faith.god).toBeUndefined();
      }
      if (told.outcome === 'laughed') tally.laughed += 1;
      // Whatever came of it, there is no asking again at once.
      expect(state.faith.wait).toBeGreaterThan(40);
    }
    // The default character is a Vanguard, whose god is Aelthara.
    expect(tally.own).toBeGreaterThan(290);
    expect(tally.other).toBeGreaterThan(20);
    expect(tally.ignored).toBeGreaterThan(20);
    expect(tally.laughed).toBeGreaterThan(40);
    expect(tally.granted).toBeGreaterThan(250);
  });

  it('by one with no god goes better for the lucky', () => {
    const granted = (luck: number) => {
      let count = 0;
      for (let seed = 1; seed <= 200; seed += 1) {
        const state = inRoom(seed);
        state.faith.wait = 0;
        state.luck = luck;
        if (outcome(step(state, pray)).includes('pleased')) count += 1;
      }
      return count;
    };
    expect(granted(10)).toBeGreaterThan(granted(-10) + 40);
  });

  it('counts its wait down with the turns', () => {
    const state = worshipper();
    state.faith.wait = 5;
    step(state, wait);
    step(state, wait);
    expect(state.faith.wait).toBe(3);
  });
});

describe('favour', () => {
  it('grows with what a worshipper kills, and not for one with no god', () => {
    const kill = (state: GameState) => {
      const rat = addCreature(state, 'hollowRat', 3, 2);
      rat.hp = 1;
      state.growth.attributes.dexterity = 18;
      getPlayer(state).hp = 999;
      for (let blow = 0; blow < 60 && state.actors.includes(rat); blow += 1) step(state, { type: 'move', dx: 1, dy: 0 });
    };
    const devout = worshipper();
    kill(devout);
    expect(devout.faith.favour).toBe(1);
    const godless = inRoom();
    kill(godless);
    expect(godless.faith.favour).toBe(0);
  });

  it('is devotion in three steps, and none at all below nothing', () => {
    expect([-1, 0, 19, 20, 59, 60, 500].map(devotionOf)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

describe('offering', () => {
  const fresh = (state: GameState, of = 'hollowWolf') => placeItem(state, 'remains', 2, 2, { of, died: state.time });

  it('needs an altar, and remains', () => {
    const state = worshipper();
    const remains = fresh(state);
    expect(step(state, { type: 'offer', item: remains.id })).toEqual([{ type: 'refused', reason: 'noAltar' }]);
    withAltar(state, 'aelthara');
    expect(step(state, { type: 'offer', item: giveItem(state, 'apple').id })).toEqual([{ type: 'refused', reason: 'wrongKind' }]);
    expect(state.time).toBe(0);
  });

  it('of fresh remains to one\'s own god wins favour and brings the next prayer nearer', () => {
    const state = withAltar(worshipper(), 'aelthara');
    state.faith.wait = 500;
    state.luck = -2;
    const remains = fresh(state);
    const events = step(state, { type: 'offer', item: remains.id });
    expect(events).toContainEqual({ type: 'offered', item: remains, x: 2, y: 2, god: 'aelthara', outcome: 'accepted' });
    expect(state.items).toEqual([]);
    // A hollow wolf is worth three: its toughness and one.
    expect(state.faith.favour).toBe(3);
    expect(state.faith.wait).toBe(500 - 36 - 1);
    expect(state.luck).toBe(-1);
  });

  it('adds to good luck once there is no wait left', () => {
    const state = withAltar(worshipper(), 'aelthara');
    step(state, { type: 'offer', item: fresh(state).id });
    expect(state.luck).toBe(1);
  });

  it('of stale remains does nothing, and a god not one\'s own takes no notice', () => {
    const state = withAltar(worshipper(), 'aelthara');
    state.time = 6000;
    getPlayer(state).readyAt = 6000;
    const old = placeItem(state, 'remains', 2, 2, { of: 'hollowWolf', died: 900 });
    expect(step(state, { type: 'offer', item: old.id })).toContainEqual(expect.objectContaining({ outcome: 'stale' }));
    expect(state.items).toEqual([old]);

    const other = withAltar(worshipper('corvane'), 'aelthara');
    const remains = fresh(other);
    expect(step(other, { type: 'offer', item: remains.id })).toContainEqual(expect.objectContaining({ outcome: 'unheeded' }));
    expect(other.faith.favour).toBe(0);
  });
});

describe('what a god gives and takes', () => {
  const devout = (god: GodId, favour = 60) => {
    const state = worshipper(god);
    state.faith.favour = favour;
    return state;
  };

  it('is told in words for every god', () => {
    godIds.forEach((id) => expect(gods[id].gift.length).toBeGreaterThan(10));
  });

  it('weakens the blows in hand of Zenaris\'s own, and lengthens their throw', () => {
    expect(fighting(worshipper('corvane'), getPlayer(worshipper('corvane'))).damage).toEqual([1, 4]);
    const state = devout('zenaris');
    state.growth.attributes.strength = 16;
    expect(fighting(state, getPlayer(state)).damage).toEqual([1, 4]);
    const flown = step(state, { type: 'throw', item: giveItem(state, 'dagger').id, dx: 1, dy: 0 })
      .flatMap((event) => (event.type === 'thrown' ? [event.toX - event.fromX] : []));
    expect(flown).toEqual([11]);
  });

  it('adds to the armour of Harkwright\'s own, and does nothing for one with none on', () => {
    const state = devout('harkwright');
    const bare = fighting(state, getPlayer(state)).evasion;
    state.equipped.armour = giveItem(state, 'paddedJacket').id;
    expect(fighting(state, getPlayer(state)).evasion).toBe(bare + 1 + 3);
  });

  it('makes Harkwright\'s own louder and Corvane\'s quieter', () => {
    const reach = (state: GameState) => step(state, { type: 'move', dx: 1, dy: 0 })
      .flatMap((event) => (event.type === 'noise' ? [event.reach] : []))[0] ?? 0;
    const plain = reach(inRoom());
    expect(reach(devout('harkwright'))).toBe(plain + 3);
    expect(reach(devout('corvane'))).toBeLessThan(plain);
  });

  it('weakens an ink of mending for Morrowgast\'s own', () => {
    const state = devout('morrowgast');
    getPlayer(state).hp = 1;
    step(state, { type: 'drink', item: giveItem(state, 'inkOfMending').id });
    expect(getPlayer(state).hp).toBe(1 + 8 - 6);
  });

  it('is nothing to one out of favour', () => {
    const state = devout('zenaris', -1);
    state.growth.attributes.strength = 16;
    expect(fighting(state, getPlayer(state)).damage).toEqual([4, 7]);
  });
});

describe('saving', () => {
  it('keeps luck, faith, and the altars of a level', () => {
    const state = withAltar(worshipper('harkwright'), 'zenaris');
    state.luck = -4;
    state.faith.favour = 12;
    expect(loadGame(saveGame(state))).toEqual(state);
  });
});
