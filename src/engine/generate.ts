import { createLevel, setTerrain, terrainAt } from './level';
import { createStream, randomInt } from './rng';
import type { Level } from './types';

type Room = { left: number; top: number; width: number; height: number };

export type GeneratedLevel = {
  level: Level;
  /** Where the stairs up are, which is where someone arriving from above stands. */
  startX: number;
  startY: number;
  /** A tile in the room furthest from them: the stairs down, where there are any. */
  farX: number;
  farY: number;
};

const smallest = { width: 80, height: 20 };
const largest = { width: 160, height: 40 };

/**
 * How big a level is. The first is 80 by 20 and they widen with depth up to
 * 160 by 40, always four times as wide as tall. The rate is a placeholder
 * until the dungeon has its real shape.
 */
export const levelSize = (depth: number) => {
  const width = Math.min(largest.width, smallest.width + (Math.max(1, depth) - 1) * 8);
  return { width, height: width / 4 };
};

const overlaps = (a: Room, b: Room) =>
  a.left <= b.left + b.width && b.left <= a.left + a.width &&
  a.top <= b.top + b.height && b.top <= a.top + a.height;

const centre = (room: Room) => ({
  x: room.left + Math.floor(room.width / 2),
  y: room.top + Math.floor(room.height / 2),
});

/**
 * Builds a level of rooms joined by corridors, with stairs up in the first
 * room and stairs down in the room furthest along. Its layout follows from the seed and the depth alone, so it
 * is the same level whoever plays it and however they got there.
 */
/** The level the glyph lies on. There is nothing below it yet. */
export const lastDepth = 8;

export const generateLevel = (seed: number, depth: number): GeneratedLevel => {
  const rng = createStream(seed, `layout:${depth}`);
  const { width, height } = levelSize(depth);
  const level = createLevel(width, height);

  const rooms: Room[] = [];
  const wanted = Math.round((width * height) / 180);
  for (let attempt = 0; attempt < wanted * 12 && rooms.length < wanted; attempt += 1) {
    const room: Room = {
      width: randomInt(rng, 4, 13),
      height: randomInt(rng, 3, 6),
      left: 0,
      top: 0,
    };
    room.left = randomInt(rng, 1, width - room.width - 1);
    room.top = randomInt(rng, 1, height - room.height - 1);
    if (!rooms.some((other) => overlaps(room, other))) rooms.push(room);
  }

  // Left to right, so each corridor joins neighbours and none crosses the level.
  rooms.sort((a, b) => a.left - b.left);
  rooms.forEach((room, index) => {
    for (let y = room.top; y < room.top + room.height; y += 1) {
      for (let x = room.left; x < room.left + room.width; x += 1) setTerrain(level, x, y, 'floor');
    }
    const previous = rooms[index - 1];
    if (previous == null) return;
    const from = centre(previous);
    const to = centre(room);
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x += 1) setTerrain(level, x, from.y, 'floor');
    for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y += 1) setTerrain(level, to.x, y, 'floor');
  });

  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  if (first == null || last == null) throw new Error(`Level ${depth} of seed ${seed} has no rooms.`);
  const start = centre(first);

  let stairsX = start.x;
  let stairsY = start.y;
  while (stairsX === start.x && stairsY === start.y) {
    stairsX = randomInt(rng, last.left, last.left + last.width);
    stairsY = randomInt(rng, last.top, last.top + last.height);
  }
  // The last level has no way further down: its far room is the guardian's.
  if (depth !== lastDepth && terrainAt(level, stairsX, stairsY) === 'floor') {
    setTerrain(level, stairsX, stairsY, 'stairsDown');
  }
  setTerrain(level, start.x, start.y, 'stairsUp');

  return { level, startX: start.x, startY: start.y, farX: stairsX, farY: stairsY };
};
