// @vitest-environment node
import { isSeen, isVisible, parseLevel } from './level';
import { lookFrom } from './sight';

const rows = [
  '###############',
  '#......#......#',
  '#......#......#',
  '#.............#',
  '#......#......#',
  '###############',
];

describe('lookFrom', () => {
  it('sees the tile it stands on, the open room, and the walls around it', () => {
    const level = parseLevel(rows);
    lookFrom(level, 2, 2);
    expect(isVisible(level, 2, 2)).toBe(true);
    expect(isVisible(level, 5, 4)).toBe(true);
    expect(isVisible(level, 0, 0)).toBe(true);
    expect(isVisible(level, 7, 1)).toBe(true);
  });

  it('cannot see through a wall, but can through a gap in it', () => {
    const level = parseLevel(rows);
    lookFrom(level, 2, 1);
    expect(isVisible(level, 9, 1)).toBe(false);
    lookFrom(level, 2, 3);
    expect(isVisible(level, 9, 3)).toBe(true);
  });

  it('sees no further than its radius', () => {
    const level = parseLevel(rows);
    lookFrom(level, 1, 3, 4);
    expect(isVisible(level, 5, 3)).toBe(true);
    expect(isVisible(level, 6, 3)).toBe(false);
  });

  it('is symmetric: if one tile sees another, the other sees it', () => {
    const level = parseLevel(rows);
    const open: [number, number][] = [];
    rows.forEach((row, y) => [...row].forEach((glyph, x) => {
      if (glyph === '.') open.push([x, y]);
    }));
    open.forEach(([fromX, fromY]) => {
      lookFrom(level, fromX, fromY);
      const sees = open.filter(([x, y]) => isVisible(level, x, y));
      sees.forEach(([x, y]) => {
        lookFrom(level, x, y);
        expect(isVisible(level, fromX, fromY), `${x},${y} sees ${fromX},${fromY}`).toBe(true);
      });
    });
  });

  it('remembers what it has seen after looking from somewhere else', () => {
    const level = parseLevel(rows);
    lookFrom(level, 2, 1);
    expect(isSeen(level, 1, 4)).toBe(true);
    lookFrom(level, 12, 1);
    expect(isVisible(level, 1, 4)).toBe(false);
    expect(isSeen(level, 1, 4)).toBe(true);
  });
});
