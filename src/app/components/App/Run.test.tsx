import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createGame, defaultCharacter, getPlayer } from '../../../engine';
import { addCreature, giveItem, testRoom, withLevel } from '../../../test/withLevel';
import { readRecords } from '../../records';
import { App } from './App';

const map = () => screen.getByRole('application', { name: 'Dungeon map' });
const statusValue = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
const sheet = () => screen.getByRole('region', { name: 'Character' });
const openDetails = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(within(sheet()).getByRole('button', { name: /^Details/ }));
const score = (name: string) => screen.getByRole('status', { name }).textContent;

// The shell's randomness, played back in order and then held at the last value.
const sequence = (...values: number[]) => {
  let next = 0;
  return () => {
    const value = values[Math.min(next, values.length - 1)] ?? 0;
    next += 1;
    return value;
  };
};

describe('making a character', () => {
  beforeEach(() => window.localStorage.clear());

  it('begins a visit with no saved game by asking who goes down', () => {
    render(<App random={sequence(0)} />);
    expect(screen.getByRole('form', { name: 'Create a character' })).toBeInTheDocument();
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Human/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Vanguard' })).toBeChecked();
    expect(screen.getByText('None yet.')).toBeInTheDocument();
  });

  it('shows what a race and a role bring, and the attributes they start from', async () => {
    const user = userEvent.setup();
    render(<App random={sequence(0)} />);
    expect(score('strength')).toBe('12');
    await user.click(screen.getByRole('radio', { name: /Automaton/ }));
    await user.click(screen.getByRole('radio', { name: 'Sneak' }));
    expect(screen.getByText('A clockwork person, sturdy and slow to mend.')).toBeInTheDocument();
    expect(screen.getByText('Sturdy.')).toBeInTheDocument();
    expect(score('strength')).toBe('11');
    expect(score('dexterity')).toBe('10');
    expect(score('constitution')).toBe('12');
  });

  it('lets the player place six points by hand, and take them back', async () => {
    const user = userEvent.setup();
    render(<App random={sequence(0)} />);
    expect(screen.getByText('6 of 6 points left to place.')).toBeInTheDocument();
    for (let point = 0; point < 6; point += 1) await user.click(screen.getByRole('button', { name: 'Raise dexterity' }));
    expect(score('dexterity')).toBe('16');
    expect(screen.getByText('Every point is placed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Raise strength' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Lower dexterity' }));
    expect(screen.getByText('1 of 6 points left to place.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lower strength' })).toBeDisabled();
  });

  it('rolls the points at random, and again', async () => {
    const user = userEvent.setup();
    // The first value offers a name; the rest place points.
    render(<App random={sequence(0, 0, 0, 0, 0.99, 0.99, 0.99)} />);
    await user.click(screen.getByRole('button', { name: 'Roll' }));
    expect(score('strength')).toBe('15');
    expect(score('charisma')).toBe('13');
    expect(screen.getByText('Every point is placed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Roll' }));
    expect(score('charisma')).toBe('16');
    expect(score('strength')).toBe('12');
  });

  it('starts the run with the character as made, under the name given or the one offered', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App seed={5} random={sequence(0.5)} />);
    await user.click(screen.getByRole('radio', { name: /Xeno/ }));
    await user.click(screen.getByRole('radio', { name: 'Sneak' }));
    await user.click(screen.getByRole('radio', { name: 'Fifth portrait' }));
    await user.click(screen.getByRole('button', { name: 'Raise dexterity' }));
    await user.type(screen.getByLabelText('Name'), '  Vesper Lane ');
    await user.click(screen.getByRole('button', { name: 'Go down' }));

    expect(sheet()).toHaveTextContent('Vesper Lane');
    expect(sheet()).toHaveTextContent('Xeno Sneak, level 1');
    expect(statusValue('Health')).toMatch(/^\d+ of \d+$/);
    expect(within(sheet()).queryByText('Far sight')).not.toBeInTheDocument();
    await openDetails(user);
    expect(within(sheet()).getByText('Far sight')).toBeInTheDocument();
    expect(statusValue('Seed')).toBe('5');
    expect(map().querySelector('.nh-player')).toHaveTextContent('X');
    expect(screen.getByRole('region', { name: 'In use' })).toHaveTextContent('dagger (in hand)');
    unmount();

    render(<App seed={5} random={sequence(0.5)} />);
    await user.click(screen.getByRole('button', { name: 'Go down' }));
    expect(sheet()).toHaveTextContent('Marrow');
    expect(sheet()).toHaveTextContent('Human Vanguard, level 1');
  });
});

describe('the character sheet', () => {
  beforeEach(() => window.localStorage.clear());

  it('shows what the player fights with, as changed by what they hold and wear', () => {
    const bare = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    const { unmount } = render(<App game={bare} random={sequence(0)} />);
    expect(sheet()).toHaveTextContent(/Damage\s*1 to 4/);
    expect(sheet()).toHaveTextContent(/Accuracy\s*2/);
    expect(sheet()).toHaveTextContent(/Defence\s*2/);
    unmount();

    const armed = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    armed.equipped = { weapon: giveItem(armed, 'mace').id, armour: giveItem(armed, 'mailShirt', { tier: 1 }).id };
    render(<App game={armed} random={sequence(0)} />);
    expect(sheet()).toHaveTextContent(/Damage\s*3 to 9/);
    // A weapon in unskilled hands is clumsy.
    expect(sheet()).toHaveTextContent(/Accuracy\s*0/);
    expect(sheet()).toHaveTextContent(/Defence\s*6/);
  });

  it('does not call a skill point spendable while no skill has been used enough', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.growth.skillPoints = 2;
    state.growth.skills.armour = 3;
    render(<App game={state} random={sequence(0)} />);
    expect(within(sheet()).getByRole('button', { name: 'Details' })).toBeInTheDocument();
    await openDetails(user);
    expect(sheet()).toHaveTextContent('Skills (2 points kept: no skill is ready yet)');
    // A skill at its cap says so in a word, in the room its bar would take.
    expect(within(sheet()).getByTitle('As far as your role takes this skill.')).toHaveTextContent('most');
    expect(sheet()).not.toHaveTextContent('as far as it goes');
  });

  it('lists what is in use beside the map, and counts the rest', () => {
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'blastingCharge');
    state.equipped = { weapon: giveItem(state, 'mace').id };
    giveItem(state, 'blastingCharge');
    giveItem(state, 'blastingCharge');
    render(<App game={state} random={sequence(0)} />);
    const inUse = screen.getByRole('region', { name: 'In use' });
    const rows = within(inUse).getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual(['bmace (in hand)']);
    // Like things go under one letter, so three charges are one more thing in the pack.
    expect(inUse).toHaveTextContent('1 more in the pack.');
  });

  it('says so when a cursed thing is taken up, and not for each thing a dying creature leaves', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    giveItem(state, 'mace', { blessing: 'cursed' });
    const knight = addCreature(state, 'hollowKnight', 2, 1);
    knight.hp = 1;
    knight.carrying = [{ id: 900, kind: 'dagger', tier: 0, blessing: 'uncursed', x: 0, y: 0 }];
    getPlayer(state).hp = 999;
    state.growth.attributes.dexterity = 18;
    render(<App game={state} random={sequence(0)} />);
    map().focus();
    await user.keyboard('wa');
    expect(screen.getByText(/The mace fuses to your hand\. It is cursed/)).toBeInTheDocument();
    for (let blow = 0; blow < 40 && state.actors.includes(knight); blow += 1) await user.keyboard('{ArrowRight}');
    expect(state.items.some((item) => item.id === 900)).toBe(true);
    expect(screen.queryByText(/It leaves/)).not.toBeInTheDocument();
  });

  it('offers points to spend only when there are points, and spends them', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 1, 1);
    state.growth.attributePoints = 1;
    state.growth.skillPoints = 1;
    state.growth.training.blades = 30;
    render(<App game={state} random={sequence(0)} />);
    // Health is always in view; the rest opens on request, and says when there is something to spend.
    expect(statusValue('Health')).toBe('24 of 24');
    expect(within(sheet()).getByRole('meter', { name: 'Health' })).toHaveAttribute('aria-valuenow', '24');
    expect(sheet()).not.toHaveTextContent('Attributes');
    expect(within(sheet()).getByRole('button', { name: 'Details (2 points to spend)' })).toHaveAttribute('aria-expanded', 'false');
    await openDetails(user);
    expect(sheet()).toHaveTextContent('Attributes (1 to place)');
    expect(sheet()).toHaveTextContent('Skills (1 to spend)');
    expect(within(sheet()).queryByRole('button', { name: 'Advance Stealth' })).not.toBeInTheDocument();

    await user.click(within(sheet()).getByRole('button', { name: 'Advance Blades' }));
    expect(screen.getByText('You are now basic with blades.')).toBeInTheDocument();
    expect(within(sheet()).queryByRole('button', { name: 'Advance Blades' })).not.toBeInTheDocument();

    await user.click(within(sheet()).getByRole('button', { name: 'Raise strength' }));
    expect(screen.getByText('Your strength is now 11.')).toBeInTheDocument();
    expect(within(sheet()).queryByRole('button', { name: 'Raise strength' })).not.toBeInTheDocument();
    expect(statusValue('Turn')).toBe('0');
    expect(within(sheet()).getByRole('button', { name: 'Hide details' })).toBeInTheDocument();
  });
});

describe('giving a run up', () => {
  beforeEach(() => window.localStorage.clear());

  it('asks first, and can be thought better of', async () => {
    const user = userEvent.setup();
    render(<App game={withLevel(createGame({ seed: 5 }), testRoom, 1, 1)} random={sequence(0)} />);
    await user.click(screen.getByRole('button', { name: 'End this run…' }));
    expect(screen.getByRole('alertdialog', { name: 'End this run' })).toHaveTextContent('recorded as given up');
    await user.click(screen.getByRole('button', { name: 'Keep playing' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(map()).toBeInTheDocument();
    expect(readRecords()).toEqual([]);
  });

  it('ends the run, records it as given up, keeps no save, and asks who goes down next', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5, character: { ...defaultCharacter, name: 'Rook' } }), testRoom, 1, 1);
    render(<App game={state} random={sequence(0)} />);
    await user.click(screen.getByRole('button', { name: 'End this run…' }));
    await user.click(screen.getByRole('button', { name: 'End the run' }));

    expect(screen.getByRole('form', { name: 'Create a character' })).toBeInTheDocument();
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
    expect(readRecords()).toEqual([expect.objectContaining({ name: 'Rook', ending: 'Gave up on level 1', won: false })]);
    expect(screen.getByRole('region', { name: 'Past runs' })).toHaveTextContent('Gave up on level 1');
    window.dispatchEvent(new Event('pagehide'));
    expect(window.localStorage.getItem('novahack.save')).toBeNull();
  });

  it('is not offered once a run has ended by itself', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 2, 6);
    giveItem(state, 'glyph');
    render(<App game={state} random={sequence(0)} />);
    await user.click(map());
    await user.keyboard('{Shift>}[Comma]{/Shift}');
    expect(screen.queryByRole('button', { name: 'End this run…' })).not.toBeInTheDocument();
  });
});

describe('the end of a run', () => {
  beforeEach(() => window.localStorage.clear());

  const dying = () => {
    const state = withLevel(createGame({ seed: 5, character: { ...defaultCharacter, name: 'Wren' } }), testRoom, 1, 1);
    getPlayer(state).hp = 1;
    addCreature(state, 'spectre', 2, 1);
    return state;
  };
  const die = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(map());
    for (let turn = 0; turn < 40 && screen.queryByText('You die.') == null; turn += 1) await user.keyboard('[Period]');
  };

  it('records a death, once, with who died and how', async () => {
    const user = userEvent.setup();
    render(<App game={dying()} random={sequence(0)} />);
    await die(user);
    await user.click(map());
    await user.keyboard('[Period][Period]');
    expect(readRecords()).toEqual([
      expect.objectContaining({
        name: 'Wren', race: 'Human', role: 'Vanguard', ending: 'Killed by a spectre on level 1', won: false, cheated: false, seed: 5,
      }),
    ]);
    expect(screen.getByRole('region', { name: 'Past runs' })).toHaveTextContent('Wren, Human Vanguard, level 1');
  });

  it('offers cheat mode at death, says what it costs, and can be declined', async () => {
    const user = userEvent.setup();
    render(<App game={dying()} random={sequence(0)} />);
    expect(screen.queryByRole('button', { name: /Restart this level/ })).not.toBeInTheDocument();
    await die(user);
    await user.click(screen.getByRole('button', { name: /Restart this level/ }));
    expect(screen.getByRole('alertdialog', { name: 'Cheat mode' })).toHaveTextContent('marked as a cheat for good');
    await user.click(screen.getByRole('button', { name: 'No, stay dead' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('You die.')).toBeInTheDocument();
  });

  it('restarts the level as it was on arriving, and marks the run for good', async () => {
    const user = userEvent.setup();
    render(<App game={dying()} random={sequence(0)} />);
    await die(user);
    await user.click(screen.getByRole('button', { name: /Restart this level/ }));
    await user.click(screen.getByRole('button', { name: 'Restart the level and mark this run' }));

    expect(screen.queryByText('You die.')).not.toBeInTheDocument();
    expect(statusValue('Health')).toBe('1 of 24');
    expect(statusValue('Turn')).toBe('0');
    expect(sheet()).toHaveTextContent('(cheat mode)');

    // Dying again records a second run, marked, and a marked run stays marked.
    await die(user);
    expect(screen.getByRole('region', { name: 'The run is over' })).toHaveTextContent('This run used cheat mode.');
    expect(readRecords().map((record) => record.cheated)).toEqual([true, false]);
    expect(screen.getAllByText('Cheat mode').length).toBeGreaterThan(0);
  });

  it('records an escape with the glyph as a win, and offers no cheat', async () => {
    const user = userEvent.setup();
    const state = withLevel(createGame({ seed: 5 }), testRoom, 2, 6);
    giveItem(state, 'glyph');
    render(<App game={state} random={sequence(0)} />);
    expect(statusValue('State')).toBe('Carrying the glyph');
    await user.click(map());
    await user.keyboard('{Shift>}[Comma]{/Shift}');
    expect(screen.getByText('You climb out into the light, the glyph still in your hand.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'The run is over' })).toHaveTextContent('You find that you can no longer be written');
    expect(screen.queryByRole('button', { name: /Restart this level/ })).not.toBeInTheDocument();
    expect(readRecords()[0]).toMatchObject({ ending: 'Kept the glyph, and rose to godhood', won: true });
  });
});
