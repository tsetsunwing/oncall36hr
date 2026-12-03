import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETUP } from '@/ui/mock/outerMock';
import { SetupScreen } from './SetupScreen';
import { DoctorRoundScreen } from './DoctorRoundScreen';

afterEach(() => cleanup());

describe('Outer screens', () => {
  it('SetupScreen renders shift ONCALL and start CTA', () => {
    render(
      <SetupScreen
        draft={DEFAULT_SETUP}
        onDraftChange={vi.fn()}
        onOpenSaves={vi.fn()}
        onOpenSettings={vi.fn()}
        onStart={vi.fn()}
      />,
    );
    expect(screen.getByTestId('outer-setup-screen')).toBeTruthy();
    expect(screen.getByTestId('outer-setup-start')).toBeTruthy();
  });

  it('DoctorRoundScreen submits MCQ to verdict', async () => {
    const user = userEvent.setup();
    render(<DoctorRoundScreen />);
    const row = screen.getByRole('button', { name: /A\./ });
    await user.click(row);
    await user.click(screen.getByTestId('outer-round-submit'));
    expect(screen.getByTestId('outer-round-verdict')).toBeTruthy();
  });
});
