import { describe, expect, it } from 'vitest';
import { isZeroTolerance, listProblems, scanCssText, scanTsxText } from './check-styles';

describe('check-styles', () => {
  it('flags hardcoded css colors, font-size, and border-radius', () => {
    const found = scanCssText(
      'src/app/example.css',
      `
        .card {
          color: #fff;
          font-size: var(--ui-fs-body);
          border-radius: 8px;
        }
        .ok {
          background: var(--ui-surface);
          border-radius: var(--ui-radius-card);
        }
        .shadow {
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
        }
      `,
    );
    expect([...found.keys()].sort()).toEqual([
      'src/app/example.css|border-radius|8px',
      'src/app/example.css|box-shadow|0 1px 2px rgba(0, 0, 0, 0.2)',
      'src/app/example.css|color|#fff',
    ]);
  });

  it('flags inline style colors, fontSize, and borderRadius only', () => {
    const found = scanTsxText(
      'src/demo/example.tsx',
      `
        export function Demo({ on }: { on: boolean }) {
          return (
            <div
              style={{
                color: on ? '#1a1a1a' : 'var(--ui-muted)',
                fontSize: 13,
                borderRadius: '4px',
                width: 188,
                gap: 4,
              }}
            />
          );
        }
      `,
    );
    expect([...found.keys()].sort()).toEqual([
      'src/demo/example.tsx|style.borderRadius|4px',
      'src/demo/example.tsx|style.color|#1a1a1a',
      'src/demo/example.tsx|style.fontSize|13',
    ]);
  });

  it('allows a style object that only uses tokens', () => {
    const found = scanTsxText(
      'src/ui/screens/ok.tsx',
      `
        export function Ok() {
          return <div style={{ color: 'var(--ui-text)', fontSize: 'var(--ui-fs-body)', borderRadius: 'var(--ui-radius-card)' }} />;
        }
      `,
    );
    expect(found.size).toBe(0);
  });

  it('rejects new files and zero-tolerance paths even when baselined', () => {
    const current = new Map([
      ['src/ui/primitives/Button.tsx|style.color|#fff', 1],
      ['src/ui/screens/New.tsx|style.fontSize|12', 1],
      ['src/app/styles.css|color|#fff', 2],
    ]);
    const baseline = new Map([
      ['src/ui/primitives/Button.tsx|style.color|#fff', 1],
      ['src/app/styles.css|color|#fff', 1],
    ]);
    const problems = listProblems(current, baseline);
    expect(problems.some((line) => line.includes('src/ui/primitives/Button.tsx'))).toBe(true);
    expect(problems.some((line) => line.includes('src/ui/screens/New.tsx'))).toBe(true);
    expect(problems.some((line) => line.includes('src/app/styles.css'))).toBe(true);
    expect(isZeroTolerance('src/ui/primitives/Button.tsx')).toBe(true);
    expect(isZeroTolerance('src/demo/layout-g/LayoutGDemo.tsx')).toBe(false);
    expect(isZeroTolerance('src/ui/pages/StartPage.tsx')).toBe(false);
  });
});
