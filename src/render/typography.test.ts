// @vitest-environment node
import { createGame, getPlayer } from '../engine';
import { addCreature, testRoom, withLevel } from '../test/withLevel';
import { actorType, itemType } from './typography';

const inRoom = () => withLevel(createGame({ seed: 1 }), testRoom, 1, 1);

describe('actorType', () => {
  it('sets a creature the same however hurt it is and whether or not it has noticed the player', () => {
    const state = inRoom();
    const bug = addCreature(state, 'voidbug', 3, 1);
    const whole = actorType(state, bug);
    bug.hp = 1;
    bug.aware = false;
    expect(actorType(state, bug)).toEqual(whole);
    expect(whole).toEqual({ weight: 600, look: 'plain', faded: false });
  });

  it('fades a creature that sleeps, until it wakes', () => {
    const state = inRoom();
    const bug = addCreature(state, 'voidbug', 3, 1);
    expect(actorType(state, bug).faded).toBe(false);
    bug.asleep = true;
    expect(actorType(state, bug).faded).toBe(true);
  });

  it('draws each kind as its kind is: hollow, spectral, ink, or plain', () => {
    const state = inRoom();
    const lookOf = (kind: Parameters<typeof addCreature>[1]) => actorType(state, addCreature(state, kind, 3, 3)).look;
    expect(lookOf('voidbug')).toBe('plain');
    expect(lookOf('hollowKnight')).toBe('hollow');
    expect(lookOf('spectre')).toBe('spectral');
    expect(lookOf('atrament')).toBe('ink');
  });

  it('keeps a thing of ink at its heaviest however hurt it is', () => {
    const state = inRoom();
    const atrament = addCreature(state, 'atrament', 3, 1);
    atrament.hp = 1;
    expect(actorType(state, atrament).weight).toBe(800);
  });

  it('sets the player heavier than a creature, whatever their health or haste', () => {
    const state = inRoom();
    const player = getPlayer(state);
    expect(actorType(state, player)).toEqual({ weight: 800, look: 'plain' });
    player.hp = 4;
    state.effects.quickUntil = 500;
    expect(actorType(state, player)).toEqual({ weight: 800, look: 'plain' });
  });
});

describe('itemType', () => {
  it('sets a thing heavier the better its quality, from 100 to 800', () => {
    const weightOf = (tier: number) => itemType({ tier }).weight;
    expect([-4, -3, -1, 0, 1, 4].map(weightOf)).toEqual([100, 100, 300, 400, 500, 800]);
  });
});
