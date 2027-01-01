/**
 * How the map is shown. Invisibility and the ground stand in for things the
 * game doesn't have yet, so that how they look can be judged before it does.
 */
export type DisplaySettings = {
  renderer: '3d' | 'text';
  invisible: boolean;
  ground: 'paper' | 'dark';
  vision: 'full' | 'protanopia' | 'deuteranopia' | 'tritanopia';
};

export const defaultDisplay: DisplaySettings = {
  renderer: '3d',
  invisible: false,
  ground: 'paper',
  vision: 'full',
};
