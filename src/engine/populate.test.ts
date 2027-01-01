// @vitest-environment node
import { creatureKinds, toughnessRange } from './creatures';
import type { CreatureId } from './creatures';
import { races } from './character';
import { generateLevel, lastDepth } from './generate';
import { terrainAt } from './level';
import { creatureCount, kindsFor, populateLevel, spawnCreature } from './populate';
import { createStream } from './rng';

const populate = (seed: number, depth: number, playerLevel = depth) => {
  return populateLevel({ seed, depth, playerLevel, ...generateLevel(seed, depth), firstId: 100 });
};

describe('populateLevel', () => {
  it('fills a level the same way from the same seed and depth', () => {
    expect(populate(8, 4)).toEqual(populate(8, 4));
    expect(populate(8, 4)).not.toEqual(populate(9, 4));
  });

  it('holds more creatures the deeper the level, up to a limit', () => {
    expect(creatureCount(1)).toBe(5);
    expect(creatureCount(6)).toBe(13);
    expect(creatureCount(40)).toBe(16);
    expect(populate(1, 6).length).toBeGreaterThanOrEqual(13);
  });

  it('brings voidbugs in swarms, each within a couple of tiles of another, on tiles of their own', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const creatures = populate(seed, 1);
      const bugs = creatures.filter((creature) => creature.kind === 'voidbug');
      expect(bugs.length === 0 || bugs.length >= 3).toBe(true);
      bugs.forEach((bug) => {
        const near = bugs.filter((other) => Math.max(Math.abs(other.x - bug.x), Math.abs(other.y - bug.y)) <= 2);
        expect(near.length).toBeGreaterThanOrEqual(2);
      });
      expect(new Set(creatures.map((creature) => `${creature.x},${creature.y}`)).size).toBe(creatures.length);
    }
  });

  it('numbers its creatures from the id it is given, at full health', () => {
    const creatures = populate(2, 3);
    expect(creatures.map((creature) => creature.id)).toEqual(creatures.map((_, index) => 100 + index));
    creatures.forEach((creature) => {
      const kind = creatureKinds[creature.kind as CreatureId];
      expect(creature).toMatchObject({ glyph: kind.glyph, hp: kind.hp, maxHp: kind.hp, speed: kind.speed });
    });
  });

  it('holds only kinds no tougher than halfway between the depth and the player\'s level', () => {
    expect(toughnessRange(1, 1)).toEqual({ least: 0, most: 1 });
    expect(toughnessRange(8, 6)).toEqual({ least: 1, most: 7 });
    expect(kindsFor(1, 1)).toEqual(['voidbug', 'hollowRat', 'husk']);
    expect(kindsFor(1, 9)).toContain('spectre');
    expect(kindsFor(8, 8)).not.toContain('voidbug');
    for (let seed = 0; seed < 20; seed += 1) {
      for (const [depth, playerLevel] of [[1, 1], [2, 4], [4, 2], [7, 9]] as const) {
        const { least, most } = toughnessRange(depth, playerLevel);
        populate(seed, depth, playerLevel).forEach((creature) => {
          const { toughness } = creatureKinds[creature.kind as CreatureId];
          expect(toughness).toBeGreaterThanOrEqual(least);
          expect(toughness).toBeLessThanOrEqual(most);
        });
      }
    }
  });

  it('leaves about half of a new level asleep, a pack all together, and wakes those that come later', () => {
    let asleep = 0;
    let total = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const creatures = populate(seed, 3);
      total += creatures.length;
      asleep += creatures.filter((creature) => creature.asleep).length;
    }
    expect(asleep / total).toBeGreaterThan(0.35);
    expect(asleep / total).toBeLessThan(0.65);

    const later = populateLevel({ seed: 4, depth: 3, playerLevel: 3, ...generateLevel(4, 3), firstId: 1, stream: 'refill:3' });
    expect(later.some((creature) => creature.asleep)).toBe(false);
  });

  it('brings a newcomer in awake, out of the player\'s sight, on a tile of its own', () => {
    const { level } = generateLevel(5, 2);
    level.visible.fill(false);
    level.visible.fill(true, 0, level.width * 8);
    const rng = createStream(5, 'play');
    const taken: { x: number; y: number }[] = [];
    for (let made = 0; made < 30; made += 1) {
      const come = spawnCreature({ rng, depth: 2, playerLevel: 2, level, taken, firstId: 1 });
      expect(come.length).toBeGreaterThan(0);
      come.forEach((creature) => {
        expect(creature.asleep).toBe(false);
        expect(creature.y).toBeGreaterThanOrEqual(8);
        expect(terrainAt(level, creature.x, creature.y)).toBe('floor');
        expect(taken.some((tile) => tile.x === creature.x && tile.y === creature.y)).toBe(false);
        taken.push({ x: creature.x, y: creature.y });
      });
    }
  });

  it('gives every kind a letter of its own, and keeps the letters of the races for the races', () => {
    const glyphs = Object.values(creatureKinds).map((kind) => kind.glyph);
    expect(new Set(glyphs).size).toBe(glyphs.length);
    const taken = Object.values(races).map((race) => race.glyph);
    glyphs.forEach((glyph) => expect(taken).not.toContain(glyph));
  });

  it('stands the Atrament in the far room of the last level, and nowhere else', () => {
    const made = generateLevel(3, lastDepth);
    const last = populateLevel({ seed: 3, depth: lastDepth, playerLevel: 8, ...made, firstId: 1 });
    expect(last.filter((creature) => creature.kind === 'atrament')).toEqual([
      expect.objectContaining({ x: made.farX, y: made.farY, glyph: '&' }),
    ]);
    for (let depth = 1; depth < lastDepth; depth += 1) {
      expect(populate(3, depth).some((creature) => creature.kind === 'atrament')).toBe(false);
    }
  });
});
