import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { defaultDisplay } from '../../display';
import type { DisplaySettings } from '../../display';
import { Display } from './Display';

const setup = () => {
  let current: DisplaySettings = defaultDisplay;
  const Harness = () => {
    const [settings, setSettings] = useState(current);
    current = settings;
    return <Display settings={settings} onChange={setSettings} />;
  };
  render(<Harness />);
  return { user: userEvent.setup(), settings: () => current };
};

describe('Display', () => {
  it('changes one setting at a time', async () => {
    const { user, settings } = setup();
    await user.selectOptions(screen.getByLabelText('Race'), 'Draconian (D)');
    await user.selectOptions(screen.getByLabelText('Role'), 'Breacher');
    await user.selectOptions(screen.getByLabelText('God'), 'Zenaris');
    await user.selectOptions(screen.getByLabelText('Lookalikes'), '20');
    await user.click(screen.getByLabelText('Invisible'));
    expect(settings()).toEqual({
      ...defaultDisplay, race: 'Draconian', role: 'Breacher', god: 'Zenaris', lookalikes: 20, invisible: true,
    });
  });

  it('offers the stand-ins only in the 3D view', async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByLabelText('View'), 'Plain text');
    expect(screen.queryByLabelText('Role')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Colour vision')).toBeInTheDocument();
  });
});
