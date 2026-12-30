import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { createGame, getPlayer } from '../../../engine';
import { App } from './App';

const map = () => screen.getByRole('application', { name: 'Dungeon map' });
const mapText = () => [...map().children].map((row) => row.textContent ?? '');

const playerPosition = () => {
  const rows = mapText();
  const y = rows.findIndex((row) => row.includes('@'));
  return { x: rows[y]?.indexOf('@') ?? -1, y };
};

const statusValue = (label: string) => screen.getByText(label).nextSibling?.textContent;

// The starting room is at least four tiles wide and three tall, so from its
// centre one of these always has room.
const moves = ['{ArrowRight}', '{ArrowLeft}', '{ArrowDown}', '{ArrowUp}'];

describe('App', () => {
  beforeEach(() => window.localStorage.clear());

  it('opens in the 3D view, with one player standing in the world', () => {
    render(<StrictMode><App seed={5} /></StrictMode>);
    expect(map().querySelectorAll('.nh-stage')).toHaveLength(1);
    expect(map().querySelectorAll('.nh-player')).toHaveLength(1);
    expect(map().querySelector('.nh-player')).toHaveTextContent('@');
  });

  it('draws the level once as plain text, under StrictMode, with the player where the engine put them', async () => {
    const user = userEvent.setup();
    render(<StrictMode><App seed={5} /></StrictMode>);
    await user.selectOptions(screen.getByLabelText('View'), 'Plain text');
    expect(map().querySelector('.nh-stage')).toBeNull();
    const player = getPlayer(createGame({ seed: 5 }));
    expect(mapText()).toHaveLength(20);
    expect(mapText().join('').split('@')).toHaveLength(2);
    expect(playerPosition()).toEqual({ x: player.x, y: player.y });
    expect(statusValue('Seed')).toBe('5');
    expect(statusValue('Level')).toBe('1');
  });

  it('hears keys only while the map has focus', async () => {
    const user = userEvent.setup();
    render(<App seed={5} />);

    await user.keyboard(moves.join(''));
    expect(statusValue('Time')).toBe('0');

    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(statusValue('Time')).not.toBe('0');
  });

  it('follows a rebinding at once, and remembers it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App seed={5} />);
    await user.click(screen.getByRole('button', { name: 'Key bindings' }));
    await user.click(screen.getByRole('button', { name: 'Use vi keys' }));

    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(statusValue('Time')).toBe('0');
    await user.keyboard('lhjk');
    expect(statusValue('Time')).not.toBe('0');

    unmount();
    render(<App seed={5} />);
    await user.click(map());
    await user.keyboard('lhjk');
    expect(statusValue('Time')).not.toBe('0');
  });

  it('says so when there are no stairs underfoot', async () => {
    const user = userEvent.setup();
    render(<App seed={5} />);
    await user.click(map());
    await user.keyboard('{Shift>}[Period]{/Shift}');
    expect(screen.getByText('There are no stairs here.')).toBeInTheDocument();
  });
});
