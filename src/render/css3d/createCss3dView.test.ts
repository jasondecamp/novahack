import { createGame, defaultCharacter, getPlayer, step } from '../../engine';
import type { GameState } from '../../engine';
import { addCreature, giveItem, placeItem, testRoom, withLevel } from '../../test/withLevel';
import { createCss3dView } from './createCss3dView';
import { layerText, sideText } from './layers';

const textOf = (container: HTMLElement, selector: string) =>
  [...container.querySelectorAll(selector)].map((row) => row.textContent);

const expectInStep = (container: HTMLElement, state: GameState) => {
  const rows = Array.from({ length: state.level.height }, (_, y) => y);
  expect(textOf(container, '.nh-floor > div')).toEqual(rows.map((y) => layerText(state, 'floor', y)));
  expect(textOf(container, '.nh-top > div')).toEqual(rows.map((y) => layerText(state, 'top', y)));
  expect(textOf(container, '.nh-strip')).toEqual(rows.map((y) => layerText(state, 'face', y)));
  const sides = [...container.querySelectorAll<HTMLElement>('.nh-side')];
  expect(sides.map((side) => side.textContent)).toEqual(sides.map((_, index) => sideText(state, index + 1)));
  sides.forEach((side) => expect(side.hidden).toBe(side.textContent?.trim() === ''));
};

describe('createCss3dView', () => {
  const start = (x = 14, y = 5) => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, x, y);
    const container = document.createElement('div');
    const view = createCss3dView(container);
    view.draw(state);
    return { state, container, view };
  };

  it('draws the level as planes of text, not an element per tile', () => {
    const { state, container } = start();
    expectInStep(container, state);
    expect(container.querySelectorAll('.nh-plane')).toHaveLength(2);
    expect(container.querySelectorAll('.nh-strip')).toHaveLength(state.level.height);
    expect(container.querySelectorAll('.nh-side')).toHaveLength(state.level.width - 1);
    // Two planes, a strip to each row and each line between columns, a ring,
    // a cursor, and the player: nothing grows with the level's area.
    expect(container.querySelector('.nh-world')?.children).toHaveLength(state.level.height + state.level.width + 4);
  });

  it('puts floor on the floor, walls on top, and faces only over open ground', () => {
    const { state } = start(1, 1);
    expect(layerText(state, 'floor', 1).startsWith(' .....')).toBe(true);
    expect(layerText(state, 'top', 0).startsWith('#####')).toBe(true);
    expect(layerText(state, 'top', 1).startsWith('#     ')).toBe(true);
    expect(layerText(state, 'face', 0).startsWith(' ####')).toBe(true);
    expect(layerText(state, 'face', 1).trim()).toBe('');
  });

  it('gives walls side faces where there is open ground beside them, and shows only those strips', () => {
    const { state, container } = start(1, 1);
    // The room's west wall faces east along the line between columns 0 and 1.
    expect(sideText(state, 1).startsWith(' ####')).toBe(true);
    // Open floor on both sides of a line has no face.
    expect(sideText(state, 3).trim()).toBe('');
    const sides = [...container.querySelectorAll<HTMLElement>('.nh-side')];
    expect(sides[0]?.hidden).toBe(false);
    expect(sides[2]?.hidden).toBe(true);
  });

  it('shows a side face on each side of a pillar', () => {
    const { state } = start(4, 3);
    // The pillar fills columns 6 and 7 of rows 3 and 4.
    expect(sideText(state, 6).charAt(3)).toBe('#');
    expect(sideText(state, 6).charAt(4)).toBe('#');
    expect(sideText(state, 7).trim()).toBe('');
  });

  it('wears the letter of the race of the player, and leaves creatures their own', () => {
    const state = withLevel(createGame({ seed: 1, character: { ...defaultCharacter, race: 'draconian' } }), testRoom, 5, 6);
    addCreature(state, 'hollowRat', 7, 6);
    const container = document.createElement('div');
    createCss3dView(container).draw(state);
    expect(container.querySelector('.nh-player')).toHaveTextContent('D');
    expect(container.querySelector('.nh-actor:not(.nh-player)')).toHaveTextContent('r');
  });

  it('stands creatures in sight in the world, moves them, and takes away the dead', () => {
    const { state, container, view } = start(5, 6);
    const orphan = addCreature(state, 'hollowRat', 9, 6);
    addCreature(state, 'hollowWolf', 18, 5);
    view.draw(state);
    const creatures = () => [...container.querySelectorAll<HTMLElement>('.nh-actor:not(.nh-player)')];
    // The widow is walled in, out of sight.
    expect(creatures().map((creature) => creature.textContent)).toEqual(['r']);

    const before = creatures()[0]?.style.transform;
    let events = step(state, { type: 'wait' });
    for (let turn = 0; turn < 6 && !events.some((event) => event.type === 'moved'); turn += 1) {
      view.apply(state, events);
      events = step(state, { type: 'wait' });
    }
    view.apply(state, events);
    expect(creatures()[0]?.style.transform).not.toBe(before);

    orphan.hp = 1;
    orphan.x = 6;
    orphan.y = 6;
    events = step(state, { type: 'move', dx: 1, dy: 0 });
    for (let blows = 0; state.actors.includes(orphan) && blows < 40; blows += 1) {
      view.apply(state, events);
      events = step(state, { type: 'move', dx: 1, dy: 0 });
    }
    view.apply(state, events);
    expect(creatures()).toHaveLength(0);
  });

  it('stands the player in the world as their own element', () => {
    const { container } = start();
    const player = container.querySelector('.nh-player');
    expect(player).toHaveTextContent('@');
    expect(player).toHaveClass('nh-actor');
    expect(textOf(container, '.nh-floor > div').join('')).not.toContain('@');
  });

  it('keeps up with the game from its events alone', () => {
    const { state, container, view } = start();
    giveItem(state, 'pickaxe');
    const before = container.querySelector<HTMLElement>('.nh-player')?.style.transform;
    view.apply(state, step(state, { type: 'dig', dx: 1, dy: 0 }));
    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    view.apply(state, step(state, { type: 'move', dx: -1, dy: 1 }));
    expectInStep(container, state);
    expect(container.querySelector<HTMLElement>('.nh-player')?.style.transform).not.toBe(before);
    expect(container.querySelectorAll('.nh-player')).toHaveLength(1);
  });

  it('raises a cloud of smoke over everything a charge reaches, which spreads, thins, and clears', () => {
    vi.useFakeTimers();
    const { state, container, view } = start(5, 6);
    const charge = giveItem(state, 'blastingCharge');
    view.apply(state, step(state, { type: 'throw', item: charge.id, dx: 1, dy: 0 }));
    const smoke = () => [...container.querySelectorAll<HTMLElement>('.nh-puff')];
    expect(smoke()).toHaveLength(0);
    // The charge lands, and the middle of the cloud goes up first.
    vi.advanceTimersByTime(200);
    expect(smoke()).toHaveLength(9);
    expect(smoke().filter((tile) => !tile.hidden).map((tile) => tile.textContent)).toEqual(['*']);
    vi.advanceTimersByTime(90);
    expect(smoke().filter((tile) => !tile.hidden).map((tile) => tile.textContent).sort()).toEqual(['#', '*', '*', '*', '*', '*', '*', '*', '*']);
    vi.runAllTimers();
    expect(smoke()).toHaveLength(0);
    vi.useRealTimers();
  });

  it('stands a door in its doorway as two leaves, and draws them back when it opens', () => {
    const state = withLevel(createGame({ seed: 1 }), ['#########', '#...+..,#', "#...#..'#", '#########'], 3, 1);
    const container = document.createElement('div');
    const view = createCss3dView(container);
    view.draw(state);
    // The shut door in sight has a doorway of its own; the empty doorway has nothing in it.
    const doorways = () => [...container.querySelectorAll<HTMLElement>('.nh-doorway')];
    expect(doorways()).toHaveLength(1);
    const leaves = () => [...(doorways()[0]?.querySelectorAll<HTMLElement>('.nh-leaf') ?? [])];
    expect(leaves()).toHaveLength(2);
    expect(container.querySelector('.nh-plane .nh-sill-along')).not.toBeNull();
    const [leaf] = leaves();
    const shut = leaves().map((leaf) => leaf.style.transform);
    expect(shut[0]).toContain('scaleY(1)');

    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(doorways()[0]?.classList.contains('nh-open')).toBe(true);
    expect(leaves()[0]?.style.transform).not.toBe(shut[0]);
    expect(leaves()[0]?.style.transform).toContain('scaleY(0)');
    // The same elements, so that the change can be animated; and the open door beyond is now in sight.
    expect(leaves()[0]).toBe(leaf);
    expect(doorways()).toHaveLength(2);
  });

  it('floats a thing over its tile, hides it under whoever stands there, and redraws the whole level when it is revealed at once', () => {
    const { state, container, view } = start(2, 1);
    placeItem(state, 'inkOfMending', 3, 1);
    placeItem(state, 'dagger', 3, 1);
    const page = giveItem(state, 'pageOfMapping', { blessing: 'blessed' });
    view.draw(state);
    // The floor under a thing is plain floor; the thing is an element of its own, and only the topmost shows.
    expect(layerText(state, 'floor', 1).startsWith(' ...')).toBe(true);
    const things = () => [...container.querySelectorAll<HTMLElement>('.nh-thing')];
    expect(things().map((thing) => thing.textContent)).toEqual([')']);
    expect(things()[0]?.querySelector('.nh-float')).not.toBeNull();
    expect(things()[0]).not.toHaveClass('nh-covered');

    view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(things()[0]).toHaveClass('nh-covered');
    view.apply(state, step(state, { type: 'pickUp' }));
    expect(things().map((thing) => thing.textContent)).toEqual(['!']);
    view.apply(state, step(state, { type: 'pickUp' }));
    expect(things()).toEqual([]);
    expectInStep(container, state);

    view.apply(state, step(state, { type: 'read', item: page.id }));
    // The far side of the room, and the walled alcove, were never in sight.
    expect(layerText(state, 'floor', 8).trim()).toHaveLength(22);
    expect(layerText(state, 'floor', 6)).toContain('>');
    expectInStep(container, state);
  });

  it('shows a thing the player remembers faintly, and none they have never seen', () => {
    const { state, container, view } = start(1, 1);
    placeItem(state, 'dagger', 2, 1);
    placeItem(state, 'club', 17, 5);
    view.draw(state);
    expect(container.querySelectorAll('.nh-thing')).toHaveLength(1);
    for (let moves = 0; moves < 20; moves += 1) view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(container.querySelector('.nh-thing')).toHaveClass('nh-remembered');
  });

  it('marks what is remembered but out of sight', () => {
    const { state, container, view } = start(1, 1);
    for (let moves = 0; moves < 20; moves += 1) view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    expect(container.querySelector('.nh-top .nh-remembered')?.textContent).toContain('#');
    expect(container.querySelector('.nh-floor .nh-remembered')?.textContent).toContain('.');
  });

  it('draws the new level on arriving, at its new size', () => {
    const { state, container, view } = start(17, 6);
    view.apply(state, step(state, { type: 'descend' }));
    expect(container.querySelectorAll('.nh-strip')).toHaveLength(state.level.height);
    expectInStep(container, state);
    expect(container.querySelectorAll('.nh-player')).toHaveLength(1);
  });

  it('draws the player in the two colours of their role, over a ring in the colour of their god', () => {
    const { container, view } = start();
    view.setOptions({ fill: '#d6402b', outline: '#3a2a00', ring: '#19b5c8' });
    const player = container.querySelector<HTMLElement>('.nh-player');
    const ring = container.querySelector<HTMLElement>('.nh-ring');
    expect(player?.style.color).toBe('rgb(214, 64, 43)');
    expect(player?.style.getPropertyValue('-webkit-text-stroke-color')).toBe('rgb(58, 42, 0)');
    expect(ring?.style.color).toBe('rgb(25, 181, 200)');
  });

  it('hides an invisible player entirely and leaves the ring', () => {
    const { container, view } = start();
    view.setOptions({ invisible: true, dark: true });
    expect(container.querySelector<HTMLElement>('.nh-player')?.hidden).toBe(true);
    expect(container.querySelector('.nh-ring')).not.toBeNull();
    expect(container.querySelector('.nh-stage')).toHaveClass('nh-dark');
  });

  it('puts a small bar over a creature that has been hurt, filled as far as it has health left', () => {
    const state = withLevel(createGame({ seed: 1 }), testRoom, 2, 2);
    const wolf = addCreature(state, 'hollowWolf', 4, 2);
    const container = document.createElement('div');
    const view = createCss3dView(container);
    view.draw(state);
    const element = () => [...container.querySelectorAll<HTMLElement>('.nh-actor')].find((actor) => actor.textContent === 'd');
    expect(element()?.classList.contains('nh-hurt')).toBe(false);
    expect(container.querySelector('.nh-player.nh-hurt')).toBeNull();

    wolf.hp = 6;
    getPlayer(state).hp = 1;
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(element()?.classList.contains('nh-hurt')).toBe(true);
    expect(element()?.style.getPropertyValue('--nh-health')).toBe('0.750');
    expect(element()?.dataset.health).toBe('good');
    // The player's own health is in the status line, not over their head.
    expect(container.querySelector('.nh-player.nh-hurt')).toBeNull();

    wolf.hp = 2;
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(element()?.dataset.health).toBe('poor');
    wolf.hp = wolf.maxHp;
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(element()?.classList.contains('nh-hurt')).toBe(false);
  });

  it('shows a boss by name with its health once it has been seen, until it dies or the level is left', () => {
    // The small walled room of the test level is out of sight from the open floor.
    const state = withLevel(createGame({ seed: 1 }), testRoom, 2, 2);
    const boss = addCreature(state, 'atrament', 17, 5);
    const container = document.createElement('div');
    const view = createCss3dView(container);
    view.draw(state);
    const bar = () => container.querySelector<HTMLElement>('.nh-boss');
    // It is on the level, but the player has not set eyes on it.
    expect(bar()?.hidden).toBe(true);

    boss.x = 5;
    boss.y = 2;
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(bar()?.hidden).toBe(false);
    expect(bar()?.getAttribute('role')).toBe('meter');
    expect(bar()).toHaveAccessibleName('Atrament');
    expect(bar()?.getAttribute('aria-valuenow')).toBe('70');
    expect(container.querySelector('.nh-boss-name')?.textContent).toBe('Atrament');

    // Out of sight again, the bar stays as it was last seen.
    boss.hp = 35;
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(bar()?.style.getPropertyValue('--nh-health')).toBe('0.500');
    boss.x = 17;
    boss.y = 5;
    boss.hp = 10;
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(bar()?.hidden).toBe(false);
    expect(bar()?.getAttribute('aria-valuenow')).toBe('35');

    state.actors = [getPlayer(state)];
    view.apply(state, [{ type: 'waited', actorId: state.playerId }]);
    expect(bar()?.hidden).toBe(true);

    // No ordinary creature has one, and a level drawn afresh starts without.
    addCreature(state, 'hollowGiant', 4, 2);
    view.draw(state);
    expect(bar()?.hidden).toBe(true);
  });

  // The largest level, which is far wider than the stage at the opening size.
  const startLarge = () => {
    const state = createGame({ seed: 1, depth: 11 });
    const container = document.createElement('div');
    const view = createCss3dView(container);
    view.draw(state);
    return { state, container, view };
  };

  const transformOf = (container: HTMLElement) => container.querySelector<HTMLElement>('.nh-world')?.style.transform ?? '';
  const zoomOf = (container: HTMLElement) => Number(/scale3d\(([\d.]+)/.exec(transformOf(container))?.[1]);
  const panOf = (container: HTMLElement) => /translate3d\([^)]*\)/.exec(transformOf(container))?.[0];

  it('zooms by scaling the world it has already built, between a furthest and a nearest', () => {
    const { container, view } = startLarge();
    const built = container.querySelector('.nh-floor');
    // It opens three steps closer than the size the level is laid out at.
    expect(zoomOf(container)).toBeCloseTo(1.2 ** 3);
    view.zoomBy(1);
    expect(zoomOf(container)).toBeCloseTo(1.2 ** 4);
    view.zoomBy(-2);
    expect(zoomOf(container)).toBeCloseTo(1.2 ** 2);

    view.zoomBy(-40);
    const furthest = zoomOf(container);
    expect(furthest).toBeLessThan(0.5);
    view.zoomBy(-1);
    expect(zoomOf(container)).toBeCloseTo(furthest);
    view.zoomBy(1);
    expect(zoomOf(container)).toBeCloseTo(furthest * 1.2);

    view.zoomBy(40);
    expect(zoomOf(container)).toBeCloseTo(56 / 22);
    expect(container.querySelector('.nh-floor')).toBe(built);
    expect(container.querySelector<HTMLElement>('.nh-stage')?.style.fontSize).toBe('22px');
  });

  it('keeps the player at the centre at every zoom, and follows them', () => {
    const { state, container, view } = startLarge();
    const atOpening = panOf(container);
    expect(atOpening).not.toBe('translate3d(0px, 0px, 0)');
    view.zoomBy(-40);
    expect(panOf(container)).toBe(atOpening);
    view.zoomBy(43);
    expect(panOf(container)).toBe(atOpening);

    // The starting room is at least four tiles wide, so one of these has room.
    let events = step(state, { type: 'move', dx: 1, dy: 0 });
    if (!events.some((event) => event.type === 'moved')) events = step(state, { type: 'move', dx: -1, dy: 0 });
    expect(events.some((event) => event.type === 'moved')).toBe(true);
    view.apply(state, events);
    expect(panOf(container)).not.toBe(atOpening);
  });

  it('marks the tile being looked at, and turns the camera to it', () => {
    const { container, view } = start(2, 2);
    const cursor = () => container.querySelector<HTMLElement>('.nh-cursor');
    expect(cursor()?.hidden).toBe(true);
    const onPlayer = panOf(container);

    view.setCursor({ x: 10, y: 4 });
    expect(cursor()?.hidden).toBe(false);
    expect(cursor()?.style.transform).toContain('translate3d(');
    expect(panOf(container)).not.toBe(onPlayer);

    view.setCursor(undefined);
    expect(cursor()?.hidden).toBe(true);
    expect(panOf(container)).toBe(onPlayer);
  });

  it('draws a new level in place around the player, and leaves the glide on for the moves that follow', () => {
    const { state, container, view } = start(17, 6);
    const world = container.querySelector<HTMLElement>('.nh-world');
    const before = panOf(container);
    view.apply(state, step(state, { type: 'descend' }));
    expect(container.querySelector('.nh-world')).toBe(world);
    expect(panOf(container)).not.toBe(before);
    // The glide is switched off only while the level is drawn.
    expect(world?.style.transitionDuration).toBe('');
  });

  it('keeps its zoom from one level to the next', () => {
    const { state, container, view } = start(17, 6);
    view.zoomBy(-2);
    view.apply(state, step(state, { type: 'descend' }));
    expect(zoomOf(container)).toBeCloseTo(1.2);
  });

  it('shows death: the player spun away, a dagger left in their place, and the level laid bare and faint', () => {
    const { state, container, view } = start(1, 1);
    // A creature the player never saw, walled in, and the one that does the killing.
    addCreature(state, 'hollowWolf', 17, 5);
    addCreature(state, 'spectre', 2, 1);
    getPlayer(state).hp = 1;
    view.draw(state);
    const standing = container.querySelector<HTMLElement>('.nh-player');
    const floor = container.querySelector('.nh-floor');
    expect(standing?.style.transform).toContain('rotateX');
    expect(layerText(state, 'floor', 5).charAt(17)).toBe(' ');

    let events = step(state, { type: 'wait' });
    for (let turn = 0; turn < 40 && state.over == null; turn += 1) {
      view.apply(state, events);
      events = step(state, { type: 'wait' });
    }
    view.apply(state, events);
    expect(state.over).toBeDefined();

    // Nothing is built again, so the letter that stood is the one that falls.
    const player = container.querySelector<HTMLElement>('.nh-player');
    expect(player).toBe(standing);
    expect(container.querySelector('.nh-floor')).toBe(floor);
    expect(player?.style.transform).toBe(standing?.style.transform);
    expect(player?.querySelector('.nh-dying')).toHaveTextContent('@');
    expect(container.querySelector('.nh-ring')).toHaveClass('nh-out');
    expect(container.querySelector('.nh-stage')).not.toHaveClass('nh-settled');

    // A burst of eight strokes, and a dagger to follow.
    expect(container.querySelectorAll('.nh-burst i')).toHaveLength(8);
    const grave = container.querySelector<HTMLElement>('.nh-grave');
    expect(grave).toHaveTextContent('†');
    // It stands on the same tile, a little forward of where the letter stood.
    expect(grave?.style.transform).toContain('rotateX');
    expect(grave?.style.transform).not.toBe(player?.style.transform);
    expect(container.querySelector<HTMLElement>('.nh-burst')?.style.transform).toBe(player?.style.transform);

    expectInStep(container, state);
    expect(layerText(state, 'floor', 5).charAt(17)).toBe('.');
    expect(container.querySelectorAll('.nh-floor .nh-lit')).toHaveLength(1);
    expect(container.querySelectorAll('.nh-top .nh-lit')).toHaveLength(0);
    const others = [...container.querySelectorAll('.nh-actor:not(.nh-player)')];
    expect(others.map((other) => other.textContent).sort()).toEqual(['d', 's']);
    expect(container.querySelectorAll('.nh-grave')).toHaveLength(1);

    // Drawn again afterwards, it shows the end without replaying it.
    view.setOptions({ dark: true });
    expect(container.querySelector('.nh-stage')).toHaveClass('nh-settled');
    expect(container.querySelectorAll('.nh-grave')).toHaveLength(1);
    expect(container.querySelector('.nh-dying')).not.toBeNull();
    others.forEach((other) => expect(other).toHaveClass('nh-faint'));

    // The change spreads from where the player fell: the further, the later.
    const delays = [...container.querySelectorAll<HTMLElement>('.nh-floor .nh-revealed, .nh-floor .nh-dimmed')]
      .map((span) => Number.parseFloat(span.style.animationDelay));
    expect(delays.length).toBeGreaterThan(4);
    expect(Math.min(...delays)).toBeLessThan(200);
    expect(Math.max(...delays)).toBeGreaterThan(600);
    expect(container.querySelector('.nh-floor .nh-dimmed')).not.toBeNull();
    expect(container.querySelector('.nh-floor .nh-revealed')).not.toBeNull();
  });

  it('shows a player who died invisible', () => {
    const { state, container, view } = start(1, 1);
    view.setOptions({ invisible: true });
    expect(container.querySelector<HTMLElement>('.nh-player')?.hidden).toBe(true);
    state.over = { outcome: 'died', killedBy: 'voidbug' };
    view.draw(state);
    expect(container.querySelector<HTMLElement>('.nh-player')?.hidden).toBe(false);
  });

  it('sets a creature as its kind is, whatever its state, and shakes it when a blow lands', () => {
    const { state, container, view } = start(5, 6);
    const knight = addCreature(state, 'hollowKnight', 7, 6);
    knight.speed = 1;
    knight.hp = 3000;
    knight.maxHp = 3000;
    const bug = addCreature(state, 'voidbug', 5, 8);
    bug.aware = false;
    bug.asleep = true;
    bug.speed = 1;
    view.draw(state);
    const [first, second] = [...container.querySelectorAll<HTMLElement>('.nh-actor:not(.nh-player)')];
    if (first == null || second == null) throw new Error('Expected two creatures.');

    expect(first).toHaveClass('nh-hollow');
    expect(first.style.fontWeight).toBe('600');
    expect(first.style.fontStyle).toBe('');
    expect(first.style.getPropertyValue('-webkit-text-stroke-width')).toBe('0.075em');
    expect(second).not.toHaveClass('nh-hollow');
    expect(second).toHaveClass('nh-asleep');

    // Hurt, it is set as it was; and a blow that lands shakes it.
    knight.hp = 1200;
    const events = step(state, { type: 'wait' });
    view.apply(state, [...events, {
      type: 'attacked', attackerId: 1, attackerKind: 'player', defenderId: knight.id, defenderKind: 'hollowKnight',
      x: 7, y: 6, hit: true, damage: 1,
    }]);
    expect(first.style.fontWeight).toBe('600');
    expect(first).toHaveClass('nh-struck');
    expect(second).not.toHaveClass('nh-struck');
    expect(container.querySelector<HTMLElement>('.nh-player')?.style.fontWeight).toBe('800');
  });

  it('shrinks a creature that dies in sight out of the world, then clears it away', () => {
    vi.useFakeTimers();
    const { state, container, view } = start(5, 6);
    const rat = addCreature(state, 'hollowRat', 6, 6);
    rat.hp = 1;
    getPlayer(state).hp = 999;
    state.growth.attributes.dexterity = 18;
    view.draw(state);
    for (let blow = 0; blow < 60 && state.actors.includes(rat); blow += 1) {
      view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    }
    expect(container.querySelectorAll('.nh-actor:not(.nh-player)')).toHaveLength(0);
    expect(container.querySelector('.nh-fallen .nh-dying')?.textContent).toBe('r');
    expect(container.querySelector('.nh-burst.nh-quick')).not.toBeNull();
    vi.runAllTimers();
    expect(container.querySelector('.nh-fallen')).toBeNull();
    expect(container.querySelector('.nh-burst')).toBeNull();
    vi.useRealTimers();
  });

  it('changes a shapeshifter\'s letter part-way through its change of shape', () => {
    vi.useFakeTimers();
    const { state, container, view } = start(5, 6);
    const atrament = addCreature(state, 'atrament', 6, 6);
    atrament.speed = 1;
    atrament.hp = 47;
    getPlayer(state).hp = 999;
    state.growth.attributes.dexterity = 18;
    view.draw(state);
    const letter = () => container.querySelector<HTMLElement>('.nh-actor:not(.nh-player)');
    for (let blow = 0; blow < 60 && atrament.form == null; blow += 1) {
      view.apply(state, step(state, { type: 'move', dx: 1, dy: 0 }));
    }
    expect(atrament.glyph).toBe('d');
    // The letter changes in a wrapper of its own, so that the element standing on the tile is never squashed.
    expect(letter()?.classList.contains('nh-morph')).toBe(false);
    expect(letter()?.querySelector('.nh-morph')?.textContent).toBe('&');
    vi.advanceTimersByTime(250);
    expect(letter()?.querySelector('.nh-morph')?.textContent).toBe('d');
    vi.runAllTimers();
    expect(letter()?.querySelector('.nh-morph')).toBeNull();
    expect(letter()?.textContent).toBe('d');
    vi.useRealTimers();
  });

  it('sets things by their quality, makes the glyph glow, and sets every wall alike', () => {
    const { state, container, view } = start(5, 6);
    placeItem(state, 'greatsword', 6, 6, { tier: 4 });
    placeItem(state, 'dagger', 7, 6, { tier: -2 });
    placeItem(state, 'inkOfMending', 8, 6);
    placeItem(state, 'glyph', 9, 6);
    view.draw(state);
    const things = [...container.querySelectorAll<HTMLElement>('.nh-thing')];
    expect(things.map((thing) => `${thing.textContent} ${thing.style.fontWeight}`)).toEqual([') 800', ') 200', '! 400', '* 800']);
    expect(things.map((thing) => thing.classList.contains('nh-glow'))).toEqual([false, false, false, true]);
    // Each is the colour of what it is made of, and an ink the colour this run deals it.
    expect(things.map((thing) => thing.style.color)).toEqual([
      'var(--nh-thing-iron)', 'var(--nh-thing-iron)', `var(--nh-thing-${state.lore.looks.inkOfMending})`, 'var(--nh-thing-gold)',
    ]);
    // The stairs stand out too.
    expect([...container.querySelectorAll('.nh-floor .nh-w700')].map((span) => span.textContent)).toContain('<');

    // A wall that can't be broken looks like one that can.
    container.querySelectorAll('.nh-top span, .nh-strip span, .nh-side span').forEach((span) => {
      expect(span.className).not.toMatch(/nh-(w\d+|solid)/);
    });
    expectInStep(container, state);
  });

  it('removes everything on destroy', () => {
    const { container, view } = start();
    view.destroy();
    expect(container.children).toHaveLength(0);
  });
});
