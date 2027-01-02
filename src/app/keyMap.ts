import type { Command, Step } from '../engine';

const directions = {
  North: { dx: 0, dy: -1 },
  NorthEast: { dx: 1, dy: -1 },
  East: { dx: 1, dy: 0 },
  SouthEast: { dx: 1, dy: 1 },
  South: { dx: 0, dy: 1 },
  SouthWest: { dx: -1, dy: 1 },
  West: { dx: -1, dy: 0 },
  NorthWest: { dx: -1, dy: -1 },
} as const satisfies Record<string, { dx: Step; dy: Step }>;

type Direction = keyof typeof directions;

/** Everything the player can bind a key to. */
export type CommandId =
  | `move${Direction}`
  | `dig${Direction}`
  | 'wait'
  | 'descend'
  | 'ascend'
  | 'pickUp'
  | 'dropMany'
  | 'search'
  | 'pray'
  | AimedVerb
  | ItemVerb
  | 'inventory'
  | 'look'
  | 'zoomIn'
  | 'zoomOut';

/** The commands that act on something carried, and so need to be told which. */
export type ItemVerb = 'drop' | 'offer' | 'eat' | 'drink' | 'read' | 'wield' | 'wear' | 'takeOff' | 'apply' | 'throw';

/** The commands that are done to the tile beside the player, and so need to be told which way. */
export type AimedVerb = 'kick' | 'close' | 'untrap';

export const aimedVerbs: readonly AimedVerb[] = ['close', 'kick', 'untrap'];

export const isAimed = (id: CommandId): id is AimedVerb => (aimedVerbs as readonly string[]).includes(id);

export const itemVerbs: readonly ItemVerb[] = ['eat', 'drink', 'read', 'wield', 'wear', 'takeOff', 'apply', 'throw', 'offer', 'drop'];

export const isItemVerb = (id: CommandId): id is ItemVerb => (itemVerbs as readonly string[]).includes(id);

/**
 * Which keys mean which command. A key is a `KeyboardEvent.code`, with
 * `Shift+` in front if Shift is held: the physical key, whatever the layout.
 */
export type KeyMap = Record<CommandId, string[]>;

const directionNames = Object.keys(directions) as Direction[];

/** Every command, in the order the settings list them. */
export const commandIds: readonly CommandId[] = [
  ...directionNames.map((name) => `move${name}` as const),
  ...directionNames.map((name) => `dig${name}` as const),
  'wait',
  'descend',
  'ascend',
  'pickUp',
  'search',
  'pray',
  ...aimedVerbs,
  ...itemVerbs,
  'dropMany',
  'inventory',
  'look',
  'zoomIn',
  'zoomOut',
];

const verbLabels: Record<ItemVerb, string> = {
  drop: 'Drop',
  eat: 'Eat',
  drink: 'Drink',
  read: 'Read',
  wield: 'Wield',
  wear: 'Wear',
  takeOff: 'Take off',
  apply: 'Use',
  throw: 'Throw',
  offer: 'Offer on an altar',
};

const directionLabels: Record<Direction, string> = {
  North: 'north',
  NorthEast: 'north-east',
  East: 'east',
  SouthEast: 'south-east',
  South: 'south',
  SouthWest: 'south-west',
  West: 'west',
  NorthWest: 'north-west',
};

export const commandLabel = (id: CommandId) => {
  if (id === 'wait') return 'Wait';
  if (id === 'descend') return 'Go down stairs';
  if (id === 'ascend') return 'Go up stairs';
  if (id === 'zoomIn') return 'Zoom in';
  if (id === 'zoomOut') return 'Zoom out';
  if (id === 'pickUp') return 'Pick up';
  if (id === 'dropMany') return 'Drop several things';
  if (id === 'search') return 'Search';
  if (id === 'pray') return 'Pray';
  if (id === 'kick') return 'Kick a door';
  if (id === 'close') return 'Close a door';
  if (id === 'untrap') return 'Disarm a trap';
  if (id === 'inventory') return 'Look through the pack';
  if (id === 'look') return 'Look around';
  if (isItemVerb(id)) return verbLabels[id];
  const dig = id.startsWith('dig');
  const name = id.slice(dig ? 'dig'.length : 'move'.length) as Direction;
  return `${dig ? 'Dig' : 'Move'} ${directionLabels[name]}`;
};

/**
 * The engine command a binding stands for, or nothing if it is the shell's
 * own business, as zooming is. The engine never sees a key.
 */
export const commandFor = (id: CommandId): Command | undefined => {
  if (id === 'wait') return { type: 'wait' };
  if (id === 'descend') return { type: 'descend' };
  if (id === 'ascend') return { type: 'ascend' };
  if (id === 'pickUp') return { type: 'pickUp' };
  if (id === 'search') return { type: 'search' };
  // Zooming and the pack are the shell's own business, an item verb has to be told which item first, an aimed
  // one which way, and a prayer is asked about before it is made.
  if (id === 'zoomIn' || id === 'zoomOut' || id === 'look' || id === 'inventory' || id === 'pray' || id === 'dropMany') return undefined;
  if (isItemVerb(id) || isAimed(id)) return undefined;
  const type = id.startsWith('dig') ? 'dig' : 'move';
  const direction = directions[id.slice(type.length) as Direction];
  return { type, ...direction };
};

const build = (keys: Record<Direction, string[]>, wait: string[], kick: string[]): KeyMap => {
  const keyMap = {
    wait,
    descend: ['Shift+Period'],
    ascend: ['Shift+Comma'],
    pickUp: ['Comma'],
    search: ['KeyS'],
    pray: ['KeyP'],
    close: ['KeyC'],
    kick,
    untrap: ['KeyX'],
    eat: ['KeyE'],
    drink: ['KeyQ'],
    read: ['KeyR'],
    wield: ['KeyW'],
    wear: ['Shift+KeyW'],
    takeOff: ['Shift+KeyT'],
    drop: ['KeyD'],
    dropMany: ['Shift+KeyD'],
    apply: ['KeyA'],
    throw: ['KeyT'],
    offer: ['KeyO'],
    inventory: ['KeyI'],
    look: ['Semicolon'],
    zoomIn: ['Equal', 'NumpadAdd'],
    zoomOut: ['Minus', 'NumpadSubtract'],
  } as KeyMap;
  directionNames.forEach((name) => {
    keyMap[`move${name}`] = [...keys[name]];
    keyMap[`dig${name}`] = keys[name].map((key) => `Shift+${key}`);
  });
  return keyMap;
};

/** The default: the arrow keys and the number pad, with Shift to dig. */
export const defaultKeyMap = (): KeyMap => build({
  North: ['ArrowUp', 'Numpad8'],
  NorthEast: ['Numpad9'],
  East: ['ArrowRight', 'Numpad6'],
  SouthEast: ['Numpad3'],
  South: ['ArrowDown', 'Numpad2'],
  SouthWest: ['Numpad1'],
  West: ['ArrowLeft', 'Numpad4'],
  NorthWest: ['Numpad7'],
}, ['Period', 'Numpad5'], ['KeyK']);

/** The letters the vi editor moves with, which the genre grew up on. */
export const viKeyMap = (): KeyMap => build({
  North: ['KeyK'],
  NorthEast: ['KeyU'],
  East: ['KeyL'],
  SouthEast: ['KeyN'],
  South: ['KeyJ'],
  SouthWest: ['KeyB'],
  West: ['KeyH'],
  NorthWest: ['KeyY'],
  // K is north here, so the kick keeps to F.
}, ['Period'], ['KeyF']);

type KeyPress = { code: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean };

const modifierCodes = /^(Shift|Control|Alt|Meta|OS)(Left|Right)$/;

/**
 * The name of a key press, or nothing if it can't be bound: a modifier on
 * its own, or a combination the browser or the system may want.
 */
export const keyOf = ({ code, shiftKey, ctrlKey, altKey, metaKey }: KeyPress): string | undefined => {
  if (ctrlKey || altKey || metaKey || code === '' || modifierCodes.test(code)) return undefined;
  return shiftKey ? `Shift+${code}` : code;
};

/** The direction a movement command goes in, or nothing for any other command. */
export const directionOf = (id: CommandId): { dx: Step; dy: Step } | undefined =>
  (id.startsWith('move') ? directions[id.slice('move'.length) as Direction] : undefined);

export const commandIdForKey = (keyMap: KeyMap, key: string): CommandId | undefined =>
  commandIds.find((id) => keyMap[id].includes(key));

/** Binds a key to a command. A key means one thing, so any other command loses it. */
export const bindKey = (keyMap: KeyMap, id: CommandId, key: string): KeyMap => {
  const next = unbindKey(keyMap, key);
  next[id] = [...next[id], key];
  return next;
};

/** Takes a key away from whichever command has it. */
export const unbindKey = (keyMap: KeyMap, key: string): KeyMap => {
  const next = {} as KeyMap;
  commandIds.forEach((id) => {
    next[id] = keyMap[id].filter((bound) => bound !== key);
  });
  return next;
};

const codeLabels: Record<string, string> = {
  ArrowUp: 'Up arrow',
  ArrowDown: 'Down arrow',
  ArrowLeft: 'Left arrow',
  ArrowRight: 'Right arrow',
  NumpadAdd: 'Number pad +',
  NumpadSubtract: 'Number pad -',
  Space: 'Space',
  Enter: 'Enter',
};

// What the keys that type a character type, plain and with Shift, on the
// common (US) layout. A binding is a physical key, so on another layout the
// character shown may not be the one printed on it.
const typed: Record<string, readonly [plain: string, shifted: string]> = {
  Period: ['.', '>'],
  Comma: [',', '<'],
  Semicolon: [';', ':'],
  Quote: ['\'', '"'],
  Slash: ['/', '?'],
  Backslash: ['\\', '|'],
  BracketLeft: ['[', '{'],
  BracketRight: [']', '}'],
  Backquote: ['`', '~'],
  Equal: ['=', '+'],
  Minus: ['-', '_'],
  Digit1: ['1', '!'],
  Digit2: ['2', '@'],
  Digit3: ['3', '#'],
  Digit4: ['4', '$'],
  Digit5: ['5', '%'],
  Digit6: ['6', '^'],
  Digit7: ['7', '&'],
  Digit8: ['8', '*'],
  Digit9: ['9', '('],
  Digit0: ['0', ')'],
};

/**
 * A key as the player would name it: the character it types where it types
 * one, so `w` and `W`, `.` and `>`; otherwise the key's name, as in
 * `Up arrow`, `Shift + Up arrow`, and `Number pad 8`.
 */
export const keyLabel = (key: string) => {
  const shifted = key.startsWith('Shift+');
  const code = shifted ? key.slice('Shift+'.length) : key;
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter != null) return shifted ? letter : letter.toLowerCase();
  const characters = typed[code];
  if (characters != null) return characters[shifted ? 1 : 0];
  const label = codeLabels[code] ?? code.replace(/^Numpad/, 'Number pad ');
  return shifted ? `Shift + ${label}` : label;
};

/** Makes a key map of anything, such as what was saved: unknown commands and non-keys are dropped. */
export const readKeyMap = (value: unknown): KeyMap | undefined => {
  if (typeof value !== 'object' || value == null) return undefined;
  const saved = value as Record<string, unknown>;
  const keyMap = {} as KeyMap;
  for (const id of commandIds) {
    const keys = saved[id];
    if (!Array.isArray(keys)) return undefined;
    keyMap[id] = keys.filter((key): key is string => typeof key === 'string');
  }
  return keyMap;
};
