import type { ChangeEvent, ReactNode } from 'react';
import type { DisplaySettings } from '../../display';
import { godNames, roleNames } from '../../palette';
import { raceGlyphs, raceNames } from '../../races';
import styles from './Display.module.scss';

type DisplayProps = {
  settings: DisplaySettings;
  onChange: (settings: DisplaySettings) => void;
};

type ChoiceProps<Value extends string> = {
  label: string;
  value: Value;
  choices: readonly (readonly [Value, string])[];
  onChange: (value: Value) => void;
};

const Choice = <Value extends string>({ label, value, choices, onChange }: ChoiceProps<Value>): ReactNode => (
  <label className={styles.choice}>
    <span className={styles.label}>{label}</span>
    <select value={value} onChange={(event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value as Value)}>
      {choices.map(([choice, text]) => (
        <option key={choice} value={choice}>{text}</option>
      ))}
    </select>
  </label>
);

/** The display settings, with stand-ins for the role, god, and state the game doesn't have yet. */
export const Display = ({ settings, onChange }: DisplayProps) => {
  const set = <Key extends keyof DisplaySettings>(key: Key) => (value: DisplaySettings[Key]) =>
    onChange({ ...settings, [key]: value });
  const in3d = settings.renderer === '3d';

  return (
    <section className={styles.display} aria-label='Display'>
      <Choice
        label='View'
        value={settings.renderer}
        choices={[['3d', '3D'], ['text', 'Plain text']]}
        onChange={set('renderer')}
      />
      <Choice
        label='Colour vision'
        value={settings.vision}
        choices={[['full', 'Full'], ['protanopia', 'Protanopia'], ['deuteranopia', 'Deuteranopia'], ['tritanopia', 'Tritanopia']]}
        onChange={set('vision')}
      />
      {in3d && (
        <>
          <Choice
            label='Race'
            value={settings.race}
            choices={raceNames.map((name) => [name, `${name} (${raceGlyphs[name]})`] as const)}
            onChange={set('race')}
          />
          <Choice
            label='Role'
            value={settings.role}
            choices={roleNames.map((name) => [name, name] as const)}
            onChange={set('role')}
          />
          <Choice
            label='God'
            value={settings.god}
            choices={godNames.map((name) => [name, name] as const)}
            onChange={set('god')}
          />
          <Choice
            label='Ground'
            value={settings.ground}
            choices={[['paper', 'The void (paper)'], ['dark', 'A branch (dark)']]}
            onChange={set('ground')}
          />
          <Choice
            label='Lookalikes'
            value={String(settings.lookalikes)}
            choices={[['0', 'None'], ['6', '6'], ['20', '20']]}
            onChange={(value) => set('lookalikes')(Number(value))}
          />
          <label className={styles.choice}>
            <input
              type='checkbox'
              checked={settings.invisible}
              onChange={(event) => set('invisible')(event.target.checked)}
            />
            <span className={styles.label}>Invisible</span>
          </label>
        </>
      )}
    </section>
  );
};
