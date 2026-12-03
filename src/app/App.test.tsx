import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ui } from '@/i18n';
import { SETTINGS_STORAGE_KEY } from '@/storage';
import { App } from './App';
import { parseRoute } from './router';

beforeEach(() => {
  window.location.hash = '#/';
});
afterEach(() => {
  window.location.hash = '';
});

describe('App (M0 gate)', () => {
  it('blocks the game without a key, even when navigating straight to #/game', async () => {
    window.location.hash = '#/game';
    render(<App />);
    expect(await screen.findByRole('button', { name: ui.start.startButton })).toBeDisabled();
    expect(screen.queryByTestId('game-screen')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(window.location.hash).toBe('#/');
    });
  });

  it('lets the player start after saving a key in settings', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('link', { name: ui.nav.settings }));
    await user.type(await screen.findByLabelText(ui.settings.apiKeyLabel), 'sk-live');
    await user.click(screen.getByRole('button', { name: ui.settings.save }));
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')).toMatchObject({
      apiKey: 'sk-live',
    });

    await user.click(screen.getByRole('link', { name: ui.nav.start }));
    await user.click(await screen.findByRole('button', { name: ui.start.startButton }));
    expect(await screen.findByTestId('game-screen')).toBeInTheDocument();
  });

  it('parses the layout preview route', () => {
    expect(parseRoute('#/ui-preview')).toBe('ui-preview');
    expect(parseRoute('#/ui-preview?bed=A5')).toBe('ui-preview');
    expect(parseRoute('#/ui-preview-outer')).toBe('ui-preview-outer');
  });

  it('starts directly when a key was already stored', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ apiKey: 'stored' }));
    render(<App />);
    expect(screen.queryByTestId('start-blocked')).not.toBeInTheDocument();
    expect(screen.getByLabelText(ui.settings.apiKeyLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ui.start.startButton })).toBeEnabled();
  });
});
