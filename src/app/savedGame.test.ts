import { createGame } from '../engine';
import { dropSavedGame, keepSavedGame, takeSavedGame } from './savedGame';

describe('the saved game', () => {
  beforeEach(() => window.localStorage.clear());

  it('is taken once: resuming a run uses up its save', () => {
    const state = createGame({ seed: 7 });
    keepSavedGame(state);
    expect(takeSavedGame()).toEqual(state);
    expect(takeSavedGame()).toBeUndefined();
  });

  it('is not kept for a run that is over, and replaces any that was', () => {
    const state = createGame({ seed: 7 });
    keepSavedGame(state);
    keepSavedGame({ ...state, over: { outcome: 'died', killedBy: 'hollowGiant' } });
    expect(takeSavedGame()).toBeUndefined();
  });

  it('can be dropped, and is nothing when it cannot be read', () => {
    keepSavedGame(createGame({ seed: 7 }));
    dropSavedGame();
    expect(takeSavedGame()).toBeUndefined();
    window.localStorage.setItem('novahack.save', 'scribble');
    expect(takeSavedGame()).toBeUndefined();
    expect(window.localStorage.getItem('novahack.save')).toBeNull();
  });
});
