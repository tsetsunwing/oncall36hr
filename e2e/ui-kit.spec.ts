import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SECTIONS = [
  'button',
  'icon-button',
  'chip',
  'badge',
  'card',
  'text-input',
  'select',
  'stepper',
  'list-row',
  'popover',
  'modal',
  'banner',
  'tabs',
  'progress',
  'empty-preview',
  'bedzoom-gallery',
] as const;

async function boxHeights(page: import('@playwright/test').Page, selector: string) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes.map((n) => {
      const r = n.getBoundingClientRect();
      return { width: r.width, height: r.height, top: r.top };
    }),
  );
}

test.describe('UI Kit route', () => {
  test('renders all primitive sections and interacts', async ({ page }) => {
    await page.goto('/#/ui-kit');
    await expect(page.getByTestId('ui-kit-page')).toBeVisible();

    for (const id of SECTIONS) {
      await expect(page.getByTestId(`ui-kit-section-${id}`)).toBeVisible();
    }

    await expect(page.getByTestId('bag-track').first()).toBeVisible();
    await expect(page.getByTestId('preview-strip').first()).toBeVisible();

    // Section 1 — buttons update status
    await page.getByRole('button', { name: '確認醫囑' }).click();
    await expect(page.getByTestId('ui-kit-status')).toContainText('primary');

    // Section 2 — square IconButtons
    const icons = await boxHeights(page, '[data-testid="ui-kit-icon-buttons"] .ui-prim-icon-btn');
    for (const box of icons) {
      expect(box.width).toBeCloseTo(box.height, 0);
      expect(box.height).toBeLessThanOrEqual(32.5);
    }

    // ChipOverflow — chip vs compact select height match
    const overflowChip = page
      .locator('[data-testid="ui-kit-chip-overflow-demo"] .ui-prim-chip')
      .first();
    const overflowSelect = page.locator(
      '[data-testid="ui-kit-chip-overflow-demo"] .ui-prim-select--compact',
    );
    const hChip = (await overflowChip.boundingBox())?.height ?? 0;
    const hSelect = (await overflowSelect.boundingBox())?.height ?? 0;
    expect(Math.abs(hChip - hSelect)).toBeLessThanOrEqual(1);

    // Button sm / md / lg heights
    const btnSm = await page.getByRole('button', { name: '小型' }).boundingBox();
    const btnMd = await page.getByRole('button', { name: '確認醫囑' }).boundingBox();
    const btnLg = await page.getByRole('button', { name: '載入中…' }).boundingBox();
    expect(btnSm?.height ?? 0).toBeCloseTo(28, 0);
    expect(btnMd?.height ?? 0).toBeCloseTo(36, 0);
    expect(btnLg?.height ?? 0).toBeCloseTo(46, 0);
    if (btnSm && btnMd && btnLg) {
      expect(Math.abs(btnSm.height - 28)).toBeLessThanOrEqual(2);
      expect(Math.abs(btnMd.height - 36)).toBeLessThanOrEqual(2);
      expect(Math.abs(btnLg.height - 46)).toBeLessThanOrEqual(2);
    }

    // Stepper row alignment
    const chipRow = await boxHeights(
      page,
      '[data-testid="ui-kit-chip-overflow-demo"] .ui-prim-chip, [data-testid="ui-kit-chip-overflow-demo"] .ui-prim-select',
    );
    const stepperRow = await boxHeights(
      page,
      '[data-testid="ui-kit-stepper-demo"] > .ui-prim-icon-btn, [data-testid="ui-kit-stepper-demo"] > .ui-prim-stepper__value, [data-testid="ui-kit-stepper-demo"] > .ui-prim-chip--unit',
    );
    const chipHeights = chipRow.map((b) => b.height);
    const stepHeights = stepperRow.map((b) => b.height);
    if (chipHeights.length > 1) {
      const minH = Math.min(...chipHeights);
      const maxH = Math.max(...chipHeights);
      expect(maxH - minH).toBeLessThanOrEqual(8);
    }
    if (stepHeights.length > 1) {
      const minH = Math.min(...stepHeights);
      const maxH = Math.max(...stepHeights);
      expect(maxH - minH).toBeLessThanOrEqual(8);
    }

    // Modal — styled backdrop + inner click does not close
    await page.getByRole('button', { name: '開啟 Modal' }).click();
    const modal = page.getByTestId('ui-prim-modal');
    await expect(modal).toBeVisible();
    const backdrop = page.locator('.ui-prim-modal-backdrop');
    await expect(backdrop).toHaveClass(/ui-kit-host/);
    await expect(backdrop).toHaveClass(/ui-prim-scope/);
    const cardBg = await modal
      .locator('.ui-prim-card')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(cardBg).not.toBe('rgba(0, 0, 0, 0)');
    await page.getByTestId('ui-kit-modal-body').click();
    await expect(modal).toBeVisible();
    await page.getByRole('button', { name: '關閉對話框' }).click();
    await expect(modal).toHaveCount(0);

    // Section 9 ListRow
    await page.getByTestId('ui-kit-list-row').click();
    await expect(page.getByTestId('ui-kit-status')).toContainText('MAR');

    // Section 12 Banner dismiss + restore
    await page
      .getByTestId('ui-kit-banner-critical')
      .getByRole('button', { name: '關閉提示' })
      .click();
    await expect(page.getByTestId('ui-kit-restore-code-blue')).toBeVisible();

    // Section 13 Tabs keyboard
    const zoneB = page.getByRole('tab', { name: 'B 區 Zone B' });
    await zoneB.focus();
    await page.keyboard.press('Enter');
    await expect(zoneB).toHaveAttribute('aria-selected', 'true');

    const gallery = page.getByTestId('ui-kit-section-bedzoom-gallery');
    await expect(gallery.locator('img')).toHaveCount(8);
  });

  test('axe: no violations on #/ui-kit', async ({ page }) => {
    await page.goto('/#/ui-kit');
    await expect(page.getByTestId('ui-kit-page')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
