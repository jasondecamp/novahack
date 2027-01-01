/**
 * The engine's random source. A stream is plain data that lives in the game
 * state, so saving a game saves exactly where its randomness had got to.
 */
export type RngState = { state: number };

/**
 * Independent streams drawn from one seed, so that using more randomness for
 * one purpose never shifts another. A stream is named for its purpose:
 * `layout:3` builds level 3, `content:3` puts creatures on it, `gear:3` gives
 * some of them things to carry, and `items:3` lays things about, and nothing else draws from any of them, so a level is the same whenever and however it is reached.
 * `play` decides what happens during the run: who hits, who wanders where.
 */
export type StreamName =
  | 'play'
  | 'lore'
  | `layout:${number}`
  | `content:${number}`
  | `refill:${number}`
  | `items:${number}`
  | `gear:${number}`
  | `gift:${number}`;

// FNV-1a over the stream's name, folded into the seed.
const hashName = (seed: number, name: string) => {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = Math.imul(hash ^ name.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash;
};

export const createStream = (seed: number, name: StreamName): RngState => ({
  state: hashName(seed >>> 0, name),
});

/** The next number in [0, 1), advancing the stream (mulberry32). */
export const nextRandom = (rng: RngState) => {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A whole number from `min` up to but not including `max`. */
export const randomInt = (rng: RngState, min: number, max: number) =>
  min + Math.floor(nextRandom(rng) * (max - min));
