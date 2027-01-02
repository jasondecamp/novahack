import {
  altarAt, apparent, creatureKind, describeItem, getPlayer, gods, isSeen, isVisible, itemKinds, mealOf, terrainAt, tierName, trapAt, trapKinds,
} from '../engine';
import type { GameState, Item, Terrain } from '../engine';

/** What the player learns on looking closely at something: a name, and what there is to say. */
export type Inspection = {
  title: string;
  lines: string[];
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const article = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

const terrainNotes: Record<Terrain, [title: string, note: string]> = {
  floor: ['Floor', 'Bare floor.'],
  wall: ['Wall', 'A wall. With the right tool it could be broken.'],
  stairsDown: ['Stairs down', 'Stairs leading further in.'],
  stairsUp: ['Stairs up', 'Stairs leading back the way you came.'],
  doorway: ['Doorway', 'An empty doorway. Nothing passes through one at a slant.'],
  doorOpen: ['Open door', 'A door, standing open. It can be shut.'],
  doorClosed: ['Door', 'A door, shut. Walk into it to open it; if it is locked, it can be kicked in.'],
  // The three below are never shown as themselves: `apparent` gives what they look like.
  doorLocked: ['Door', 'A door, shut.'],
  hiddenDoor: ['Wall', 'A wall.'],
  hiddenPassage: ['Wall', 'A wall.'],
};

// What there is to say about a thing, as far as the player knows it.
const itemLines = (state: GameState, item: Item): string[] => {
  const kind = itemKinds[item.kind];
  const lines: string[] = [];
  if (kind.class === 'weapon') {
    lines.push(kind.description);
    lines.push(`A weapon of ${tierName(item.tier)} quality. It does ${Math.max(1, kind.damage[0] + item.tier)} to ${Math.max(1, kind.damage[1] + item.tier)} when it hits.`);
  } else if (kind.class === 'armour') {
    lines.push(kind.description);
    lines.push(`Armour of ${tierName(item.tier)} quality. It turns aside about ${Math.max(0, kind.evasion + item.tier) * 5} blows in a hundred.`);
  } else if (kind.class === 'food') {
    const meal = mealOf(item);
    lines.push(kind.description);
    if (item.faded === true) lines.push('These have faded: no one could think them fit to eat.');
    if (meal != null) {
      const left = meal.turns - (item.eaten ?? 0);
      lines.push(`${item.eaten == null ? 'Eating it takes' : 'What is left takes'} ${left} ${left === 1 ? 'turn' : 'turns'}.`);
    }
    return lines;
  } else if (kind.class !== 'ink' && kind.class !== 'page') {
    lines.push(kind.description);
    if (kind.class === 'glyph') return lines;
  } else if (state.lore.known[item.kind] === true) {
    lines.push(kind.description);
  } else {
    lines.push(kind.class === 'ink'
      ? 'An ink you have not tried. Drinking it is the way to find out what it does.'
      : 'A page you have not read. Reading it is the way to find out what it does.');
  }
  lines.push(item.judged === true
    ? `An altar showed it to be ${item.blessing}.`
    : 'You cannot tell whether it is blessed or cursed. An altar would show it.');
  return lines;
};

/** A thing the player carries, or one lying where they stand, looked at closely. */
export const inspectThing = (state: GameState, item: Item): Inspection => {
  const lines = itemLines(state, item);
  if (state.equipped.weapon === item.id) lines.push('You have it in hand.');
  if (state.equipped.armour === item.id) lines.push('You are wearing it.');
  return { title: capital(describeItem(item, state.lore)), lines };
};

/**
 * A tile of the level, looked at from where the player stands. What is in
 * sight is described as it is; what is only remembered, as it was; and what
 * has never been seen, not at all.
 */
export const inspectTile = (state: GameState, x: number, y: number): Inspection => {
  const { level } = state;
  if (!isSeen(level, x, y) && !isVisible(level, x, y)) {
    return { title: 'Unknown', lines: ['You have not seen this place.'] };
  }
  const inSight = isVisible(level, x, y);
  const [terrainTitle, terrainNote] = terrainNotes[apparent(terrainAt(level, x, y))];
  const trap = trapAt(level, x, y);
  const here = state.items.filter((item) => item.x === x && item.y === y);
  const lines: string[] = [];
  let title = terrainTitle;

  const actor = inSight ? state.actors.find((candidate) => candidate.x === x && candidate.y === y) : undefined;
  if (actor != null && actor.id === state.playerId) {
    title = 'You';
    const player = getPlayer(state);
    lines.push(`Yourself, with ${Math.max(0, player.hp)} of ${player.maxHp} health.`);
  } else if (actor != null) {
    const kind = creatureKind(actor.kind);
    title = capital(kind?.name ?? 'something');
    lines.push(kind?.description ?? 'You are not sure what it is.');
    if (actor.form != null) lines.push(`It has taken the shape of a ${creatureKind(actor.form)?.name ?? 'something else'}.`);
    const carrying = actor.carrying ?? [];
    if (carrying.length > 0) {
      lines.push(`It carries ${carrying.map((item) => article(describeItem(item, state.lore))).join(', ')}.`);
    }
    if (actor.asleep) lines.push('It is asleep.');
    else if (!actor.aware) lines.push('It has not noticed you.');
    const share = actor.hp / actor.maxHp;
    lines.push(share >= 1 ? 'It is unhurt.' : share > 0.5 ? 'It is hurt.' : 'It is badly hurt.');
  }

  // The topmost thing is the one a tile shows, so it is the one described in full.
  const top = here[here.length - 1];
  if (top != null) {
    if (actor == null) {
      title = capital(describeItem(top, state.lore));
      lines.push(...itemLines(state, top));
    } else {
      lines.push(`${capital(article(describeItem(top, state.lore)))} lies here.`);
    }
    here.slice(0, -1).reverse().forEach((item) => lines.push(`Under it: ${article(describeItem(item, state.lore))}.`));
  }

  const altar = altarAt(level, x, y);
  if (altar != null) {
    if (actor == null && top == null) title = 'Altar';
    lines.push(`An altar to ${gods[altar.god].name}, god of ${gods[altar.god].genre}. What is laid on it shows how the gods regard it.`);
  }
  if (trap?.found === true) {
    const { name } = trapKinds[trap.kind];
    if (actor == null && top == null) title = capital(name);
    lines.push(`${capital(article(name))}. ${'disarms' in trapKinds[trap.kind] ? 'It could be taken apart.' : 'There is no taking it apart.'}`);
  } else if (actor == null && top == null && altar == null) {
    lines.push(terrainNote);
  } else if (terrainTitle !== 'Floor') {
    lines.push(terrainNote);
  }
  if (!inSight) lines.push('This is as you remember it; you cannot see it from here.');
  return { title, lines };
};

/** How many things it takes to be several, and not worth naming one by one. NetHack's figures: five, and ten for many. */
export const severalFrom = 5;
const manyFrom = 10;

/** What the player notices lying where they have just stepped, or nothing if the floor is bare. */
export const seenHere = (state: GameState): string | undefined => {
  const player = getPlayer(state);
  const here = state.items.filter((item) => item.x === player.x && item.y === player.y);
  const altar = altarAt(state.level, player.x, player.y);
  const shrine = altar == null ? [] : [`There is an altar to ${gods[altar.god].name} here.`];
  if (here.length === 0) return shrine[0];
  if (here.length >= severalFrom) return [...shrine, `There are ${here.length >= manyFrom ? 'many' : 'several'} things here.`].join(' ');
  const names = here.map((item) => article(describeItem(item, state.lore))).reverse();
  return [...shrine, names.length === 1 ? `You see here ${names[0]}.` : `You see here: ${names.join(', ')}.`].join(' ');
};
