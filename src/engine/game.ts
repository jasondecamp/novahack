import { combatKind, creatureKind, playerKind } from './creatures';
import { generateLevel } from './generate';
import { itemKinds, itemLetters } from './items';
import type { CarriedItem, Item } from './items';
import { findTerrain, isFixed, isVisible, setTerrain, terrainAt } from './level';
import { populateLevel } from './populate';
import { createStream, nextRandom, randomInt } from './rng';
import { lookFrom, sightRadius } from './sight';
import { createLore, stockLevel } from './stock';
import type { Actor, Command, GameEvent, GameOptions, GameState, Step } from './types';

const normalSpeed = 100;
/** Game time a normal action takes for an actor of normal speed. */
const actionTime = 100;
/** The player mends one point of health in this much game time. */
const mendTime = 1000;
/** Digging takes this many times as long as a step. */
const digActions = 3;

const timeFor = (state: GameState, actor: Actor) => {
  let { speed } = actor;
  if (actor.id === state.playerId) {
    if (actor.readyAt < state.effects.quickUntil) speed *= 2;
    if (actor.readyAt < state.effects.slowUntil) speed /= 2;
  }
  return Math.round((actionTime * normalSpeed) / speed);
};

const favour = { blessed: 1, uncursed: 0, cursed: -1 } as const;

const equippedItem = (state: GameState, slot: 'weapon' | 'armour') =>
  state.inventory.find((item) => item.id === state.equipped[slot]);

// The numbers an actor fights with. The player's are their own, changed by
// what they have in hand and on: a weapon's tier adds to its damage, armour
// and its tier add to evasion, and a blessing or a curse nudges either.
const fighting = (state: GameState, actor: Actor) => {
  const kind = combatKind(actor.kind);
  if (actor.id !== state.playerId) return kind;
  const weapon = equippedItem(state, 'weapon');
  const armour = equippedItem(state, 'armour');
  const weaponKind = weapon == null ? undefined : itemKinds[weapon.kind];
  const armourKind = armour == null ? undefined : itemKinds[armour.kind];
  let [least, most]: readonly [number, number] = kind.damage;
  let { accuracy, evasion } = kind;
  if (weapon != null && weaponKind?.class === 'weapon') {
    least = Math.max(1, weaponKind.damage[0] + weapon.tier);
    most = Math.max(least, weaponKind.damage[1] + weapon.tier);
    accuracy += favour[weapon.blessing];
  }
  if (armour != null && armourKind?.class === 'armour') {
    evasion += Math.max(0, armourKind.evasion + armour.tier) + favour[armour.blessing];
  }
  return { damage: [least, most] as const, accuracy, evasion };
};

const actorAt = (state: GameState, x: number, y: number) =>
  state.actors.find((actor) => actor.x === x && actor.y === y);

const canStand = (state: GameState, x: number, y: number) =>
  terrainAt(state.level, x, y) !== 'wall' && actorAt(state, x, y) == null;

export const getPlayer = (state: GameState): Actor => {
  const player = state.actors.find((actor) => actor.id === state.playerId);
  if (player == null) throw new Error('The game has no player.');
  return player;
};

/** Works out afresh what the player can see from where they stand. */
export const refreshSight = (state: GameState) => {
  const player = getPlayer(state);
  lookFrom(state.level, player.x, player.y);
};

// Moves the player to another level. The one they leave is kept as it is,
// creatures and all, and nothing on it moves until they come back. A level
// they have been to before is brought back; one they haven't is made.
const changeLevel = (state: GameState, depth: number, from: 'above' | 'below') => {
  const player = getPlayer(state);
  state.floors[state.depth] = {
    level: state.level,
    actors: state.actors.filter((actor) => actor !== player),
    items: state.items,
  };

  const kept = state.floors[depth];
  if (kept != null) {
    delete state.floors[depth];
    state.level = kept.level;
    // Time stood still here, so nobody gets the turns they missed.
    kept.actors.forEach((actor) => {
      actor.readyAt = Math.max(actor.readyAt, player.readyAt);
    });
    state.actors = [player, ...kept.actors];
    state.items = kept.items;
  } else {
    const { level, startX, startY } = generateLevel(state.seed, depth);
    const creatures = populateLevel(state.seed, depth, level, startX, startY, state.nextActorId);
    creatures.forEach((creature) => {
      creature.readyAt = player.readyAt;
    });
    state.nextActorId += creatures.length;
    state.level = level;
    state.actors = [player, ...creatures];
    state.items = stockLevel(state.seed, depth, level, state.nextItemId);
    state.nextItemId += state.items.length;
  }
  state.depth = depth;

  // The player stands on the stairs they came by. Anyone already there makes way.
  const stairs = findTerrain(state.level, from === 'above' ? 'stairsUp' : 'stairsDown') ?? { x: player.x, y: player.y };
  const inTheWay = state.actors.find((actor) => actor !== player && actor.x === stairs.x && actor.y === stairs.y);
  player.x = stairs.x;
  player.y = stairs.y;
  if (inTheWay != null) {
    for (let reach = 1; reach < Math.max(state.level.width, state.level.height); reach += 1) {
      let moved = false;
      for (let dy = -reach; dy <= reach && !moved; dy += 1) {
        for (let dx = -reach; dx <= reach && !moved; dx += 1) {
          if (!canStand(state, stairs.x + dx, stairs.y + dy)) continue;
          inTheWay.x = stairs.x + dx;
          inTheWay.y = stairs.y + dy;
          moved = true;
        }
      }
      if (moved) break;
    }
  }
  refreshSight(state);
};

/** Starts a game. Everything random about it follows from `seed`. */
export const createGame = (options: GameOptions): GameState => {
  const seed = options.seed >>> 0;
  const depth = Math.max(1, Math.floor(options.depth ?? 1));
  const { level, startX, startY } = generateLevel(seed, depth);
  const player: Actor = {
    id: 1,
    kind: 'player',
    glyph: '@',
    x: startX,
    y: startY,
    speed: playerKind.speed,
    readyAt: 0,
    hp: playerKind.hp,
    maxHp: playerKind.hp,
    provoked: false,
  };
  const creatures = populateLevel(seed, depth, level, startX, startY, player.id + 1);
  const items = stockLevel(seed, depth, level, 1);
  const state: GameState = {
    seed,
    streams: { play: createStream(seed, 'play') },
    time: 0,
    depth,
    level,
    actors: [player, ...creatures],
    items,
    inventory: [],
    equipped: {},
    lore: createLore(seed),
    effects: { quickUntil: 0, slowUntil: 0 },
    floors: {},
    playerId: player.id,
    nextActorId: player.id + 1 + creatures.length,
    nextItemId: 1 + items.length,
    kills: 0,
  };
  refreshSight(state);
  return state;
};

// One actor strikes at another. A hit that kills removes a creature from the
// level, or ends the run if it was the player.
const attack = (state: GameState, attacker: Actor, defender: Actor, events: GameEvent[]) => {
  const rng = state.streams.play;
  const chance = 0.5 + (fighting(state, attacker).accuracy - fighting(state, defender).evasion) * 0.05;
  const hit = nextRandom(rng) < Math.min(0.95, Math.max(0.05, chance));
  const [least, most] = fighting(state, attacker).damage;
  const damage = hit ? randomInt(rng, least, most + 1) : 0;
  events.push({
    type: 'attacked',
    attackerId: attacker.id,
    attackerKind: attacker.kind,
    defenderId: defender.id,
    defenderKind: defender.kind,
    x: defender.x,
    y: defender.y,
    hit,
    damage,
  });
  if (!hit) return;

  defender.hp -= damage;
  defender.provoked = true;
  if (defender.hp > 0) return;
  events.push({ type: 'died', actorId: defender.id, kind: defender.kind, x: defender.x, y: defender.y });
  if (defender.id === state.playerId) {
    state.over = { killedBy: attacker.kind };
    return;
  }
  state.actors = state.actors.filter((actor) => actor !== defender);
  if (attacker.id === state.playerId) state.kills += 1;
};

const walk = (state: GameState, actor: Actor, x: number, y: number, events: GameEvent[]) => {
  events.push({ type: 'moved', actorId: actor.id, fromX: actor.x, fromY: actor.y, toX: x, toY: y });
  actor.x = x;
  actor.y = y;
};

const carried = (state: GameState, id: number) => state.inventory.find((item) => item.id === id);

const slotOf = (state: GameState, item: Item): 'weapon' | 'armour' | undefined => {
  if (state.equipped.weapon === item.id) return 'weapon';
  return state.equipped.armour === item.id ? 'armour' : undefined;
};

// Takes off whatever is in a slot. A cursed thing stays where it is.
const unequip = (state: GameState, slot: 'weapon' | 'armour', events: GameEvent[]) => {
  const item = equippedItem(state, slot);
  if (item == null) return true;
  if (item.blessing === 'cursed') {
    events.push({ type: 'stuck', item });
    return false;
  }
  delete state.equipped[slot];
  events.push({ type: 'unequipped', item, slot });
  return true;
};

const learn = (state: GameState, item: Item, events: GameEvent[]) => {
  if (state.lore.known[item.kind] === true) return;
  state.lore.known[item.kind] = true;
  events.push({ type: 'identified', kind: item.kind });
};

const consume = (state: GameState, item: CarriedItem) => {
  state.inventory = state.inventory.filter((other) => other !== item);
};

// Drinking an ink. A type is learned when what it did was plain to see.
const drink = (state: GameState, player: Actor, item: CarriedItem, events: GameEvent[]) => {
  const kind = itemKinds[item.kind];
  if (kind.class !== 'ink') return;
  const by = favour[item.blessing];
  let amount: number;
  let plain = true;
  if (kind.effect === 'mend') {
    amount = Math.min(player.maxHp - player.hp, 8 + by * 4);
    player.hp += amount;
    plain = amount > 0;
  } else if (kind.effect === 'blot') {
    // It stains and sickens, but it won't finish anyone off.
    amount = Math.min(player.hp - 1, 6 - by * 3);
    player.hp -= amount;
  } else if (kind.effect === 'quicken') {
    // A cursed one drags instead, which the event shows as time below nothing.
    amount = by < 0 ? -2000 : 2000 + by * 1000;
    if (by < 0) state.effects.slowUntil = player.readyAt - amount;
    else state.effects.quickUntil = player.readyAt + amount;
  } else {
    amount = by < 0 ? -1 : 2 + by;
    player.maxHp = Math.max(1, player.maxHp + amount);
    player.hp = Math.max(1, Math.min(player.maxHp, player.hp + amount));
  }
  consume(state, item);
  events.push({ type: 'used', item, effect: kind.effect, amount });
  if (plain) learn(state, item, events);
};

// Reading a page.
const read = (state: GameState, player: Actor, item: CarriedItem, events: GameEvent[]) => {
  const kind = itemKinds[item.kind];
  if (kind.class !== 'page') return;
  let amount = 0;
  let plain = true;
  consume(state, item);
  if (kind.effect === 'contents') {
    // The whole level, laid out. A cursed one takes away what was known instead.
    const cursed = item.blessing === 'cursed';
    state.level.seen = state.level.seen.map((_, index) => !cursed || state.level.visible[index] === true);
    amount = cursed ? -1 : 1;
    events.push({ type: 'used', item, effect: kind.effect, amount });
    events.push({ type: 'levelRevealed' });
  } else if (kind.effect === 'pageBreak') {
    const open: number[] = [];
    state.level.terrain.forEach((terrain, index) => {
      const x = index % state.level.width;
      const y = Math.floor(index / state.level.width);
      if (terrain === 'floor' && actorAt(state, x, y) == null) open.push(index);
    });
    const tile = open[randomInt(state.streams.play, 0, open.length)];
    events.push({ type: 'used', item, effect: kind.effect, amount });
    if (tile != null) {
      walk(state, player, tile % state.level.width, Math.floor(tile / state.level.width), events);
      events.push({ type: 'whisked' });
      refreshSight(state);
      events.push({ type: 'levelRevealed' });
    }
  } else if (kind.effect === 'errata') {
    // Corrections: a blessed one lifts every curse the player carries, a
    // plain one those on what they have in hand and on, a cursed one none.
    state.inventory.forEach((other) => {
      const inReach = item.blessing === 'blessed' || (item.blessing === 'uncursed' && slotOf(state, other) != null);
      if (inReach && other.blessing === 'cursed') {
        other.blessing = 'uncursed';
        amount += 1;
      }
    });
    plain = amount > 0;
    events.push({ type: 'used', item, effect: kind.effect, amount });
  } else {
    events.push({ type: 'used', item, effect: kind.effect, amount });
  }
  if (plain) learn(state, item, events);
};

// What the player's command does. Returns how many actions' worth of time it
// took: walking into a wall, or asking for what can't be done, takes none.
const act = (state: GameState, player: Actor, command: Command, events: GameEvent[]): number => {
  if (command.type === 'wait') {
    events.push({ type: 'waited', actorId: player.id });
    return 1;
  }

  if (command.type === 'descend' || command.type === 'ascend') {
    const down = command.type === 'descend';
    if (terrainAt(state.level, player.x, player.y) !== (down ? 'stairsDown' : 'stairsUp')) {
      events.push({ type: 'noStairs', direction: down ? 'down' : 'up' });
      return 0;
    }
    if (!down && state.depth === 1) {
      events.push({ type: 'noWayOut' });
      return 0;
    }
    changeLevel(state, state.depth + (down ? 1 : -1), down ? 'above' : 'below');
    events.push({ type: 'arrived', depth: state.depth, from: down ? 'above' : 'below' });
    return 1;
  }

  if (command.type === 'pickUp') {
    const here = state.items.filter((item) => item.x === player.x && item.y === player.y);
    const item = here[here.length - 1];
    const letter = [...itemLetters].find((free) => !state.inventory.some((held) => held.letter === free));
    if (item == null || letter == null) {
      events.push({ type: 'refused', reason: item == null ? 'nothingHere' : 'handsFull' });
      return 0;
    }
    state.items = state.items.filter((other) => other !== item);
    state.inventory.push({ ...item, letter });
    events.push({ type: 'pickedUp', item, letter, x: player.x, y: player.y });
    return 1;
  }

  if (command.type === 'move' || command.type === 'dig') {
    if (command.dx === 0 && command.dy === 0) return 0;
    const x = player.x + command.dx;
    const y = player.y + command.dy;

    if (command.type === 'move') {
      const other = actorAt(state, x, y);
      if (other != null) {
        attack(state, player, other, events);
        return 1;
      }
      if (terrainAt(state.level, x, y) === 'wall') {
        events.push({ type: 'blocked', actorId: player.id, x, y });
        return 0;
      }
      walk(state, player, x, y, events);
      refreshSight(state);
      events.push({ type: 'sightChanged' });
      return 1;
    }

    if (terrainAt(state.level, x, y) !== 'wall') return 0;
    if (!state.inventory.some((item) => itemKinds[item.kind].class === 'tool')) {
      events.push({ type: 'refused', reason: 'noTool' });
      return 0;
    }
    if (isFixed(state.level, x, y)) {
      events.push({ type: 'resisted', x, y });
      return digActions;
    }
    setTerrain(state.level, x, y, 'floor');
    events.push({ type: 'terrainChanged', x, y, from: 'wall', to: 'floor' });
    refreshSight(state);
    events.push({ type: 'sightChanged' });
    return digActions;
  }

  // What is left acts on something the player carries.
  const item = carried(state, command.item);
  if (item == null) {
    events.push({ type: 'refused', reason: 'notCarried' });
    return 0;
  }
  const kind = itemKinds[item.kind];

  if (command.type === 'drop') {
    const slot = slotOf(state, item);
    if (slot != null && !unequip(state, slot, events)) return 1;
    consume(state, item);
    const dropped: Item = { id: item.id, kind: item.kind, tier: item.tier, blessing: item.blessing, x: player.x, y: player.y };
    state.items.push(dropped);
    events.push({ type: 'dropped', item: dropped, x: player.x, y: player.y });
    return 1;
  }

  if (command.type === 'takeOff') {
    const slot = slotOf(state, item);
    if (slot == null) {
      events.push({ type: 'refused', reason: 'notWorn' });
      return 0;
    }
    unequip(state, slot, events);
    return 1;
  }

  if (command.type === 'wield' || command.type === 'wear') {
    const slot = command.type === 'wield' ? 'weapon' : 'armour';
    if (kind.class !== slot) {
      events.push({ type: 'refused', reason: 'wrongKind' });
      return 0;
    }
    if (state.equipped[slot] === item.id) return 0;
    if (!unequip(state, slot, events)) return 1;
    state.equipped[slot] = item.id;
    events.push({ type: 'equipped', item, slot });
    return 1;
  }

  if (kind.class !== (command.type === 'drink' ? 'ink' : 'page')) {
    events.push({ type: 'refused', reason: 'wrongKind' });
    return 0;
  }
  if (command.type === 'drink') drink(state, player, item, events);
  else read(state, player, item, events);
  return 1;
};

const steps: readonly Step[] = [-1, 0, 1];

// A creature's turn. Sight is symmetric, so a creature sees the player
// exactly when the player sees it.
const takeTurn = (state: GameState, creature: Actor, player: Actor, events: GameEvent[]) => {
  const kind = creatureKind(creature.kind);
  const rng = state.streams.play;
  const distance = Math.max(Math.abs(player.x - creature.x), Math.abs(player.y - creature.y));
  const roused = kind?.behaviour !== 'still' || creature.provoked;
  const sees = roused && distance <= sightRadius && isVisible(state.level, creature.x, creature.y);
  const astray = kind?.behaviour === 'erratic' && nextRandom(rng) < 0.5;

  if (sees && !astray) {
    if (distance <= 1) {
      attack(state, creature, player, events);
      return;
    }
    // Step to whichever free tile is nearest the player, if any is nearer than here.
    let best: { x: number; y: number; score: number } | undefined;
    steps.forEach((dy) => steps.forEach((dx) => {
      const x = creature.x + dx;
      const y = creature.y + dy;
      if ((dx === 0 && dy === 0) || !canStand(state, x, y)) return;
      const score = Math.max(Math.abs(player.x - x), Math.abs(player.y - y)) * 2 + (dx !== 0 && dy !== 0 ? 1 : 0);
      if (best == null || score < best.score) best = { x, y, score };
    }));
    if (best != null && best.score < distance * 2 + 2) walk(state, creature, best.x, best.y, events);
    return;
  }

  // Out of sight, or astray: it drifts a step at random half the time. A
  // creature keeping still stays where it is.
  if (!roused || nextRandom(rng) < 0.5) return;
  const dx = steps[randomInt(rng, 0, 3)] ?? 0;
  const dy = steps[randomInt(rng, 0, 3)] ?? 0;
  if ((dx !== 0 || dy !== 0) && canStand(state, creature.x + dx, creature.y + dy)) {
    walk(state, creature, creature.x + dx, creature.y + dy, events);
  }
};

// Everyone else whose turn comes before the player's next one takes it now,
// earliest first.
const runOthers = (state: GameState, player: Actor, events: GameEvent[]) => {
  while (state.over == null) {
    let next: Actor | undefined;
    state.actors.forEach((actor) => {
      if (actor === player || actor.readyAt >= player.readyAt) return;
      if (next == null || actor.readyAt < next.readyAt || (actor.readyAt === next.readyAt && actor.id < next.id)) {
        next = actor;
      }
    });
    if (next == null) return;
    takeTurn(state, next, player, events);
    next.readyAt += timeFor(state, next);
  }
};

/**
 * Carries out one command for the player, changing `state` in place, then
 * lets everyone else act until it is the player's turn again. Returns what
 * happened, in order. Once the run is over, nothing happens.
 */
export const step = (state: GameState, command: Command): GameEvent[] => {
  const events: GameEvent[] = [];
  if (state.over != null) return events;
  const player = getPlayer(state);
  const actions = act(state, player, command, events);
  if (actions === 0) return events;

  const before = player.readyAt;
  player.readyAt += timeFor(state, player) * actions;
  runOthers(state, player, events);
  state.time = player.readyAt;
  if (state.over == null) {
    const mended = Math.floor(player.readyAt / mendTime) - Math.floor(before / mendTime);
    if (mended > 0) player.hp = Math.max(player.hp, Math.min(player.maxHp, player.hp + mended));
  }
  return events;
};
