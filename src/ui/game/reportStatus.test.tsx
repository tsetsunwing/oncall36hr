import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameActions } from '@/view';
const REPORT_MISSING_TEXT = '報告內容尚未設定（遊戲資料待補充）';
import { ui } from '@/i18n';
import { LogPanel } from './LogPanel';
import { order, report } from './fixtures';

const actions = { cancelOrder: vi.fn() } as unknown as GameActions;
const log = { all: [], patient: [] };

function renderPanel(orders: ReturnType<typeof order>[], reports: ReturnType<typeof report>[]) {
  render(
    <LogPanel
      orders={orders}
      reports={reports}
      log={log}
      actions={actions}
      open
      onClose={vi.fn()}
    />,
  );
}

const done = (over: Partial<ReturnType<typeof order>>) =>
  order({ status: 'DONE', cancellable: false, label: 'Chest X-ray', ...over });

const textReport = (over: Partial<ReturnType<typeof report>>) =>
  report({
    kind: 'REPORT',
    items: [],
    label: 'Chest X-ray',
    bucket: 'radiology',
    section: 'xr',
    ...over,
  });

describe('報告狀態顯示', () => {
  it('仍在等報告：只顯示等待，不顯示報告內容也不顯示缺少內容', () => {
    renderPanel(
      [
        done({
          resultStatus: 'PENDING',
          resultCategory: { bucket: 'radiology', section: 'xr' },
        }),
      ],
      [],
    );
    expect(screen.getByTestId('report-pending')).toHaveTextContent(
      ui.game.orders.resultStatus.PENDING,
    );
    expect(screen.queryByTestId('report-text')).toBeNull();
    expect(screen.queryByText(REPORT_MISSING_TEXT)).toBeNull();
    expect(screen.queryByTestId('order-result')).toBeNull();
  });

  it('報告時間已到但缺少內容：顯示指定文字與缺口提示，並與等待狀態分開', () => {
    renderPanel(
      [done({ resultStatus: 'REPORTED' })],
      [
        textReport({
          orderId: 'o1',
          text: REPORT_MISSING_TEXT,
          contentStatus: 'MISSING',
          reviewPending: false,
          abnormal: false,
        }),
      ],
    );
    const texts = screen.getAllByTestId('report-text');
    expect(texts.length).toBeGreaterThan(0);
    for (const node of texts) {
      expect(node).toHaveTextContent('報告內容尚未設定（遊戲資料待補充）');
      expect(node).toHaveAttribute('data-content-status', 'MISSING');
    }
    expect(screen.getAllByTestId('report-missing-hint').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('report-pending')).toBeNull();
    expect(screen.queryByTestId('report-prototype-warning')).toBeNull();
  });

  it('原型內容：顯示原型警告，不顯示缺少內容提示', () => {
    renderPanel(
      [done({ resultStatus: 'REPORTED' })],
      [
        textReport({
          orderId: 'o1',
          text: 'Prototype text',
          contentStatus: 'PROTOTYPE',
          reviewPending: true,
        }),
      ],
    );
    expect(screen.getAllByTestId('report-prototype-warning')[0]).toHaveTextContent(
      ui.game.reports.prototypeWarning,
    );
    expect(screen.queryByTestId('report-missing-hint')).toBeNull();
  });

  it('已審核內容：沒有任何警告', () => {
    renderPanel(
      [done({ resultStatus: 'REPORTED' })],
      [
        textReport({
          orderId: 'o1',
          text: 'Reviewed text',
          contentStatus: 'REVIEWED',
          reviewPending: false,
        }),
      ],
    );
    expect(screen.queryByTestId('report-prototype-warning')).toBeNull();
    expect(screen.queryByTestId('report-missing-hint')).toBeNull();
  });

  it('缺少內容時任何位置都不出現「報告已出」；有內容的報告則照常顯示', () => {
    renderPanel(
      [done({ resultStatus: 'REPORTED' })],
      [
        textReport({
          orderId: 'o1',
          text: REPORT_MISSING_TEXT,
          contentStatus: 'MISSING',
          reviewPending: false,
          abnormal: false,
        }),
      ],
    );
    expect(document.body.textContent).not.toContain(ui.game.orders.resultStatus.REPORTED);
    expect(document.body.textContent).toContain(ui.game.orders.reportMissing);
  });

  it('有內容的報告：訂單行顯示「報告已出」', () => {
    renderPanel(
      [done({ resultStatus: 'REPORTED' })],
      [
        textReport({
          orderId: 'o1',
          text: 'Reviewed text',
          contentStatus: 'REVIEWED',
          reviewPending: false,
        }),
      ],
    );
    expect(document.body.textContent).toContain(ui.game.orders.resultStatus.REPORTED);
  });
});
