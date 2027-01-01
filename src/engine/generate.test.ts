// @vitest-environment node
import { generateLevel, levelSize } from './generate';
import { isFixed, terrainAt } from './level';
import type { Level } from './types';

// Every tile that can be walked to from a starting tile, moving in all eight directions.
const reachable = (level: Level, startX: number, startY: number) => {
  const reached = new Set<number>([startY * level.width + startX]);
  const queue = [[startX, startY]];
  for (let next = queue.shift(); next != null; next = queue.shift()) {
    const [x = 0, y = 0] = next;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const index = (y + dy) * level.width + x + dx;
        if (reached.has(index) || terrainAt(level, x + dx, y + dy) === 'wall') continue;
        reached.add(index);
        queue.push([x + dx, y + dy]);
      }
    }
  }
  return reached;
};

describe('levelSize', () => {
  it('starts at 80 by 20, grows with depth, and stops at 160 by 40', () => {
    expect(levelSize(1)).toEqual({ width: 80, height: 20 });
    expect(levelSize(2).width).toBeGreaterThan(80);
    expect(levelSize(6)).toEqual({ width: 120, height: 30 });
    expect(levelSize(50)).toEqual({ width: 160, height: 40 });
  });
});

describe('generateLevel', () => {
  it('builds the same level from the same seed and depth', () => {
    expect(generateLevel(9, 3)).toEqual(generateLevel(9, 3));
  });

  it('builds a different level for another seed or depth', () => {
    expect(generateLevel(9, 1).level.terrain).not.toEqual(generateLevel(10, 1).level.terrain);
    expect(generateLevel(9, 1).level.terrain).not.toEqual(generateLevel(9, 2).level.terrain);
  });

  it('always joins every open tile to the start, with one fixed flight of stairs each way', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      for (const depth of [1, 5, 12]) {
        const { level, startX, startY } = generateLevel(seed, depth);
        expect(terrainAt(level, startX, startY)).toBe('stairsUp');
        expect(level.terrain.filter((terrain) => terrain === 'stairsUp')).toHaveLength(1);

        const open = level.terrain.filter((terrain) => terrain !== 'wall').length;
        expect(reachable(level, startX, startY).size).toBe(open);

        const stairs = level.terrain.flatMap((terrain, index) => (terrain === 'stairsDown' ? [index] : []));
        expect(stairs).toHaveLength(1);
        const [at = 0] = stairs;
        expect(isFixed(level, at % level.width, Math.floor(at / level.width))).toBe(true);
      }
    }
  });

  const levels = Array.from({ length: 40 }, (_, seed) => generateLevel(seed, 3));

  it('puts the two flights of stairs anywhere, so that one says nothing of the other', () => {
    const downIsEast = levels.filter(({ startX, farX }) => farX > startX).length;
    expect(downIsEast).toBeGreaterThan(8);
    expect(downIsEast).toBeLessThan(32);
    const columns = new Set(levels.map(({ startX }) => Math.floor((startX * 4) / levelSize(3).width)));
    expect(columns.size).toBe(4);
  });

  it('often gives more than one way between two places', () => {
    // Walling off any one corridor tile of a level with a second way round leaves everything joined.
    const looped = levels.filter(({ level, startX, startY }) => {
      const open = level.terrain.filter((terrain) => terrain !== 'wall').length;
      return level.terrain.some((terrain, index) => {
        if (terrain !== 'floor') return false;
        const x = index % level.width;
        const y = Math.floor(index / level.width);
        // A corridor tile: walled on both sides one way, open both ways the other.
        const wall = (dx: number, dy: number) => terrainAt(level, x + dx, y + dy) === 'wall';
        const inCorridor = (wall(0, -1) && wall(0, 1) && !wall(-1, 0) && !wall(1, 0)) ||
          (wall(-1, 0) && wall(1, 0) && !wall(0, -1) && !wall(0, 1));
        if (!inCorridor) return false;
        const blocked = { ...level, terrain: level.terrain.map((tile, other) => (other === index ? 'wall' as const : tile)) };
        return reachable(blocked, startX, startY).size === open - 1;
      });
    });
    expect(looped.length).toBeGreaterThan(20);
  });

  it('now and then digs a corridor that stops short', () => {
    const withDeadEnd = levels.filter(({ level }) => level.terrain.some((terrain, index) => {
      if (terrain !== 'floor') return false;
      const x = index % level.width;
      const y = Math.floor(index / level.width);
      let open = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) if ((dx !== 0 || dy !== 0) && terrainAt(level, x + dx, y + dy) !== 'wall') open += 1;
      }
      return open === 1;
    }));
    expect(withDeadEnd.length).toBeGreaterThan(5);
    expect(withDeadEnd.length).toBeLessThan(levels.length);
  });

  it('keeps its outer boundary solid', () => {
    const { level } = generateLevel(4, 1);
    for (let x = 0; x < level.width; x += 1) {
      expect(terrainAt(level, x, 0)).toBe('wall');
      expect(terrainAt(level, x, level.height - 1)).toBe('wall');
    }
    for (let y = 0; y < level.height; y += 1) {
      expect(terrainAt(level, 0, y)).toBe('wall');
      expect(terrainAt(level, level.width - 1, y)).toBe('wall');
    }
  });
});
