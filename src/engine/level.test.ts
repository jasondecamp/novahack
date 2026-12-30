// @vitest-environment node
import { findTerrain, isFixed, parseLevel, terrainAt } from './level';

describe('level', () => {
  const level = parseLevel(['#####', '#.###', '#<>.#', '#####']);

  it('reads terrain from rows of text', () => {
    expect(level.width).toBe(5);
    expect(level.height).toBe(4);
    expect(terrainAt(level, 1, 1)).toBe('floor');
    expect(terrainAt(level, 2, 1)).toBe('wall');
    expect(terrainAt(level, 2, 2)).toBe('stairsDown');
    expect(terrainAt(level, 1, 2)).toBe('stairsUp');
    expect(findTerrain(level, 'stairsUp')).toEqual({ x: 1, y: 2 });
    expect(findTerrain(parseLevel(['###', '#.#', '###']), 'stairsUp')).toBeUndefined();
  });

  it('fixes the outer boundary and the stairs, and nothing else', () => {
    expect(isFixed(level, 0, 2)).toBe(true);
    expect(isFixed(level, 4, 3)).toBe(true);
    expect(isFixed(level, 2, 2)).toBe(true);
    expect(isFixed(level, 1, 2)).toBe(true);
    expect(isFixed(level, 2, 1)).toBe(false);
    expect(isFixed(level, 1, 1)).toBe(false);
  });

  it('treats everything outside the level as fixed wall', () => {
    expect(terrainAt(level, -1, 0)).toBe('wall');
    expect(terrainAt(level, 5, 0)).toBe('wall');
    expect(isFixed(level, 0, 9)).toBe(true);
  });

  it('rejects ragged rows and unknown tiles', () => {
    expect(() => parseLevel(['###', '##'])).toThrow();
    expect(() => parseLevel(['#?#'])).toThrow();
  });
});
