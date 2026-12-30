// @vitest-environment node
import { createStream, nextRandom, randomInt } from './rng';

describe('rng', () => {
  it('repeats for the same seed and stream', () => {
    const first = createStream(42, 'layout:1');
    const second = createStream(42, 'layout:1');
    const draws = (rng: typeof first) => Array.from({ length: 20 }, () => nextRandom(rng));
    expect(draws(first)).toEqual(draws(second));
  });

  it('gives each stream and each seed its own sequence', () => {
    expect(nextRandom(createStream(42, 'layout:1'))).not.toBe(nextRandom(createStream(42, 'layout:2')));
    expect(nextRandom(createStream(42, 'layout:1'))).not.toBe(nextRandom(createStream(42, 'content:1')));
    expect(nextRandom(createStream(42, 'layout:1'))).not.toBe(nextRandom(createStream(43, 'layout:1')));
  });

  it('stays in [0, 1)', () => {
    const rng = createStream(7, 'play');
    for (let draw = 0; draw < 1000; draw += 1) {
      const value = nextRandom(rng);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('draws whole numbers across the whole range and no further', () => {
    const rng = createStream(7, 'play');
    const seen = new Set<number>();
    for (let draw = 0; draw < 500; draw += 1) seen.add(randomInt(rng, 3, 7));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });

  it('resumes from a saved state', () => {
    const rng = createStream(99, 'content:1');
    nextRandom(rng);
    const saved = JSON.parse(JSON.stringify(rng)) as typeof rng;
    expect(nextRandom(saved)).toBe(nextRandom(rng));
  });
});
