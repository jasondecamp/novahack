import { gods, races, roles } from '../engine';
import type { GameState } from '../engine';
import { killerName } from './gameStore';

/**
 * How one run ended. Records are the players' own data: they are kept in the
 * browser for now, in a form ready to be sent to a shared record later
 * (docs/PLAN.md, "A record of runs"), and never in the repository.
 */
export type RunRecord = {
  /** When the run ended, as an ISO date. */
  endedAt: string;
  name: string;
  race: string;
  role: string;
  /** The level of experience reached. */
  level: number;
  /** The deepest level of the dungeon reached. */
  deepest: number;
  kills: number;
  time: number;
  seed: number;
  /** How it ended: `Kept the glyph, and rose to godhood`, `Returned the glyph to Aelthara`, `Killed by a hollow rat on level 3`, or `Gave up on level 2`. */
  ending: string;
  won: boolean;
  /** The run used cheat mode. */
  cheated: boolean;
};

const storageKey = 'novahack.records';
const mostKept = 100;

const endingOf = (over: NonNullable<GameState['over']>, depth: number) => {
  if (over.outcome === 'won') {
    if (over.ending === 'ascended') return 'Kept the glyph, and rose to godhood';
    return `Returned the glyph to ${over.god == null ? 'a god' : gods[over.god].name}`;
  }
  if (over.outcome === 'abandoned') return `Gave up on level ${depth}`;
  return `Killed by ${killerName(over.killedBy)} on level ${depth}`;
};

/** The record of a run that has ended, or nothing for one still going. */
export const recordOf = (state: GameState, endedAt: Date): RunRecord | undefined => {
  if (state.over == null) return undefined;
  const won = state.over.outcome === 'won';
  return {
    endedAt: endedAt.toISOString(),
    name: state.character.name,
    race: races[state.character.race].name,
    role: roles[state.character.role].name,
    level: state.growth.level,
    deepest: state.deepest,
    kills: state.kills,
    time: state.time,
    seed: state.seed,
    ending: endingOf(state.over, state.depth),
    won,
    cheated: state.cheated,
  };
};

const isRecord = (value: unknown): value is RunRecord =>
  typeof value === 'object' && value != null && typeof (value as RunRecord).endedAt === 'string' &&
  typeof (value as RunRecord).ending === 'string';

// Storage can be missing or refuse; then there is simply no record.
export const readRecords = (): RunRecord[] => {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isRecord) : [];
  } catch {
    return [];
  }
};

/** Adds a run to the record, newest first, and returns the whole of it. */
export const addRecord = (record: RunRecord): RunRecord[] => {
  const records = [record, ...readRecords()].slice(0, mostKept);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    // The run still ended; it just isn't remembered.
  }
  return records;
};
