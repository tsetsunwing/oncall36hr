import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import tokens from './tokens.json';
import { buildTokensCss, parseTokenVars, tokenDeclarations } from './buildCss';

const cssFile = 'src/ui/tokens/tokens.css';

describe('ui tokens', () => {
  const fromBuilder = parseTokenVars(buildTokensCss());
  const fromFile = parseTokenVars(readFileSync(cssFile, 'utf8'));

  it('commits the CSS emitted from tokens.json', () => {
    expect(fromFile).toEqual(fromBuilder);
  });

  it('keeps Layout G teal and semantic tones', () => {
    expect(fromFile.get('--ui-teal')).toBe('#0d7380');
    expect(fromFile.get('--ui-tone-info-fg')).toBe('#0d7380');
    expect(fromFile.get('--ui-tone-danger-fg')).toBe('#b82929');
    expect(fromFile.get('--ui-tone-warn-fg')).toBe('#b86b0d');
    expect(fromFile.get('--ui-tone-success-fg')).toBe('#148c4d');
    expect(fromFile.get('--ui-tone-neutral-fg')).toBe('#737880');
    expect(fromFile.get('--ui-tone-critical-fg')).toBe('#eb4747');
    expect(fromFile.get('--ui-mews-low')).toBe('#268c59');
    expect(fromFile.get('--ui-mews-mid')).toBe('#b86b0d');
    expect(fromFile.get('--ui-mews-high')).toBe('#b82929');
    expect(fromFile.get('--ui-flag-h')).toBe('var(--ui-tone-danger-fg)');
    expect(fromFile.get('--ui-flag-l')).toBe('#1f59b2');
    expect(fromFile.get('--ui-flag-n')).toBe('#737880');
    expect(fromFile.get('--ui-route-po')).toBe('#0d7380');
    expect(fromFile.get('--ui-route-iv')).toBe('#7333a6');
    expect(fromFile.get('--ui-route-ivf')).toBe('#004dbf');
    expect(fromFile.get('--ui-route-im')).toBe('#c45c26');
    expect(fromFile.get('--ui-route-sc')).toBe('#9a7340');
    expect(fromFile.get('--ui-route-neb')).toBe('#2a8eb8');
    expect(fromFile.get('--ui-route-sl')).toBe('#c45a7a');
  });

  it('aliases --g-* and keeps legacy production values', () => {
    expect(fromFile.get('--g-teal')).toBe('var(--ui-teal)');
    expect(fromFile.get('--g-radius-card')).toBe('var(--ui-radius-card)');
    expect(fromFile.get('--g-fs-chip')).toBe('var(--ui-fs-chip)');
    expect(fromFile.get('--ui-radius-card')).toBe('14px');
    expect(fromFile.get('--ui-fs-chip')).toBe('8px');
    expect(fromFile.get('--accent')).toBe('#107c67');
    expect(fromFile.get('--bg')).toBe('#eef3f4');
    expect(fromFile.get('--text')).toBe('#1d2933');
    expect(fromFile.get('--radius-sm')).toBe('6px');
    expect(fromFile.get('--fs-body')).toBe('13px');
    expect(fromFile.get('--mon-bg')).toBe('#0d0d0d');
    expect(fromFile.get('--mon-green')).toBe('#2ee86b');
    expect(fromFile.get('--ui-mon-bg')).toBe('rgba(15, 20, 26, 0.94)');
    expect(fromFile.get('--ui-wave-ecg')).toBe('#33d973');
    expect(fromFile.get('--ui-z-modal')).toBe('80');
    expect(fromFile.get('--ui-viewport-w')).toBe('1280px');
    expect(fromFile.get('--ui-frame-w')).toBe('1920px');
  });

  it('does not define the same custom property twice', () => {
    const names = tokenDeclarations().map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps gap and display locked to the Layout G formulas', () => {
    expect(tokens.space.gapRow).toBe(tokens.space.chipPadY + 6);
    expect(tokens.type.display).toBe(tokens.type.cta + 16);
  });

  it('still exports every legacy custom property', () => {
    for (const name of Object.keys(tokens.legacy)) {
      expect(fromFile.get(name)).toBe(tokens.legacy[name as keyof typeof tokens.legacy]);
    }
  });
});
