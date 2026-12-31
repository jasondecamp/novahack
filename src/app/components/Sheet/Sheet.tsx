import classNames from 'classnames';
import { useState } from 'react';
import { attributeNames, attributeRange, races, roles, skills, traits } from '../../../engine';
import { useGameSnapshot, useGameStore } from '../../GameContext';
import styles from './Sheet.module.scss';

/**
 * Who the player is, and how they are: their name, what they are, and their
 * health, always. The rest of what they have become (attributes, skills,
 * traits) opens on request, and says so when there are points to spend.
 */
export const Sheet = () => {
  const store = useGameStore();
  const snapshot = useGameSnapshot();
  const [open, setOpen] = useState(false);
  const { character, attributes, attributePoints, skillPoints, ending, hp, maxHp } = snapshot;
  const playing = ending == null;
  const points = attributePoints + skillPoints;

  return (
    <section className={styles.sheet} aria-label='Character'>
      <h2 className={styles.heading}>{character.name}</h2>
      <p className={styles.line}>
        {races[character.race].name} {roles[character.role].name}, level {snapshot.level}
        {snapshot.cheated && ' (cheat mode)'}
      </p>
      <div className={styles.health}>
        <span>Health {hp} of {maxHp}</span>
        <meter className={styles.meter} min={0} max={maxHp} low={maxHp / 4} value={hp} aria-label='Health' />
      </div>
      <button type='button' className={styles.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide details' : 'Details'}
        {points > 0 && ` (${points} ${points === 1 ? 'point' : 'points'} to spend)`}
      </button>

      {open && (
        <>
          <p className={styles.line}>
            Experience {snapshot.experience.have} of {snapshot.experience.need}. Blows do {snapshot.damage[0]} to {snapshot.damage[1]}.
          </p>

          <h3 className={styles.subheading}>
            Attributes{attributePoints > 0 && ` (${attributePoints} to place)`}
          </h3>
          <ul className={styles.list}>
            {attributeNames.map((name) => (
              <li key={name} className={styles.row}>
                <span className={classNames(styles.name, styles.attribute)}>{name}</span>
                <span>{attributes[name]}</span>
                {playing && attributePoints > 0 && attributes[name] < attributeRange.most && (
                  <button type='button' aria-label={`Raise ${name}`} onClick={() => store.dispatch({ type: 'raise', attribute: name })}>
                    +
                  </button>
                )}
              </li>
            ))}
          </ul>

          <h3 className={styles.subheading}>
            Skills{skillPoints > 0 && ` (${skillPoints} to spend)`}
          </h3>
          <ul className={styles.list}>
            {snapshot.skills.map((skill) => (
              <li key={skill.id} className={styles.row}>
                <span className={styles.name}>{skills[skill.id]}</span>
                <span>{skill.rank}{skill.rank === skill.cap ? ' (as far as it goes)' : ''}</span>
                {skill.rank !== skill.cap && (
                  <progress
                    className={styles.progress}
                    value={skill.progress}
                    aria-label={`${skills[skill.id]}: use toward the next rank`}
                  />
                )}
                {playing && skill.canAdvance && (
                  <button
                    type='button'
                    aria-label={`Advance ${skills[skill.id]}`}
                    onClick={() => store.dispatch({ type: 'advance', skill: skill.id })}
                  >
                    Advance
                  </button>
                )}
              </li>
            ))}
          </ul>

          <h3 className={styles.subheading}>Traits</h3>
          <ul className={styles.list}>
            {snapshot.traits.map((trait) => (
              <li key={trait} title={traits[trait].note}>{traits[trait].name}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
