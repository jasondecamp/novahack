import classNames from 'classnames';
import { Fragment, useState } from 'react';
import { attributeNames, attributeRange, gods, races, roles, skills, traits } from '../../../engine';
import { useGameSnapshot, useGameStore } from '../../GameContext';
import styles from './Sheet.module.scss';

// Which states are to the player's good and which to their harm. The rest are neither.
const tones: Record<string, string | undefined> = {
  Quick: styles.good,
  Slow: styles.bad,
  Held: styles.bad,
  Hungry: styles.bad,
  Weak: styles.bad,
  Fainting: styles.bad,
};

/**
 * Who the player is, and how they are: their name, what they are, and their
 * health, always, with the states they are in, the three numbers they fight
 * by, so that changing what they hold or wear shows at once, and where and
 * when they are. A state pulses for a moment when it comes on, so that it is
 * not missed: green if it is to their good, red if to their harm. The rest of what they have become (attributes, skills,
 * traits) opens on request, and says so when there is a point that can be
 * spent now: a skill point waits until some skill has been used enough.
 */
export const Sheet = () => {
  const store = useGameStore();
  const snapshot = useGameSnapshot();
  const [open, setOpen] = useState(false);
  const { character, attributes, attributePoints, skillPoints, ending, hp, maxHp, hunger } = snapshot;
  const share = maxHp > 0 ? Math.min(1, Math.max(0, hp / maxHp)) : 0;
  const states = snapshot.holdsGlyph ? ['Carrying the glyph', ...snapshot.states] : snapshot.states;
  // Going hungry is set apart from the other states, and the worse it is the more so.
  const want = hunger === 'hungry' ? styles.warning : styles.danger;
  const wants: readonly string[] = ['Hungry', 'Weak', 'Fainting'];
  const playing = ending == null;
  const ready = snapshot.skills.filter((skill) => skill.canAdvance).length;
  const canRaise = attributeNames.some((name) => attributes[name] < attributeRange.most);
  // Only what can be spent this moment is worth calling the player over for.
  const points = (canRaise ? attributePoints : 0) + Math.min(skillPoints, ready);
  let skillNote = '';
  if (skillPoints > 0) {
    skillNote = ready > 0
      ? ` (${skillPoints} to spend)`
      : ` (${skillPoints} ${skillPoints === 1 ? 'point' : 'points'} kept: no skill is ready yet)`;
  }

  return (
    <section className={styles.sheet} aria-label='Character'>
      <h2 className={styles.heading}>{character.name}</h2>
      <p className={styles.line}>
        {races[character.race].name} {roles[character.role].name}, level {snapshot.level}
        {snapshot.cheated && ' (cheat mode)'}
      </p>
      <dl className={styles.health}>
        <div className={styles.pair}>
          <dt>Health</dt>
          <dd>{hp} of {maxHp}</dd>
        </div>
        {/* A plain rectangle, filled as far as there is health left, as the bars over the map are. The one sanctioned inline style here is how far. */}
        <div
          className={classNames(styles.meter, share <= 0.25 ? styles.poor : share <= 0.5 && styles.fair)}
          role='meter'
          aria-label='Health'
          aria-valuemin={0}
          aria-valuemax={maxHp}
          aria-valuenow={hp}
        >
          <div className={styles.fill} style={{ width: `${share * 100}%` }} />
        </div>
        {states.length > 0 && (
          <div className={styles.pair}>
            <dt>State</dt>
            <dd>
              {/* Each is keyed by its name, so one that comes on is a new element and its pulse runs. */}
              {states.map((state, index) => (
                <Fragment key={state}>
                  {index > 0 && ', '}
                  <span className={classNames(styles.state, tones[state], wants.includes(state) && want)}>{state}</span>
                </Fragment>
              ))}
            </dd>
          </div>
        )}
      </dl>
      <dl className={styles.fighting}>
        <div className={styles.figure}>
          <dt>Damage</dt>
          <dd>{snapshot.damage[0]} to {snapshot.damage[1]}</dd>
        </div>
        <div className={styles.figure} title='Each point is 5% more of your blows landing.'>
          <dt>Accuracy</dt>
          <dd>{snapshot.accuracy}</dd>
        </div>
        <div className={styles.figure} title='Each point is 5% fewer blows landing on you.'>
          <dt>Defence</dt>
          <dd>{snapshot.defence}</dd>
        </div>
      </dl>
      <dl className={styles.where}>
        <div className={styles.pair}>
          <dt>God</dt>
          <dd>{snapshot.god == null ? 'None' : gods[snapshot.god].name}</dd>
        </div>
        <div className={styles.pair}>
          <dt>Depth</dt>
          <dd>{snapshot.depth}</dd>
        </div>
        <div className={styles.pair}>
          <dt>Kills</dt>
          <dd>{snapshot.kills}</dd>
        </div>
        <div className={styles.pair}>
          <dt>Turn</dt>
          <dd>{Math.floor(snapshot.time / 100)}</dd>
        </div>
      </dl>
      <button type='button' className={styles.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide details' : 'Details'}
        {points > 0 && ` (${points} ${points === 1 ? 'point' : 'points'} to spend)`}
      </button>

      {open && (
        <>
          <p className={styles.line}>
            Experience {snapshot.experience.have} of {snapshot.experience.need}.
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

          <h3 className={styles.subheading} title='A skill can be advanced once it has been used enough to fill its bar.'>
            Skills{skillNote}
          </h3>
          <ul className={styles.list}>
            {snapshot.skills.map((skill) => (
              <li key={skill.id} className={styles.row}>
                <span className={styles.name}>{skills[skill.id]}</span>
                <span>{skill.rank}</span>
                {skill.rank === skill.cap ? (
                  <span className={styles.capped} title='As far as your role takes this skill.'>most</span>
                ) : (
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
