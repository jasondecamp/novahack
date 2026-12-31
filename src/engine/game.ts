import {
  attributeNames, attributePointEvery, attributeRange, damageBonus, defaultCharacter, dodgeBonus, exerciseToGrow,
  experienceFor, healthAt, hitBonus, levelFor, races, roles, startingAttributes, startingSkills, trainingFor,
} from './character';
import type { AttributeName, SkillId } from './character';
import { creatureKind } from './creatures';
import { generateLevel } from './generate';
import { itemKinds, itemLetters } from './items';
import type { CarriedItem, Item, ItemId } from './items';
import { findTerrain, inBounds, isFixed, isVisible, setTerrain, terrainAt } from './level';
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

const has = (state: GameState, trait: GameState['growth']['traits'][number]) => state.growth.traits.includes(trait);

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

/** Whether the player carries the glyph. Once they do, the dungeon is against them. */
export const holdsGlyph = (state: GameState) => state.inventory.some((item) => itemKinds[item.kind].class === 'glyph');

/** The skill the player is fighting with: their weapon's, or their bare hands. */
export const fightingSkill = (state: GameState): SkillId => {
  const weapon = equippedItem(state, 'weapon');
  const kind = weapon == null ? undefined : itemKinds[weapon.kind];
  return kind?.class === 'weapon' ? kind.skill : 'bareHands';
};

/**
 * The numbers an actor fights with. A creature's are its kind's, or those of
 * the shape it has taken. The player's come from everything about them:
 * attributes, skill with what they hold, the thing itself and its tier,
 * armour and skill in it, blessings and curses, and traits.
 */
export const fighting = (state: GameState, actor: Actor) => {
  if (actor.id !== state.playerId) {
    const kind = creatureKind(actor.form ?? actor.kind);
    return {
      damage: kind?.damage ?? ([1, 1] as const),
      accuracy: kind?.accuracy ?? 0,
      evasion: kind?.evasion ?? 0,
    };
  }
  const { attributes, skills, level } = state.growth;
  const weapon = equippedItem(state, 'weapon');
  const armour = equippedItem(state, 'armour');
  const weaponKind = weapon == null ? undefined : itemKinds[weapon.kind];
  const armourKind = armour == null ? undefined : itemKinds[armour.kind];
  const rank = skills[fightingSkill(state)];

  let least: number;
  let most: number;
  let accuracy = 2 + hitBonus(attributes) + rank;
  let evasion = 2 + dodgeBonus(attributes);
  if (weapon != null && weaponKind?.class === 'weapon') {
    least = weaponKind.damage[0] + weapon.tier + rank;
    most = weaponKind.damage[1] + weapon.tier + rank;
    // A weapon in unskilled hands is clumsy.
    accuracy += favour[weapon.blessing] - (rank === 0 ? 2 : 0);
  } else {
    least = 1 + rank;
    most = 4 + rank * 2;
    if (roles[state.character.role].martial) {
      least += Math.floor(level / 3);
      most += Math.floor(level / 3);
    }
  }
  least = Math.max(1, least + damageBonus(attributes));
  most = Math.max(least, most + damageBonus(attributes));
  if (armour != null && armourKind?.class === 'armour') {
    evasion += Math.max(0, armourKind.evasion + armour.tier) + favour[armour.blessing] + skills.armour;
  }
  if (has(state, 'thickHide')) evasion += 1;
  if (has(state, 'thinSkin')) evasion -= 1;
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

/** How far the player sees. */
export const sightReach = (state: GameState) => sightRadius + (has(state, 'farSight') ? 2 : 0);

/** Works out afresh what the player can see from where they stand. */
export const refreshSight = (state: GameState) => {
  const player = getPlayer(state);
  lookFrom(state.level, player.x, player.y, sightReach(state));
};

// The player's most health moves with their level and constitution. What
// they have gained or lost by other means, such as an ink, is kept.
const changeHealth = (player: Actor, from: number, to: number) => {
  player.maxHp = Math.max(1, player.maxHp + to - from);
  player.hp = Math.max(1, Math.min(player.maxHp, player.hp + Math.max(0, to - from)));
};

const healthNow = (state: GameState) => healthAt(state.growth.attributes, state.growth.level, state.growth.traits);

// Using a skill trains it. When it has been used enough to advance, the
// player is told, once; advancing is then theirs to choose.
const train = (state: GameState, skill: SkillId, amount: number, events: GameEvent[]) => {
  const { skills, training } = state.growth;
  const rank = skills[skill];
  const needed = trainingFor(rank + 1);
  const wasReady = training[skill] >= needed;
  training[skill] += amount;
  if (!wasReady && training[skill] >= needed && rank < roles[state.character.role].caps[skill]) {
    events.push({ type: 'skillReady', skill });
  }
};

// Using an attribute exercises it, and exercise makes it grow by itself,
// slowly, and more slowly the higher it already is.
const exercise = (state: GameState, player: Actor, attribute: AttributeName, events: GameEvent[]) => {
  const { attributes, exercise: exercised } = state.growth;
  exercised[attribute] += 1;
  const needed = exerciseToGrow * Math.max(1, attributes[attribute] - 8);
  if (exercised[attribute] < needed || attributes[attribute] >= attributeRange.most) return;
  const before = healthNow(state);
  exercised[attribute] = 0;
  attributes[attribute] += 1;
  changeHealth(player, before, healthNow(state));
  events.push({ type: 'attributeGrew', attribute, to: attributes[attribute], chosen: false });
};

const gainExperience = (state: GameState, player: Actor, amount: number, events: GameEvent[]) => {
  const { growth } = state;
  growth.experience += amount;
  const reached = levelFor(growth.experience);
  while (growth.level < reached) {
    const before = healthNow(state);
    growth.level += 1;
    growth.skillPoints += 1;
    if (growth.level % attributePointEvery === 0) growth.attributePoints += 1;
    changeHealth(player, before, healthNow(state));
    events.push({ type: 'gainedLevel', level: growth.level });
  }
};

// Once the glyph is taken, every level the player comes to has filled up
// again, and everything on it knows where they are.
const rouseLevel = (state: GameState, refill: boolean) => {
  const player = getPlayer(state);
  if (refill && !state.refilledHere) {
    const { level } = state;
    const stairs = findTerrain(level, 'stairsUp') ?? { x: player.x, y: player.y };
    const more = populateLevel({
      seed: state.seed,
      depth: state.depth,
      level,
      startX: player.x,
      startY: player.y,
      farX: stairs.x,
      farY: stairs.y,
      firstId: state.nextActorId,
      stream: `refill:${state.depth}`,
      taken: state.actors,
    });
    more.forEach((creature) => {
      creature.readyAt = player.readyAt;
    });
    state.nextActorId += more.length;
    state.actors.push(...more);
  }
  state.refilledHere = true;
  state.actors.forEach((actor) => {
    if (actor === player) return;
    actor.aware = true;
    actor.provoked = true;
  });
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
    refilled: state.refilledHere,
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
    state.refilledHere = kept.refilled;
  } else {
    const made = generateLevel(state.seed, depth);
    const creatures = populateLevel({ seed: state.seed, depth, ...made, firstId: state.nextActorId });
    creatures.forEach((creature) => {
      creature.readyAt = player.readyAt;
    });
    state.nextActorId += creatures.length;
    state.level = made.level;
    state.actors = [player, ...creatures];
    state.items = stockLevel(state.seed, depth, made.level, state.nextItemId, roles[state.character.role].favours);
    state.nextItemId += state.items.length;
    state.refilledHere = false;
  }
  state.depth = depth;
  state.deepest = Math.max(state.deepest, depth);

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
  if (holdsGlyph(state)) rouseLevel(state, true);
  refreshSight(state);
};

/** Starts a game. Everything random about it follows from `seed` and who is playing. */
export const createGame = (options: GameOptions): GameState => {
  const seed = options.seed >>> 0;
  const depth = Math.max(1, Math.floor(options.depth ?? 1));
  const character = options.character ?? defaultCharacter;
  const race = races[character.race];
  const role = roles[character.role];
  const attributes = startingAttributes(character);
  const traitIds = [...race.traits];
  const health = healthAt(attributes, 1, traitIds);

  const made = generateLevel(seed, depth);
  const player: Actor = {
    id: 1,
    kind: 'player',
    glyph: race.glyph,
    x: made.startX,
    y: made.startY,
    speed: Math.round(normalSpeed * (traitIds.includes('slow') ? 0.85 : 1)),
    readyAt: 0,
    hp: health,
    maxHp: health,
    provoked: false,
    aware: true,
  };
  const creatures = populateLevel({ seed, depth, ...made, firstId: player.id + 1 });
  const items = stockLevel(seed, depth, made.level, 1, role.favours);

  // What the role starts out with, in hand and on where it should be.
  const equipped: GameState['equipped'] = {};
  const inventory: CarriedItem[] = role.kit.map((entry, index) => {
    const kind = entry.kind as ItemId;
    const item: CarriedItem = {
      id: 1 + items.length + index,
      kind,
      tier: 0,
      blessing: 'uncursed',
      x: player.x,
      y: player.y,
      letter: itemLetters.charAt(index),
    };
    const itemClass = itemKinds[kind].class;
    if ('equip' in entry && (itemClass === 'weapon' || itemClass === 'armour')) equipped[itemClass] = item.id;
    return item;
  });

  const zeroes = () => Object.fromEntries(attributeNames.map((name) => [name, 0])) as Record<AttributeName, number>;
  const skills = startingSkills(character.role);
  const state: GameState = {
    seed,
    streams: { play: createStream(seed, 'play') },
    time: 0,
    depth,
    level: made.level,
    actors: [player, ...creatures],
    items,
    inventory,
    equipped,
    character,
    growth: {
      experience: 0,
      level: 1,
      attributes,
      traits: traitIds,
      skills,
      // A rank a role starts with counts as already trained for.
      training: Object.fromEntries(Object.entries(skills).map(([id, rank]) => [id, trainingFor(rank)])) as Record<SkillId, number>,
      skillPoints: 0,
      attributePoints: 0,
      exercise: zeroes(),
    },
    lore: createLore(seed),
    effects: { quickUntil: 0, slowUntil: 0 },
    floors: {},
    playerId: player.id,
    nextActorId: player.id + 1 + creatures.length,
    nextItemId: 1 + items.length + inventory.length,
    kills: 0,
    refilledHere: false,
    deepest: depth,
    cheated: false,
  };
  refreshSight(state);
  return state;
};

// A shapeshifter takes its next shape with each third of its health it loses.
const shift = (creature: Actor, events: GameEvent[]) => {
  const shapes = creatureKind(creature.kind)?.shifts;
  if (shapes == null || creature.hp <= 0) return;
  const lost = Math.floor((1 - creature.hp / creature.maxHp) * 3);
  const form = lost <= 0 ? undefined : shapes[Math.min(shapes.length, lost) - 1];
  if (form == null || form === creature.form) return;
  creature.form = form;
  creature.speed = creatureKind(form)?.speed ?? creature.speed;
  events.push({ type: 'shifted', actorId: creature.id, kind: creature.kind, form });
};

// Takes health from someone. One whose health runs out dies: a creature is
// removed from the level and leaves what it was guarding, and the player's
// death ends the run.
const hurt = (state: GameState, attacker: Actor, defender: Actor, damage: number, events: GameEvent[]) => {
  const player = getPlayer(state);
  defender.hp -= damage;
  defender.provoked = true;
  defender.aware = true;
  if (defender.hp > 0) {
    shift(defender, events);
    return;
  }
  events.push({ type: 'died', actorId: defender.id, kind: defender.kind, x: defender.x, y: defender.y });
  if (defender === player) {
    state.over = { outcome: 'died', killedBy: attacker.kind };
    return;
  }
  state.actors = state.actors.filter((actor) => actor !== defender);
  if (defender.kind === 'atrament') {
    state.items.push({ id: state.nextItemId, kind: 'glyph', tier: 0, blessing: 'uncursed', x: defender.x, y: defender.y });
    state.nextItemId += 1;
  }
  if (attacker !== player) return;
  state.kills += 1;
  if (has(state, 'feeding')) player.hp = Math.min(player.maxHp, player.hp + 2);
  gainExperience(state, player, creatureKind(defender.kind)?.experience ?? 0, events);
};

// One actor strikes at another.
const attack = (state: GameState, attacker: Actor, defender: Actor, events: GameEvent[]) => {
  const rng = state.streams.play;
  const player = getPlayer(state);
  const byPlayer = attacker === player;
  const onPlayer = defender === player;
  const unseen = byPlayer && !defender.aware;
  const chance = 0.5 + (fighting(state, attacker).accuracy - fighting(state, defender).evasion) * 0.05;
  // A blow against something that hasn't noticed the player always lands.
  const hit = unseen || nextRandom(rng) < Math.min(0.95, Math.max(0.05, chance));
  const [least, most] = fighting(state, attacker).damage;
  let damage = hit ? randomInt(rng, least, most + 1) : 0;
  if (unseen) {
    damage *= 2 + state.growth.skills.stealth;
    events.push({ type: 'ambushed', defenderId: defender.id });
    train(state, 'stealth', 5, events);
  }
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
  defender.aware = true;

  if (byPlayer && hit) {
    train(state, fightingSkill(state), 1, events);
    exercise(state, player, 'strength', events);
  }
  if (onPlayer) {
    if (hit && equippedItem(state, 'armour') != null) train(state, 'armour', 1, events);
    exercise(state, player, hit ? 'constitution' : 'dexterity', events);
  }
  if (hit) hurt(state, attacker, defender, damage, events);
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
  if (kind.effect === 'mapping') {
    // The whole level, laid out. A cursed one takes away what was known instead.
    const cursed = item.blessing === 'cursed';
    state.level.seen = state.level.seen.map((_, index) => !cursed || state.level.visible[index] === true);
    amount = cursed ? -1 : 1;
    events.push({ type: 'used', item, effect: kind.effect, amount });
    events.push({ type: 'levelRevealed' });
  } else if (kind.effect === 'passage') {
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
  } else if (kind.effect === 'unbinding') {
    // A blessed one lifts every curse the player carries, a plain one those
    // on what they have in hand and on, a cursed one none.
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

// A charge is thrown two paces and bursts, breaking the walls around where
// it lands and hurting whoever stands there.
const blast = (state: GameState, player: Actor, item: CarriedItem, dx: Step, dy: Step, events: GameEvent[]) => {
  const kind = itemKinds[item.kind];
  if (kind.class !== 'charge') return;
  const x = player.x + dx * 2;
  const y = player.y + dy * 2;
  consume(state, item);
  events.push({ type: 'blasted', x, y, radius: 1 });
  for (let by = y - 1; by <= y + 1; by += 1) {
    for (let bx = x - 1; bx <= x + 1; bx += 1) {
      if (!inBounds(state.level, bx, by)) continue;
      if (terrainAt(state.level, bx, by) === 'wall' && !isFixed(state.level, bx, by)) {
        setTerrain(state.level, bx, by, 'floor');
        events.push({ type: 'terrainChanged', x: bx, y: by, from: 'wall', to: 'floor' });
      }
      const caught = actorAt(state, bx, by);
      if (caught == null || caught === player) continue;
      const damage = randomInt(state.streams.play, kind.blast[0], kind.blast[1] + 1);
      events.push({
        type: 'attacked',
        attackerId: player.id,
        attackerKind: player.kind,
        defenderId: caught.id,
        defenderKind: caught.kind,
        x: bx,
        y: by,
        hit: true,
        damage,
      });
      hurt(state, player, caught, damage, events);
    }
  }
  refreshSight(state);
  events.push({ type: 'levelRevealed' });
};

// What the player's command does. Returns how many actions' worth of time it
// took: walking into a wall, or asking for what can't be done, takes none,
// and neither does choosing how to grow.
const act = (state: GameState, player: Actor, command: Command, events: GameEvent[]): number => {
  if (command.type === 'wait') {
    events.push({ type: 'waited', actorId: player.id });
    return 1;
  }

  if (command.type === 'advance') {
    const { skills, training } = state.growth;
    const rank = skills[command.skill];
    if (rank >= roles[state.character.role].caps[command.skill] || training[command.skill] < trainingFor(rank + 1)) {
      events.push({ type: 'refused', reason: 'notReady' });
    } else if (state.growth.skillPoints <= 0) {
      events.push({ type: 'refused', reason: 'noPoints' });
    } else {
      state.growth.skillPoints -= 1;
      skills[command.skill] = rank + 1;
      events.push({ type: 'skillAdvanced', skill: command.skill, rank: rank + 1 });
    }
    return 0;
  }

  if (command.type === 'raise') {
    const { attributes } = state.growth;
    if (state.growth.attributePoints <= 0 || attributes[command.attribute] >= attributeRange.most) {
      events.push({ type: 'refused', reason: 'noPoints' });
    } else {
      const before = healthNow(state);
      state.growth.attributePoints -= 1;
      attributes[command.attribute] += 1;
      changeHealth(player, before, healthNow(state));
      events.push({ type: 'attributeGrew', attribute: command.attribute, to: attributes[command.attribute], chosen: true });
    }
    return 0;
  }

  if (command.type === 'descend' || command.type === 'ascend') {
    const down = command.type === 'descend';
    if (terrainAt(state.level, player.x, player.y) !== (down ? 'stairsDown' : 'stairsUp')) {
      events.push({ type: 'noStairs', direction: down ? 'down' : 'up' });
      return 0;
    }
    if (!down && state.depth === 1) {
      // The way out opens only to whoever carries the glyph.
      if (!holdsGlyph(state)) {
        events.push({ type: 'noWayOut' });
        return 0;
      }
      state.over = { outcome: 'won' };
      events.push({ type: 'escaped' });
      return 1;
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
    if (itemKinds[item.kind].class === 'glyph') {
      rouseLevel(state, false);
      events.push({ type: 'glyphTaken' });
    }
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

  if (command.type === 'blast') {
    if (kind.class !== 'charge' || (command.dx === 0 && command.dy === 0)) {
      events.push({ type: 'refused', reason: 'wrongKind' });
      return 0;
    }
    blast(state, player, item, command.dx, command.dy, events);
    return 1;
  }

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

// A creature's turn. Sight is symmetric, so a creature can see the player
// exactly when the player can see it; whether it notices them depends on
// how near they are and how quietly they move. Once the glyph is taken,
// everything knows where the player is, seen or not.
const takeTurn = (state: GameState, creature: Actor, player: Actor, events: GameEvent[]) => {
  const kind = creatureKind(creature.form ?? creature.kind);
  const rng = state.streams.play;
  const hunted = holdsGlyph(state);
  const distance = Math.max(Math.abs(player.x - creature.x), Math.abs(player.y - creature.y));
  const roused = hunted || kind?.behaviour !== 'still' || creature.provoked;
  const notices = Math.max(2, sightRadius - state.growth.skills.stealth * 2);
  const inSight = isVisible(state.level, creature.x, creature.y);
  if (hunted || (roused && inSight && distance <= notices)) creature.aware = true;
  const sees = roused && creature.aware && (hunted || (inSight && distance <= sightRadius));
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

  // Unaware, out of sight, or astray: it drifts a step at random half the
  // time. A creature keeping still stays where it is.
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

// How long the player takes to mend a point of health, or nothing if they don't.
const mendingTime = (state: GameState) => {
  if (has(state, 'noMending')) return undefined;
  if (has(state, 'quickMending')) return mendTime / 2;
  return has(state, 'slowMending') ? mendTime * 2 : mendTime;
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
  if (actions === 0 || state.over != null) return events;

  const before = player.readyAt;
  player.readyAt += timeFor(state, player) * actions;
  runOthers(state, player, events);
  state.time = player.readyAt;
  const every = mendingTime(state);
  if (state.over == null && every != null) {
    const mended = Math.floor(player.readyAt / every) - Math.floor(before / every);
    if (mended > 0) player.hp = Math.max(player.hp, Math.min(player.maxHp, player.hp + mended));
  }
  return events;
};

/** Ends a run at the player's own wish. A run that has already ended stays as it ended. */
export const abandonRun = (state: GameState) => {
  state.over ??= { outcome: 'abandoned' };
};

/** Marks a run as having used cheat mode. There is no way to unmark it. */
export const markCheated = (state: GameState) => {
  state.cheated = true;
};

/** How much experience the next level takes, and how much of it the player has. */
export const experienceToGo = (state: GameState) => ({
  have: state.growth.experience - experienceFor(state.growth.level),
  need: experienceFor(state.growth.level + 1) - experienceFor(state.growth.level),
});
