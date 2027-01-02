// @vitest-environment node
import { createGame, getPlayer } from '../engine';
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { inspectThing, inspectTile, seenHere } from './inspect';

const inRoom = (x = 1, y = 1) => withLevel(createGame({ seed: 1 }), testRoom, x, y);

describe('inspectThing', () => {
  it('tells what equipment is and does, tier counted in, and whether it is in use', () => {
    const state = inRoom();
    const ruler = giveItem(state, 'shortSword', { tier: 2 });
    expect(inspectThing(state, ruler)).toEqual({
      title: 'Rare short sword',
      lines: [
        'A plain, serviceable blade.',
        'A weapon of rare quality. It does 5 to 9 when it hits.',
        'You cannot tell whether it is blessed or cursed. An altar would show it.',
      ],
    });
    state.equipped.weapon = ruler.id;
    expect(inspectThing(state, ruler).lines).toContain('You have it in hand.');

    const jacket = giveItem(state, 'paddedJacket', { tier: -4 });
    expect(inspectThing(state, jacket).lines).toContain(
      'Armour of disintegrating quality. It turns aside about 0 blows in a hundred.',
    );
  });

  it('says what an ink or a page does only once it is known', () => {
    const state = inRoom();
    const ink = giveItem(state, 'inkOfMending', { blessing: 'cursed' });
    const unknown = inspectThing(state, ink);
    expect(unknown.title).toBe(`Vial of ${state.lore.looks.inkOfMending} ink`);
    expect(unknown.lines.join(' ')).not.toContain('wounds');
    expect(unknown.lines.join(' ')).not.toContain('It is cursed');

    state.lore.known.inkOfMending = true;
    expect(inspectThing(state, ink)).toMatchObject({
      title: 'Ink of mending',
      lines: ['It closes wounds as it is drunk.', 'You cannot tell whether it is blessed or cursed. An altar would show it.'],
    });
  });

  it('explains how the pickaxe is used', () => {
    const state = inRoom();
    expect(inspectThing(state, giveItem(state, 'pickaxe')).lines[0]).toContain('hold Shift and a direction');
  });
});

describe('inspectTile', () => {
  it('describes a creature in sight, and how it fares', () => {
    const state = inRoom();
    const orphan = addCreature(state, 'hollowRat', 4, 1);
    expect(inspectTile(state, 4, 1)).toEqual({
      title: 'Hollow rat',
      lines: ['What is left of a rat when everything inside it has gone. It still bites.', 'It is unhurt.'],
    });
    orphan.hp = 1;
    expect(inspectTile(state, 4, 1).lines).toContain('It is badly hurt.');
  });

  it('describes the player, the floor, the walls, and the stairs', () => {
    const state = inRoom(2, 5);
    expect(inspectTile(state, 2, 5)).toEqual({ title: 'You', lines: ['Yourself, with 24 of 24 health.'] });
    expect(inspectTile(state, 3, 5)).toEqual({ title: 'Floor', lines: ['Bare floor.'] });
    expect(inspectTile(state, 0, 5).title).toBe('Wall');
    expect(inspectTile(state, 2, 6)).toEqual({ title: 'Stairs up', lines: ['Stairs leading back the way you came.'] });
  });

  it('describes what lies on a tile, the topmost in full and the rest by name', () => {
    const state = inRoom();
    placeItem(state, 'shortSword', 3, 1);
    placeItem(state, 'pickaxe', 3, 1);
    const found = inspectTile(state, 3, 1);
    expect(found.title).toBe('Pickaxe');
    expect(found.lines).toContain('Under it: a short sword.');

    addCreature(state, 'voidbug', 3, 1);
    const withCreature = inspectTile(state, 3, 1);
    expect(withCreature.title).toBe('Voidbug');
    expect(withCreature.lines).toContain('A pickaxe lies here.');
  });

  it('gives away nothing of what has not been seen, and only the memory of what is out of sight', () => {
    const state = inRoom();
    // Inside the walled alcove: never seen.
    addCreature(state, 'hollowWolf', 17, 5);
    expect(inspectTile(state, 17, 5)).toEqual({ title: 'Unknown', lines: ['You have not seen this place.'] });

    // Seen once, then walked away from: the creature there now is not reported.
    const far = inspectTile(withLevel(state, testRoom, 21, 8), 21, 7);
    expect(far.title).toBe('Floor');
    withLevel(state, testRoom, 1, 1);
    state.level.seen[7 * state.level.width + 21] = true;
    addCreature(state, 'hollowGiant', 21, 7);
    const remembered = inspectTile(state, 21, 7);
    expect(remembered.title).toBe('Floor');
    expect(remembered.lines).toContain('This is as you remember it; you cannot see it from here.');
  });
});

describe('seenHere', () => {
  it('names what lies underfoot, topmost first, and says nothing of a bare floor', () => {
    const state = inRoom();
    expect(seenHere(state)).toBeUndefined();
    placeItem(state, 'shortSword', 1, 1);
    expect(seenHere(state)).toBe('You see here a short sword.');
    placeItem(state, 'pickaxe', 1, 1);
    expect(seenHere(state)).toBe('You see here: a pickaxe, a short sword.');
    expect(getPlayer(state)).toMatchObject({ x: 1, y: 1 });
  });

  it('does not name them one by one when there are five or more', () => {
    const state = inRoom();
    Array.from({ length: 5 }, () => placeItem(state, 'dagger', 1, 1));
    expect(seenHere(state)).toBe('There are several things here.');
    Array.from({ length: 5 }, () => placeItem(state, 'dagger', 1, 1));
    expect(seenHere(state)).toBe('There are many things here.');
  });
});
