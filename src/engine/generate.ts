import { createLevel, setTerrain } from './level';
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

/** The level the glyph lies on. There is nothing below it yet. */
export const lastDepth = 8;

/** One corridor in this many, of those added beyond what joins the level up, stops short of where it was going. */
const deadEndOdds = 3;

/**
 * Builds a level of rooms joined by corridors, after the way NetHack lays
 * its levels out. Each room is joined to the next one along, which is what
 * makes every open tile reachable. Then more corridors are dug between rooms
 * taken at random, so there is often more than one way between two places,
 * and some of those stop short, as dead ends. A corridor runs between a tile
 * of one room and a tile of the other, each taken at random, and turns once
 * on the way, so no two look alike. The stairs up and the stairs down are in
 * two different rooms, each taken at random: where one flight is says
 * nothing about where the other will be.
 *
 * The layout follows from the seed and the depth alone, so it is the same
 * level whoever plays it and however they got there.
 */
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
  if (rooms.length < 2) throw new Error(`Level ${depth} of seed ${seed} has too few rooms.`);

  // Left to right, so that joining each room to the next keeps corridors short.
  rooms.sort((a, b) => a.left - b.left);
  rooms.forEach((room) => {
    for (let y = room.top; y < room.top + room.height; y += 1) {
      for (let x = room.left; x < room.left + room.width; x += 1) setTerrain(level, x, y, 'floor');
    }
  });

  const within = (room: Room) => ({
    x: randomInt(rng, room.left, room.left + room.width),
    y: randomInt(rng, room.top, room.top + room.height),
  });

  // Digs from a tile of one room toward a tile of another, along one axis and
  // then the other. A corridor that `stops` gives up part of the way there.
  const join = (a: Room, b: Room, stops: boolean) => {
    const from = within(a);
    const to = within(b);
    const path: { x: number; y: number }[] = [];
    const across = (y: number) => {
      for (let x = from.x; x !== to.x; x += Math.sign(to.x - from.x)) path.push({ x, y });
    };
    const along = (x: number) => {
      for (let y = from.y; y !== to.y; y += Math.sign(to.y - from.y)) path.push({ x, y });
    };
    if (randomInt(rng, 0, 2) === 0) {
      across(from.y);
      along(to.x);
    } else {
      along(from.x);
      across(to.y);
    }
    path.push(to);
    const length = stops ? randomInt(rng, Math.ceil(path.length / 3), Math.ceil((path.length * 2) / 3) + 1) : path.length;
    path.slice(0, length).forEach(({ x, y }) => setTerrain(level, x, y, 'floor'));
  };

  rooms.forEach((room, index) => {
    const previous = rooms[index - 1];
    if (previous != null) join(previous, room, false);
  });
  const extras = rooms.length > 2 ? 2 + randomInt(rng, 0, Math.ceil(rooms.length / 3) + 1) : 0;
  for (let extra = 0; extra < extras; extra += 1) {
    const a = randomInt(rng, 0, rooms.length);
    let b = randomInt(rng, 0, rooms.length - 1);
    if (b >= a) b += 1;
    const [one, other] = [rooms[a], rooms[b]];
    if (one != null && other != null) join(one, other, randomInt(rng, 0, deadEndOdds) === 0);
  }

  const upRoom = randomInt(rng, 0, rooms.length);
  let downRoom = randomInt(rng, 0, rooms.length - 1);
  if (downRoom >= upRoom) downRoom += 1;
  const [first, last] = [rooms[upRoom], rooms[downRoom]];
  if (first == null || last == null) throw new Error(`Level ${depth} of seed ${seed} has no rooms.`);
  const start = within(first);
  const far = within(last);

  // The last level has no way further down: its far room is the guardian's.
  if (depth !== lastDepth) setTerrain(level, far.x, far.y, 'stairsDown');
  setTerrain(level, start.x, start.y, 'stairsUp');

  return { level, startX: start.x, startY: start.y, farX: far.x, farY: far.y };
};
