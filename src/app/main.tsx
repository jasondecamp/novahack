import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App/App';
import { takeSavedGame } from './savedGame';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource-variable/jetbrains-mono/wght-italic.css';
import './styles/global.scss';

const wholeNumber = (name: string) => {
  const value = new URLSearchParams(window.location.search).get(name);
  const number = value == null ? NaN : Number(value);
  return Number.isInteger(number) && number >= 0 ? number : undefined;
};

// ?seed=<number> makes the next new game that one, and ?depth=<number> starts
// it on a deeper, larger level. Without either, the saved run is carried on
// if there is one. The shell may use ambient randomness; the engine never does.
const seed = wholeNumber('seed');
const depth = wholeNumber('depth');
const game = seed == null && depth == null ? takeSavedGame() : undefined;

const root = document.getElementById('root');
if (root != null) {
  createRoot(root).render(
    <StrictMode>
      <App game={game} seed={seed} depth={depth} random={Math.random} />
    </StrictMode>,
  );
}
