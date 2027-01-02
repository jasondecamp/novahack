import {
  abandonRun, createGame, creatureKind, describeItem, experienceToGo, fighting, getPlayer, godIds, gods, holdsGlyph, hungerStage, itemKinds, itemLetters,
  loadGame, markCheated, rankNames, roles, saveGame, skillIds, stacksWith, step, trainingFor, trapKind,
} from '../engine';
import type {
  AttributeName, Attributes, Blessing, Character, Command, GameEvent, GameOptions, GameState, GodId, HungerStage, Item, ItemClass, ItemId, SkillId,
  TraitId,
} from '../engine';
import { itemType } from '../render/typography';
import type { View } from '../render/view';
import { seenHere, severalFrom } from './inspect';
import { alertFor, describeEvent } from './messages';

/** One thing the player carries, as the inventory panel shows it. */
export type CarriedEntry = {
  id: number;
  /** Every one of them under the letter, this one first. */
  ids: readonly number[];
  letter: string;
  /** What the player knows it as. */
  name: string;
  kind: ItemId;
  class: ItemClass;
  /** Where it is in use, if it is. */
  slot: 'weapon' | 'armour' | undefined;
  /** The weight its name is set in: heavier for better quality. */
  weight: number;
  /** How many are carried under the letter. Only things that are alike in every way stack. */
  count: number;
  /** How the gods regard it, if the player knows. */
  blessing: Blessing | undefined;
};

/** Things lying where the player stands, as a menu shows them: those alike in every way are one entry. */
export type FloorEntry = {
  /** The topmost of them, which is the one a command for the entry names. */
  id: number;
  /** Every one of them. */
  ids: readonly number[];
  name: string;
  kind: ItemId;
  class: ItemClass;
  weight: number;
  count: number;
  /** How the gods regard it, if the player knows. */
  blessing: Blessing | undefined;
};

/** A skill, as the character sheet shows it. */
export type SkillEntry = {
  id: SkillId;
  rank: string;
  /** The rank the player's role stops at. */
  cap: string;
  /** How far toward being ready to advance, from 0 to 1; 1 at the cap. */
  progress: number;
  /** Used enough, below the cap, and a point is there to spend. */
  canAdvance: boolean;
};

/** How a run ended, once it has. */
export type Ending = NonNullable<GameState['over']>;

/** The slow-changing part of the game that React renders. */
export type GameSnapshot = {
  seed: number;
  time: number;
  depth: number;
  deepest: number;
  hp: number;
  maxHp: number;
  kills: number;
  character: Character;
  level: number;
  /** Experience gained toward the next level, and how much that level takes. */
  experience: { have: number; need: number };
  attributes: Attributes;
  attributePoints: number;
  /** Skill points in hand. They can be spent only on a skill that has been used enough. */
  skillPoints: number;
  skills: readonly SkillEntry[];
  traits: readonly TraitId[];
  /** The least and most damage of the player's blows as they stand. */
  damage: readonly [number, number];
  /** How well the player's blows find their mark: each point is a twentieth more of them landing. */
  accuracy: number;
  /** How hard the player is to hit: each point is a twentieth fewer blows landing on them. */
  defence: number;
  /** What the player carries, in the order of its letters. */
  inventory: readonly CarriedEntry[];
  /** What lies where the player stands, topmost first. */
  floor: readonly FloorEntry[];
  /** The passing states the player is in. */
  states: readonly string[];
  holdsGlyph: boolean;
  cheated: boolean;
  ending: Ending | undefined;
  /** How fed the player is. */
  hunger: HungerStage;
  /** The god the player worships, if they have one. */
  god: GodId | undefined;
  /** What their god is waiting to be answered, if anything: whether they take its gift for the glyph, or whether they hand the glyph over. */
  question: 'bargain' | 'handOver' | undefined;
  /** What the last step told the player that they must not miss. One to `hold` stays until a key is pressed. */
  alert: { text: string; hold: boolean } | undefined;
  /** The most recent messages, oldest first. */
  messages: readonly string[];
};

export type GameStore = {
  getSnapshot: () => GameSnapshot;
  subscribe: (listener: () => void) => () => void;
  dispatch: (command: Command) => void;
  /** Puts away an alert the player has seen. */
  acknowledge: () => void;
  /** Adds a line to the message log that no event in the game gave rise to. */
  say: (message: string) => void;
  /** Hands the game to a view, which draws it at once. Returns the detach. */
  attachView: (view: View) => () => void;
  /** The game itself, to be saved. Views and components read the snapshot instead. */
  getState: () => GameState;
  /**
   * Cheat mode: the game as it stood when the player arrived on the level
   * they died on, marked for good as having cheated. Nothing if there is
   * nothing to go back to.
   */
  restartLevel: () => GameState | undefined;
  /** Ends the run at the player's wish, and tells whoever is listening. */
  abandon: () => void;
};

const messageLimit = 5;

const letterOrder = (letter: string) => itemLetters.indexOf(letter);

/** The order the pack lists kinds of thing in. Within a kind, things go by their letters. */
export const classOrder: readonly ItemClass[] = ['weapon', 'armour', 'food', 'ink', 'page', 'tool', 'charge', 'glyph'];
const classRank = (item: { kind: keyof typeof itemKinds }) => classOrder.indexOf(itemKinds[item.kind].class);

// What lies where the player stands, topmost first, with things alike in every way counted together.
const floorEntries = (state: GameState): FloorEntry[] => {
  const player = getPlayer(state);
  const stacks: Item[][] = [];
  state.items.filter((item) => item.x === player.x && item.y === player.y).reverse().forEach((item) => {
    const stack = stacks.find(([first]) => first != null && stacksWith(first, item));
    if (stack == null) stacks.push([item]);
    else stack.push(item);
  });
  return stacks.flatMap((stack) => {
    const [top] = stack;
    if (top == null) return [];
    return [{
      id: top.id,
      ids: stack.map((item) => item.id),
      name: describeItem(top, state.lore),
      kind: top.kind,
      class: itemKinds[top.kind].class,
      weight: itemType(top).weight,
      count: stack.length,
      blessing: top.judged === true ? top.blessing : undefined,
    }];
  });
};

const questionOf = (state: GameState): GameSnapshot['question'] => {
  if (state.over != null) return undefined;
  if (state.faith.bargain === 'offered') return 'bargain';
  return state.faith.standoff === 'asked' ? 'handOver' : undefined;
};

/** How fed the player is, as the status shows it: nothing, when they are neither full nor in want. */
const hungerNames = { satiated: ['Satiated'], fed: [], hungry: ['Hungry'], weak: ['Weak'], fainting: ['Fainting'] } as const;

const isState = (from: GameOptions | GameState): from is GameState => 'level' in from;

/** A or an, before a creature's name. */
export const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/** What a run was ended by, as an epitaph says it. */
/** The ends that are nobody's doing, as an epitaph says them after `Killed by`. */
const otherEnds: Record<string, string> = {
  starvation: 'starvation',
  choking: 'choking on a meal',
  taintedRemains: 'tainted remains',
};

export const killerName = (killedBy: string) => {
  const end = otherEnds[killedBy];
  if (end != null) return end;
  // A god has a name, and needs no article.
  const god = godIds.find((id) => gods[id].self === killedBy);
  if (god != null) return gods[god].name;
  const thing = killedBy in itemKinds ? itemKinds[killedBy as keyof typeof itemKinds].name : undefined;
  const name = creatureKind(killedBy)?.name ?? trapKind(killedBy)?.name ?? thing ?? 'something';
  return /^[A-Z]/.test(name) ? `the ${name}` : withArticle(name);
};

/**
 * Owns one game, started from options or carried on from a saved state. The
 * map never goes through React: each step's events go straight to the
 * attached views, and React hears only when the snapshot changes.
 */
export const createGameStore = (from: GameOptions | GameState): GameStore => {
  const state = isState(from) ? from : createGame(from);
  const views = new Set<View>();
  const listeners = new Set<() => void>();
  // The game as it stood on arriving at this level, for cheat mode.
  let onArrival = saveGame(state);

  const snap = (messages: readonly string[], alert?: GameSnapshot['alert']): GameSnapshot => {
    const player = getPlayer(state);
    const { growth } = state;
    const { caps } = roles[state.character.role];
    return {
      seed: state.seed,
      time: state.time,
      depth: state.depth,
      deepest: state.deepest,
      hp: Math.max(0, player.hp),
      maxHp: player.maxHp,
      kills: state.kills,
      character: state.character,
      level: growth.level,
      experience: experienceToGo(state),
      attributes: { ...growth.attributes },
      attributePoints: growth.attributePoints,
      skillPoints: growth.skillPoints,
      skills: skillIds.map((id) => {
        const rank = growth.skills[id];
        const atCap = rank >= caps[id];
        const from = trainingFor(rank);
        const progress = atCap ? 1 : Math.min(1, (growth.training[id] - from) / (trainingFor(rank + 1) - from));
        return {
          id,
          rank: rankNames[rank] ?? 'master',
          cap: rankNames[caps[id]] ?? 'master',
          progress: Math.max(0, progress),
          canAdvance: !atCap && progress >= 1 && growth.skillPoints > 0,
        };
      }),
      traits: [...growth.traits],
      damage: fighting(state, player).damage,
      accuracy: fighting(state, player).accuracy,
      defence: fighting(state, player).evasion,
      // Things under one letter are one entry, which acts on the first of them.
      // The entries are listed by kind of thing, so the letters need not run in order.
      inventory: [...state.inventory]
        .sort((a, b) => letterOrder(a.letter) - letterOrder(b.letter))
        .filter((item, index, all) => all[index - 1]?.letter !== item.letter)
        .sort((a, b) => classRank(a) - classRank(b))
        .map((item) => {
          let slot: CarriedEntry['slot'];
          if (state.equipped.weapon === item.id) slot = 'weapon';
          else if (state.equipped.armour === item.id) slot = 'armour';
          const ids = [item.id, ...state.inventory.filter((other) => other.letter === item.letter && other !== item).map((other) => other.id)];
          return {
            id: item.id,
            ids,
            letter: item.letter,
            name: describeItem(item, state.lore),
            kind: item.kind,
            class: itemKinds[item.kind].class,
            slot,
            weight: itemType(item).weight,
            count: ids.length,
            blessing: item.judged === true ? item.blessing : undefined,
          };
        }),
      floor: floorEntries(state),
      states: [
        ...(player.readyAt < state.effects.quickUntil ? ['Quick'] : []),
        ...(player.readyAt < state.effects.slowUntil ? ['Slow'] : []),
        ...(player.held != null ? ['Held'] : []),
        ...hungerNames[hungerStage(state.nutrition)],
      ],
      holdsGlyph: holdsGlyph(state),
      cheated: state.cheated,
      ending: state.over,
      hunger: hungerStage(state.nutrition),
      god: state.faith.god,
      question: questionOf(state),
      alert: state.over == null ? alert : undefined,
      messages,
    };
  };
  let snapshot = snap([]);

  const publish = (events: readonly GameEvent[]) => {
    if (events.length === 0) return;
    // More things taken up or put down than would be listed underfoot are told as a number.
    const handled = (type: 'pickedUp' | 'dropped') => events.filter((event) => event.type === type).length;
    const added = events.flatMap((event, index) => {
      if (event.type === 'judged' && handled('dropped') >= severalFrom) return [];
      if ((event.type === 'pickedUp' || event.type === 'dropped') && handled(event.type) >= severalFrom) {
        const { type } = event;
        if (events.findIndex((other) => other.type === type) !== index) return [];
        return [`You ${type === 'dropped' ? 'put down' : 'pick up'} ${handled(type)} things.`];
      }
      return describeEvent(event, state) ?? [];
    });
    // On coming to stand somewhere, by any means, the player notices what lies there.
    const arrived = events.some((event) =>
      (event.type === 'moved' && event.actorId === state.playerId) || event.type === 'arrived');
    const here = arrived && state.over == null ? seenHere(state) : undefined;
    if (here != null) added.push(here);
    snapshot = snap([...snapshot.messages, ...added].slice(-messageLimit), alertFor(events, state));
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch: (command) => {
      const events = step(state, command);
      if (events.some((event) => event.type === 'arrived') && state.over == null) onArrival = saveGame(state);
      views.forEach((view) => view.apply(state, events));
      publish(events);
    },
    acknowledge: () => {
      if (snapshot.alert == null) return;
      snapshot = snap(snapshot.messages);
      listeners.forEach((listener) => listener());
    },
    say: (message) => {
      snapshot = snap([...snapshot.messages, message].slice(-messageLimit));
      listeners.forEach((listener) => listener());
    },
    attachView: (view) => {
      views.add(view);
      view.draw(state);
      return () => {
        views.delete(view);
      };
    },
    getState: () => state,
    abandon: () => {
      abandonRun(state);
      snapshot = snap(snapshot.messages);
      listeners.forEach((listener) => listener());
    },
    restartLevel: () => {
      const restored = loadGame(onArrival);
      if (restored != null) markCheated(restored);
      return restored;
    },
  };
};

export type { AttributeName };
