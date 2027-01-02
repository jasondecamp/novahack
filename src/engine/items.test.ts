// @vitest-environment node
import { playCommands } from '../test/playCommands';
import { giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { defaultCharacter, roles } from './character';
import { createGame, getPlayer, step as stepAloud } from './game';
import { generateLevel } from './generate';
import { describeItem, inkColours, itemColour, itemIds, itemKinds, itemLetters, pageHeadings, tierName } from './items';
import { isSeen, terrainAt } from './level';
import { createLore, itemCount, stockLevel } from './stock';
import type { Command, GameEvent, GameState } from './types';

// These tests are about what an action does, not how it sounds: sound.test.ts covers that.
const step = (state: GameState, command: Command): GameEvent[] =>
  stepAloud(state, command).filter((event) => event.type !== 'noise');

const inRoom = (x = 1, y = 1) => withLevel(createGame({ seed: 1 }), testRoom, x, y);
const waits = (count: number): Command[] => Array.from({ length: count }, () => ({ type: 'wait' }));

describe('the look of things', () => {
  it('deals every ink a colour and every page a heading, the same for the same seed', () => {
    const lore = createLore(5);
    expect(lore).toEqual(createLore(5));
    const inks = itemIds.filter((id) => itemKinds[id].class === 'ink');
    const pages = itemIds.filter((id) => itemKinds[id].class === 'page');
    const colours = inks.map((id) => lore.looks[id]);
    const headings = pages.map((id) => lore.looks[id]);
    expect(new Set(colours).size).toBe(inks.length);
    expect(new Set(headings).size).toBe(pages.length);
    colours.forEach((colour) => expect(inkColours).toContain(colour));
    headings.forEach((heading) => expect(pageHeadings).toContain(heading));
    expect(lore.known).toEqual({});

    // An ink is drawn in the colour its vial is described as, known or not; other things in what they are made of.
    expect(itemColour({ kind: 'inkOfMending' }, lore)).toBe(lore.looks.inkOfMending);
    expect(describeItem({ kind: 'inkOfMending', tier: 0 }, lore)).toContain(itemColour({ kind: 'inkOfMending' }, lore));
    expect(itemColour({ kind: 'dagger' }, lore)).toBe('iron');
    expect(itemColour({ kind: 'leatherArmour' }, lore)).toBe('leather');
    expect(itemColour({ kind: 'pageOfMapping' }, lore)).toBe('paper');
  });

  it('deals them differently from seed to seed', () => {
    const deals = new Set(Array.from({ length: 20 }, (_, seed) => createLore(seed).looks.inkOfMending));
    expect(deals.size).toBeGreaterThan(3);
  });

  it('names an unknown ink by its colour and an unread page by its heading, until they are known', () => {
    const lore = createLore(5);
    const ink = { kind: 'inkOfMending', tier: 0 } as const;
    const page = { kind: 'pageOfPassage', tier: 0 } as const;
    expect(describeItem(ink, lore)).toBe(`vial of ${lore.looks.inkOfMending} ink`);
    expect(describeItem(page, lore)).toBe(`page headed ${lore.looks.pageOfPassage}`);
    lore.known.inkOfMending = true;
    lore.known.pageOfPassage = true;
    expect(describeItem(ink, lore)).toBe('ink of mending');
    expect(describeItem(page, lore)).toBe('page of passage');
  });

  it('names equipment by its tier, and leaves the common unremarked', () => {
    const lore = createLore(5);
    expect(describeItem({ kind: 'shortSword', tier: 0 }, lore)).toBe('short sword');
    expect(describeItem({ kind: 'shortSword', tier: 4 }, lore)).toBe('legendary short sword');
    expect(describeItem({ kind: 'paddedJacket', tier: -2 }, lore)).toBe('ragged padded jacket');
    expect(describeItem({ kind: 'pickaxe', tier: 0 }, lore)).toBe('pickaxe');
    expect([-4, -3, -2, -1, 0, 1, 2, 3, 4].map(tierName)).toEqual([
      'disintegrating', 'broken', 'ragged', 'worn', 'common', 'uncommon', 'rare', 'epic', 'legendary',
    ]);
  });
});

describe('stockLevel', () => {
  it('lays the same things on a level from the same seed and depth, all on open floor', () => {
    const state = createGame({ seed: 9 });
    const { closets } = generateLevel(9, 1);
    const items = stockLevel(9, 1, state.level, 1, roles.vanguard.favours, closets);
    expect(items).toEqual(stockLevel(9, 1, state.level, 1, roles.vanguard.favours, closets));
    expect(items).toEqual(state.items);
    // Each closet holds one thing or two, over and above what lies about.
    expect(items.length).toBeGreaterThanOrEqual(itemCount(1) + closets.length);
    expect(items.length).toBeLessThanOrEqual(itemCount(1) + closets.length * 2);
    expect(stockLevel(9, 1, state.level, 1, roles.vanguard.favours)).toHaveLength(itemCount(1));
    items.forEach((item) => expect(terrainAt(state.level, item.x, item.y)).toBe('floor'));
    expect(items.map((item) => item.id)).toEqual(items.map((_, index) => 1 + index));
  });

  it('gives tiers to equipment alone, and keeps each kind off the levels above its first', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const depth = 1 + (seed % 6);
      const { level } = createGame({ seed, depth });
      stockLevel(seed, depth, level, 1).forEach((item) => {
        const kind = itemKinds[item.kind];
        expect(kind.minDepth).toBeLessThanOrEqual(depth);
        expect(item.tier).toBeGreaterThanOrEqual(-4);
        expect(item.tier).toBeLessThanOrEqual(4);
        if (kind.class !== 'weapon' && kind.class !== 'armour') expect(item.tier).toBe(0);
      });
    }
  });
});

describe('carrying', () => {
  it('picks up what lies underfoot, under the first free letter, and it takes a turn', () => {
    const state = inRoom();
    const ruler = placeItem(state, 'shortSword', 1, 1);
    expect(step(state, { type: 'pickUp' })).toEqual([{ type: 'pickedUp', item: ruler, letter: 'a', x: 1, y: 1 }]);
    expect(state.items).toEqual([]);
    expect(state.inventory).toEqual([{ ...ruler, letter: 'a' }]);
    expect(state.time).toBe(100);
    expect(step(state, { type: 'pickUp' })).toEqual([{ type: 'refused', reason: 'nothingHere' }]);
    expect(state.time).toBe(100);
  });

  it('picks up the things it is told to of a pile, in one turn, and leaves the rest', () => {
    const state = inRoom();
    const sword = placeItem(state, 'shortSword', 1, 1);
    const dagger = placeItem(state, 'dagger', 1, 1);
    const mace = placeItem(state, 'mace', 1, 1);
    const elsewhere = placeItem(state, 'club', 2, 1);
    const events = step(state, { type: 'pickUp', items: [sword.id, mace.id, elsewhere.id] });
    expect(events.map((event) => event.type)).toEqual(['pickedUp', 'pickedUp']);
    expect(state.inventory.map((item) => item.kind)).toEqual(['shortSword', 'mace']);
    expect(state.items).toEqual([dagger, elsewhere]);
    expect(state.time).toBe(100);

    expect(step(state, { type: 'pickUp', items: [] })).toEqual([{ type: 'refused', reason: 'nothingHere' }]);
    expect(state.time).toBe(100);
  });

  it('takes as much of a pile as there are letters for, and says when it can carry no more', () => {
    const state = inRoom();
    for (let count = 0; count < 51; count += 1) giveItem(state, 'dagger');
    const sword = placeItem(state, 'shortSword', 1, 1);
    const mace = placeItem(state, 'mace', 1, 1);
    const events = step(state, { type: 'pickUp', items: [sword.id, mace.id] });
    expect(events.map((event) => event.type)).toEqual(['pickedUp', 'refused']);
    expect(state.items).toEqual([mace]);
    expect(state.time).toBe(100);
  });

  it('uses a thing lying underfoot by picking it up in the same turn, if it is a thing to drink, read, wield, or wear', () => {
    const state = inRoom();
    const sword = placeItem(state, 'shortSword', 1, 1);
    const events = step(state, { type: 'wield', item: sword.id });
    expect(events.map((event) => event.type)).toEqual(['pickedUp', 'equipped']);
    expect(state.equipped.weapon).toBe(sword.id);
    expect(state.items).toEqual([]);
    expect(state.time).toBe(100);

    const ink = placeItem(state, 'inkOfMending', 1, 1);
    step(state, { type: 'drink', item: ink.id });
    expect(state.items).toEqual([]);
    expect(state.inventory.map((item) => item.kind)).toEqual(['shortSword']);

    // Not a thing out of reach, and not with a verb for what is carried.
    const far = placeItem(state, 'dagger', 2, 1);
    expect(step(state, { type: 'wield', item: far.id })).toEqual([{ type: 'refused', reason: 'notCarried' }]);
    const near = placeItem(state, 'dagger', 1, 1);
    expect(step(state, { type: 'throw', item: near.id, dx: 1, dy: 0 })).toEqual([{ type: 'refused', reason: 'notCarried' }]);
    expect(state.time).toBe(200);
  });

  it('does not use a thing underfoot that there is no letter for', () => {
    const state = inRoom();
    for (let count = 0; count < 52; count += 1) giveItem(state, 'dagger');
    const sword = placeItem(state, 'shortSword', 1, 1);
    expect(step(state, { type: 'wield', item: sword.id })).toEqual([{ type: 'refused', reason: 'handsFull' }]);
    expect(state.items).toEqual([sword]);
  });

  it('keeps a letter for as long as a thing is carried, and gives a freed one out again', () => {
    const state = inRoom();
    const first = giveItem(state, 'shortSword');
    const second = giveItem(state, 'dagger');
    expect([first.letter, second.letter]).toEqual(['a', 'b']);
    step(state, { type: 'drop', item: first.id });
    expect(state.inventory.map((item) => item.letter)).toEqual(['b']);
    step(state, { type: 'pickUp' });
    expect(state.inventory.map((item) => item.letter).sort()).toEqual(['a', 'b']);
  });

  it('carries things that are alike under one letter, and the unlike apart', () => {
    const state = inRoom();
    giveItem(state, 'blankPage');
    giveItem(state, 'blankPage');
    giveItem(state, 'blankPage', { blessing: 'cursed' });
    giveItem(state, 'dagger');
    giveItem(state, 'dagger');
    expect(state.inventory.map((item) => item.letter)).toEqual(['a', 'a', 'b', 'c', 'd']);

    // Picking one up joins it to its like, and using one leaves the rest.
    placeItem(state, 'blankPage', 1, 1);
    const picked = step(state, { type: 'pickUp' });
    expect(picked[0]).toMatchObject({ type: 'pickedUp', letter: 'a' });
    const first = state.inventory[0];
    if (first == null) throw new Error('Expected a page.');
    step(state, { type: 'read', item: first.id });
    expect(state.inventory.filter((item) => item.letter === 'a')).toHaveLength(2);
  });

  it('starts a role with its like things under one letter', () => {
    const state = createGame({ seed: 1, character: { ...defaultCharacter, role: 'breacher' } });
    expect(state.inventory.map((item) => `${item.letter} ${item.kind}`)).toEqual([
      'a pickaxe', 'b blastingCharge', 'b blastingCharge', 'c inkOfMending', 'd ration',
    ]);
  });

  it('carries fifty-two kinds of thing and no more', () => {
    const state = inRoom();
    for (let count = 0; count < 52; count += 1) giveItem(state, 'dagger');
    expect(new Set(state.inventory.map((item) => item.letter))).toEqual(new Set(itemLetters));
    placeItem(state, 'shortSword', 1, 1);
    expect(step(state, { type: 'pickUp' })).toEqual([{ type: 'refused', reason: 'handsFull' }]);
  });

  it('drops a thing where the player stands', () => {
    const state = inRoom(4, 2);
    const ruler = giveItem(state, 'shortSword');
    const [event] = step(state, { type: 'drop', item: ruler.id });
    expect(event).toMatchObject({ type: 'dropped', x: 4, y: 2 });
    expect(state.inventory).toEqual([]);
    expect(state.items).toEqual([{ id: ruler.id, kind: 'shortSword', tier: 0, blessing: 'uncursed', x: 4, y: 2 }]);
  });

  it('drops several things in one turn, and stops at one that will not come away', () => {
    const state = inRoom(4, 2);
    const inks = [giveItem(state, 'inkOfMending'), giveItem(state, 'inkOfMending'), giveItem(state, 'inkOfMending')];
    const [first, second, third] = inks.map((ink) => ink.id);
    const events = step(state, { type: 'drop', item: first ?? 0, more: [second ?? 0, 999] });
    expect(events.filter((event) => event.type === 'dropped')).toHaveLength(2);
    expect(state.inventory.map((item) => item.id)).toEqual([third]);
    expect(state.time).toBe(100);

    const cursed = giveItem(state, 'shortSword', { blessing: 'cursed' });
    const dagger = giveItem(state, 'dagger');
    step(state, { type: 'wield', item: cursed.id });
    step(state, { type: 'drop', item: cursed.id, more: [dagger.id] });
    expect(state.inventory).toContain(dagger);
  });

  it('refuses what is not carried, and what a verb does not suit', () => {
    const state = inRoom();
    const ruler = giveItem(state, 'shortSword');
    expect(step(state, { type: 'drink', item: 999 })).toEqual([{ type: 'refused', reason: 'notCarried' }]);
    expect(step(state, { type: 'drink', item: ruler.id })).toEqual([{ type: 'refused', reason: 'wrongKind' }]);
    expect(step(state, { type: 'wear', item: ruler.id })).toEqual([{ type: 'refused', reason: 'wrongKind' }]);
    expect(step(state, { type: 'takeOff', item: ruler.id })).toEqual([{ type: 'refused', reason: 'notWorn' }]);
    expect(state.time).toBe(0);
  });
});

describe('equipment', () => {
  it('wields and wears, swapping out what was in use', () => {
    const state = inRoom();
    const ruler = giveItem(state, 'shortSword');
    const blade = giveItem(state, 'greatsword');
    const jacket = giveItem(state, 'paddedJacket');
    expect(step(state, { type: 'wield', item: ruler.id })).toEqual([{ type: 'equipped', item: ruler, slot: 'weapon' }]);
    expect(step(state, { type: 'wear', item: jacket.id })).toEqual([{ type: 'equipped', item: jacket, slot: 'armour' }]);
    expect(step(state, { type: 'wield', item: blade.id })).toEqual([
      { type: 'unequipped', item: ruler, slot: 'weapon' },
      { type: 'equipped', item: blade, slot: 'weapon' },
    ]);
    expect(state.equipped).toEqual({ weapon: blade.id, armour: jacket.id });
    expect(step(state, { type: 'wield', item: blade.id })).toEqual([]);
    expect(step(state, { type: 'takeOff', item: jacket.id })).toEqual([{ type: 'unequipped', item: jacket, slot: 'armour' }]);
    expect(state.equipped).toEqual({ weapon: blade.id });
  });

  it('will not let go of a cursed thing: not to take it off, swap it, or drop it', () => {
    const state = inRoom();
    const cursed = giveItem(state, 'shortSword', { blessing: 'cursed' });
    const blade = giveItem(state, 'greatsword');
    // It says so as soon as it is in hand.
    expect(step(state, { type: 'wield', item: cursed.id })).toEqual([
      { type: 'equipped', item: cursed, slot: 'weapon' },
      { type: 'bound', item: cursed, slot: 'weapon' },
    ]);
    const stuck = [{ type: 'stuck', item: cursed }];
    expect(step(state, { type: 'takeOff', item: cursed.id })).toEqual(stuck);
    expect(step(state, { type: 'wield', item: blade.id })).toEqual(stuck);
    expect(step(state, { type: 'drop', item: cursed.id })).toEqual(stuck);
    expect(state.equipped).toEqual({ weapon: cursed.id });
    expect(state.inventory).toHaveLength(2);
    // Having shown itself, it is known for what it is.
    expect(cursed.judged).toBe(true);
    // Finding out costs a turn each time.
    expect(state.time).toBe(400);
  });

  it('takes off what is dropped while in use', () => {
    const state = inRoom();
    const jacket = giveItem(state, 'paddedJacket');
    step(state, { type: 'wear', item: jacket.id });
    const events = step(state, { type: 'drop', item: jacket.id });
    expect(events.map((event) => event.type)).toEqual(['unequipped', 'dropped']);
    expect(state.equipped).toEqual({});
  });
});

describe('inks', () => {
  it('mends, more if blessed and less if cursed, and is then known for what it is', () => {
    const mended = (blessing: 'blessed' | 'uncursed' | 'cursed') => {
      const state = inRoom();
      getPlayer(state).hp = 5;
      const ink = giveItem(state, 'inkOfMending', { blessing });
      const events = step(state, { type: 'drink', item: ink.id });
      expect(events).toContainEqual({ type: 'identified', kind: 'inkOfMending' });
      expect(state.inventory).toEqual([]);
      expect(state.lore.known.inkOfMending).toBe(true);
      return getPlayer(state).hp - 5;
    };
    expect([mended('blessed'), mended('uncursed'), mended('cursed')]).toEqual([12, 8, 4]);
  });

  it('stays unknown when what it did could not be seen', () => {
    const state = inRoom();
    const ink = giveItem(state, 'inkOfMending');
    const events = step(state, { type: 'drink', item: ink.id });
    expect(events).toEqual([{ type: 'used', item: ink, effect: 'mend', amount: 0 }]);
    expect(state.lore.known.inkOfMending).toBeUndefined();
  });

  it('sours, but never fatally', () => {
    const state = inRoom();
    getPlayer(state).hp = 4;
    const ink = giveItem(state, 'inkOfBlotting', { blessing: 'cursed' });
    step(state, { type: 'drink', item: ink.id });
    expect(getPlayer(state).hp).toBe(1);
    expect(state.over).toBeUndefined();
  });

  it('quickens for a while, or drags if cursed', () => {
    const quick = inRoom();
    step(quick, { type: 'drink', item: giveItem(quick, 'inkOfQuickening').id });
    const before = quick.time;
    playCommands(quick, waits(10));
    expect(quick.time - before).toBe(500);
    playCommands(quick, waits(40));
    const settled = quick.time;
    playCommands(quick, waits(10));
    expect(quick.time - settled).toBe(1000);

    const slow = inRoom();
    step(slow, { type: 'drink', item: giveItem(slow, 'inkOfQuickening', { blessing: 'cursed' }).id });
    const start = slow.time;
    playCommands(slow, waits(5));
    expect(slow.time - start).toBe(1000);
  });

  it('adds to the most health the player can have, or takes from it if cursed', () => {
    const state = inRoom();
    step(state, { type: 'drink', item: giveItem(state, 'inkOfVigour', { blessing: 'blessed' }).id });
    expect(getPlayer(state)).toMatchObject({ hp: 27, maxHp: 27 });
    step(state, { type: 'drink', item: giveItem(state, 'inkOfVigour', { blessing: 'cursed' }).id });
    expect(getPlayer(state)).toMatchObject({ hp: 26, maxHp: 26 });
  });
});

describe('pages', () => {
  it('lays out what is within ten tiles, the whole level if blessed, or takes away what was known if cursed', () => {
    const state = inRoom();
    expect(isSeen(state.level, 22, 8)).toBe(false);
    const events = step(state, { type: 'read', item: giveItem(state, 'pageOfMapping').id });
    expect(events.map((event) => event.type)).toEqual(['used', 'levelRevealed', 'identified']);
    // The reader is at 1, 1: ten tiles along a row is within reach, and eleven is not; nor is ten along and ten down.
    expect(isSeen(state.level, 11, 1)).toBe(true);
    expect(isSeen(state.level, 12, 1)).toBe(false);
    expect(isSeen(state.level, 7, 9)).toBe(true);
    expect(isSeen(state.level, 11, 9)).toBe(false);

    step(state, { type: 'read', item: giveItem(state, 'pageOfMapping', { blessing: 'blessed' }).id });
    expect(state.level.seen.every((seen) => seen)).toBe(true);

    step(state, { type: 'read', item: giveItem(state, 'pageOfMapping', { blessing: 'cursed' }).id });
    expect(isSeen(state.level, 22, 8)).toBe(false);
    expect(isSeen(state.level, 1, 1)).toBe(true);
  });

  it('breaks the page: the player is somewhere else on the level, on open floor', () => {
    const state = inRoom();
    const events = step(state, { type: 'read', item: giveItem(state, 'pageOfPassage').id });
    const player = getPlayer(state);
    expect(events.map((event) => event.type)).toEqual(['used', 'moved', 'whisked', 'levelRevealed', 'identified']);
    expect({ x: player.x, y: player.y }).not.toEqual({ x: 1, y: 1 });
    expect(terrainAt(state.level, player.x, player.y)).toBe('floor');
    expect(isSeen(state.level, player.x, player.y)).toBe(true);
  });

  it('corrects curses: on what is in use, or on everything if blessed, and is known only if it did', () => {
    const cursedPair = () => {
      const state = inRoom();
      const held = giveItem(state, 'shortSword', { blessing: 'cursed' });
      const packed = giveItem(state, 'paddedJacket', { blessing: 'cursed' });
      step(state, { type: 'wield', item: held.id });
      return { state, held, packed };
    };

    const plain = cursedPair();
    step(plain.state, { type: 'read', item: giveItem(plain.state, 'pageOfUnbinding').id });
    expect([plain.held.blessing, plain.packed.blessing]).toEqual(['uncursed', 'cursed']);
    expect(plain.state.lore.known.pageOfUnbinding).toBe(true);
    expect(step(plain.state, { type: 'takeOff', item: plain.held.id })[0]).toMatchObject({ type: 'unequipped' });

    const blessed = cursedPair();
    step(blessed.state, { type: 'read', item: giveItem(blessed.state, 'pageOfUnbinding', { blessing: 'blessed' }).id });
    expect([blessed.held.blessing, blessed.packed.blessing]).toEqual(['uncursed', 'uncursed']);

    const wasted = inRoom();
    step(wasted, { type: 'read', item: giveItem(wasted, 'pageOfUnbinding').id });
    expect(wasted.lore.known.pageOfUnbinding).toBeUndefined();
  });

  it('may be blank', () => {
    const state = inRoom();
    const page = giveItem(state, 'blankPage');
    expect(step(state, { type: 'read', item: page.id })).toEqual([
      { type: 'used', item: page, effect: 'blank', amount: 0 },
      { type: 'identified', kind: 'blankPage' },
    ]);
  });
});
