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

test.describe('UI Kit route', () => {
  test('renders all primitive sections and interacts', async ({ page }) => {
    await page.goto('/#/ui-kit');
    await expect(page.getByTestId('ui-kit-page')).toBeVisible();

    for (const id of SECTIONS) {
      await expect(page.getByTestId(`ui-kit-section-${id}`)).toBeVisible();
    }

    await expect(page.getByTestId('bag-track').first()).toBeVisible();
    await expect(page.getByTestId('preview-strip').first()).toBeVisible();

    await page.getByRole('button', { name: '開啟 Modal' }).click();
    await expect(page.getByTestId('ui-prim-modal')).toBeVisible();
    await page.getByRole('button', { name: '關閉對話框' }).click();
    await expect(page.getByTestId('ui-prim-modal')).toHaveCount(0);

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
