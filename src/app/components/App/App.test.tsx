import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { createGame, getPlayer, loadGame, saveGame } from '../../../engine';
import type { GameState } from '../../../engine';
import { addCreature, giveItem, makePlain, placeItem, testRoom, withLevel } from '../../../test/withLevel';
import { App } from './App';

const map = () => screen.getByRole('application', { name: 'Dungeon map' });
const mapText = () => [...map().children].map((row) => row.textContent ?? '');

const playerPosition = () => {
  const rows = mapText();
  const y = rows.findIndex((row) => row.includes('@'));
  return { x: rows[y]?.indexOf('@') ?? -1, y };
};

const statusValue = (label: string) => screen.getByText(label).nextSibling?.textContent;
const random = () => 0.5;

// A game with nobody else in it, so nothing happens that a test didn't ask for.
const quietGame = (seed = 5): GameState => {
  const state = makePlain(createGame({ seed }));
  state.actors = [getPlayer(state)];
  return state;
};

// The starting room is at least four tiles wide and three tall, so from its
// stairs one of these always has room.
const moves = ['{ArrowRight}', '{ArrowLeft}', '{ArrowDown}', '{ArrowUp}'];

const putPageAway = () => act(() => {
  window.dispatchEvent(new Event('pagehide'));
});

describe('App', () => {
  beforeEach(() => window.localStorage.clear());

  it('opens in the 3D view, with one player standing in the world', () => {
    render(<StrictMode><App game={quietGame()} random={random} /></StrictMode>);
    expect(map().querySelectorAll('.nh-stage')).toHaveLength(1);
    expect(map().querySelectorAll('.nh-player')).toHaveLength(1);
    expect(map().querySelector('.nh-player')).toHaveTextContent('@');
  });

  it('draws the level once as plain text, under StrictMode, with the player where the engine put them', async () => {
    const user = userEvent.setup();
    render(<StrictMode><App game={quietGame()} random={random} /></StrictMode>);
    await user.selectOptions(screen.getByLabelText('View'), 'Plain text');
    expect(map().querySelector('.nh-stage')).toBeNull();
    const player = getPlayer(createGame({ seed: 5 }));
    expect(mapText()).toHaveLength(20);
    expect(mapText().join('').split('@')).toHaveLength(2);
    expect(playerPosition()).toEqual({ x: player.x, y: player.y });
    expect(statusValue('Seed')).toBe('5');
    expect(statusValue('Depth')).toBe('1');
    expect(statusValue('Health')).toBe('24 of 24');
  });

  it('hears keys only while the map has focus', async () => {
    const user = userEvent.setup();
    render(<App game={quietGame()} random={random} />);

    await user.keyboard(moves.join(''));
    expect(statusValue('Time')).toBe('0');

    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(statusValue('Time')).not.toBe('0');
  });

  it('follows a rebinding at once, and remembers it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App game={quietGame()} random={random} />);
    await user.click(screen.getByRole('button', { name: 'Key bindings' }));
    await user.click(screen.getByRole('button', { name: 'Use vi keys' }));

    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(statusValue('Time')).toBe('0');
    await user.keyboard('lhjk');
    expect(statusValue('Time')).not.toBe('0');

    unmount();
    render(<App game={quietGame()} random={random} />);
    await user.click(map());
    await user.keyboard('lhjk');
    expect(statusValue('Time')).not.toBe('0');
  });

  it('says so when there are no stairs underfoot, or no way out', async () => {
    const user = userEvent.setup();
    render(<App game={quietGame()} random={random} />);
    await user.click(map());
    await user.keyboard('{Shift>}[Period]{/Shift}');
    expect(screen.getByText('There are no stairs down here.')).toBeInTheDocument();
    await user.keyboard('{Shift>}[Comma]{/Shift}');
    expect(screen.getByText('The way out is not for you yet.')).toBeInTheDocument();
  });

  it('tells of a fight, and of the death that ends it, and starts another run', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    getPlayer(state).hp = 1;
    addCreature(state, 'spectre', 2, 1);
    render(<App game={state} random={random} />);
    expect(screen.queryByRole('button', { name: 'New run' })).not.toBeInTheDocument();

    await user.click(map());
    for (let turn = 0; turn < 40 && screen.queryByText('You die.') == null; turn += 1) await user.keyboard('[Period]');
    expect(screen.getByText('You die.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'The run is over' })).toHaveTextContent('Killed by a spectre on level 1');
    expect(statusValue('Health')).toBe('0 of 24');

    const time = statusValue('Time');
    await user.click(map());
    await user.keyboard('[Period]');
    expect(statusValue('Time')).toBe(time);

    // The dead run is in the record, and a new one starts with a new character.
    expect(screen.getByRole('region', { name: 'Past runs' })).toHaveTextContent('Killed by a spectre on level 1');
    await user.click(screen.getByRole('button', { name: 'New run' }));
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Draconian/ }));
    await user.click(screen.getByRole('radio', { name: 'Breacher' }));
    await user.type(screen.getByLabelText('Name'), 'Tamsin');
    await user.click(screen.getByRole('button', { name: 'Go down' }));

    expect(statusValue('Seed')).toBe('2147483648');
    expect(screen.getByRole('region', { name: 'Character' })).toHaveTextContent('Tamsin');
    expect(screen.getByRole('region', { name: 'Character' })).toHaveTextContent('Draconian Breacher, level 1');
    expect(screen.queryByText('You die.')).not.toBeInTheDocument();
    expect(map().querySelector('.nh-player')).toHaveTextContent('D');
    expect(screen.getByRole('region', { name: 'Inventory' })).toHaveTextContent('pickaxe');
  });

  it('picks things up, shows them in the inventory, and uses them by verb and letter', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    placeItem(state, 'shortSword', 1, 1);
    giveItem(state, 'inkOfMending');
    getPlayer(state).hp = 10;
    const colour = state.lore.looks.inkOfMending;
    render(<App game={state} random={random} />);
    const inventory = screen.getByRole('region', { name: 'Inventory' });
    expect(inventory).toHaveTextContent(`vial of ${colour} ink`);

    await user.click(map());
    await user.keyboard('[Comma]');
    expect(screen.getByText('You pick up the short sword (b).')).toBeInTheDocument();
    expect(inventory).toHaveTextContent('short sword');

    // Wield asks which, offering only what can be wielded.
    await user.keyboard('w');
    expect(screen.getByRole('status')).toHaveTextContent('Wield which? b short sword. Escape to cancel.');
    await user.keyboard('b');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(inventory).toHaveTextContent('short sword (in hand)');

    await user.keyboard('q');
    expect(screen.getByRole('status')).toHaveTextContent(`Drink which? a vial of ${colour} ink.`);
    await user.keyboard('a');
    expect(screen.getByText('That was an ink of mending.')).toBeInTheDocument();
    expect(statusValue('Health')).toBe('18 of 24');
    expect(inventory).not.toHaveTextContent('ink');
  });

  it('lets a waiting verb go on Escape or a wrong letter, and says so when there is nothing for it', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'shortSword');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('w{Escape}');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await user.keyboard('wz');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Inventory' })).not.toHaveTextContent('in hand');
    expect(statusValue('Time')).toBe('0');

    await user.keyboard('q');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('You have nothing to drink.')).toBeInTheDocument();
  });

  it('offers, on choosing a thing in the inventory, what can be done with it', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'paddedJacket', { tier: 2 });
    render(<App game={state} random={random} />);

    await user.click(screen.getByRole('button', { name: /rare padded jacket/ }));
    expect(screen.queryByRole('button', { name: 'Drink rare padded jacket' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Wear rare padded jacket' }));
    expect(screen.getByText('You put on the rare padded jacket.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /rare padded jacket \(worn\)/ }));
    expect(screen.queryByRole('button', { name: 'Wear rare padded jacket' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Drop rare padded jacket' }));
    expect(screen.getByText('You drop the rare padded jacket.')).toBeInTheDocument();
    expect(screen.getByText('Nothing.')).toBeInTheDocument();
  });

  it('announces what lies where the player steps, and explains the pickaxe on picking it up', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    placeItem(state, 'pickaxe', 2, 1);
    render(<App game={state} random={random} />);
    await user.click(map());
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('You see here a pickaxe.')).toBeInTheDocument();
    await user.keyboard('[Comma]');
    expect(screen.getByText('You pick up the pickaxe (a). Hold Shift and a direction to break a wall with it.')).toBeInTheDocument();
  });

  it('uses the pickaxe from its key or the inventory, asking which way', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 14, 5);
    giveItem(state, 'pickaxe');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('aa');
    expect(screen.getByRole('status')).toHaveTextContent('Which way?');
    await user.keyboard('{ArrowRight}');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('The wall crumbles.')).toBeInTheDocument();
    expect(statusValue('Time')).toBe('300');

    await user.click(screen.getByRole('button', { name: /pickaxe/ }));
    await user.click(screen.getByRole('button', { name: 'Use pickaxe' }));
    expect(screen.getByRole('status')).toHaveTextContent('Which way?');
    expect(map()).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(statusValue('Time')).toBe('300');
  });

  it('inspects what is carried, by key and letter or from the inventory, without taking a turn', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'shortSword', { tier: 2 });
    giveItem(state, 'pickaxe');
    render(<App game={state} random={random} />);
    const inspector = screen.getByRole('region', { name: 'Inspecting' });

    await user.click(map());
    await user.keyboard('ia');
    expect(inspector).toHaveTextContent('Rare short sword');
    expect(inspector).toHaveTextContent('It does 5 to 9 when it hits.');

    await user.click(screen.getByRole('button', { name: /pickaxe/ }));
    await user.click(screen.getByRole('button', { name: 'Inspect pickaxe' }));
    expect(inspector).toHaveTextContent('It breaks walls.');
    expect(statusValue('Time')).toBe('0');
  });

  it('looks around the level with a cursor, describing what is under it, without taking a turn', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    addCreature(state, 'husk', 3, 1);
    placeItem(state, 'shortSword', 1, 2);
    render(<App game={state} random={random} />);
    const inspector = screen.getByRole('region', { name: 'Inspecting' });
    const cursor = () => map().querySelector<HTMLElement>('.nh-cursor');

    await user.click(map());
    await user.keyboard('[Semicolon]');
    expect(screen.getByRole('status')).toHaveTextContent('Looking around.');
    expect(inspector).toHaveTextContent('You');
    expect(cursor()?.hidden).toBe(false);

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(inspector).toHaveTextContent('Husk');
    expect(inspector).toHaveTextContent('It is unhurt.');
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowDown}');
    expect(inspector).toHaveTextContent('Short sword');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(cursor()?.hidden).toBe(true);
    expect(inspector).toHaveTextContent('Short sword');
    expect(statusValue('Time')).toBe('0');
  });

  it('keeps the run when the page is put away, so it can be carried on', async () => {
    const user = userEvent.setup();
    render(<App game={quietGame()} random={random} />);
    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(window.localStorage.getItem('novahack.save')).toBeNull();

    putPageAway();
    const kept = loadGame(window.localStorage.getItem('novahack.save') ?? '');
    expect(kept?.seed).toBe(5);
    expect(String(kept?.time)).toBe(statusValue('Time'));
  });

  it('keeps nothing of a run that has ended', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    getPlayer(state).hp = 1;
    addCreature(state, 'spectre', 2, 1);
    window.localStorage.setItem('novahack.save', saveGame(state));
    render(<App game={state} random={random} />);
    await user.click(map());
    for (let turn = 0; turn < 40 && screen.queryByText('You die.') == null; turn += 1) await user.keyboard('[Period]');
    expect(window.localStorage.getItem('novahack.save')).toBeNull();
    putPageAway();
    expect(window.localStorage.getItem('novahack.save')).toBeNull();
  });
});
