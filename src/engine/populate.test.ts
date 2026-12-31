// @vitest-environment node
import { creatureKinds } from './creatures';
import type { CreatureId } from './creatures';
import { races } from './character';
import { generateLevel, lastDepth } from './generate';
import { creatureCount, populateLevel } from './populate';

const populate = (seed: number, depth: number) => {
  return populateLevel({ seed, depth, ...generateLevel(seed, depth), firstId: 100 });
};

describe('populateLevel', () => {
  it('fills a level the same way from the same seed and depth', () => {
    expect(populate(8, 4)).toEqual(populate(8, 4));
    expect(populate(8, 4)).not.toEqual(populate(9, 4));
  });

  it('holds more creatures the deeper the level, up to a limit', () => {
    expect(creatureCount(1)).toBe(4);
    expect(creatureCount(6)).toBe(9);
    expect(creatureCount(40)).toBe(14);
    expect(populate(1, 6)).toHaveLength(9);
  });

  it('numbers its creatures from the id it is given, at full health', () => {
    const creatures = populate(2, 3);
    expect(creatures.map((creature) => creature.id)).toEqual(creatures.map((_, index) => 100 + index));
    creatures.forEach((creature) => {
      const kind = creatureKinds[creature.kind as CreatureId];
      expect(creature).toMatchObject({ glyph: kind.glyph, hp: kind.hp, maxHp: kind.hp, speed: kind.speed });
    });
  });

  it('keeps each kind off the levels above the one it first turns up on', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      for (const depth of [1, 2, 4]) {
        populate(seed, depth).forEach((creature) => {
          expect(creatureKinds[creature.kind as CreatureId].minDepth).toBeLessThanOrEqual(depth);
        });
      }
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
    const last = populateLevel({ seed: 3, depth: lastDepth, ...made, firstId: 1 });
    expect(last.filter((creature) => creature.kind === 'atrament')).toEqual([
      expect.objectContaining({ x: made.farX, y: made.farY, glyph: '&' }),
    ]);
    for (let depth = 1; depth < lastDepth; depth += 1) {
      expect(populate(3, depth).some((creature) => creature.kind === 'atrament')).toBe(false);
    }
  });
});
