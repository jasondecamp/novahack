import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { App } from './App';

const mapText = () => [...screen.getByRole('application', { name: 'Dungeon map' }).children].map((row) => row.textContent);

const playerPosition = () => {
  const rows = mapText();
  const y = rows.findIndex((row) => row?.includes('@'));
  return { x: rows[y]?.indexOf('@') ?? -1, y };
};

describe('App', () => {
  it('draws the room once, under StrictMode', () => {
    render(<StrictMode><App seed={5} /></StrictMode>);
    const rows = mapText();
    expect(rows).toHaveLength(10);
    expect(rows.join('').split('@')).toHaveLength(2);
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('hears keys only while the map has focus', async () => {
    const user = userEvent.setup();
    render(<App seed={5} />);
    const before = playerPosition();

    await user.keyboard('{ArrowRight}{ArrowLeft}{ArrowDown}{ArrowUp}');
    expect(playerPosition()).toEqual(before);

    await user.click(screen.getByRole('application', { name: 'Dungeon map' }));
    await user.keyboard('{ArrowRight}{ArrowLeft}{ArrowDown}{ArrowUp}');
    expect(screen.getByText('Time').nextSibling?.textContent).not.toBe('0');
  });

  it('reports a wall in the message log', async () => {
    const user = userEvent.setup();
    render(<App seed={5} />);
    await user.click(screen.getByRole('application', { name: 'Dungeon map' }));
    for (let press = 0; press < 30; press += 1) await user.keyboard('{ArrowLeft}');
    expect(playerPosition().x).toBe(1);
    expect(screen.getAllByText('Something solid is in the way.').length).toBeGreaterThan(0);
  });
});
