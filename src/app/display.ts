import type { GodName } from './palette';

/**
 * How the map is shown. The god and invisibility stand in for things the
 * game doesn't have yet, so the player's ring and its colours can be judged
 * before it does.
 */
export type DisplaySettings = {
  renderer: '3d' | 'text';
  god: GodName;
  invisible: boolean;
  ground: 'paper' | 'dark';
  vision: 'full' | 'protanopia' | 'deuteranopia' | 'tritanopia';
};

export const defaultDisplay: DisplaySettings = {
  renderer: '3d',
  god: 'No god',
  invisible: false,
  ground: 'paper',
  vision: 'full',
};
