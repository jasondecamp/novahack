import classNames from 'classnames';
import { useState } from 'react';
import {
  attributeNames, attributeRange, pointsPlaced, pointsToPlace, raceIds, races, roleIds, roles, startingAttributes, traits,
} from '../../../engine';
import type { AttributeName, Character } from '../../../engine';
import { offeredName } from '../../names';
import { roleColours } from '../../palette';
import styles from './Creation.module.scss';

type CreationProps = {
  /** A number from 0 up to but not including 1, different each time it is asked for. */
  random: () => number;
  onStart: (character: Character) => void;
};

const portraits = [
  { label: 'First', sex: 'f' }, { label: 'Second', sex: 'f' }, { label: 'Third', sex: 'f' },
  { label: 'Fourth', sex: 'm' }, { label: 'Fifth', sex: 'm' }, { label: 'Sixth', sex: 'm' },
] as const;

/**
 * Where a run begins: the player chooses a race, a role, and a portrait,
 * places their attribute points, and may name the character.
 */
export const Creation = ({ random, onStart }: CreationProps) => {
  const [offered] = useState(() => offeredName(random()));
  const [character, setCharacter] = useState<Character>({
    name: '', race: 'human', role: 'vanguard', placed: {}, portrait: 0,
  });
  const attributes = startingAttributes(character);
  const left = pointsToPlace - pointsPlaced(character.placed);
  const race = races[character.race];
  const role = roles[character.role];
  const colours = roleColours[role.name].paper;

  const place = (name: AttributeName, by: number) => {
    const placed = { ...character.placed, [name]: Math.max(0, (character.placed[name] ?? 0) + by) };
    setCharacter({ ...character, placed });
  };

  // Places every point at random, one at a time, on whatever still has room.
  const roll = () => {
    let rolled: Character = { ...character, placed: {} };
    for (let point = 0; point < pointsToPlace; point += 1) {
      const scores = startingAttributes(rolled);
      const open = attributeNames.filter((name) => scores[name] < attributeRange.most);
      const name = open[Math.floor(random() * open.length)];
      if (name == null) break;
      rolled = { ...rolled, placed: { ...rolled.placed, [name]: (rolled.placed[name] ?? 0) + 1 } };
    }
    setCharacter(rolled);
  };

  return (
    <form
      className={styles.creation}
      aria-label='Create a character'
      onSubmit={(event) => {
        event.preventDefault();
        onStart({ ...character, name: character.name.trim() === '' ? offered : character.name.trim() });
      }}
    >
      <h2 className={styles.heading}>Who goes down?</h2>

      <fieldset className={styles.group}>
        <legend>Race</legend>
        <div className={styles.choices}>
          {raceIds.map((id) => (
            <label key={id} className={classNames(styles.choice, character.race === id && styles.chosen)}>
              <input
                type='radio'
                name='race'
                checked={character.race === id}
                onChange={() => setCharacter({ ...character, race: id, placed: {} })}
              />
              <span className={styles.glyph}>{races[id].glyph}</span>
              <span>{races[id].name}</span>
            </label>
          ))}
        </div>
        <p className={styles.note}>{race.description}</p>
        <ul className={styles.traits}>
          {race.traits.map((trait) => (
            <li key={trait}><strong>{traits[trait].name}.</strong> {traits[trait].note}</li>
          ))}
        </ul>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Role</legend>
        <div className={styles.choices}>
          {roleIds.map((id) => (
            <label key={id} className={classNames(styles.choice, character.role === id && styles.chosen)}>
              <input
                type='radio'
                name='role'
                checked={character.role === id}
                onChange={() => setCharacter({ ...character, role: id, placed: {} })}
              />
              <span>{roles[id].name}</span>
            </label>
          ))}
        </div>
        <p className={styles.note}>{role.description}</p>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Portrait</legend>
        <div className={styles.choices}>
          {portraits.map((portrait, index) => (
            <label key={portrait.label} className={classNames(styles.portrait, character.portrait === index && styles.chosen)}>
              <input
                type='radio'
                name='portrait'
                aria-label={`${portrait.label} portrait`}
                checked={character.portrait === index}
                onChange={() => setCharacter({ ...character, portrait: index })}
              />
              {/* A frame where the artwork will go (docs/PORTRAITS.md). */}
              <span className={styles.frame} style={{ color: colours.fill, borderColor: colours.outline }}>
                {race.glyph}
              </span>
            </label>
          ))}
        </div>
        <p className={styles.note}>The portraits have not been drawn yet. These frames stand in for them.</p>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Attributes</legend>
        <p className={styles.note} role='status'>
          {left === 0 ? 'Every point is placed.' : `${left} of ${pointsToPlace} points left to place.`}
        </p>
        <ul className={styles.attributes}>
          {attributeNames.map((name) => (
            <li key={name} className={styles.attribute}>
              <span className={styles.name}>{name}</span>
              <button
                type='button'
                aria-label={`Lower ${name}`}
                disabled={(character.placed[name] ?? 0) <= 0}
                onClick={() => place(name, -1)}
              >
                −
              </button>
              <output className={styles.score} aria-label={name}>{attributes[name]}</output>
              <button
                type='button'
                aria-label={`Raise ${name}`}
                disabled={left <= 0 || attributes[name] >= attributeRange.most}
                onClick={() => place(name, 1)}
              >
                +
              </button>
            </li>
          ))}
        </ul>
        <button type='button' className={styles.roll} onClick={roll}>Roll</button>
      </fieldset>

      <label className={styles.nameField}>
        <span>Name</span>
        <input
          type='text'
          value={character.name}
          placeholder={offered}
          maxLength={24}
          onChange={(event) => setCharacter({ ...character, name: event.target.value })}
        />
      </label>

      <button type='submit' className={styles.start}>Go down</button>
    </form>
  );
};
