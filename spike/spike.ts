// A throwaway measurement, not part of the game (docs/PLAN.md, phase 1): how
// does CSS 3D hold up with a whole level of DOM glyphs, and how big are the
// glyphs when the level fits the screen? Open /spike/?w=160&h=40.
//
// It draws a generated level as "glyphs in the world" (floor, wall blocks
// with a top and a south face, upright creature letters), then times three
// kinds of frame: idle (nothing changes), a turn (creatures move and change
// typography), and a camera pan (the whole world's transform changes).
//
// ?mode=tiles gives every glyph its own 3D-transformed element. ?mode=planes
// draws everything coplanar as one block of text: the floor is one element,
// the wall tops another, and each row's south faces a strip. Only creatures
// are separate elements.

type Metrics = { average: number; p95: number; worst: number };

type Report = {
  mode: string;
  level: string;
  viewport: string;
  nodes: number;
  buildMs: number;
  tileWidth: number;
  fontSize: number;
  idle: Metrics;
  turn: Metrics;
  pan: Metrics;
};

declare global {
  // The automation reading the result needs somewhere to find it.
  var spikeReport: Report | undefined;
}

const params = new URLSearchParams(window.location.search);
const width = Number(params.get('w') ?? 160);
const height = Number(params.get('h') ?? 40);
const creatureCount = Number(params.get('creatures') ?? 80);
const frames = Number(params.get('frames') ?? 120);
const mode = params.get('mode') === 'planes' ? 'planes' : 'tiles';
const tilt = 35;

// Any seeded sequence will do here; the spike is not the engine.
let seed = 20261230;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (min: number, max: number) => min + Math.floor(random() * (max - min));

// Rooms joined by corridors, roughly as dense as a real level.
const buildLevel = () => {
  const wall = Array.from({ length: height }, () => Array.from({ length: width }, () => true));
  const carve = (x: number, y: number) => {
    const row = wall[y];
    if (row != null && x > 0 && y > 0 && x < width - 1 && y < height - 1) row[x] = false;
  };
  let lastX = -1;
  let lastY = -1;
  const rooms = Math.round((width * height) / 260);
  for (let room = 0; room < rooms; room += 1) {
    const roomWidth = between(5, 16);
    const roomHeight = between(3, 8);
    const left = between(1, Math.max(2, width - roomWidth - 1));
    const top = between(1, Math.max(2, height - roomHeight - 1));
    for (let y = top; y < top + roomHeight; y += 1) {
      for (let x = left; x < left + roomWidth; x += 1) carve(x, y);
    }
    const centreX = left + Math.floor(roomWidth / 2);
    const centreY = top + Math.floor(roomHeight / 2);
    if (lastX >= 0) {
      for (let x = Math.min(lastX, centreX); x <= Math.max(lastX, centreX); x += 1) carve(x, lastY);
      for (let y = Math.min(lastY, centreY); y <= Math.max(lastY, centreY); y += 1) carve(centreX, y);
    }
    lastX = centreX;
    lastY = centreY;
  }
  return wall;
};

const stage = document.getElementById('stage');
const world = document.getElementById('world');
const reportElement = document.getElementById('report');
if (stage == null || world == null || reportElement == null) throw new Error('The spike page is missing an element.');

// The level fills 86% of the viewport's width, which leaves room for the
// perspective to widen its near edge. The glyph is sized to that, and a tile
// is exactly one glyph wide, so a row of text lines up with a row of tiles.
const measureAdvance = (size: number) => {
  const probe = document.createElement('span');
  probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font-size:${size}px`;
  probe.textContent = '#'.repeat(100);
  document.body.append(probe);
  const advance = probe.getBoundingClientRect().width / 100;
  probe.remove();
  return advance;
};
const fontSize = (window.innerWidth * 0.86) / width / measureAdvance(1);
const tileWidth = measureAdvance(fontSize);
// A tile is deeper than it is wide, as a terminal cell is taller than wide,
// before the tilt foreshortens it.
const tileDepth = tileWidth * 1.6;
const wallHeight = tileDepth * 0.8;

const place = (element: HTMLElement, x: number, y: number, z: number, rest = '') => {
  element.style.transform = `translate3d(${x * tileWidth}px, ${y * tileDepth}px, ${z}px) ${rest}`;
};

const makeTile = (className: string, glyph: string, tileHeight: number) => {
  const tile = document.createElement('div');
  tile.className = `tile ${className}`;
  tile.textContent = glyph;
  tile.style.width = `${tileWidth}px`;
  tile.style.height = `${tileHeight}px`;
  tile.style.fontSize = `${fontSize}px`;
  return tile;
};

const buildStart = performance.now();
const wall = buildLevel();
const open: { x: number; y: number }[] = [];
const fragment = document.createDocumentFragment();

world.style.width = `${width * tileWidth}px`;
world.style.height = `${height * tileDepth}px`;
world.style.marginLeft = `${(-width * tileWidth) / 2}px`;
world.style.marginTop = `${(-height * tileDepth) / 2}px`;

const bordersFloor = (x: number, y: number) =>
  [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]
    .some(([dx, dy]) => wall[y + (dy ?? 0)]?.[x + (dx ?? 0)] === false);

// What each tile shows on the floor, on top of a wall, and on a wall's south
// face. Solid rock with rock on every side is never seen, so it is left out,
// as a real renderer would leave it.
const glyphs = wall.map((row, y) => row.map((isWall, x) => {
  if (!isWall) {
    open.push({ x, y });
    return { floor: '.', top: ' ', face: ' ' };
  }
  if (!bordersFloor(x, y)) return { floor: ' ', top: ' ', face: ' ' };
  return { floor: ' ', top: '#', face: wall[y + 1]?.[x] === false ? '#' : ' ' };
}));

if (mode === 'tiles') {
  glyphs.forEach((row, y) => {
    row.forEach(({ floor, top, face }, x) => {
      if (floor !== ' ') {
        const tile = makeTile('floor', floor, tileDepth);
        place(tile, x, y, 0);
        fragment.append(tile);
      }
      if (top !== ' ') {
        const tile = makeTile('top', top, tileDepth);
        place(tile, x, y, wallHeight);
        fragment.append(tile);
      }
      if (face !== ' ') {
        const tile = makeTile('face', face, wallHeight);
        place(tile, x, y + 1, wallHeight, 'rotateX(-90deg)');
        fragment.append(tile);
      }
    });
  });
} else {
  const makePlane = (className: string, rows: string[], rowHeight: number) => {
    const plane = document.createElement('div');
    plane.className = `plane ${className}`;
    plane.textContent = rows.join('\n');
    plane.style.fontSize = `${fontSize}px`;
    plane.style.lineHeight = `${rowHeight}px`;
    return plane;
  };
  const floorPlane = makePlane('floor', glyphs.map((row) => row.map(({ floor }) => floor).join('')), tileDepth);
  place(floorPlane, 0, 0, 0);
  const topPlane = makePlane('top', glyphs.map((row) => row.map(({ top }) => top).join('')), tileDepth);
  place(topPlane, 0, 0, wallHeight);
  fragment.append(floorPlane, topPlane);
  glyphs.forEach((row, y) => {
    const faces = row.map(({ face }) => face).join('');
    if (faces.trim() === '') return;
    const strip = makePlane('face', [faces], wallHeight);
    place(strip, 0, y + 1, wallHeight, 'rotateX(-90deg)');
    fragment.append(strip);
  });
}

const letters = 'DXRAabcdefghjkmnoprstuvwyz';
const creatures = Array.from({ length: creatureCount }, () => {
  const creature = makeTile('creature', letters.charAt(between(0, letters.length)), tileDepth);
  fragment.append(creature);
  return { element: creature, tile: open[between(0, open.length)] ?? { x: 1, y: 1 } };
});
const stand = (creature: (typeof creatures)[number]) =>
  place(creature.element, creature.tile.x, creature.tile.y - 1, 0, `rotateX(${-tilt}deg)`);
creatures.forEach(stand);

const setCamera = (panX: number) => {
  world.style.transform = `rotateX(${tilt}deg) translateX(${panX}px)`;
};
setCamera(0);
world.append(fragment);
// Reading layout forces the build to finish before the clock stops.
void world.offsetHeight;
const buildMs = performance.now() - buildStart;

const measure = (eachFrame: (frame: number) => void) =>
  new Promise<Metrics>((resolve) => {
    const times: number[] = [];
    let last = 0;
    const tick = (now: number) => {
      if (last > 0) times.push(now - last);
      last = now;
      if (times.length >= frames) {
        const sorted = [...times].sort((a, b) => a - b);
        resolve({
          average: times.reduce((sum, time) => sum + time, 0) / times.length,
          p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
          worst: sorted[sorted.length - 1] ?? 0,
        });
        return;
      }
      eachFrame(times.length);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

// A turn: a dozen creatures step to a neighbouring tile and change typography.
const turn = () => {
  for (let moved = 0; moved < 12; moved += 1) {
    const creature = creatures[between(0, creatures.length)];
    if (creature == null) continue;
    creature.tile = open[between(0, open.length)] ?? creature.tile;
    stand(creature);
    creature.element.classList.toggle('enraged', random() < 0.3);
    creature.element.classList.toggle('wounded', random() < 0.3);
  }
};

const format = ({ average, p95, worst }: Metrics) =>
  `avg ${average.toFixed(1)}ms  p95 ${p95.toFixed(1)}ms  worst ${worst.toFixed(1)}ms`;

const run = async () => {
  const idleMetrics = await measure(() => undefined);
  const turnMetrics = await measure(turn);
  const panMetrics = await measure((frame) => setCamera(Math.sin(frame / 20) * tileWidth * 6));
  setCamera(0);
  const report: Report = {
    mode,
    level: `${width}x${height}`,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    nodes: world.childElementCount,
    buildMs,
    tileWidth,
    fontSize,
    idle: idleMetrics,
    turn: turnMetrics,
    pan: panMetrics,
  };
  globalThis.spikeReport = report;
  reportElement.textContent = [
    `${mode}   level ${report.level}   viewport ${report.viewport}   nodes ${report.nodes}`,
    `build ${buildMs.toFixed(0)}ms   tile ${tileWidth.toFixed(1)}px wide   glyph ${fontSize.toFixed(1)}px`,
    `idle  ${format(idleMetrics)}`,
    `turn  ${format(turnMetrics)}`,
    `pan   ${format(panMetrics)}`,
  ].join('\n');
};

void run();

export {};
