import { act, render, screen, within } from '@testing-library/react';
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

const menu = () => screen.getByRole('dialog');
const noMenu = () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

const statusValue = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
// What is in hand and worn is always in view; the rest of the pack is in its menu.
const inUse = () => screen.getByRole('region', { name: 'In use' });
const carried = (state: GameState) => state.inventory.map((item) => item.kind);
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
    expect(statusValue('Turn')).toBe('0');

    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(statusValue('Turn')).not.toBe('0');
  });

  it('follows a rebinding at once, and remembers it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App game={quietGame()} random={random} />);
    await user.click(screen.getByRole('button', { name: 'Key bindings' }));
    await user.click(screen.getByRole('button', { name: 'Use vi keys' }));

    await user.click(map());
    await user.keyboard(moves.join(''));
    expect(statusValue('Turn')).toBe('0');
    await user.keyboard('lhjk');
    expect(statusValue('Turn')).not.toBe('0');

    unmount();
    render(<App game={quietGame()} random={random} />);
    await user.click(map());
    await user.keyboard('lhjk');
    expect(statusValue('Turn')).not.toBe('0');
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

    const time = statusValue('Turn');
    await user.click(map());
    await user.keyboard('[Period]');
    expect(statusValue('Turn')).toBe(time);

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
    expect(inUse()).toHaveTextContent('4 more in the pack.');
  });

  it('picks things up, shows them in the inventory, and uses them by verb and letter', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    placeItem(state, 'shortSword', 1, 1);
    giveItem(state, 'inkOfMending');
    getPlayer(state).hp = 10;
    const colour = state.lore.looks.inkOfMending;
    render(<App game={state} random={random} />);
    expect(inUse()).toHaveTextContent('Nothing held or worn.');
    expect(inUse()).toHaveTextContent('1 more in the pack.');

    await user.click(map());
    await user.keyboard('[Comma]');
    expect(screen.getByText('You pick up the short sword (b).')).toBeInTheDocument();
    expect(carried(state)).toEqual(['inkOfMending', 'shortSword']);

    // Wield asks which in a menu over the map, offering only what can be wielded.
    await user.keyboard('w');
    expect(menu()).toHaveAccessibleName('Wield which?');
    expect(within(menu()).getByRole('button', { name: 'b short sword' })).toBeInTheDocument();
    expect(menu()).not.toHaveTextContent('ink');
    await user.keyboard('b');
    noMenu();
    expect(inUse()).toHaveTextContent('short sword (in hand)');

    // With a weapon in hand, wielding offers bare hands first.
    await user.keyboard('w');
    expect(within(menu()).getByRole('button', { name: '- bare hands' })).toBeInTheDocument();
    await user.keyboard('-');
    noMenu();
    expect(inUse()).not.toHaveTextContent('in hand');

    await user.keyboard('q');
    expect(menu()).toHaveTextContent('Inks');
    expect(within(menu()).getByRole('button', { name: `a vial of ${colour} ink` })).toBeInTheDocument();
    await user.keyboard('a');
    expect(screen.getByText('That was an ink of mending.')).toBeInTheDocument();
    expect(statusValue('Health')).toBe('18 of 24');
    expect(carried(state)).toEqual(['shortSword']);
  });

  it('lets a waiting verb go on Escape alone, and says so when there is nothing for it', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'shortSword');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('w{Escape}');
    noMenu();
    // A key that means nothing to the menu leaves it open.
    await user.keyboard('wz{ArrowRight}');
    expect(menu()).toHaveAccessibleName('Wield which?');
    await user.keyboard('{Escape}');
    noMenu();
    expect(inUse()).not.toHaveTextContent('in hand');
    expect(statusValue('Turn')).toBe('0');

    await user.keyboard('q');
    noMenu();
    expect(screen.getByText('You have nothing to drink.')).toBeInTheDocument();
  });

  it('shows everything carried on an asterisk, and lets the game refuse what does not suit', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'shortSword');
    giveItem(state, 'inkOfMending');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('q');
    expect(menu()).not.toHaveTextContent('short sword');
    await user.keyboard('*');
    expect(menu()).toHaveTextContent('short sword');
    await user.keyboard('*');
    expect(menu()).not.toHaveTextContent('short sword');
    await user.keyboard('*a');
    noMenu();
    expect(screen.getByText('That will not work.')).toBeInTheDocument();
    expect(statusValue('Turn')).toBe('0');
  });

  it('chooses from a menu with the pointer as with the keys, the map keeping the keyboard', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'shortSword');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('w');
    await user.click(within(menu()).getByRole('button', { name: 'Esc cancel' }));
    noMenu();
    await user.keyboard('w');
    await user.click(within(menu()).getByRole('button', { name: 'a short sword' }));
    noMenu();
    expect(map()).toHaveFocus();
    expect(inUse()).toHaveTextContent('short sword (in hand)');
  });

  it('takes from a pile what is ticked: one thing, several, or all', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    placeItem(state, 'dagger', 1, 1);
    placeItem(state, 'inkOfMending', 1, 1);
    placeItem(state, 'inkOfMending', 1, 1);
    placeItem(state, 'shortSword', 1, 1);
    render(<App game={state} random={random} />);
    const ticks = () => within(menu()).getAllByRole('button', { pressed: true });
    await user.click(map());

    // The pile is listed by kind as the pack is, and things alike are one line.
    await user.keyboard('[Comma]');
    expect(menu()).toHaveAccessibleName('Pick up what?');
    expect(within(menu()).getByRole('button', { name: 'a short sword', pressed: false })).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: /^c 2 × vial of/ })).toBeInTheDocument();

    // Enter with nothing ticked takes nothing, and no time.
    await user.keyboard('{Enter}');
    noMenu();
    expect(statusValue('Turn')).toBe('0');

    await user.keyboard('[Comma]ab');
    expect(ticks()).toHaveLength(2);
    await user.keyboard('a');
    expect(ticks()).toHaveLength(1);
    await user.keyboard(',');
    expect(ticks()).toHaveLength(3);
    await user.keyboard('-c{Enter}');
    // a short sword, b dagger, c the inks
    noMenu();
    expect(carried(state)).toEqual(['inkOfMending', 'inkOfMending']);
    expect(statusValue('Turn')).toBe('1');

    await user.keyboard('[Comma],{Enter}');
    expect(carried(state).sort()).toEqual(['dagger', 'inkOfMending', 'inkOfMending', 'shortSword']);
    expect(statusValue('Turn')).toBe('2');
  });

  it('drops a whole stack, or as many as the number typed, and picks up by number too', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.inventory = [];
    state.equipped = {};
    const inks = Array.from({ length: 6 }, () => giveItem(state, 'inkOfMending'));
    const letter = inks[0]?.letter ?? '';
    const held = () => carried(state).length;
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard(`d4${letter}`);
    expect(held()).toBe(2);
    // A number before the comma is how many of the stack underfoot to take; more than there are takes them all.
    await user.keyboard('3[Comma]');
    expect(held()).toBe(5);
    await user.keyboard('12');
    expect(screen.getByRole('status')).toHaveTextContent('Count: 12.');
    await user.keyboard('[Comma]');
    expect(held()).toBe(6);
    // Without a number the whole stack goes, in one turn.
    await user.keyboard(`d${letter}`);
    expect(held()).toBe(0);
    expect(statusValue('Turn')).toBe('4');
    expect(screen.getByText('You put down 6 things.')).toBeInTheDocument();
  });

  it('drops several things at once, ticked one by one, by number, or by how the gods regard them', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.inventory = [];
    state.equipped = {};
    const inks = Array.from({ length: 3 }, () => giveItem(state, 'inkOfMending'));
    giveItem(state, 'dagger', { blessing: 'cursed' }).judged = true;
    giveItem(state, 'mace', { blessing: 'cursed' }).judged = true;
    giveItem(state, 'shortSword');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('{Shift>}D{/Shift}');
    expect(menu()).toHaveAccessibleName('Drop what?');
    // Nothing carried is known to be blessed, so that is not offered.
    expect(within(menu()).queryByRole('button', { name: 'B blessed' })).not.toBeInTheDocument();
    await user.keyboard(`{Shift>}C{/Shift}2${inks[0]?.letter ?? ''}`);
    expect(within(menu()).getAllByRole('button', { pressed: true })).toHaveLength(3);
    expect(within(menu()).getByRole('button', { name: /vial of/ })).toHaveTextContent('[2]');
    await user.keyboard('{Enter}');
    noMenu();
    expect(carried(state).sort()).toEqual(['inkOfMending', 'shortSword']);
    expect(statusValue('Turn')).toBe('1');
  });

  it('offers what lies underfoot to the verbs that can take it, by number', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    placeItem(state, 'shortSword', 1, 1);
    giveItem(state, 'dagger');
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('w');
    expect(menu()).toHaveTextContent('On the floor');
    expect(within(menu()).getByRole('button', { name: '1 short sword' })).toBeInTheDocument();
    await user.keyboard('1');
    expect(screen.getByText('You pick up the short sword (b).')).toBeInTheDocument();
    expect(inUse()).toHaveTextContent('short sword (in hand)');
    expect(statusValue('Turn')).toBe('1');

    // Dropping is only for what is carried.
    placeItem(state, 'mace', 1, 1);
    await user.keyboard('d');
    expect(menu()).not.toHaveTextContent('On the floor');
  });

  it('keeps only what is in use beside the map, and offers what can be done with it', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    const jacket = giveItem(state, 'paddedJacket', { tier: 2 });
    giveItem(state, 'dagger');
    render(<App game={state} random={random} />);
    // What is only carried is counted, not listed.
    expect(inUse()).toHaveTextContent('Nothing held or worn.');
    expect(inUse()).toHaveTextContent('2 more in the pack. Press i to look through it.');
    expect(within(inUse()).queryByRole('button')).not.toBeInTheDocument();

    await user.click(map());
    await user.keyboard('{Shift>}w{/Shift}a');
    expect(state.equipped.armour).toBe(jacket.id);
    expect(inUse()).toHaveTextContent('1 more in the pack.');

    await user.click(screen.getByRole('button', { name: /rare padded jacket \(worn\)/ }));
    expect(screen.queryByRole('button', { name: 'Wear rare padded jacket' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Drop rare padded jacket' }));
    expect(screen.getByText('You drop the rare padded jacket.')).toBeInTheDocument();
    expect(inUse()).toHaveTextContent('Nothing held or worn.');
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

  it('uses the pickaxe from its key or the pack, asking which way', async () => {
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
    expect(statusValue('Turn')).toBe('3');

    await user.keyboard('ia');
    await user.click(within(menu()).getByRole('button', { name: 'a use' }));
    expect(screen.getByRole('status')).toHaveTextContent('Which way?');
    expect(map()).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(statusValue('Turn')).toBe('3');
  });

  it('eats from the pack or from underfoot, shows hunger in the status, and says what broke a meal off', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.nutrition = 100;
    giveItem(state, 'ration');
    placeItem(state, 'apple', 1, 1);
    render(<App game={state} random={random} />);
    expect(statusValue('State')).toBe('Hungry');
    await user.click(map());

    await user.keyboard('e');
    expect(menu()).toHaveAccessibleName('Eat which?');
    expect(menu()).toHaveTextContent('Food');
    expect(within(menu()).getByRole('button', { name: '1 apple' })).toBeInTheDocument();
    await user.keyboard('1');
    expect(screen.getByText('You finish the apple.')).toBeInTheDocument();
    expect(statusValue('Turn')).toBe('1');

    await user.keyboard('ea');
    expect(screen.getByText('You start on the ration.')).toBeInTheDocument();
    expect(screen.getByText('You are no longer hungry.')).toBeInTheDocument();
    expect(statusValue('Turn')).toBe('6');
    expect(carried(state)).toEqual([]);

    await user.keyboard('e');
    noMenu();
    expect(screen.getByText('You have nothing to eat.')).toBeInTheDocument();
  });

  it('warns of hunger over the map, and holds the worse warnings until a key is pressed', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.nutrition = 151;
    render(<App game={state} random={random} />);
    await user.click(map());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Hungry is said over the map and goes with the next thing done.
    await user.keyboard('[Period][Period]');
    expect(screen.getByRole('alert')).toHaveTextContent('You are hungry. You should eat.');
    expect(statusValue('State')).toBe('Hungry');
    await user.keyboard('[Period]');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(statusValue('Turn')).toBe('3');

    // Weak stays until a key is pressed, and that key does nothing else.
    state.nutrition = 50;
    await user.keyboard('[Period]');
    expect(screen.getByRole('alert')).toHaveTextContent('You are weak with hunger. Eat soon, or you will start to pass out. Press any key.');
    expect(statusValue('Turn')).toBe('4');
    await user.keyboard('[Period]');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(statusValue('Turn')).toBe('4');
    await user.keyboard('[Period]');
    expect(statusValue('Turn')).toBe('5');
  });

  it('asks before praying, says whose altar is underfoot, and shows the god taken', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.level.altars.push({ x: 2, y: 1, god: 'morrowgast' });
    getPlayer(state).hp = 2;
    render(<App game={state} random={random} />);
    expect(statusValue('God')).toBe('None');
    await user.click(map());

    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('There is an altar to Morrowgast here.')).toBeInTheDocument();

    // A slip of the hand prays to nobody.
    await user.keyboard('p');
    expect(menu()).toHaveAccessibleName('Pray?');
    expect(menu()).toHaveTextContent('To pray here is to take Morrowgast as your god.');
    await user.keyboard('{Escape}');
    noMenu();
    expect(statusValue('Turn')).toBe('1');

    await user.keyboard('py');
    noMenu();
    expect(statusValue('God')).toBe('Morrowgast');
    expect(statusValue('Health')).toBe('24 of 24');
    // It is said in the log and over the map both.
    expect(screen.getByRole('list', { name: 'Messages' })).toHaveTextContent('Morrowgast, god of horror, takes you as a worshipper. The dead leave more behind');
    expect(screen.getByRole('alert')).toHaveTextContent('Morrowgast mends you');
    expect(statusValue('Turn')).toBe('4');
  });

  it('shows on an altar whether a thing dropped there is blessed or cursed, and offers remains there', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.level.altars.push({ x: 1, y: 1, god: 'aelthara' });
    state.faith = { god: 'aelthara', favour: 0, wait: 0 };
    giveItem(state, 'dagger', { blessing: 'blessed' });
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('da');
    expect(screen.getByText('An amber light flickers over it: it is blessed.')).toBeInTheDocument();
    await user.keyboard('w');
    expect(within(menu()).getByRole('button', { name: '1 blessed dagger' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.keyboard('o');
    noMenu();
    expect(screen.getByText('You have nothing to offer.')).toBeInTheDocument();
    placeItem(state, 'remains', 1, 1, { of: 'hollowRat', died: state.time });
    await user.keyboard('[Period]o');
    expect(menu()).toHaveAccessibleName('Offer which?');
    await user.keyboard('1');
    expect(screen.getByText('The remains are consumed in a flash of light. Aelthara is pleased.')).toBeInTheDocument();
  });

  it('puts a god\'s questions over the map until they are answered, and tells the ending chosen', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 4, 6);
    state.faith = { god: 'corvane', favour: 5, wait: 0 };
    placeItem(state, 'glyph', 4, 6);
    render(<App game={state} random={random} />);
    await user.click(map());

    // Taking the glyph in a god's good graces brings its offer, and nothing else can be done first.
    await user.keyboard('[Comma]');
    expect(menu()).toHaveAccessibleName('Corvane offers you a gift');
    await user.keyboard('{Escape}{ArrowLeft}');
    expect(menu()).toHaveAccessibleName('Corvane offers you a gift');
    expect(statusValue('Turn')).toBe('1');
    await user.keyboard('y');
    noMenu();
    expect(screen.getByRole('list', { name: 'Messages' })).toHaveTextContent('You give your word.');

    // One step from the way out, the god asks for it.
    await user.keyboard('{ArrowLeft}');
    expect(menu()).toHaveAccessibleName('Corvane asks for the glyph');
    await user.click(within(menu()).getByRole('button', { name: 'y give up the glyph' }));
    noMenu();
    expect(screen.getByRole('region', { name: 'The run is over' })).toHaveTextContent('You give the glyph to Corvane');
    expect(screen.getByRole('region', { name: 'Past runs' })).toHaveTextContent('Returned the glyph to Corvane');
  });

  it('names a god that kills the player without an article', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 3, 6);
    state.faith = { god: 'corvane', favour: 0, wait: 0, bargain: 'taken', standoff: 'asked' };
    giveItem(state, 'glyph');
    getPlayer(state).hp = 1;
    render(<App game={state} random={random} />);
    await user.click(map());
    await user.keyboard('n');
    expect(screen.getByRole('alert')).toHaveTextContent('Corvane comes to take it in person');
    expect(map().querySelector('.nh-boss')).toHaveAccessibleName('Corvane');
    for (let turn = 0; turn < 60 && screen.queryByText('You die.') == null; turn += 1) await user.keyboard('[Period]');
    expect(screen.getByRole('region', { name: 'The run is over' })).toHaveTextContent('Killed by Corvane on level 1');
  });

  it('looks through the pack in a menu, and closely at one thing, acting on it by its verb\'s key', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'shortSword', { tier: 2 });
    giveItem(state, 'pickaxe');
    placeItem(state, 'dagger', 1, 1);
    render(<App game={state} random={random} />);
    await user.click(map());

    await user.keyboard('i');
    expect(menu()).toHaveAccessibleName('Carrying');
    expect(menu()).toHaveTextContent('Weapons');
    expect(menu()).toHaveTextContent('Tools');
    expect(menu()).toHaveTextContent('On the floor');

    await user.keyboard('a');
    expect(menu()).toHaveAccessibleName('Rare short sword');
    expect(menu()).toHaveTextContent('It does 5 to 9 when it hits.');
    expect(within(menu()).getByRole('button', { name: 'w wield' })).toBeInTheDocument();
    expect(within(menu()).queryByRole('button', { name: 'q drink' })).not.toBeInTheDocument();
    expect(statusValue('Turn')).toBe('0');

    // Escape goes back to the pack, and again closes it.
    await user.keyboard('{Escape}');
    expect(menu()).toHaveAccessibleName('Carrying');
    await user.keyboard('aw');
    noMenu();
    expect(inUse()).toHaveTextContent('rare short sword (in hand)');

    // What lies underfoot can be looked at the same way, and picked up from there.
    await user.keyboard('i1');
    expect(menu()).toHaveAccessibleName('Dagger');
    await user.keyboard('[Comma]');
    noMenu();
    expect(screen.getByText('You pick up the dagger (c).')).toBeInTheDocument();

    await user.keyboard('i{Escape}');
    noMenu();
  });

  it('inspects what is in use from beside the map, without taking a turn', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.equipped.weapon = giveItem(state, 'shortSword', { tier: 2 }).id;
    render(<App game={state} random={random} />);
    const inspector = screen.getByRole('region', { name: 'Inspecting' });

    await user.click(screen.getByRole('button', { name: /rare short sword/ }));
    await user.click(screen.getByRole('button', { name: 'Inspect rare short sword' }));
    expect(inspector).toHaveTextContent('Rare short sword');
    expect(inspector).toHaveTextContent('It does 5 to 9 when it hits.');
    expect(statusValue('Turn')).toBe('0');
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
    expect(statusValue('Turn')).toBe('0');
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
    expect(String((kept?.time ?? 0) / 100)).toBe(statusValue('Turn'));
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
