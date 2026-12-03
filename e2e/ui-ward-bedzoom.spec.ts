import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 } });

async function boxes(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }),
  );
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

test.describe('Ward floor and bed zoom preview', () => {
  test('renders, aligns, and stays reactive at 1280×720', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (text.includes('favicon')) return;
      errors.push(text);
    });

    await page.goto('/#/ui-preview');
    await expect(page.getByTestId('ui-preview')).toBeVisible();
    await expect(page.getByTestId('rotate-hint')).toHaveCount(0);
    await expect(page.getByTestId('ward-floor')).toBeVisible();
    await expect(page.getByTestId('bed-A1')).toBeVisible();
    expect(await page.locator('[data-testid^="bed-A"]').count()).toBe(14);

    const hud = await boxes(page, '[data-testid="top-hud"] .ui-prim-btn');
    const hudHeights = hud.map((box) => box.height);
    const hudTops = hud.map((box) => box.y);
    expect(Math.max(...hudHeights) - Math.min(...hudHeights)).toBeLessThanOrEqual(1);
    expect(Math.max(...hudTops) - Math.min(...hudTops)).toBeLessThanOrEqual(1);
    for (const height of hudHeights) expect(height).toBeCloseTo(46, 0);
    await expect(page.getByTestId('shift-day')).toHaveCount(0);
    await expect(page.getByTestId('shift-night')).toHaveCount(0);

    await page.getByTestId('zone-b').click();
    expect(await page.locator('[data-testid^="bed-B"]').count()).toBe(5);
    await page.getByTestId('shift-toggle').click();
    await expect(page.getByTestId('shift-toggle')).toHaveText('夜 Night');
    await expect(page.getByTestId('ward-floor')).toHaveAttribute('data-art', /night/);
    await page.getByTestId('landmark-rest').click();
    await expect(page.getByTestId('landmark-screen')).toBeVisible();
    const energy = await page.getByTestId('need-energy').innerText();
    await page.getByTestId('landmark-action-nap').click();
    await expect(page.getByTestId('need-energy')).not.toHaveText(energy);
    await page.getByTestId('hud-back').click();
    await page.getByTestId('zone-a').click();

    await page.getByTestId('bed-A5').click();
    await expect(page.getByTestId('bedzoom')).toBeVisible();
    await expect(page.getByTestId('cardiac-monitor').getByTestId('card-collapse')).toHaveCount(0);
    expect(await page.getByTestId('card-collapse').count()).toBe(5);

    const body = (await boxes(page, '[data-testid="body-card"]'))[0];
    const mar = (await boxes(page, '[data-testid="mar-card"]'))[0];
    const chat = (await boxes(page, '[data-testid="chat-history"]'))[0];
    const dock = (await boxes(page, '[data-testid="clinical-dock"]'))[0];
    const results = (await boxes(page, '[data-testid="results-card"]'))[0];
    expect(body && chat && overlaps(body, chat)).toBeTruthy();
    expect(mar && chat && !overlaps(mar, chat)).toBeTruthy();
    const stackTop = await page.evaluate(() => {
      const bodyEl = document.querySelector('[data-testid="body-card"]');
      const chatEl = document.querySelector('[data-testid="chat-history"]');
      if (!(bodyEl instanceof HTMLElement) || !(chatEl instanceof HTMLElement)) return '';
      const bodyBox = bodyEl.getBoundingClientRect();
      const chatBox = chatEl.getBoundingClientRect();
      const x = Math.max(bodyBox.left, chatBox.left) + 12;
      const y = Math.max(bodyBox.top, chatBox.top) + 12;
      return document.elementFromPoint(x, y)?.closest('[data-testid="body-card"]')
        ? 'body'
        : 'other';
    });
    expect(stackTop).toBe('body');
    expect(results && dock && results.y + results.height <= dock.y + 1).toBeTruthy();

    const layout = await page.evaluate(() => {
      const log = document.querySelector('[data-testid="action-log"]');
      const list = document.querySelector('.bz-results-list');
      const monitor = document.querySelector('[data-testid="cardiac-monitor"]');
      const frame = document.querySelector('.bz-frame');
      if (
        !(log instanceof HTMLElement) ||
        !(list instanceof HTMLElement) ||
        !(monitor instanceof HTMLElement) ||
        !(frame instanceof HTMLElement) ||
        !(monitor.parentElement instanceof HTMLElement)
      ) {
        return { overflow: 999, design: '', slot: '', areas: 'missing' };
      }
      const logBox = log.getBoundingClientRect();
      const listBox = list.getBoundingClientRect();
      let overflow = Math.max(0, listBox.bottom - logBox.top);
      for (const node of list.querySelectorAll('[data-testid^="result-"]')) {
        const row = node.getBoundingClientRect();
        const top = Math.max(row.top, listBox.top);
        const bottom = Math.min(row.bottom, listBox.bottom);
        if (bottom > top && bottom > logBox.top + 1)
          overflow = Math.max(overflow, bottom - logBox.top);
      }
      return {
        overflow,
        design: monitor.dataset.design ?? '',
        slot: getComputedStyle(monitor.parentElement).position,
        areas: getComputedStyle(frame).gridTemplateAreas,
      };
    });
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.design).toBe('revised');
    expect(layout.slot).toBe('absolute');
    expect(layout.areas).toBe('none');

    const dockButtons = await boxes(page, '[data-testid="clinical-dock"] .bz-dock-btn');
    const dockHeights = dockButtons.map((box) => box.height);
    expect(Math.max(...dockHeights) - Math.min(...dockHeights)).toBeLessThanOrEqual(1);

    const filters = await boxes(page, '[data-testid="result-filters"] .ui-prim-icon-btn');
    expect(filters).toHaveLength(4);
    for (const box of filters) {
      expect(box.width).toBeCloseTo(28, 0);
      expect(box.height).toBeCloseTo(28, 0);
    }

    await expect(page.locator('[data-schedule="2D1S"] .ui-prim-bag-track__dot')).toHaveCount(3);
    await expect(page.locator('[data-schedule="3D2S"] .ui-prim-bag-track__dot')).toHaveCount(5);

    await page.getByRole('radio', { name: '輸注中 Inf' }).click();
    await expect(page.getByTestId('mar-row-mar-ns')).toBeVisible();
    await expect(page.getByTestId('mar-row-mar-para')).toHaveCount(0);

    await expect(page.getByTestId('result-abg')).toBeVisible();
    await page.getByTestId('result-filter-radiology').click();
    await expect(page.getByTestId('result-cxr')).toContainText('CXR 胸片');
    await expect(page.getByTestId('result-glucose')).toHaveCount(0);
    await page.getByTestId('result-filter-poct').click();
    await expect(page.getByTestId('result-glucose')).toBeVisible();
    await expect(page.getByTestId('result-abg')).toHaveCount(0);

    const nibp = await page.getByTestId('vital-bp').innerText();
    await page.getByTestId('dock-observe').click();
    await page.getByRole('menuitem', { name: '量 NIBP' }).click();
    await page.getByRole('menuitem', { name: '即時量度' }).click();
    await page.getByRole('button', { name: '確認醫囑' }).click();
    await expect(page.getByTestId('vital-bp')).not.toHaveText(nibp);
    await expect(page.getByTestId('action-log')).toContainText('NIBP');
    await expect(page.getByTestId('chat-history')).toContainText('血壓量完喇');

    await page.getByTestId('dock-treat').click();
    await page.getByRole('menuitem', { name: '氧氣' }).click();
    await expect(page.getByRole('menuitem', { name: '氧氣' })).toHaveClass(
      /ui-prim-cascade__item--active/,
    );
    await page.getByRole('menuitem', { name: 'NC', exact: true }).click();
    await expect(page.getByRole('menuitem', { name: 'NC', exact: true })).toHaveClass(
      /ui-prim-cascade__item--active/,
    );
    await expect(page.getByRole('menuitem', { name: '氧氣' })).toHaveClass(
      /ui-prim-cascade__item--active/,
    );
    const sheet = page.getByTestId('cascade-l3');
    await expect(sheet.getByRole('button', { name: 'NRBM' })).toHaveCount(0);
    await expect(sheet.getByTestId('preview-strip')).toContainText('NC');
    await sheet.getByRole('button', { name: '確認醫囑' }).click();
    await expect(page.getByTestId('action-log')).toContainText('氧氣 NC');
    await page.getByRole('radio', { name: '全部' }).click();
    await expect(page.getByTestId('mar-card')).toContainText('Oxygen NC');
    await expect(page.getByTestId('chat-history')).toContainText('氧氣調好喇');
    expect(await page.getByTestId('chat-line').count()).toBeLessThanOrEqual(6);

    await page.getByTestId('hud-phone').click();
    await expect(page.getByTestId('phone-overlay')).toBeVisible();
    await page.getByTestId('phone-search').fill('Chan');
    await expect(page.getByTestId('phone-contact-chan')).toBeVisible();
    await expect(page.getByTestId('phone-contact-lam')).toHaveCount(0);
    await page.getByRole('tab', { name: '專科會診' }).click();
    await expect(page.getByTestId('phone-contact-med')).toBeVisible();
    await expect(page.getByTestId('phone-contact-icu')).toBeVisible();
    await expect(page.getByText('沒有符合的聯絡人')).toHaveCount(0);
    await page.getByRole('tab', { name: '上級／下級' }).click();
    await page.getByTestId('phone-search').fill('Chan');
    await page.getByTestId('phone-contact-chan').click();
    await page.getByTestId('phone-composer').fill('收到，我跟進。');
    await page.getByTestId('phone-thread').getByRole('button', { name: '傳送' }).click();
    await expect(page.getByTestId('phone-thread')).toContainText('收到，我跟進。');
    await expect(page.getByTestId('phone-thread')).toContainText('你講嘅我記住咗');

    expect(errors).toEqual([]);
  });

  test('shows a rotate hint on a narrow portrait viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/ui-preview');
    await expect(page.getByTestId('rotate-hint')).toBeVisible();
  });

  test('axe: no violations on #/ui-preview', async ({ page }) => {
    await page.goto('/#/ui-preview');
    await expect(page.getByTestId('ui-preview')).toBeVisible();
    await page.getByTestId('bed-A5').click();
    await expect(page.getByTestId('bedzoom')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .exclude('.bz-marker')
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
