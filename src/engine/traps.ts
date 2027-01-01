/**
 * What a kind of trap is. Traps are data, as creatures and things are. One
 * lies hidden on a tile until it is sprung or searched out.
 */
export type TrapKind = {
  name: string;
  /** The least and most it hurts whoever springs it. */
  damage?: readonly [number, number];
  /** The least and most turns it keeps hold of whoever springs it. */
  holds?: readonly [number, number];
  /** How far the sound of it carries, in steps. It wakes the sleeping. */
  noise?: number;
  /** `fall` drops whoever springs it to the level below; `displace` puts them somewhere else on this one. */
  sends?: 'fall' | 'displace';
  /** It is gone once it has been sprung. */
  once?: boolean;
  /** Someone who has found it can take it apart. */
  disarms?: boolean;
  /** The first depth it turns up at. */
  minDepth: number;
};

/**
 * The first traps. NetHack's own figures where it has a like trap: a dart
 * does 1 to 3, a falling rock 2 to 12, a pit 1 to 6 and 2 to 7 turns to
 * climb out of, and a bear trap holds for 4 to 7.
 */
export const trapKinds = {
  dart: { name: 'dart trap', damage: [1, 3], disarms: true, minDepth: 1 },
  fallingRock: { name: 'falling rock trap', damage: [2, 12], once: true, minDepth: 1 },
  pit: { name: 'pit', damage: [1, 6], holds: [2, 7], minDepth: 1 },
  creakingBoard: { name: 'creaking board', noise: 20, disarms: true, minDepth: 1 },
  snare: { name: 'snare', holds: [4, 7], disarms: true, minDepth: 2 },
  trapDoor: { name: 'trap door', sends: 'fall', minDepth: 1 },
  displacement: { name: 'displacement trap', sends: 'displace', minDepth: 2 },
} as const satisfies Record<string, TrapKind>;

export type TrapId = keyof typeof trapKinds;

export const trapIds = Object.keys(trapKinds) as TrapId[];

const isTrapId = (kind: string): kind is TrapId => kind in trapKinds;

/** The row for a kind of trap, or nothing if the name is not one. */
export const trapKind = (kind: string): TrapKind | undefined => (isTrapId(kind) ? trapKinds[kind] : undefined);

/** A trap on a level. */
export type Trap = {
  kind: TrapId;
  x: number;
  y: number;
  /** The player knows it is there. */
  found: boolean;
};
