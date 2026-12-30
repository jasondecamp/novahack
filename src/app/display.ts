import type { GodName, RoleName } from './palette';
import type { RaceName } from './races';

/**
 * How the map is shown. Race, role, god, and invisibility stand in for
 * things the game doesn't have yet, so the player's marker and its colours
 * can be judged before it does.
 */
export type DisplaySettings = {
  renderer: '3d' | 'text';
  race: RaceName;
  role: RoleName;
  god: GodName;
  invisible: boolean;
  ground: 'paper' | 'dark';
  vision: 'full' | 'protanopia' | 'deuteranopia' | 'tritanopia';
};

export const defaultDisplay: DisplaySettings = {
  renderer: '3d',
  race: 'Human',
  role: 'Vanguard',
  god: 'No god',
  invisible: false,
  ground: 'paper',
  vision: 'full',
};
