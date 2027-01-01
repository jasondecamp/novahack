import {
  attributeNames, attributePointEvery, attributeRange, damageBonus, defaultCharacter, dodgeBonus, exerciseToGrow,
  experienceFor, healthAt, hitBonus, levelFor, races, roles, startingAttributes, startingSkills, trainingFor,
} from './character';
import type { AttributeName, SkillId } from './character';
import { creatureKind } from './creatures';
import { generateLevel, lastDepth } from './generate';
import { itemKinds, letterFor, mealOf, throwRange } from './items';
import type { CarriedItem, Item, ItemId } from './items';
import {
  blocksWay, canStride, findTerrain, inBounds, isDoor, isFixed, isShut, isSolid, isVisible, setTerrain, terrainAt, tileIndex,
  trapAt,
} from './level';
import { populateLevel, spawnCreature } from './populate';
import { createStream, nextRandom, randomInt } from './rng';
import type { RngState } from './rng';
import { lookFrom, sightRadius } from './sight';
import { loudness, quietened, stepsFrom } from './sound';
import type { DoorCost } from './sound';
import { createLore, rollBlessing, rollDrop, stockLevel } from './stock';
import { trapKinds } from './traps';
import type { Trap, TrapKind } from './traps';
import type { Actor, Command, GameEvent, GameOptions, GameState, HungerStage, Step } from './types';

const normalSpeed = 100;
/** Game time a normal action takes for an actor of normal speed. */
const actionTime = 100;
/** The player mends one point of health in this much game time. */
const mendTime = 1000;
/** A creature mends one point of health in this much game time. */
const creatureMendTime = 2000;
/**
 * A new creature comes to the level one turn in this many: ordinarily, on
 * the last two levels, and once the glyph is taken.
 */
const spawnOdds = { usual: 70, deep: 50, hunted: 25 } as const;
/** The most steps a creature is given for the time the player was away from its level. */
const catchUpSteps = 40;
/** A creature that dies leaves a thing of its own one time in this many. */
const dropOdds = 6;
/** The most things a creature that takes things will carry. */
const creatureLoad = 3;
/** How many steps off a creature notices a thing it would take. */
const takeReach = 5;
/** What a thing that is no weapon does to whoever it is thrown at, at the least and the most. */
const thrownKnock = [1, 2] as const;
/** How far from its reader a page of mapping shows the level, in tiles, unless it is blessed. */
const mappingReach = 10;
/** Digging takes this many times as long as a step. */
const digActions = 3;
/** The player steps over a trap they know of, without setting it off, one time in this many (NetHack's figure). */
const avoidOdds = 5;
/**
 * A search finds a hidden door or passage beside the player one time in 7,
 * and a trap one time in 8 (NetHack's figures), for someone of middling
 * wisdom. Each point of wisdom over or under ten is a tenth more or less.
 */
const findOdds = { way: 1 / 7, trap: 1 / 8 } as const;
/** The chance a kick breaks a door in, and of taking a trap apart, before strength and dexterity have their say. */
const kickChance = 0.3;
const disarmChance = 0.4;
/** A trap that is fumbled goes off one time in this many. */
const fumbleOdds = 3;

/**
 * Hunger, in NetHack's figures: what the player starts with, and the levels
 * below which they are hungry, weak, and fainting, and above which satiated.
 * A meal is broken off at `full`, and eating on past `choke` chokes.
 */
const hunger = { start: 900, satiated: 1000, hungry: 150, weak: 50, full: 1500, choke: 2000 } as const;
/** One who chokes brings it all up and lives one time in this many (NetHack's figure). */
const chokeOdds = 20;
/** What bringing a meal up costs in nutrition. */
const vomitCost = 1000;
/** A creature that leaves remains at all leaves them one death in this many: fewer for the small (NetHack's figures, about). */
const remainsOdds = { usual: 2, small: 3 } as const;
/** Remains this many turns old have plainly gone bad, and are called faded: it is the age past which they are always tainted. */
const fadeTurns = 175;
/** Remains are gone after this many turns (NetHack's figure, about). */
const rotAwayTurns = 250;
/** What remains that have gone off do to whoever eats them, and what tainted ones do, at the least and the most. */
const sickDamage = { off: [1, 8], tainted: [6, 15] } as const;
/** How long the remains of something quick quicken whoever eats them, in game time. */
const quickenTime = 2000;

/** What a level of nutrition means for the player. */
export const hungerStage = (nutrition: number): HungerStage => {
  if (nutrition > hunger.satiated) return 'satiated';
  if (nutrition >= hunger.hungry) return 'fed';
  if (nutrition >= hunger.weak) return 'hungry';
  return nutrition >= 0 ? 'weak' : 'fainting';
};

// The player's attributes as they count just now: the weak with hunger are less strong.
const attributesNow = (state: GameState) => {
  const { attributes } = state.growth;
  const stage = hungerStage(state.nutrition);
  return stage === 'weak' || stage === 'fainting' ? { ...attributes, strength: attributes.strength - 1 } : attributes;
};

/**
 * Something that takes the player more than one turn. Each turn of it, the
 * rest of the level has its turn too, and it is broken off if a creature
 * comes into view or strikes at the player. What was done stays done, so
 * doing the same again takes up where it was left.
 */
type Task = {
  what: 'eat' | 'dig';
  /** How many turns are left of it. */
  turns: number;
  /** One turn's work. It may say the task can go no further, and why. */
  turn: () => 'full' | undefined;
  /** What the last turn's work brings about. */
  finish: () => void;
  /** What is to be done about a task broken off, if anything. */
  stop?: () => void;
};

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
 * the shape it has taken, bettered by the best weapon and armour it has
 * picked up. The player's come from everything about them: attributes,
 * skill with what they hold, the thing itself and its tier, armour and skill
 * in it, blessings and curses, and traits.
 */
export const fighting = (state: GameState, actor: Actor) => {
  if (actor.id !== state.playerId) {
    const kind = creatureKind(actor.form ?? actor.kind);
    let [low, high]: readonly [number, number] = kind?.damage ?? [1, 1];
    let turned = 0;
    (actor.carrying ?? []).forEach((item) => {
      const held = itemKinds[item.kind];
      if (held.class === 'weapon' && held.damage[1] + item.tier > high) {
        low = Math.max(1, held.damage[0] + item.tier);
        high = held.damage[1] + item.tier;
      }
      if (held.class === 'armour') turned = Math.max(turned, held.evasion + item.tier);
    });
    return { damage: [low, high] as const, accuracy: kind?.accuracy ?? 0, evasion: (kind?.evasion ?? 0) + turned };
  }
  const { skills, level } = state.growth;
  const attributes = attributesNow(state);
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
  !blocksWay(terrainAt(state.level, x, y)) && actorAt(state, x, y) == null;

// Whether an actor can take one step to a tile beside it.
const canStep = (state: GameState, actor: Actor, x: number, y: number) =>
  canStand(state, x, y) && canStride(state.level, actor.x, actor.y, x, y);

// A floor tile nobody stands on, taken at random: where someone lands who is sent across the level.
const openTile = (state: GameState) => {
  const open: number[] = [];
  state.level.terrain.forEach((terrain, index) => {
    const x = index % state.level.width;
    const y = Math.floor(index / state.level.width);
    if (terrain === 'floor' && actorAt(state, x, y) == null) open.push(index);
  });
  const tile = open[randomInt(state.streams.play, 0, open.length)];
  return tile == null ? undefined : { x: tile % state.level.width, y: Math.floor(tile / state.level.width) };
};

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

// Some kinds of creature come with a weapon, and less often armour, of a
// sort that suits them: plain work, as likely blessed or cursed as anything.
const outfit = (state: Pick<GameState, 'nextItemId'>, creatures: readonly Actor[], rng: RngState) => {
  creatures.forEach((creature) => {
    const gear = creatureKind(creature.kind)?.gear;
    if (gear == null) return;
    const give = (kinds: readonly ItemId[]) => {
      const kind = kinds[randomInt(rng, 0, kinds.length)];
      if (kind == null) return;
      const item: Item = { id: state.nextItemId, kind, tier: 0, blessing: rollBlessing(rng), x: creature.x, y: creature.y };
      state.nextItemId += 1;
      creature.carrying = [...(creature.carrying ?? []), item];
    };
    if (randomInt(rng, 0, gear.odds) === 0) give(gear.weapons);
    if (gear.armour != null && randomInt(rng, 0, gear.odds * 2) === 0) give(gear.armour);
  });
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
      playerLevel: state.growth.level,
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
    outfit(state, more, state.streams.play);
    state.actors.push(...more);
  }
  state.refilledHere = true;
  state.actors.forEach((actor) => {
    if (actor === player) return;
    actor.aware = true;
    actor.provoked = true;
    actor.asleep = false;
  });
};

const strides: readonly Step[] = [-1, 0, 1];

// Puts an actor on a tile. What lies in wait there is `tread`'s business.
const walk = (state: GameState, actor: Actor, x: number, y: number, events: GameEvent[]) => {
  events.push({ type: 'moved', actorId: actor.id, fromX: actor.x, fromY: actor.y, toX: x, toY: y });
  actor.x = x;
  actor.y = y;
};

// A step taken at random, if there is room where it would lead.
const drift = (state: GameState, creature: Actor, events: GameEvent[], step = walk) => {
  const rng = state.streams.play;
  const dx = strides[randomInt(rng, 0, 3)] ?? 0;
  const dy = strides[randomInt(rng, 0, 3)] ?? 0;
  if ((dx !== 0 || dy !== 0) && canStep(state, creature, creature.x + dx, creature.y + dy)) {
    step(state, creature, creature.x + dx, creature.y + dy, events);
  }
};

// The creatures of a level the player has come back to are given something
// for the time they were away: they have mended, and those that were up and
// about have wandered from where they were left and lost the player's trail.
const catchUp = (state: GameState, elapsed: number) => {
  const player = getPlayer(state);
  const mended = Math.floor(elapsed / creatureMendTime);
  const turns = Math.min(catchUpSteps, Math.floor(elapsed / actionTime));
  state.actors.forEach((creature) => {
    if (creature === player) return;
    creature.hp = Math.min(creature.maxHp, creature.hp + mended);
    const still = creatureKind(creature.form ?? creature.kind)?.behaviour === 'still' && !creature.provoked;
    if (creature.asleep || still || turns === 0) return;
    delete creature.heard;
    for (let turn = 0; turn < turns; turn += 1) drift(state, creature, []);
  });
};

// Remains old enough to be bad beyond doubt are marked as looking it.
const fade = (items: readonly Item[], now: number) => {
  items.forEach((item) => {
    if (item.kind === 'remains' && now - (item.died ?? now) >= fadeTurns * actionTime) item.faded = true;
  });
};

// Whether remains have lain so long that nothing is left of them.
const rottedAway = (item: Item, now: number) =>
  item.kind === 'remains' && now - (item.died ?? now) > rotAwayTurns * actionTime;

// Moves the player to another level. The one they leave is kept as it is,
// creatures and all, and nothing on it moves until they come back. A level
// they have been to before is brought back; one they haven't is made. One
// who `fell` there lands wherever they land, not on the stairs.
const changeLevel = (state: GameState, depth: number, from: 'above' | 'below', fell = false) => {
  const player = getPlayer(state);
  state.digging = undefined;
  state.floors[state.depth] = {
    level: state.level,
    actors: state.actors.filter((actor) => actor !== player),
    items: state.items,
    refilled: state.refilledHere,
    leftAt: player.readyAt,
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
    // What was left to rot here has rotted.
    state.items = kept.items.filter((item) => !rottedAway(item, player.readyAt));
    fade(state.items, player.readyAt);
    state.refilledHere = kept.refilled;
  } else {
    const made = generateLevel(state.seed, depth);
    const creatures = populateLevel({
      seed: state.seed, depth, playerLevel: state.growth.level, ...made, firstId: state.nextActorId,
    });
    creatures.forEach((creature) => {
      creature.readyAt = player.readyAt;
    });
    state.nextActorId += creatures.length;
    state.level = made.level;
    state.actors = [player, ...creatures];
    state.items = stockLevel(state.seed, depth, made.level, state.nextItemId, roles[state.character.role].favours, made.closets);
    state.nextItemId += state.items.length;
    outfit(state, creatures, createStream(state.seed, `gear:${depth}`));
    state.refilledHere = false;
  }
  state.depth = depth;
  state.deepest = Math.max(state.deepest, depth);

  // The player stands on the stairs they came by. Anyone already there makes way.
  const flight = findTerrain(state.level, from === 'above' ? 'stairsUp' : 'stairsDown') ?? { x: player.x, y: player.y };
  const stairs = (fell ? openTile(state) : undefined) ?? flight;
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
  if (kept != null) catchUp(state, player.readyAt - kept.leftAt);
  // Whatever fell here through a trap door while the player was elsewhere is
  // somewhere on the level, as it was when it fell.
  (state.fallen[depth] ?? []).forEach((creature) => {
    const to = openTile(state);
    if (to == null) return;
    creature.x = to.x;
    creature.y = to.y;
    creature.readyAt = player.readyAt;
    (creature.carrying ?? []).forEach((item) => {
      item.x = to.x;
      item.y = to.y;
    });
    state.actors.push(creature);
  });
  delete state.fallen[depth];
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
    asleep: false,
  };
  const creatures = populateLevel({ seed, depth, playerLevel: 1, ...made, firstId: player.id + 1 });
  const items = stockLevel(seed, depth, made.level, 1, role.favours, made.closets);

  // What the role starts out with, in hand and on where it should be. Things
  // that are alike go under one letter.
  const equipped: GameState['equipped'] = {};
  const inventory: CarriedItem[] = [];
  role.kit.forEach((entry, index) => {
    const kind = entry.kind as ItemId;
    const blessing = 'uncursed';
    const letter = letterFor(inventory, { kind, blessing }) ?? '?';
    const item: CarriedItem = { id: 1 + items.length + index, kind, tier: 0, blessing, x: player.x, y: player.y, letter };
    const itemClass = itemKinds[kind].class;
    if ('equip' in entry && (itemClass === 'weapon' || itemClass === 'armour')) equipped[itemClass] = item.id;
    inventory.push(item);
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
    nutrition: hunger.start,
    floors: {},
    fallen: {},
    playerId: player.id,
    nextActorId: player.id + 1 + creatures.length,
    nextItemId: 1 + items.length + inventory.length,
    kills: 0,
    refilledHere: false,
    deepest: depth,
    cheated: false,
  };
  outfit(state, creatures, createStream(seed, `gear:${depth}`));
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
  creature.glyph = creatureKind(form)?.glyph ?? creature.glyph;
  events.push({ type: 'shifted', actorId: creature.id, kind: creature.kind, form });
};

// A sound is made. Every waking creature it reaches turns toward where it
// came from; hearing the player is not the same as having noticed them. The
// sleeping hear nothing, unless the sound is one that `wakes`.
const makeNoise = (state: GameState, x: number, y: number, reach: number, events: GameEvent[], wakes = false) => {
  events.push({ type: 'noise', x, y, reach });
  const steps = stepsFrom(state.level, x, y, reach);
  state.actors.forEach((actor) => {
    if (actor.id === state.playerId || (steps[tileIndex(state.level, actor.x, actor.y)] ?? -1) < 0) return;
    if (wakes) actor.asleep = false;
    if (!actor.asleep) actor.heard = { x, y };
  });
};

// The noise of something the player does that care can quieten.
const makeQuietNoise = (state: GameState, player: Actor, reach: number, events: GameEvent[]) => {
  makeNoise(state, player.x, player.y, quietened(reach, state.growth.skills.stealth), events);
};

// What a creature leaves where it dies: everything it had picked up, what it
// was guarding, now and then a thing of its own, and often enough its remains.
const leave = (state: GameState, creature: Actor, events: GameEvent[]) => {
  const kind = creatureKind(creature.kind);
  const left: Item[] = [...(creature.carrying ?? [])];
  const make = (thing: Pick<Item, 'kind' | 'tier' | 'blessing'>, more: Pick<Item, 'of' | 'died'> = {}) => {
    left.push({ id: state.nextItemId, kind: thing.kind, tier: thing.tier, blessing: thing.blessing, x: creature.x, y: creature.y, ...more });
    state.nextItemId += 1;
  };
  if (creature.kind === 'atrament') make({ kind: 'glyph', tier: 0, blessing: 'uncursed' });
  // A level drawn by hand holds only what was put there.
  const placed = kind != null && kind.weight > 0 && state.level.closed !== true;
  if (placed && randomInt(state.streams.play, 0, dropOdds) === 0) {
    const drop = rollDrop(state.streams.play, state.depth, roles[state.character.role].favours, kind.small === true);
    if (drop != null) make(drop);
  }
  // Its remains, if it is a thing that leaves any. Whatever shape it died in, they are its own.
  const remains = kind?.remains;
  if (placed && remains != null && randomInt(state.streams.play, 0, kind?.small === true ? remainsOdds.small : remainsOdds.usual) === 0) {
    make({ kind: 'remains', tier: 0, blessing: 'uncursed' }, { of: creature.kind, died: state.time });
  }
  left.forEach((item) => {
    item.x = creature.x;
    item.y = creature.y;
    state.items.push(item);
    events.push({ type: 'left', item, x: creature.x, y: creature.y });
  });
};

// Takes health from someone. One whose health runs out dies: a creature is
// removed from the level, leaving what it had, and the sound of it wakes
// whatever sleeps nearby. The player's death ends the run. What has no
// attacker, such as a trap, is the `cause`.
const hurt = (
  state: GameState, attacker: Actor | undefined, defender: Actor, damage: number, events: GameEvent[], cause = 'trap',
) => {
  const player = getPlayer(state);
  defender.hp -= damage;
  defender.provoked = true;
  defender.aware = true;
  defender.asleep = false;
  if (defender.hp > 0) {
    shift(defender, events);
    return;
  }
  events.push({ type: 'died', actorId: defender.id, kind: defender.kind, x: defender.x, y: defender.y });
  if (defender === player) {
    state.over = { outcome: 'died', killedBy: attacker?.kind ?? cause };
    return;
  }
  state.actors = state.actors.filter((actor) => actor !== defender);
  leave(state, defender, events);
  makeNoise(state, defender.x, defender.y, loudness.death, events, true);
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
  defender.asleep = false;
  makeNoise(state, defender.x, defender.y, loudness.fight, events);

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

// A trap goes off under someone. What it does is in its row of the table.
const spring = (state: GameState, actor: Actor, trap: Trap, events: GameEvent[]) => {
  const player = getPlayer(state);
  const rng = state.streams.play;
  const kind: TrapKind = trapKinds[trap.kind];
  const damage = kind.damage == null ? 0 : randomInt(rng, kind.damage[0], kind.damage[1] + 1);
  // A trap the player sees go off is one they know of from then on.
  if (actor === player || isVisible(state.level, trap.x, trap.y)) trap.found = true;
  if (kind.once === true) state.level.traps = state.level.traps.filter((other) => other !== trap);
  events.push({ type: 'sprung', actorId: actor.id, kind: actor.kind, trap: trap.kind, x: trap.x, y: trap.y, damage });
  if (kind.noise != null) makeNoise(state, trap.x, trap.y, kind.noise, events, true);
  if (damage > 0) hurt(state, undefined, actor, damage, events, trap.kind);
  if (actor.hp <= 0) return;
  if (kind.holds != null) actor.held = randomInt(rng, kind.holds[0], kind.holds[1] + 1);

  if (kind.sends === 'displace') {
    const to = openTile(state);
    if (to == null) return;
    walk(state, actor, to.x, to.y, events);
    if (actor !== player) return;
    events.push({ type: 'whisked' });
    refreshSight(state);
    events.push({ type: 'levelRevealed' });
  } else if (kind.sends === 'fall') {
    if (state.depth >= lastDepth) return;
    if (actor !== player) {
      // What falls is gone from this level, with what it carried, and is on the one below from now on.
      state.actors = state.actors.filter((other) => other !== actor);
      delete actor.held;
      delete actor.heard;
      state.fallen[state.depth + 1] = [...(state.fallen[state.depth + 1] ?? []), actor];
    } else {
      changeLevel(state, state.depth + 1, 'above', true);
      events.push({ type: 'arrived', depth: state.depth, from: 'above', fell: true });
    }
  }
};

// A step onto a tile, and whatever lies in wait there. The player has one
// chance in a few of stepping over a trap they already know of.
const tread = (state: GameState, actor: Actor, x: number, y: number, events: GameEvent[]) => {
  walk(state, actor, x, y, events);
  const trap = trapAt(state.level, x, y);
  if (trap == null) return;
  if (actor.id === state.playerId && trap.found && randomInt(state.streams.play, 0, avoidOdds) === 0) {
    events.push({ type: 'avoided', trap: trap.kind, x, y });
    return;
  }
  spring(state, actor, trap, events);
};

// Someone a trap has hold of strains against it for a turn.
const strain = (actor: Actor, events: GameEvent[]) => {
  const left = (actor.held ?? 0) - 1;
  if (left > 0) actor.held = left;
  else delete actor.held;
  events.push({ type: 'held', actorId: actor.id, kind: actor.kind, freed: left <= 0 });
};

// A door is opened, shut, or broken, or a stretch of wall turns out to be
// something else: the terrain changes, and with it what can be seen.
const alter = (state: GameState, x: number, y: number, to: GameState['level']['terrain'][number], events: GameEvent[]) => {
  const from = terrainAt(state.level, x, y);
  setTerrain(state.level, x, y, to);
  events.push({ type: 'terrainChanged', x, y, from, to });
  refreshSight(state);
  events.push({ type: 'sightChanged' });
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

/** The commands that can be given a thing lying where the player stands, as well as one they carry. */
const fromFloor: ReadonlySet<Command['type']> = new Set(['drink', 'read', 'wield', 'wear']);

// Takes a thing from the floor into the pack, under the letter of its like or
// the first free one. Nothing, and nothing done, if no letter is free.
const take = (state: GameState, player: Actor, item: Item, events: GameEvent[]): CarriedItem | undefined => {
  const letter = letterFor(state.inventory, item);
  if (letter == null) return undefined;
  const held: CarriedItem = { ...item, letter };
  state.items = state.items.filter((other) => other !== item);
  state.inventory.push(held);
  events.push({ type: 'pickedUp', item, letter, x: player.x, y: player.y });
  if (itemKinds[item.kind].class === 'glyph') {
    rouseLevel(state, false);
    events.push({ type: 'glyphTaken' });
  }
  return held;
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
    // What lies within a little way of the reader, laid out; the whole level,
    // from a blessed one. A cursed one takes away what was known instead.
    const { width, seen, visible } = state.level;
    amount = favour[item.blessing] + 1 || -1;
    const near = (index: number) => (index % width - player.x) ** 2 + (Math.floor(index / width) - player.y) ** 2 <= mappingReach ** 2;
    state.level.seen = seen.map((known, index) => {
      if (amount < 0) return visible[index] === true;
      return known || amount > 1 || near(index);
    });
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

// A charge bursts, breaking the walls around it and hurting whoever stands
// there, the one who threw it included.
const burst = (state: GameState, player: Actor, item: Item, x: number, y: number, events: GameEvent[]) => {
  const kind = itemKinds[item.kind];
  if (kind.class !== 'charge') return;
  events.push({ type: 'blasted', x, y, radius: 1 });
  makeNoise(state, x, y, loudness.blast, events, true);
  for (let by = y - 1; by <= y + 1; by += 1) {
    for (let bx = x - 1; bx <= x + 1; bx += 1) {
      if (!inBounds(state.level, bx, by)) continue;
      // Walls are broken down, and a door is blown out of its frame.
      const terrain = terrainAt(state.level, bx, by);
      const broken = isDoor(terrain) ? 'doorway' : 'floor';
      if ((isSolid(terrain) && !isFixed(state.level, bx, by)) || (isDoor(terrain) && terrain !== 'doorway')) {
        setTerrain(state.level, bx, by, broken);
        events.push({ type: 'terrainChanged', x: bx, y: by, from: terrain, to: broken });
      }
      const caught = actorAt(state, bx, by);
      if (caught == null) continue;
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
      // A player caught in their own blast was killed by the charge, not by themselves.
      hurt(state, caught === player ? undefined : player, caught, damage, events, item.kind);
    }
  }
  refreshSight(state);
  events.push({ type: 'levelRevealed' });
};

// A thing is thrown, and flies in a line until it strikes someone, or comes
// up against a wall or a shut door, or has gone as far as its weight and the
// thrower's strength allow. A charge bursts where it stops. A weapon may
// wound whoever it strikes; anything else only knocks them. An ink's vial
// breaks; everything else lies where it fell.
const hurl = (state: GameState, player: Actor, item: CarriedItem, dx: Step, dy: Step, events: GameEvent[]) => {
  const kind = itemKinds[item.kind];
  const rng = state.streams.play;
  const range = throwRange(item.kind, attributesNow(state).strength);
  let { x, y } = player;
  let struck: Actor | undefined;
  for (let flown = 0; flown < range && struck == null; flown += 1) {
    const [nextX, nextY] = [x + dx, y + dy];
    if (blocksWay(terrainAt(state.level, nextX, nextY)) || !canStride(state.level, x, y, nextX, nextY)) break;
    x = nextX;
    y = nextY;
    struck = actorAt(state, x, y);
  }
  consume(state, item);
  const thrown: Item = { id: item.id, kind: item.kind, tier: item.tier, blessing: item.blessing, x, y };
  events.push({ type: 'thrown', item: thrown, fromX: player.x, fromY: player.y, toX: x, toY: y });
  exercise(state, player, 'strength', events);
  if (kind.class === 'charge') {
    burst(state, player, thrown, x, y, events);
    return;
  }
  if (struck != null) {
    const unseen = !struck.aware;
    const chance = 0.5 + (fighting(state, player).accuracy - fighting(state, struck).evasion) * 0.05;
    const hit = unseen || nextRandom(rng) < Math.min(0.95, Math.max(0.05, chance));
    const [least, most] = kind.class === 'weapon'
      ? [Math.max(1, kind.damage[0] + item.tier), Math.max(1, kind.damage[1] + item.tier)]
      : thrownKnock;
    const damage = hit ? randomInt(rng, least, most + 1) : 0;
    events.push({
      type: 'attacked',
      attackerId: player.id,
      attackerKind: player.kind,
      defenderId: struck.id,
      defenderKind: struck.kind,
      x,
      y,
      hit,
      damage,
    });
    struck.aware = true;
    struck.asleep = false;
    makeNoise(state, x, y, loudness.fight, events);
    if (hit) hurt(state, player, struck, damage, events);
  }
  if (kind.class === 'ink') {
    events.push({ type: 'shattered', item: thrown, x, y });
    return;
  }
  state.items.push(thrown);
  events.push({ type: 'landed', item: thrown, x, y });
  if (kind.class === 'glyph') refreshSight(state);
};

// The player dies of something that is nobody's blow.
const perish = (state: GameState, player: Actor, cause: string, events: GameEvent[]) => {
  events.push({ type: 'died', actorId: player.id, kind: player.kind, x: player.x, y: player.y });
  state.over = { outcome: 'died', killedBy: cause };
};

// A meal: a thing carried, or one lying where the player stands, which is
// eaten where it lies. It feeds a little with each turn, and does whatever
// else it does when the last of it is gone. One left unfinished is kept,
// partly eaten, to be gone back to. Remains that have lain too long are
// found out at the first mouthful.
const eat = (state: GameState, player: Actor, id: number, events: GameEvent[]): number | Task => {
  const held = carried(state, id);
  const item = held ?? state.items.find((other) => other.id === id && other.x === player.x && other.y === player.y);
  const meal = item == null ? undefined : mealOf(item);
  if (item == null || meal == null) {
    events.push({ type: 'refused', reason: item == null ? 'notCarried' : 'wrongKind' });
    return 0;
  }
  const remove = () => {
    if (held != null) consume(state, held);
    else state.items = state.items.filter((other) => other !== item);
  };
  const started = item.eaten ?? 0;
  events.push({ type: 'eating', item, resumed: started > 0 });

  if (started === 0 && item.kind === 'remains') {
    // NetHack's sum: the age in turns over ten to thirty, at random; past three it has gone off, and past five it is tainted.
    const age = (state.time - (item.died ?? state.time)) / actionTime;
    const rotted = Math.floor(age / (10 + randomInt(state.streams.play, 0, 20)));
    const tainted = rotted > 5;
    if (rotted > 3) {
      const [least, most] = tainted ? sickDamage.tainted : sickDamage.off;
      const damage = randomInt(state.streams.play, least, most + 1);
      if (tainted) remove();
      events.push({ type: 'sickened', item, x: player.x, y: player.y, tainted, damage });
      hurt(state, undefined, player, damage, events, 'taintedRemains');
      if (tainted || state.over != null) return 1;
    }
  }

  let eaten = started;
  return {
    what: 'eat',
    turns: meal.turns - started,
    turn: () => {
      const before = state.nutrition;
      eaten += 1;
      item.eaten = eaten;
      state.nutrition += Math.floor((meal.nutrition * eaten) / meal.turns) - Math.floor((meal.nutrition * (eaten - 1)) / meal.turns);
      if (state.nutrition >= hunger.choke) {
        const survived = randomInt(state.streams.play, 0, chokeOdds) === 0;
        events.push({ type: 'choked', item, survived });
        if (survived) state.nutrition -= vomitCost;
        else perish(state, player, 'choking', events);
        return 'full';
      }
      return before < hunger.full && state.nutrition >= hunger.full ? 'full' : undefined;
    },
    finish: () => {
      remove();
      const effect = item.kind === 'remains' ? creatureKind(item.of ?? '')?.remains?.effect : undefined;
      events.push({ type: 'ate', item, x: player.x, y: player.y, ...(effect == null ? {} : { effect }) });
      if (effect === 'quicken') {
        state.effects.quickUntil = Math.max(state.effects.quickUntil, player.readyAt) + quickenTime;
      } else if (effect === 'strength' && state.growth.attributes.strength < attributeRange.most) {
        state.growth.attributes.strength += 1;
      }
    },
    // What is left of it no longer goes with the whole ones it was carried among.
    stop: () => {
      if (held == null || !state.inventory.some((other) => other !== held && other.letter === held.letter)) return;
      held.letter = letterFor(state.inventory, held) ?? held.letter;
    },
  };
};

// What the player's command does. Returns how many actions' worth of time it
// took: walking into a wall, or asking for what can't be done, takes none,
// and neither does choosing how to grow. What takes more than one turn, and
// can be broken off part way, comes back as a task.
const act = (state: GameState, player: Actor, command: Command, events: GameEvent[]): number | Task => {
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
    const { items } = command;
    const wanted = items == null ? here.slice(-1) : here.filter((item) => items.includes(item.id));
    if (wanted.length === 0) {
      events.push({ type: 'refused', reason: 'nothingHere' });
      return 0;
    }
    // However many are taken, it is one action, and it stops when the pack is full.
    const taken = wanted.findIndex((item) => take(state, player, item, events) == null);
    if (taken !== -1) events.push({ type: 'refused', reason: 'handsFull' });
    return taken === 0 ? 0 : 1;
  }

  if (command.type === 'search') {
    // Every hidden thing on the eight tiles around has its own chance of being found.
    const { wisdom } = state.growth.attributes;
    const keen = Math.min(2, Math.max(0.5, 1 + (wisdom - 10) / 10));
    let found = 0;
    strides.forEach((dy) => strides.forEach((dx) => {
      const x = player.x + dx;
      const y = player.y + dy;
      const terrain = terrainAt(state.level, x, y);
      const trap = trapAt(state.level, x, y);
      if ((terrain === 'hiddenDoor' || terrain === 'hiddenPassage') && nextRandom(state.streams.play) < findOdds.way * keen) {
        alter(state, x, y, terrain === 'hiddenDoor' ? 'doorClosed' : 'floor', events);
        events.push({ type: 'found', what: terrain === 'hiddenDoor' ? 'door' : 'passage', x, y });
        found += 1;
      }
      if (trap != null && !trap.found && nextRandom(state.streams.play) < findOdds.trap * keen) {
        trap.found = true;
        events.push({ type: 'found', what: 'trap', x, y, trap: trap.kind });
        found += 1;
      }
    }));
    if (found === 0) events.push({ type: 'searched' });
    else exercise(state, player, 'wisdom', events);
    return 1;
  }

  if (command.type === 'kick' || command.type === 'close' || command.type === 'untrap') {
    if (command.dx === 0 && command.dy === 0) return 0;
    const x = player.x + command.dx;
    const y = player.y + command.dy;
    const terrain = terrainAt(state.level, x, y);

    if (command.type === 'kick') {
      if (!isShut(terrain)) {
        events.push({ type: 'refused', reason: 'noDoor' });
        return 0;
      }
      const chance = kickChance + (attributesNow(state).strength - 10) * 0.03;
      const broke = nextRandom(state.streams.play) < Math.min(0.8, Math.max(0.1, chance));
      events.push({ type: 'kicked', x, y, broke });
      makeNoise(state, x, y, loudness.fight, events);
      exercise(state, player, 'strength', events);
      if (broke) alter(state, x, y, 'doorway', events);
      return 1;
    }

    if (command.type === 'close') {
      if (terrain !== 'doorOpen') {
        events.push({ type: 'refused', reason: 'noDoor' });
        return 0;
      }
      if (actorAt(state, x, y) != null || state.items.some((item) => item.x === x && item.y === y)) {
        events.push({ type: 'refused', reason: 'doorInUse' });
        return 0;
      }
      alter(state, x, y, 'doorClosed', events);
      return 1;
    }

    const trap = trapAt(state.level, x, y);
    if (trap == null || !trap.found) {
      events.push({ type: 'refused', reason: 'noTrap' });
      return 0;
    }
    const trapKind: TrapKind = trapKinds[trap.kind];
    if (trapKind.disarms !== true) {
      events.push({ type: 'refused', reason: 'cantDisarm' });
      return 0;
    }
    const chance = disarmChance + (state.growth.attributes.dexterity - 10) * 0.04;
    const failed = nextRandom(state.streams.play) >= Math.min(0.9, Math.max(0.1, chance));
    events.push({ type: 'disarmed', trap: trap.kind, x, y, failed });
    exercise(state, player, 'dexterity', events);
    if (!failed) state.level.traps = state.level.traps.filter((other) => other !== trap);
    // A fumble may set it off, and it is the one fumbling that it catches.
    else if (randomInt(state.streams.play, 0, fumbleOdds) === 0) spring(state, player, trap, events);
    return 1;
  }

  if (command.type === 'move' || command.type === 'dig') {
    if (command.dx === 0 && command.dy === 0) return 0;
    const x = player.x + command.dx;
    const y = player.y + command.dy;
    const terrain = terrainAt(state.level, x, y);

    if (command.type === 'move') {
      // Nothing is done through a doorway at a slant: not a step, and not a blow.
      if (!isSolid(terrain) && !canStride(state.level, player.x, player.y, x, y)) {
        events.push({ type: 'refused', reason: 'slant' });
        return 0;
      }
      const other = actorAt(state, x, y);
      if (other != null) {
        attack(state, player, other, events);
        return 1;
      }
      if (isSolid(terrain)) {
        events.push({ type: 'blocked', actorId: player.id, x, y });
        return 0;
      }
      if (terrain === 'doorLocked') {
        events.push({ type: 'locked', x, y });
        return 0;
      }
      // Someone a trap has hold of can fight, but goes nowhere until they are free.
      if (player.held != null) {
        strain(player, events);
        return 1;
      }
      // Walking into a shut door opens it.
      if (terrain === 'doorClosed') {
        alter(state, x, y, 'doorOpen', events);
        makeQuietNoise(state, player, loudness.handle, events);
        return 1;
      }
      tread(state, player, x, y, events);
      refreshSight(state);
      events.push({ type: 'sightChanged' });
      makeQuietNoise(state, player, loudness.step, events);
      return 1;
    }

    if (!isSolid(terrain) && !isShut(terrain)) return 0;
    if (!state.inventory.some((item) => itemKinds[item.kind].class === 'tool')) {
      events.push({ type: 'refused', reason: 'noTool' });
      return 0;
    }
    makeNoise(state, player.x, player.y, loudness.dig, events);
    // Work begun here and broken off is taken up again; begun anywhere else, it is lost.
    let done = state.digging?.x === x && state.digging.y === y ? state.digging.done : 0;
    return {
      what: 'dig',
      turns: digActions - done,
      turn: () => {
        done += 1;
        state.digging = { x, y, done };
        return undefined;
      },
      finish: () => {
        state.digging = undefined;
        // A wall is broken through, and so is a door, leaving its frame.
        if (isSolid(terrain) && isFixed(state.level, x, y)) events.push({ type: 'resisted', x, y });
        else alter(state, x, y, isShut(terrain) ? 'doorway' : 'floor', events);
      },
    };
  }

  if (command.type === 'eat') return eat(state, player, command.item, events);

  // What is left acts on something the player carries.
  // A thing lying where the player stands can be drunk, read, wielded, or worn
  // from there: it is picked up and used in the one action.
  let item = carried(state, command.item);
  if (item == null && fromFloor.has(command.type)) {
    const lying = state.items.find((other) => other.id === command.item && other.x === player.x && other.y === player.y);
    if (lying != null) {
      item = take(state, player, lying, events);
      if (item == null) {
        events.push({ type: 'refused', reason: 'handsFull' });
        return 0;
      }
    }
  }
  if (item == null) {
    events.push({ type: 'refused', reason: 'notCarried' });
    return 0;
  }
  const kind = itemKinds[item.kind];

  if (command.type === 'throw') {
    if (command.dx === 0 && command.dy === 0) {
      events.push({ type: 'refused', reason: 'wrongKind' });
      return 0;
    }
    // What is in hand or on is put off first, and a cursed thing will not be.
    const slot = slotOf(state, item);
    if (slot != null && !unequip(state, slot, events)) return 1;
    hurl(state, player, item, command.dx, command.dy, events);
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
    // A cursed thing makes itself known as soon as it is in use.
    if (item.blessing === 'cursed') events.push({ type: 'bound', item, slot });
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

/** A creature gives up on a sound it would have to go further than this to reach. */
const searchReach = 40;

// What a shut door is to a creature finding its way: a turn to open for one
// that can, a little longer to break down for one strong enough to, and a
// wall to the rest.
const wayFor = (creature: Actor): DoorCost => {
  const kind = creatureKind(creature.form ?? creature.kind);
  return (door) => {
    if (kind?.opens !== true) return -1;
    if (door === 'doorLocked') return kind.breaks === true ? 2 : -1;
    return 1;
  };
};

/** The commands that handle a thing, which makes a little noise. */
const handling: ReadonlySet<Command['type']> = new Set(['pickUp', 'drop', 'drink', 'read', 'wield', 'wear', 'takeOff', 'eat']);

// Takes a step along the shortest way round to a place, if the creature is
// more than `stop` steps from it and no more than `reach`. Says whether it
// is still on its way there, which it is even when the way is blocked.
const approach = (
  state: GameState, creature: Actor, to: { x: number; y: number }, reach: number, stop: number, events: GameEvent[],
) => {
  const way = wayFor(creature);
  const steps = stepsFrom(state.level, to.x, to.y, reach, creature, way);
  const here = steps[tileIndex(state.level, creature.x, creature.y)] ?? -1;
  if (here <= stop) return false;
  let nearest: { x: number; y: number; left: number } | undefined;
  strides.forEach((dy) => strides.forEach((dx) => {
    const x = creature.x + dx;
    const y = creature.y + dy;
    const left = steps[tileIndex(state.level, x, y)] ?? -1;
    const terrain = terrainAt(state.level, x, y);
    const door = isShut(terrain) && way(terrain) >= 0 && actorAt(state, x, y) == null;
    if (left < 0 || left >= here || !canStride(state.level, creature.x, creature.y, x, y)) return;
    if (!door && !canStand(state, x, y)) return;
    if (nearest == null || left < nearest.left) nearest = { x, y, left };
  }));
  if (nearest == null) return true;
  const { x, y } = nearest;
  const terrain = terrainAt(state.level, x, y);
  if (terrain === 'doorClosed') {
    alter(state, x, y, 'doorOpen', events);
  } else if (terrain === 'doorLocked') {
    // What is strong enough does not trouble with a lock.
    makeNoise(state, x, y, loudness.fight, events);
    alter(state, x, y, 'doorway', events);
  } else {
    tread(state, creature, x, y, events);
  }
  return true;
};

// A creature picks up the topmost thing of a class it likes from where it
// stands. Says whether it did.
const takeHere = (state: GameState, creature: Actor, likes: readonly string[], events: GameEvent[]) => {
  let found: Item | undefined;
  state.items.forEach((item) => {
    if (item.x === creature.x && item.y === creature.y && likes.includes(itemKinds[item.kind].class)) found = item;
  });
  if (found == null) return false;
  const item = found;
  state.items = state.items.filter((other) => other !== item);
  creature.carrying = [...(creature.carrying ?? []), item];
  events.push({ type: 'taken', actorId: creature.id, kind: creature.kind, item, x: creature.x, y: creature.y });
  return true;
};

// With nothing to fight and nothing to go and look at, a creature that takes
// things goes for the nearest thing it likes within a few steps, and picks
// it up on reaching it. Says whether that was its turn.
const forage = (state: GameState, creature: Actor, likes: readonly string[], events: GameEvent[]) => {
  if ((creature.carrying?.length ?? 0) >= creatureLoad) return false;
  if (takeHere(state, creature, likes, events)) return true;
  const near = state.items.filter((item) =>
    likes.includes(itemKinds[item.kind].class) &&
    Math.max(Math.abs(item.x - creature.x), Math.abs(item.y - creature.y)) <= takeReach);
  if (near.length === 0) return false;
  const steps = stepsFrom(state.level, creature.x, creature.y, takeReach, undefined, wayFor(creature));
  let nearest: { item: Item; away: number } | undefined;
  near.forEach((item) => {
    const away = steps[tileIndex(state.level, item.x, item.y)] ?? -1;
    if (away > 0 && (nearest == null || away < nearest.away)) nearest = { item, away };
  });
  if (nearest == null) return false;
  approach(state, creature, nearest.item, takeReach, 0, events);
  takeHere(state, creature, likes, events);
  return true;
};

// A creature's turn. Sight is symmetric, so a creature can see the player
// exactly when the player can see it; whether it notices them depends on
// how near they are and how quietly they move. Once the glyph is taken,
// everything knows where the player is, seen or not.
const takeTurn = (state: GameState, creature: Actor, player: Actor, events: GameEvent[]) => {
  if (creature.asleep) return;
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
  // What it can see, it need not listen for: it will go to where it last saw them.
  if (sees) creature.heard = { x: player.x, y: player.y };

  const inReach = distance <= 1 && canStride(state.level, creature.x, creature.y, player.x, player.y);
  // One a trap has hold of can fight what comes to it, and otherwise strains to get free.
  if (creature.held != null) {
    if (sees && inReach) attack(state, creature, player, events);
    else strain(creature, events);
    return;
  }

  if (sees && !astray) {
    if (inReach) {
      attack(state, creature, player, events);
      return;
    }
    // Step to whichever free tile is nearest the player, if any is nearer than here.
    let best: { x: number; y: number; score: number } | undefined;
    strides.forEach((dy) => strides.forEach((dx) => {
      const x = creature.x + dx;
      const y = creature.y + dy;
      if ((dx === 0 && dy === 0) || !canStep(state, creature, x, y)) return;
      const score = Math.max(Math.abs(player.x - x), Math.abs(player.y - y)) * 2 + (dx !== 0 && dy !== 0 ? 1 : 0);
      if (best == null || score < best.score) best = { x, y, score };
    }));
    if (best != null && best.score < distance * 2 + 2) tread(state, creature, best.x, best.y, events);
    return;
  }

  // It heard something, or lost sight of what it was after: it goes to look,
  // by the shortest way round, and gives up on finding nothing there.
  if (roused && !astray && creature.heard != null) {
    if (approach(state, creature, creature.heard, searchReach, 1, events)) return;
    delete creature.heard;
  }

  // A creature in a fight leaves things where they lie; one at a loose end doesn't.
  const likes: readonly string[] | undefined = kind?.takes;
  if (roused && !astray && likes != null && forage(state, creature, likes, events)) return;

  // Unaware, out of sight, or astray: it drifts a step at random half the
  // time. A creature keeping still stays where it is.
  if (!roused || nextRandom(rng) < 0.5) return;
  drift(state, creature, events, tread);
};

// Now and then something new comes to the level, out of the player's sight
// and already awake: more often far down, and more often still once the
// glyph is taken.
const spawnOver = (state: GameState, player: Actor, turns: number) => {
  if (state.level.closed === true) return;
  let odds: number = state.depth >= lastDepth - 1 ? spawnOdds.deep : spawnOdds.usual;
  if (holdsGlyph(state)) odds = spawnOdds.hunted;
  for (let turn = 0; turn < turns; turn += 1) {
    if (randomInt(state.streams.play, 0, odds) !== 0) continue;
    const come = spawnCreature({
      rng: state.streams.play,
      depth: state.depth,
      playerLevel: state.growth.level,
      level: state.level,
      taken: state.actors,
      firstId: state.nextActorId,
    });
    come.forEach((creature) => {
      creature.readyAt = player.readyAt;
      if (holdsGlyph(state)) {
        creature.aware = true;
        creature.provoked = true;
      }
    });
    state.nextActorId += come.length;
    outfit(state, come, state.streams.play);
    state.actors.push(...come);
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

// The creatures the player can see.
const inView = (state: GameState, player: Actor) =>
  state.actors.filter((actor) => actor !== player && isVisible(state.level, actor.x, actor.y));

// Carries a task out a turn at a time, everyone else taking their turns
// between, until it is done or something breaks in on it: a creature that
// was not in view when it began, or anything striking at the player, whether
// or not it was in view.
const work = (state: GameState, player: Actor, task: Task, events: GameEvent[]) => {
  const watched = new Set(inView(state, player).map((actor) => actor.id));
  for (let left = task.turns; left > 0; left -= 1) {
    const mark = events.length;
    player.readyAt += timeFor(state, player);
    state.time = player.readyAt;
    const halted = task.turn();
    if (state.over != null) return;
    if (left === 1) task.finish();
    runOthers(state, player, events);
    if (state.over != null || left === 1) return;
    const struck = events.slice(mark).some((event) => event.type === 'attacked' && event.defenderId === player.id);
    const newcomer = inView(state, player).some((actor) => !watched.has(actor.id));
    const by = halted ?? (struck ? 'attacked' : undefined) ?? (newcomer ? 'seen' : undefined);
    if (by != null) {
      task.stop?.();
      events.push({ type: 'interrupted', what: task.what, by });
      return;
    }
  }
};

// Hunger goes on with the turns: the player is told when how fed they are
// changes, passes out now and then once there is nothing left in them, and
// starves if that goes on. The sums are NetHack's.
const starve = (state: GameState, player: Actor, turns: number, from: HungerStage, events: GameEvent[]) => {
  state.nutrition -= turns;
  const stage = hungerStage(state.nutrition);
  if (stage !== from) events.push({ type: 'hunger', stage, from });
  if (state.nutrition >= 0) return;
  if (state.nutrition < -(200 + 20 * state.growth.attributes.constitution)) {
    perish(state, player, 'starvation', events);
    return;
  }
  const depth = Math.floor(-state.nutrition / 10);
  if (turns === 0 || randomInt(state.streams.play, 0, 20 + depth) < 19) return;
  const out = 10 + depth;
  events.push({ type: 'fainted', turns: out });
  player.readyAt += actionTime * out;
  runOthers(state, player, events);
  state.time = player.readyAt;
  state.nutrition -= out;
};

// Remains that have lain long look it, and those that have lain too long are gone, wherever they are.
const rot = (state: GameState, player: Actor, events: GameEvent[]) => {
  fade(state.items, state.time);
  fade(state.inventory, state.time);
  const gone = (item: Item) => rottedAway(item, state.time);
  if (!state.items.some(gone) && !state.inventory.some(gone)) return;
  state.items.filter(gone).forEach((item) => events.push({ type: 'rotted', item, x: item.x, y: item.y, carried: false }));
  state.inventory.filter(gone).forEach((item) => events.push({ type: 'rotted', item, x: player.x, y: player.y, carried: true }));
  state.items = state.items.filter((item) => !gone(item));
  state.inventory = state.inventory.filter((item) => !gone(item));
};

/**
 * Carries out one command for the player, changing `state` in place, then
 * lets everyone else act until it is the player's turn again. Returns what
 * happened, in order. Once the run is over, nothing happens. A command that
 * takes several turns is carried right through, unless something breaks in.
 */
export const step = (state: GameState, command: Command): GameEvent[] => {
  const events: GameEvent[] = [];
  if (state.over != null) return events;
  const player = getPlayer(state);
  const before = player.readyAt;
  const fed = hungerStage(state.nutrition);
  const actions = act(state, player, command, events);
  if (actions === 0 || state.over != null) return events;
  if (handling.has(command.type)) makeQuietNoise(state, player, loudness.handle, events);

  if (typeof actions === 'number') {
    player.readyAt += timeFor(state, player) * actions;
    runOthers(state, player, events);
  } else {
    work(state, player, actions, events);
  }
  state.time = player.readyAt;
  const since = (span: number) => Math.floor(player.readyAt / span) - Math.floor(before / span);
  if (state.over == null) {
    const mended = since(creatureMendTime);
    if (mended > 0) {
      state.actors.forEach((actor) => {
        if (actor !== player) actor.hp = Math.min(actor.maxHp, actor.hp + mended);
      });
    }
    spawnOver(state, player, since(actionTime));
    rot(state, player, events);
    starve(state, player, since(actionTime), fed, events);
  }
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
