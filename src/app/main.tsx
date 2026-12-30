import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { GameOptions, GameState } from '../engine';
import { App } from './components/App/App';
import { takeSavedGame } from './savedGame';
import './styles/global.scss';

// The shell may use ambient randomness; the engine never does.
const newSeed = () => Math.floor(Math.random() * 2 ** 32);

const wholeNumber = (name: string) => {
  const value = new URLSearchParams(window.location.search).get(name);
  const number = value == null ? NaN : Number(value);
  return Number.isInteger(number) && number >= 0 ? number : undefined;
};

// ?seed=<number> starts that game afresh, and ?depth=<number> starts it on a
// deeper, larger level. Without a seed, the saved run is carried on if there
// is one, and a new one started if not.
const openingGame = (): GameOptions | GameState => {
  const seed = wholeNumber('seed');
  const depth = wholeNumber('depth');
  if (seed != null || depth != null) return { seed: seed ?? newSeed(), depth };
  return takeSavedGame() ?? { seed: newSeed() };
};

const root = document.getElementById('root');
if (root != null) {
  createRoot(root).render(
    <StrictMode>
      <App game={openingGame()} newSeed={newSeed} />
    </StrictMode>,
  );
}
