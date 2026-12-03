import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('UI Preview Outer', () => {
  test('renders at 1280x720 with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/#/ui-preview-outer');
    await expect(page.getByTestId('ui-preview-outer-page')).toBeVisible();
    await expect(page.getByTestId('ui-preview-screen-setup')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('interacts with five screens and five overlays', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/#/ui-preview-outer');

    // Setup — full select labels (non-compact)
    await expect(page.getByTestId('outer-setup-screen')).toBeVisible();
    const rankSelect = page.getByLabel('職級');
    const rankCompact = await rankSelect.evaluate(
      (el) => el.closest('.ui-prim-select')?.classList.contains('ui-prim-select--compact') ?? false,
    );
    expect(rankCompact).toBe(false);
    await expect(rankSelect.locator('option:checked')).toHaveText('HO House Officer');
    const { optionW, selectW } = await rankSelect.evaluate((el) => {
      const select = el as HTMLSelectElement;
      const opt = select.options[select.selectedIndex];
      if (!opt) return { optionW: 0, selectW: select.getBoundingClientRect().width };
      const probe = document.createElement('span');
      probe.textContent = opt.text;
      probe.style.visibility = 'hidden';
      probe.style.position = 'absolute';
      document.body.appendChild(probe);
      const optionW = probe.getBoundingClientRect().width;
      probe.remove();
      return { optionW, selectW: select.getBoundingClientRect().width };
    });
    expect(optionW).toBeLessThan(selectW - 20);

    await page.getByRole('button', { name: '繼續／讀取存檔' }).click();
    await expect(page.getByTestId('outer-saves-screen')).toBeVisible();
    await page.getByRole('tab', { name: '00b Setup' }).click();

    // Round MCQ → verdict
    await page.getByRole('tab', { name: '05 Round' }).click();
    await expect(page.getByTestId('outer-round-screen')).toBeVisible();
    await page.locator('.outer-round__mcq-list button').first().click();
    await page.getByTestId('outer-round-submit').click();
    await expect(page.getByTestId('outer-round-verdict')).toBeVisible();

    // End + detailed review
    await page.getByRole('tab', { name: '99 End' }).click();
    await expect(page.getByTestId('outer-end-screen')).toBeVisible();
    await page.getByTestId('outer-end-review').click();
    await expect(page.getByTestId('outer-review-page')).toBeVisible();
    await page.getByRole('button', { name: '返回成績表' }).click();

    // Settings test connection
    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect(page.getByTestId('outer-settings-screen')).toBeVisible();
    await page.getByTestId('outer-settings-test').click();

    // Saves load + selected row highlight
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: '存檔槽 3' }).click();
    await expect(page.locator('.outer-saves__list [aria-current="true"]')).toHaveCount(1);
    await page.getByTestId('outer-saves-load').click();

    // Overlays
    await page.getByRole('tab', { name: 'Resus' }).click();
    await expect(page.getByTestId('outer-resus-panel')).toBeVisible();
    await page.getByTestId('outer-resus-compression').click();
    await page.getByTestId('outer-resus-shock').click();
    await page.getByTestId('outer-resus-terminate').click();
    await expect(page.getByTestId('outer-resus-terminated')).toBeVisible();

    await page.getByRole('tab', { name: 'Death' }).click();
    await page.getByRole('checkbox', { name: /無脈搏/ }).click();
    await page.getByRole('checkbox', { name: /無呼吸/ }).click();
    await page.getByRole('checkbox', { name: /無心音/ }).click();
    await page.getByRole('checkbox', { name: /瞳孔/ }).click();
    await page.getByTestId('outer-death-confirm').click();

    // Safety gate disabled → enabled
    await page.getByRole('tab', { name: 'Safety' }).click();
    await expect(page.getByTestId('outer-safety-gate')).toBeVisible();
    const insist = page.getByRole('button', { name: '堅持下單' });
    await expect(insist).toBeDisabled();
    await page.getByLabel('臨床理據').fill('臨床需要覆蓋 guide antibiotic');
    await expect(insist).toBeEnabled();
    await page.getByRole('button', { name: '返回修改醫囑' }).click();

    // Handover chips toggle
    await page.getByRole('tab', { name: 'Handover' }).click();
    const handoverTask = page.getByRole('checkbox', { name: '06:00 覆驗 CBC' });
    await expect(handoverTask).toHaveAttribute('aria-checked', 'false');
    await handoverTask.click();
    await expect(handoverTask).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('outer-handover-sign').click();

    // Delegation — single task chip row (no duplicate ECG)
    await page.getByRole('tab', { name: 'Delegate' }).click();
    await expect(page.getByTestId('outer-delegation-dialog')).toBeVisible();
    await expect(
      page.getByTestId('outer-delegation-dialog').getByRole('button', { name: '床邊 ECG' }),
    ).toHaveCount(1);
    const overflowSelect = page
      .getByTestId('outer-delegation-dialog')
      .locator('.ui-prim-chip-overflow select');
    await expect(overflowSelect.locator('option').first()).toHaveText('更多項目 ▾');
    await page.getByRole('button', { name: '確認委派' }).click();
    await page.getByRole('button', { name: '取消' }).click();

    await page.getByRole('tab', { name: '00b Setup' }).click();
    await expect(page.getByTestId('ui-preview-screen-setup')).toBeVisible();
  });

  test('passes axe on setup screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/#/ui-preview-outer');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
