// @vitest-environment node
import { createGame, step } from '../../engine';
import { withLevel } from '../../test/withLevel';
import { layerRuns, layerText } from '../css3d/layers';
import { renderRow } from './renderText';

const rows: readonly string[] = [
  '####S#####',
  "#+..'...x#",
  '##########',
];

describe('doors, traps, and the hidden, as they are drawn', () => {
  it('shows a hidden door as wall, a locked door as any shut one, and a trap only once it is found', () => {
    const state = withLevel(createGame({ seed: 1 }), rows, 2, 1);
    state.level.traps.push({ kind: 'dart', x: 6, y: 1, found: false });
    step(state, { type: 'wait' });
    expect(renderRow(state, 0).charAt(4)).toBe('#');
    expect(renderRow(state, 1)).toBe(" +@.'...+ ");
    state.level.traps.forEach((trap) => {
      trap.found = true;
    });
    expect(renderRow(state, 1)).toBe(" +@.'.^.+ ");
  });

  it('leaves doors out of the surfaces of the 3D view, which stands them in their doorways itself', () => {
    const state = withLevel(createGame({ seed: 1 }), rows, 2, 1);
    state.level.traps.push({ kind: 'dart', x: 6, y: 1, found: true });
    expect(layerText(state, 'top', 0).charAt(4)).toBe('#');
    expect(layerText(state, 'top', 1).trim()).toBe('');
    expect(layerText(state, 'floor', 1)).toBe(' \u00a0..\u00a0.^.\u00a0 ');
    expect(layerRuns(state, 'floor', 1).filter((run) => run.mark != null && run.mark !== 'dot').map((run) => run.mark))
      .toEqual(['sill-along', 'sill-along', 'trap', 'sill-along']);
  });
});
