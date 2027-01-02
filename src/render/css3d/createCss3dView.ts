import {
  apparent, creatureKind, getPlayer, isSolid, isVisible, itemColour, itemGlyphs, itemKinds, sightRadius, terrainAt,
} from '../../engine';
import type { GameEvent, GameState, Item } from '../../engine';
import type { View } from '../view';
import './css3d.css';
import { layerRuns, sideRuns } from './layers';
import type { Layer, LayerRun } from './layers';
import { knowledgeOf } from '../text/renderText';
import { actorType, itemType } from '../typography';

/** How a share of health left is coloured: well, hurt, or nearly done for. */
const healthBand = (share: number) => (share > 0.5 ? 'good' : share > 0.25 ? 'fair' : 'poor');

export type Css3dOptions = {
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
 * that its point comes down on the dot at the middle of the tile.
 */
const graveForward = -0.02;
/** How far a full stop is raised where its ink can't be measured, as a share of the font's size. */
const usualDotRise = 0.31;
/** How long a creature's letter takes to shrink away and burst, after which it is cleared off. */
const fallTime = 650;
/** How thick a door is, and the sill under it, as a share of the tile it crosses. */
const doorThickness = 0.4;
/** How long a thrown thing is in the air, after which it is cleared off. */
const flightTime = 180;
/** The shapes a tile of smoke goes through, from the flash to the last wisp, and how long each lasts. */
const smoke = ['*', '#', '%', '~', ':', '.'] as const;
const smokeFrame = 90;
/** How long a creature takes to change shape: its letter sinks flat, and the new one rises. */
const morphTime = 500;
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
 * line between columns; only actors, and the things lying about, are elements
 * of their own.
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

  // The name and health of a boss the player has met, laid over the view and not part of the world.
  const bossBar = document.createElement('div');
  bossBar.className = 'nh-boss';
  bossBar.setAttribute('role', 'meter');
  bossBar.setAttribute('aria-valuemin', '0');
  bossBar.hidden = true;
  const bossName = document.createElement('span');
  bossName.className = 'nh-boss-name';
  const bossHealth = document.createElement('span');
  bossHealth.className = 'nh-boss-health';
  bossBar.append(bossName, bossHealth);
  // Whether the player has set eyes on the boss of this level since arriving.
  let bossMet = false;

  stage.append(world, bossBar);
  container.append(stage);
  const actors = new Map<number, HTMLElement>();
  /** Creatures part-way through a change of shape, whose letters have yet to be swapped. */
  const morphs = new Map<number, ReturnType<typeof setTimeout>>();
  // The topmost thing on each tile that has any, by the thing's id.
  const things = new Map<number, HTMLElement>();
  // The doors the player knows of, by the tile each is on.
  // The clouds still burning, by the timer each is waiting on, so that they can be put out.
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const doors = new Map<number, { element: HTMLElement; leaves: HTMLElement[]; across: boolean }>();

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

  // How far below the middle of its line a full stop's ink sits, as a share
  // of the font's size. The floor's dots are raised by this much, so that
  // each is at the middle of its tile, where everything else on a tile is.
  const dotRise = () => {
    if (typeof CanvasRenderingContext2D === 'undefined') return usualDotRise;
    const context = document.createElement('canvas').getContext('2d');
    if (context == null) return usualDotRise;
    context.font = `400 100px ${getComputedStyle(stage).fontFamily}`;
    const measured = context.measureText('.');
    const line = (measured.fontBoundingBoxAscent - measured.fontBoundingBoxDescent) / 2;
    const ink = (measured.actualBoundingBoxAscent - measured.actualBoundingBoxDescent) / 2;
    const rise = (line - ink) / 100;
    return Number.isFinite(rise) && rise > 0 && rise < 1 ? rise : usualDotRise;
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
    const key = runs.map((run) => `${run.kind.slice(0, 2)}${run.mark ?? ''}:${run.text}`).join('');
    if (key !== row.key) {
      row.key = key;
      row.element.replaceChildren(...runs.map((run) => {
        const span = document.createElement('span');
        span.textContent = run.text;
        if (run.kind !== 'blank') {
          span.className = [run.kind, ...(run.mark?.split(' ') ?? [])].map((name) => `nh-${name}`).join(' ');
        }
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

  // Sets an actor in the type its state calls for.
  const setType = (state: GameState, element: HTMLElement, actor: GameState['actors'][number]) => {
    const { weight, look, faded } = actorType(state, actor);
    element.style.fontWeight = String(weight);
    element.classList.toggle('nh-asleep', faded === true);
    (['hollow', 'spectral', 'ink'] as const).forEach((name) => {
      element.classList.toggle(`nh-${name}`, look === name);
    });
    // A hollow letter has no weight of its own, so its outline carries it.
    element.style.setProperty('-webkit-text-stroke-width', look === 'hollow' ? `${weight / 8000}em` : '');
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
  const makeBurst = (x: number, y: number) => {
    const burst = makeActor();
    burst.className = 'nh-burst';
    burst.setAttribute('aria-hidden', 'true');
    for (let stroke = 0; stroke < 8; stroke += 1) {
      const line = document.createElement('i');
      line.style.setProperty('--nh-angle', `${stroke * 45}deg`);
      burst.append(line);
    }
    stand(burst, x, y);
    return burst;
  };

  const markDeath = (x: number, y: number) => {
    makeBurst(x, y);
    const grave = makeActor();
    grave.className = 'nh-grave';
    grave.textContent = '†';
    // A font rarely draws a glyph dead centre in its cell, and the dot and
    // the dagger are off by different amounts; the dagger is moved to match.
    stand(grave, x, y, graveForward, (inkOffset('.', 400) - inkOffset('†', 700)) * glyphSize);
  };

  // A creature changing shape in sight: its letter sinks flat into the floor,
  // and halfway through, while there is nothing of it to read, the new letter
  // takes its place and rises. Until then the old letter is left standing.
  // The letter changes inside a wrapper of its own: the element it stands in
  // is placed by its transform, and to squash that would be to move it.
  const morph = (id: number, element: HTMLElement) => {
    clearTimeout(morphs.get(id));
    const letter = document.createElement('span');
    letter.className = 'nh-morph';
    letter.textContent = element.textContent;
    element.replaceChildren(letter);
    const glyphNow = () => (actors.get(id) === element ? current?.actors.find((candidate) => candidate.id === id)?.glyph : undefined);
    morphs.set(id, setTimeout(() => {
      letter.textContent = glyphNow() ?? letter.textContent;
      // The wrapper goes when the change is done, and the letter stands as any other does.
      morphs.set(id, setTimeout(() => {
        morphs.delete(id);
        const glyph = glyphNow();
        if (glyph != null) element.textContent = glyph;
      }, morphTime / 2));
    }, morphTime / 2));
  };

  // A cloud of smoke, drawn the way the genre draws one: a character on every
  // tile it covers, each changing through a few shapes as it burns out and
  // thins. It starts at the middle and the tiles further out follow a frame
  // behind, so it is seen to spread. It is for anything that bursts.
  const puff = (state: GameState, x: number, y: number, radius: number, after = 0) => {
    const tiles: { element: HTMLElement; late: number }[] = [];
    let frame = 0;
    const tick = () => {
      timers.delete(timer);
      if (frame === 0) {
        for (let dy = -radius; dy <= radius; dy += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            if (!knowledgeOf(state, x + dx, y + dy).known) continue;
            const element = makeActor();
            element.className = 'nh-puff';
            element.hidden = true;
            stand(element, x + dx, y + dy);
            tiles.push({ element, late: Math.max(Math.abs(dx), Math.abs(dy)) });
          }
        }
      }
      let burning = false;
      tiles.forEach(({ element, late }) => {
        const shape = smoke[frame - late];
        element.hidden = shape == null;
        if (shape == null) return;
        burning = true;
        element.textContent = shape;
        element.className = `nh-puff nh-puff-${frame - late}`;
      });
      frame += 1;
      if (burning || frame <= radius) {
        timer = setTimeout(tick, smokeFrame);
        timers.add(timer);
      } else {
        tiles.forEach(({ element }) => element.remove());
      }
    };
    let timer = setTimeout(tick, after);
    timers.add(timer);
  };

  // A creature that dies in sight goes quickly: its letter shrinks where it
  // stood and is gone in a burst, without the spin the player's death has. It is no
  // longer an actor, so nothing else moves or restyles it meanwhile.
  const fell = (element: HTMLElement, x: number, y: number) => {
    const dying = document.createElement('span');
    dying.className = 'nh-dying';
    dying.textContent = element.textContent;
    element.replaceChildren(dying);
    element.classList.remove('nh-actor', 'nh-struck', 'nh-spectral');
    element.classList.add('nh-fallen');
    // Its bar empties and goes while the letter shrinks. One killed at full health never had a bar to empty.
    element.style.setProperty('--nh-health', '0');
    element.dataset.health = 'poor';
    const burst = makeBurst(x, y);
    burst.classList.add('nh-quick');
    setTimeout(() => {
      element.remove();
      burst.remove();
    }, fallTime);
  };

  // A thing floats over the tile it lies on, a little smaller than a
  // creature, bobbing, in the colour of what it is made of or, for an ink, of
  // the ink. Only the topmost on a tile shows, and it gives way to whoever
  // stands there.
  const syncThings = (state: GameState) => {
    const over = state.over != null;
    const tops = new Map<number, Item>();
    state.items.forEach((item) => {
      if (knowledgeOf(state, item.x, item.y).known) tops.set(item.y * state.level.width + item.x, item);
    });
    const shown = new Set<number>();
    tops.forEach((item) => {
      shown.add(item.id);
      let element = things.get(item.id);
      if (element == null) {
        element = makeActor();
        element.className = 'nh-thing';
        const float = document.createElement('span');
        float.className = 'nh-float';
        // Each starts somewhere else in its bob, so no two move as one.
        float.style.animationDelay = `${-((item.id * 370) % 2600)}ms`;
        element.append(float);
        things.set(item.id, element);
      }
      const itemClass = itemKinds[item.kind].class;
      const float = element.firstElementChild;
      if (float != null) float.textContent = itemGlyphs[itemClass];
      const inSight = isVisible(state.level, item.x, item.y);
      element.style.fontWeight = String(itemClass === 'glyph' ? 800 : itemType(item).weight);
      element.style.color = `var(--nh-thing-${itemColour(item, state.lore)})`;
      element.classList.toggle('nh-glow', itemClass === 'glyph');
      element.classList.toggle('nh-remembered', over || !inSight);
      // Actors show only in sight, or everywhere once the run is over.
      const covered = (over || inSight) && state.actors.some((actor) => actor.x === item.x && actor.y === item.y);
      element.classList.toggle('nh-covered', covered);
      stand(element, item.x, item.y);
    });
    things.forEach((element, id) => {
      if (shown.has(id)) return;
      element.remove();
      things.delete(id);
    });
  };

  // A door is two leaves that meet in the middle of its doorway and slide
  // apart into the walls to either side. Each is a block as tall as the wall,
  // with a top and faces, so that it shows from wherever it is seen. Shut,
  // they fill the doorway; open, each is drawn back into its wall and out of
  // sight, leaving only the sill, which the floor is drawn with. An empty or broken doorway has nothing in it.
  const makeDoor = (x: number, y: number, across: boolean) => {
    const element = document.createElement('div');
    element.className = 'nh-doorway';
    element.style.transform = `translate3d(${x * tileWidth}px, ${y * tileDepth}px, 0)`;
    // How thick the door is. The sill it slides along is as thick, and is part of the floor.
    const thick = across ? tileDepth * doorThickness : tileWidth * doorThickness;
    const leaves = [0, 1].map((second) => {
      const leaf = document.createElement('i');
      leaf.className = 'nh-leaf';
      // Where the leaf stands on the floor. It is drawn back toward its own wall.
      const [left, top, width, height] = across
        ? [second * (tileWidth / 2), (tileDepth - thick) / 2, tileWidth / 2, thick]
        : [(tileWidth - thick) / 2, second * (tileDepth / 2), thick, tileDepth / 2];
      leaf.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
      leaf.style.transformOrigin = second === 0 ? '0 0' : '100% 100%';
      const face = (name: string, css: string) => {
        const side = document.createElement('b');
        side.className = `nh-${name}`;
        side.style.cssText = css;
        leaf.append(side);
      };
      face('lid', `width:${width}px;height:${height}px;transform:translate3d(0, 0, ${wallHeight}px)`);
      face('front', `width:${width}px;height:${wallHeight}px;transform:translate3d(0, ${height}px, ${wallHeight}px) rotateX(-90deg)`);
      face('flank', `width:${wallHeight}px;height:${height}px;transform:rotateY(-90deg)`);
      face('flank', `width:${wallHeight}px;height:${height}px;transform:translate3d(${width}px, 0, 0) rotateY(-90deg)`);
      return leaf;
    });
    element.append(...leaves);
    world.append(element);
    return { element, leaves, across };
  };

  const syncDoors = (state: GameState) => {
    const { level } = state;
    const shown = new Set<number>();
    level.terrain.forEach((actual, tile) => {
      const terrain = apparent(actual);
      if (terrain !== 'doorOpen' && terrain !== 'doorClosed') return;
      const x = tile % level.width;
      const y = Math.floor(tile / level.width);
      const { known, lit } = knowledgeOf(state, x, y);
      if (!known) return;
      shown.add(tile);
      // Which way the doorway runs: with wall to the east and west of it, its
      // leaves part east and west; otherwise they part north and south.
      const across = isSolid(terrainAt(level, x - 1, y)) && isSolid(terrainAt(level, x + 1, y));
      let door = doors.get(tile);
      if (door != null && door.across !== across) {
        door.element.remove();
        door = undefined;
      }
      if (door == null) {
        door = makeDoor(x, y, across);
        doors.set(tile, door);
      }
      const drawn = terrain === 'doorOpen' ? 0 : 1;
      door.leaves.forEach((leaf) => {
        leaf.style.transform = across ? `scaleX(${drawn})` : `scaleY(${drawn})`;
      });
      door.element.classList.toggle('nh-open', terrain === 'doorOpen');
      door.element.classList.toggle('nh-remembered', !lit);
    });
    doors.forEach(({ element }, tile) => {
      if (shown.has(tile)) return;
      element.remove();
      doors.delete(tile);
    });
  };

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
      setType(state, element, actor);
      if (actor.id === state.playerId) {
        stylePlayer(element, over);
        stand(element, actor.x, actor.y);
        if (!over) {
          element.textContent = actor.glyph;
        } else if (element.querySelector('.nh-dying') == null) {
          // The letter goes inside a wrapper that can spin and shrink
          // without disturbing how it stands on its tile.
          const dying = document.createElement('span');
          dying.className = 'nh-dying';
          dying.textContent = actor.glyph;
          element.replaceChildren(dying);
          markDeath(actor.x, actor.y);
        }
      } else {
        if (!morphs.has(actor.id)) element.textContent = actor.glyph;
        if (over && !element.classList.contains('nh-faint')) {
          // One the player could see fades with the level; one they couldn't is written in with it.
          element.style.animationName = isVisible(state.level, actor.x, actor.y) ? 'none' : '';
          element.style.animationDelay = `${spreadDelay(state, actor.x, actor.y)}ms`;
        }
        element.classList.toggle('nh-faint', over);
        stand(element, actor.x, actor.y);
        // One that has been hurt carries a small bar over it, filled as far as it has health left.
        const share = Math.max(0, actor.hp / actor.maxHp);
        const hurt = !over && share < 1;
        element.classList.toggle('nh-hurt', hurt);
        if (hurt) {
          element.style.setProperty('--nh-health', share.toFixed(3));
          element.dataset.health = healthBand(share);
        }
      }
    });

    // A boss's bar comes up when the player first sees it and stays up, as
    // they last saw it, until it dies or they leave its level.
    const boss = over ? undefined : state.actors.find((actor) => creatureKind(actor.kind)?.boss === true);
    if (boss != null && isVisible(state.level, boss.x, boss.y)) {
      const share = Math.max(0, boss.hp / boss.maxHp);
      bossMet = true;
      bossName.textContent = creatureKind(boss.kind)?.name ?? '';
      bossBar.setAttribute('aria-label', bossName.textContent);
      bossBar.setAttribute('aria-valuemax', String(boss.maxHp));
      bossBar.setAttribute('aria-valuenow', String(Math.max(0, boss.hp)));
      bossBar.style.setProperty('--nh-health', share.toFixed(3));
      bossBar.dataset.health = healthBand(share);
    }
    if (boss == null) bossMet = false;
    bossBar.hidden = !bossMet;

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
    bossMet = false;
    bossBar.hidden = true;
    morphs.forEach((timer) => clearTimeout(timer));
    morphs.clear();
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    doors.clear();
    actors.clear();
    things.clear();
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
    stage.style.setProperty('--nh-dot-rise', String(dotRise()));
    tileDepth = tileWidth * 1.6;
    wallHeight = tileDepth * 0.8;
    // Half the thickness of a door's sill, each way it can run.
    stage.style.setProperty('--nh-sill-across', `${(tileDepth * doorThickness) / 2}px`);
    stage.style.setProperty('--nh-sill-along', `${(tileWidth * doorThickness) / 2}px`);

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
    syncDoors(state);
    syncActors(state);
    syncThings(state);
    // A level drawn afresh appears already in place around the player. Left
    // to glide, it would slide in from wherever the last level stood.
    world.style.transitionDuration = '0s';
    aim(state);
    void world.offsetWidth;
    world.style.transitionDuration = '';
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
        if (event.type !== 'terrainChanged') return;
        write(state, event.y - 1);
        write(state, event.y);
        write(state, event.y + 1);
        writeSide(state, event.x);
        writeSide(state, event.x + 1);
      });
    }
    if (events.some((event) =>
      event.type === 'terrainChanged' || event.type === 'sightChanged' || event.type === 'levelRevealed' || event.type === 'died')) {
      syncDoors(state);
    }
    // A thing thrown is seen to fly: it crosses from hand to where it lands, and is gone.
    events.forEach((event) => {
      if (event.type !== 'thrown') return;
      const shot = makeActor();
      shot.className = 'nh-shot';
      shot.textContent = itemGlyphs[itemKinds[event.item.kind].class];
      shot.style.color = `var(--nh-thing-${itemColour(event.item, state.lore)})`;
      stand(shot, event.fromX, event.fromY);
      void shot.offsetWidth;
      stand(shot, event.toX, event.toY);
      setTimeout(() => shot.remove(), flightTime);
    });
    // A charge that bursts leaves a cloud over everything it reaches, once it has landed.
    events.forEach((event) => {
      if (event.type === 'blasted') puff(state, event.x, event.y, event.radius, flightTime);
    });
    // A trap found, sprung, or taken apart changes the floor it is on.
    events.forEach((event) => {
      if (event.type === 'found' || event.type === 'sprung' || event.type === 'disarmed') write(state, event.y);
    });
    // A creature that died where the player could see it goes out with a flourish.
    events.forEach((event) => {
      if (event.type !== 'died' || event.actorId === state.playerId) return;
      const element = actors.get(event.actorId);
      if (element == null) return;
      actors.delete(event.actorId);
      fell(element, event.x, event.y);
    });
    // One that changes shape where the player can see it does so before their eyes.
    events.forEach((event) => {
      if (event.type !== 'shifted') return;
      const element = actors.get(event.actorId);
      if (element != null) morph(event.actorId, element);
    });
    // Anything that changes where an actor is or how it fares changes its type.
    if (events.some((event) =>
      event.type === 'moved' || event.type === 'died' || event.type === 'attacked' || event.type === 'shifted' || event.type === 'sprung' ||
      event.type === 'used' || event.type === 'sightChanged' || event.type === 'levelRevealed' ||
      // What hurts from a distance, and the mending that goes on while the player waits, move a health bar.
      event.type === 'thrown' || event.type === 'blasted' || event.type === 'waited' ||
      // A god may set something on the player, or mend them.
      event.type === 'prayed' || event.type === 'defied')) {
      syncActors(state);
      aim(state);
    }
    syncThings(state);
    // A blow that lands shakes whoever it landed on.
    events.forEach((event) => {
      if (event.type !== 'attacked' || !event.hit) return;
      const struck = actors.get(event.defenderId);
      if (struck == null) return;
      struck.classList.remove('nh-struck');
      void struck.offsetWidth;
      struck.classList.add('nh-struck');
    });
  };

  // How far out the view can zoom depends on the stage's width.
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
    if (current == null || container.clientWidth === 0 || container.clientWidth === stageWidth) return;
    stageWidth = container.clientWidth;
    aim(current);
  });
  observer?.observe(container);

  // The level is measured in glyphs, so it is laid out again once the font
  // it is set in has arrived; until then it was measured in a stand-in.
  if (typeof document !== 'undefined' && 'fonts' in document) {
    void document.fonts.ready.then(() => {
      if (current != null) draw(current);
    });
  }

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
