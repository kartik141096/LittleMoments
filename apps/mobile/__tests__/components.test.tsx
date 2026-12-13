import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { TagChip } from '@/components/TagChip';

describe('Button', () => {
  it('calls onPress and exposes an accessible button', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save memory" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save memory' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while disabled or loading', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Save" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await rerender(<Button label="Save" onPress={onPress} loading />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});

describe('EmptyState', () => {
  it('renders a warm headline, message and one action', async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState
        title="Your first little moment is waiting"
        message="Capture a photo, a sound, or a few words about today."
        actionLabel="Capture a moment"
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Your first little moment is waiting')).toBeTruthy();
    expect(screen.getByText(/a few words about today/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Capture a moment' }));
    expect(onAction).toHaveBeenCalled();
  });

  it('omits the action when none is given', async () => {
    await render(<EmptyState title="Nothing here yet" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TagChip', () => {
  function Selectable() {
    const [selected, setSelected] = useState(false);
    return <TagChip label="Firsts" selected={selected} onPress={() => setSelected((s) => !s)} />;
  }

  it('toggles selection and reports it to accessibility', async () => {
    await render(<Selectable />);
    const chip = screen.getByRole('button', { name: 'Firsts' });
    expect(chip).not.toBeSelected();
    await fireEvent.press(chip);
    expect(screen.getByRole('button', { name: 'Firsts' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Firsts' }));
    expect(screen.getByRole('button', { name: 'Firsts' })).not.toBeSelected();
  });
});
