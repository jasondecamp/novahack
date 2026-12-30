import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App/App';
import './styles/global.scss';

// ?seed=<number> replays a game; without it each visit gets a new one. The
// shell may use ambient randomness; the engine never does.
const seedFromUrl = () => {
  const value = new URLSearchParams(window.location.search).get('seed');
  const seed = value == null ? NaN : Number(value);
  return Number.isInteger(seed) ? seed >>> 0 : Math.floor(Math.random() * 2 ** 32);
};

// ?depth=<number> starts on a deeper, larger level, for measuring the view.
const depthFromUrl = () => {
  const depth = Number(new URLSearchParams(window.location.search).get('depth'));
  return Number.isInteger(depth) && depth > 0 ? depth : undefined;
};

const root = document.getElementById('root');
if (root != null) {
  createRoot(root).render(
    <StrictMode>
      <App seed={seedFromUrl()} depth={depthFromUrl()} />
    </StrictMode>,
  );
}
