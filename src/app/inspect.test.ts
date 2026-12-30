// @vitest-environment node
import { createGame, getPlayer } from '../engine';
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../test/withLevel';
import { inspectCarried, inspectTile, seenHere } from './inspect';

const inRoom = (x = 1, y = 1) => withLevel(createGame({ seed: 1 }), testRoom, x, y);

describe('inspectCarried', () => {
  it('tells what equipment is and does, tier counted in, and whether it is in use', () => {
    const state = inRoom();
    const ruler = giveItem(state, 'ruler', { tier: 2 });
    expect(inspectCarried(state, ruler)).toEqual({
      title: 'Rare ruler',
      lines: [
        'A length of hardwood with a brass edge. Rules were made to be enforced.',
        'A weapon of rare quality. It does 5 to 9 when it hits.',
        'You cannot tell whether it is blessed or cursed.',
      ],
    });
    state.equipped.weapon = ruler.id;
    expect(inspectCarried(state, ruler).lines).toContain('You have it in hand.');

    const jacket = giveItem(state, 'dustJacket', { tier: -4 });
    expect(inspectCarried(state, jacket).lines).toContain(
      'Armour of disintegrating quality. It turns aside about 0 blows in a hundred.',
    );
  });

  it('says what an ink or a page does only once it is known', () => {
    const state = inRoom();
    const ink = giveItem(state, 'inkOfMending', { blessing: 'cursed' });
    const unknown = inspectCarried(state, ink);
    expect(unknown.title).toBe(`Vial of ${state.lore.looks.inkOfMending} ink`);
    expect(unknown.lines.join(' ')).not.toContain('wounds');
    expect(unknown.lines.join(' ')).not.toContain('It is cursed');

    state.lore.known.inkOfMending = true;
    expect(inspectCarried(state, ink)).toMatchObject({
      title: 'Ink of mending',
      lines: ['It closes wounds as it would close a tear in a page.', 'You cannot tell whether it is blessed or cursed.'],
    });
  });

  it('explains how the eraser is used', () => {
    const state = inRoom();
    expect(inspectCarried(state, giveItem(state, 'eraser')).lines[0]).toContain('hold Shift and a direction');
  });
});

describe('inspectTile', () => {
  it('describes a creature in sight, and how it fares', () => {
    const state = inRoom();
    const orphan = addCreature(state, 'orphan', 4, 1);
    expect(inspectTile(state, 4, 1)).toEqual({
      title: 'Orphan',
      lines: ['A line stranded at the foot of a page, slow and hungry for company.', 'It is unhurt.'],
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
    placeItem(state, 'ruler', 3, 1);
    placeItem(state, 'eraser', 3, 1);
    const found = inspectTile(state, 3, 1);
    expect(found.title).toBe('Eraser');
    expect(found.lines).toContain('Under it: a ruler.');

    addCreature(state, 'typo', 3, 1);
    const withCreature = inspectTile(state, 3, 1);
    expect(withCreature.title).toBe('Typo');
    expect(withCreature.lines).toContain('An eraser lies here.');
  });

  it('gives away nothing of what has not been seen, and only the memory of what is out of sight', () => {
    const state = inRoom();
    // Inside the walled alcove: never seen.
    addCreature(state, 'widow', 17, 5);
    expect(inspectTile(state, 17, 5)).toEqual({ title: 'Unknown', lines: ['You have not seen this place.'] });

    // Seen once, then walked away from: the creature there now is not reported.
    const far = inspectTile(withLevel(state, testRoom, 21, 8), 21, 7);
    expect(far.title).toBe('Floor');
    withLevel(state, testRoom, 1, 1);
    state.level.seen[7 * state.level.width + 21] = true;
    addCreature(state, 'blot', 21, 7);
    const remembered = inspectTile(state, 21, 7);
    expect(remembered.title).toBe('Floor');
    expect(remembered.lines).toContain('This is as you remember it; you cannot see it from here.');
  });
});

describe('seenHere', () => {
  it('names what lies underfoot, topmost first, and says nothing of a bare floor', () => {
    const state = inRoom();
    expect(seenHere(state)).toBeUndefined();
    placeItem(state, 'ruler', 1, 1);
    expect(seenHere(state)).toBe('You see here a ruler.');
    placeItem(state, 'eraser', 1, 1);
    expect(seenHere(state)).toBe('You see here: an eraser, a ruler.');
    expect(getPlayer(state)).toMatchObject({ x: 1, y: 1 });
  });
});
