import { getPlayer, isVisible, sightRadius } from '../../engine';
import type { GameEvent, GameState } from '../../engine';
import type { View } from '../view';
import './css3d.css';
import { layerRuns, sideRuns } from './layers';
import type { Layer, LayerRun } from './layers';

export type Css3dOptions = {
  /**
   * The letter the player wears: their race's. Until races exist in the
   * game this stands in for the one the engine gives.
   */
  glyph?: string;
  /** The colour of the player's letter: their role's first colour. */
  fill: string;
  /** The colour of the player's outline: their role's second colour. */
  outline: string;
  /** The colour of the ring of light under the player: their god's. */
  ring: string;
  /** The player is invisible: their letter is hidden and only the ring shows. */
  invisible: boolean;
  /** Draw on a dark ground, as in a branch, instead of the void's paper. */
  dark: boolean;
};

export type Css3dView = View & {
  setOptions: (options: Partial<Css3dOptions>) => void;
  /** Zooms in (positive steps) or out (negative), smoothly, with the player kept at the centre. */
  zoomBy: (steps: number) => void;
};

const defaults: Css3dOptions = {
  fill: '#2c5d99',
  outline: '#8a5f00',
  ring: '#55524c',
  invisible: false,
  dark: false,
};

/** How far the camera leans back from straight down, in degrees. */
const tilt = 35;
/**
 * How far an actor's letter is raised from lying flat on the floor, in
 * degrees. Facing the camera squarely would be `tilt`, but a letter leaning
 * that far back reaches well into the tile to its north and is cut off by a
 * wall there. At 65 its head reaches 0.42 of a tile, short of the tile's
 * edge, and it is foreshortened by only an eighth.
 */
const lean = 65;
/**
 * How far forward of the middle of its tile the dagger stands, in tiles, so
 * that its point comes down on the dot the floor is drawn with.
 */
const graveForward = 0.3;
/** A level fits the stage when it fills this share of its width; the rest allows for perspective. */
const fit = 0.86;
/**
 * The glyph size the level is laid out at, once. Zooming scales the finished
 * world instead of laying it out again, so it can glide from one size to the next.
 */
const glyphSize = 22;
const largestGlyph = 56;
/** Each step of zoom changes the size by this much. */
const zoomStep = 1.2;
/** The view opens this many steps closer than the size the level is laid out at. */
const openingSteps = 3;

const layers: readonly Layer[] = ['floor', 'top', 'face'];

type Row = { element: HTMLElement; key: string };

/**
 * The 3D view: the level as "glyphs in the world", built from planes of
 * text. The floor is one element and the wall tops another; the walls'
 * south faces are a strip to each row, and their side faces a strip to each
 * line between columns; only actors are elements of their own.
 */
export const createCss3dView = (container: HTMLElement, initial: Partial<Css3dOptions> = {}): Css3dView => {
  let options: Css3dOptions = { ...defaults, ...initial };
  let current: GameState | undefined;
  let rows: Record<Layer, Row[]> = { floor: [], top: [], face: [] };
  // The side faces, one strip to each boundary between columns.
  let sides: Row[] = [];
  let tileWidth = 0;
  let tileDepth = 0;
  let wallHeight = 0;
  // How much the world is scaled: 1 is the size it is laid out at.
  let zoom = zoomStep ** openingSteps;
  let stageWidth = 0;

  const stage = document.createElement('div');
  stage.className = 'nh-stage';
  const world = document.createElement('div');
  world.className = 'nh-world';
  const ring = document.createElement('div');
  ring.className = 'nh-ring';
  ring.setAttribute('aria-hidden', 'true');
  const cursor = document.createElement('div');
  cursor.className = 'nh-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.hidden = true;
  // The tile being looked at, if the player is looking around.
  let cursorAt: { x: number; y: number } | undefined;

  stage.append(world);
  container.append(stage);
  const actors = new Map<number, HTMLElement>();

  // How wide one character of the map's font is, as a share of its size.
  const measureAdvance = () => {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-size:100px';
    probe.textContent = '#'.repeat(20);
    stage.append(probe);
    const advance = probe.getBoundingClientRect().width / 2000;
    probe.remove();
    return advance > 0 ? advance : 0.6;
  };

  // How far the middle of a glyph's ink is from the middle of its cell, as a
  // share of the font's size: to the right if positive. Nothing where the
  // browser can't measure ink.
  const inkOffset = (glyph: string, weight: number) => {
    if (typeof CanvasRenderingContext2D === 'undefined') return 0;
    const context = document.createElement('canvas').getContext('2d');
    if (context == null) return 0;
    context.font = `${weight} 100px ${getComputedStyle(stage).fontFamily}`;
    const measured = context.measureText(glyph);
    return ((measured.actualBoundingBoxRight - measured.actualBoundingBoxLeft) / 2 - measured.width / 2) / 100;
  };

  const makePlane = (layer: Layer) => {
    const plane = document.createElement('div');
    plane.className = `nh-plane nh-${layer}`;
    return plane;
  };

  // How long after the player's death a tile's change begins: the further
  // from where they fell, the later, so that it spreads outward from them.
  const spreadDelay = (state: GameState, x: number, y: number) => {
    const player = getPlayer(state);
    return Math.min(2400, Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) * 45);
  };

  // Rewrites a row or strip if what it shows has changed. Says whether it
  // shows anything. `where` gives the tile at the middle of a stretch.
  const fill = (state: GameState, row: Row, runs: LayerRun[], where: (run: LayerRun) => { x: number; y: number }) => {
    const key = runs.map((run) => `${run.kind.slice(0, 2)}${run.text}`).join('');
    if (key !== row.key) {
      row.key = key;
      row.element.replaceChildren(...runs.map((run) => {
        const span = document.createElement('span');
        span.textContent = run.text;
        if (run.kind !== 'blank') span.className = `nh-${run.kind}`;
        if (run.kind === 'dimmed' || run.kind === 'revealed') {
          const { x, y } = where(run);
          span.style.animationDelay = `${spreadDelay(state, x, y)}ms`;
        }
        return span;
      }));
    }
    return runs.some((run) => run.kind !== 'blank');
  };

  const middle = (run: LayerRun) => run.x + Math.floor(run.text.length / 2);

  const write = (state: GameState, y: number) => {
    layers.forEach((layer) => {
      const row = rows[layer][y];
      if (row != null) fill(state, row, layerRuns(state, layer, y), (run) => ({ x: middle(run), y }));
    });
  };

  // A strip with no face to show is taken out of the scene altogether, so
  // the browser has only the faces the player knows about to draw.
  const writeSide = (state: GameState, boundary: number) => {
    const side = sides[boundary];
    if (side == null) return;
    side.element.hidden = !fill(state, side, sideRuns(state, boundary), (run) => ({ x: boundary, y: middle(run) }));
  };

  // An actor stands on the middle of its tile, so a wall to the south hides
  // as little of it as it can, and stands steeply enough that its head stays
  // on its own tile instead of passing into a wall to the north.
  const stand = (element: HTMLElement, x: number, y: number, forward = 0, aside = 0) => {
    element.style.transform =
      `translate3d(${x * tileWidth + aside}px, ${(y - 0.5 + forward) * tileDepth}px, 0) rotateX(${-lean}deg)`;
  };

  const makeActor = () => {
    const element = document.createElement('div');
    element.className = 'nh-actor';
    element.style.width = `${tileWidth}px`;
    element.style.height = `${tileDepth}px`;
    element.style.lineHeight = `${tileDepth}px`;
    world.append(element);
    return element;
  };

  const stylePlayer = (element: HTMLElement, dead: boolean) => {
    element.classList.add('nh-player');
    // Death undoes invisibility: there is nothing left to hide.
    element.hidden = options.invisible && !dead;
    element.style.color = options.fill;
    element.style.setProperty('-webkit-text-stroke-color', options.outline);
  };

  // Stands the burst and the dagger on the tile the player died on. The
  // dagger comes down as soon as the letter and its burst are gone, and is
  // stood far enough forward for its point to land on the floor's dot.
  const markDeath = (x: number, y: number) => {
    const burst = makeActor();
    burst.className = 'nh-burst';
    burst.setAttribute('aria-hidden', 'true');
    for (let stroke = 0; stroke < 8; stroke += 1) {
      const line = document.createElement('i');
      line.style.setProperty('--nh-angle', `${stroke * 45}deg`);
      burst.append(line);
    }
    const grave = makeActor();
    grave.className = 'nh-grave';
    grave.textContent = '†';
    stand(burst, x, y);
    // A font rarely draws a glyph dead centre in its cell, and the dot and
    // the dagger are off by different amounts; the dagger is moved to match.
    stand(grave, x, y, graveForward, (inkOffset('.', 400) - inkOffset('†', 700)) * glyphSize);
  };

  const glyphOf = (state: GameState, actor: { id: number; glyph: string }) =>
    (actor.id === state.playerId ? options.glyph : undefined) ?? actor.glyph;

  const syncActors = (state: GameState) => {
    const seen = new Set<number>();
    // Once the run is over the level is laid bare, and so is everyone on it.
    const over = state.over != null;
    state.actors.forEach((actor) => {
      if (!over && !isVisible(state.level, actor.x, actor.y)) return;
      seen.add(actor.id);
      let element = actors.get(actor.id);
      if (element == null) {
        element = makeActor();
        actors.set(actor.id, element);
      }
      if (actor.id === state.playerId) {
        stylePlayer(element, over);
        stand(element, actor.x, actor.y);
        if (!over) {
          element.textContent = glyphOf(state, actor);
        } else if (element.querySelector('.nh-dying') == null) {
          // The letter goes inside a wrapper that can spin and shrink
          // without disturbing how it stands on its tile.
          const dying = document.createElement('span');
          dying.className = 'nh-dying';
          dying.textContent = glyphOf(state, actor);
          element.replaceChildren(dying);
          markDeath(actor.x, actor.y);
        }
      } else {
        element.textContent = glyphOf(state, actor);
        if (over && !element.classList.contains('nh-faint')) {
          // One the player could see fades with the level; one they couldn't is written in with it.
          element.style.animationName = isVisible(state.level, actor.x, actor.y) ? 'none' : '';
          element.style.animationDelay = `${spreadDelay(state, actor.x, actor.y)}ms`;
        }
        element.classList.toggle('nh-faint', over);
        stand(element, actor.x, actor.y);
      }
    });
    actors.forEach((element, id) => {
      if (seen.has(id)) return;
      element.remove();
      actors.delete(id);
    });

    const player = getPlayer(state);
    const size = tileDepth * 1.5;
    // The ring of light fades out with the player.
    ring.classList.toggle('nh-out', over);
    ring.style.width = `${size}px`;
    ring.style.height = `${size}px`;
    ring.style.color = options.ring;
    ring.style.transform = `translate3d(${(player.x + 0.5) * tileWidth - size / 2}px, ${(player.y + 0.5) * tileDepth - size / 2}px, 0.5px)`;
  };

  // The furthest out the view zooms: far enough to show the whole level even
  // with the player at one edge of it, since the player stays at the centre.
  const smallestZoom = (state: GameState) =>
    Math.min(1, (stageWidth * fit) / (state.level.width * tileWidth) / 2);

  // Where the camera looks: always at the player, at every zoom. The world
  // is scaled and turned about the point under the camera, so the
  // perspective stays rooted in what is on screen, and a change of zoom or
  // of place is one transform the browser can glide between.
  const aim = (state: GameState) => {
    // While the player looks around, the camera follows what they look at.
    const focus = cursorAt ?? getPlayer(state);
    zoom = Math.min(largestGlyph / glyphSize, Math.max(smallestZoom(state), zoom));
    const panX = (focus.x + 0.5) * tileWidth - (state.level.width * tileWidth) / 2;
    const panY = (focus.y + 0.5) * tileDepth - (state.level.height * tileDepth) / 2;
    cursor.hidden = cursorAt == null;
    cursor.style.width = `${tileWidth}px`;
    cursor.style.height = `${tileDepth}px`;
    if (cursorAt != null) {
      cursor.style.transform = `translate3d(${cursorAt.x * tileWidth}px, ${cursorAt.y * tileDepth}px, 1px)`;
    }
    world.style.transform =
      `scale3d(${zoom}, ${zoom}, ${zoom}) rotateX(${tilt}deg) translate3d(${-panX}px, ${-panY}px, 0)`;
  };

  const clear = () => {
    world.replaceChildren();
    actors.clear();
    rows = { floor: [], top: [], face: [] };
    sides = [];
  };

  const draw = (state: GameState) => {
    current = state;
    clear();
    stage.classList.toggle('nh-dark', options.dark);
    // A run that was already over when it is drawn shows its end, not the dying.
    stage.classList.toggle('nh-settled', state.over != null);

    const { width, height } = state.level;
    stageWidth = container.clientWidth > 0 ? container.clientWidth : 960;
    stage.style.fontSize = `${glyphSize}px`;
    tileWidth = glyphSize * measureAdvance();
    tileDepth = tileWidth * 1.6;
    wallHeight = tileDepth * 0.8;

    const depth = height * tileDepth;
    // The stage keeps one height whatever the level or the zoom, so nothing around it moves.
    stage.style.height = `${Math.max(240, window.innerHeight * 0.7)}px`;
    world.style.width = `${width * tileWidth}px`;
    world.style.height = `${depth}px`;
    world.style.marginLeft = `${(-width * tileWidth) / 2}px`;
    world.style.marginTop = `${-depth / 2}px`;

    const floor = makePlane('floor');
    const top = makePlane('top');
    top.style.transform = `translate3d(0, 0, ${wallHeight}px)`;
    world.append(floor, top);
    const makeRow = (parent: HTMLElement, rowHeight: number) => {
      const element = document.createElement('div');
      element.style.height = `${rowHeight}px`;
      element.style.lineHeight = `${rowHeight}px`;
      parent.append(element);
      return { element, key: '' };
    };
    for (let y = 0; y < height; y += 1) {
      rows.floor.push(makeRow(floor, tileDepth));
      rows.top.push(makeRow(top, tileDepth));
      // A strip hangs from the top of the wall down to the floor in front of
      // it. It is the same row of tiles as the wall's top, squashed to the
      // wall's height, so a glyph that fits the top fits the face.
      const strip = makeRow(world, tileDepth);
      strip.element.className = 'nh-strip';
      strip.element.style.transform =
        `translate3d(0, ${(y + 1) * tileDepth}px, ${wallHeight}px) rotateX(-90deg) scaleY(${wallHeight / tileDepth})`;
      rows.face.push(strip);
    }
    // A side strip stands on the line between two columns. Like a front
    // face, it gives each glyph a whole tile's height and is squashed to the wall's.
    sides = Array.from({ length: width }, (_, boundary) => {
      const element = document.createElement('div');
      element.className = 'nh-side';
      element.hidden = true;
      element.style.width = `${tileDepth}px`;
      element.style.lineHeight = `${tileDepth}px`;
      element.style.letterSpacing = `${tileDepth - tileWidth}px`;
      element.style.paddingTop = `${(tileDepth - tileWidth) / 2}px`;
      element.style.setProperty('--nh-side-inset', `${(tileDepth - tileWidth) / 2}px`);
      element.style.transform =
        `translate3d(${boundary * tileWidth}px, 0, 0) rotateY(-90deg) scaleX(${wallHeight / tileDepth})`;
      if (boundary > 0) world.append(element);
      return { element, key: '' };
    });
    world.append(ring, cursor);

    for (let y = 0; y < height; y += 1) write(state, y);
    for (let boundary = 1; boundary < width; boundary += 1) writeSide(state, boundary);
    syncActors(state);
    aim(state);
  };

  const apply = (state: GameState, events: readonly GameEvent[]) => {
    current = state;
    if (events.some((event) => event.type === 'arrived')) {
      draw(state);
      return;
    }
    // The player's death changes the whole level, but nothing is built
    // again: what is there is rewritten where it stands, so that the letter
    // can fall and the change can spread from it.
    const playerDied = events.some((event) => event.type === 'died' && event.actorId === state.playerId);
    if (playerDied) stage.classList.remove('nh-settled');
    if (playerDied || events.some((event) => event.type === 'levelRevealed')) {
      for (let y = 0; y < state.level.height; y += 1) write(state, y);
      for (let boundary = 1; boundary < state.level.width; boundary += 1) writeSide(state, boundary);
    } else if (events.some((event) => event.type === 'sightChanged')) {
      // Sight changes only within its radius of where the player stood and
      // stands, so only the rows and strips in that reach are checked.
      const player = getPlayer(state);
      let [west, east, north, south] = [player.x, player.x, player.y, player.y];
      events.forEach((event) => {
        if (event.type !== 'moved' || event.actorId !== state.playerId) return;
        west = Math.min(west, event.fromX);
        east = Math.max(east, event.fromX);
        north = Math.min(north, event.fromY);
        south = Math.max(south, event.fromY);
      });
      const reach = sightRadius + 1;
      for (let y = Math.max(0, north - reach); y <= Math.min(state.level.height - 1, south + reach); y += 1) {
        write(state, y);
      }
      for (let boundary = Math.max(1, west - reach); boundary <= Math.min(state.level.width - 1, east + reach + 1); boundary += 1) {
        writeSide(state, boundary);
      }
    } else {
      // A wall's face belongs to the row above the ground it stands over.
      events.forEach((event) => {
        if (event.type === 'pickedUp' || event.type === 'dropped') write(state, event.y);
        if (event.type !== 'terrainChanged') return;
        write(state, event.y - 1);
        write(state, event.y);
        write(state, event.y + 1);
        writeSide(state, event.x);
        writeSide(state, event.x + 1);
      });
    }
    if (events.some((event) =>
      event.type === 'moved' || event.type === 'died' || event.type === 'sightChanged' || event.type === 'levelRevealed')) {
      syncActors(state);
      aim(state);
    }
  };

  // How far out the view can zoom depends on the stage's width.
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
    if (current == null || container.clientWidth === 0 || container.clientWidth === stageWidth) return;
    stageWidth = container.clientWidth;
    aim(current);
  });
  observer?.observe(container);

  return {
    draw,
    apply,
    setOptions: (next) => {
      options = { ...options, ...next };
      if (current != null) draw(current);
    },
    setCursor: (at) => {
      cursorAt = at;
      if (current != null) aim(current);
    },
    zoomBy: (steps) => {
      zoom *= zoomStep ** steps;
      if (current != null) aim(current);
    },
    destroy: () => {
      observer?.disconnect();
      clear();
      stage.remove();
      current = undefined;
    },
  };
};
