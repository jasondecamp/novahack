import type { Command, Step } from '../engine';

type Direction = { dx: Step; dy: Step };

// The default bindings: the arrow keys and the number pad. Rebinding, and the
// vi-keys preset, arrive in phase 2.
const directions: Record<string, Direction> = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  Numpad8: { dx: 0, dy: -1 },
  Numpad2: { dx: 0, dy: 1 },
  Numpad4: { dx: -1, dy: 0 },
  Numpad6: { dx: 1, dy: 0 },
  Numpad7: { dx: -1, dy: -1 },
  Numpad9: { dx: 1, dy: -1 },
  Numpad1: { dx: -1, dy: 1 },
  Numpad3: { dx: 1, dy: 1 },
};

const waits = new Set(['Numpad5', 'Period']);

type KeyPress = { code: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean };

/**
 * The command a key press means, if any. A direction moves; with Shift it
 * digs. Anything else is left for the browser.
 */
export const commandForKey = ({ code, shiftKey, ctrlKey, altKey, metaKey }: KeyPress): Command | undefined => {
  if (ctrlKey || altKey || metaKey) return undefined;
  const direction = directions[code];
  if (direction != null) return { type: shiftKey ? 'dig' : 'move', ...direction };
  if (waits.has(code) && !shiftKey) return { type: 'wait' };
  return undefined;
};
