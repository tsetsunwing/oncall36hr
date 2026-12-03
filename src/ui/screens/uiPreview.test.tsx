import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  applySelfCare,
  INITIAL_NEEDS,
  marVisible,
  mewsFor,
  mewsTone,
} from '@/ui/mock/clinicalMock';
import { UiPreviewPage } from './UiPreviewPage';

describe('clinical mock helpers', () => {
  it('maps MEWS tones and self-care', () => {
    expect(mewsTone(1)).toBe('mews-low');
    expect(mewsTone(3)).toBe('mews-mid');
    expect(mewsTone(6)).toBe('mews-high');
    expect(mewsFor('A5')).toBe(6);
    expect(applySelfCare(INITIAL_NEEDS, 'water').hunger).toBeLessThan(INITIAL_NEEDS.hunger);
    expect(applySelfCare(INITIAL_NEEDS, 'toilet').bladder).toBe(0);
    expect(applySelfCare(INITIAL_NEEDS, 'nap').energy).toBeGreaterThan(INITIAL_NEEDS.energy);
  });

  it('filters MAR sections', () => {
    const rows = marVisible(
      [
        {
          id: 'a',
          section: 'due',
          startDate: '03/Dec',
          route: 'PO',
          drug: 'A',
          doseLine: '1',
          right: { kind: 'due', time: '08:00' },
        },
        {
          id: 'b',
          section: 'given',
          startDate: '03/Dec',
          route: 'IV',
          drug: 'B',
          doseLine: '2',
          right: { kind: 'given', time: '09:00' },
        },
      ],
      'due',
    );
    expect(rows.map((row) => row.id)).toEqual(['a']);
  });
});

describe('UiPreviewPage', () => {
  it('opens beds, landmarks, filters, orders, NIBP and phone', async () => {
    const user = userEvent.setup();
    render(<UiPreviewPage />);

    expect(screen.getByTestId('shift-toggle')).toHaveTextContent('日 Day');
    expect(screen.queryByTestId('shift-day')).not.toBeInTheDocument();
    expect(screen.queryByTestId('shift-night')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^bed-A/)).toHaveLength(14);
    await user.click(screen.getByTestId('zone-b'));
    expect(screen.getAllByTestId(/^bed-B/)).toHaveLength(5);

    await user.click(screen.getByTestId('bed-B3'));
    expect(screen.getByTestId('bedzoom')).toBeInTheDocument();
    expect(
      screen.getByTestId('cardiac-monitor').querySelector('[data-testid="card-collapse"]'),
    ).toBeNull();
    expect(screen.getAllByTestId('card-collapse').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByTestId('monitor')).toBeInTheDocument();
    expect(screen.getByTestId('cardiac-monitor')).toContainElement(screen.getByTestId('monitor'));
    expect(screen.getByTestId('marker-iv')).toHaveTextContent('IV');
    expect(screen.getByTestId('marker-iv')).toHaveStyle({ left: '17.1%', top: '40%' });
    expect(screen.getByTestId('marker-cvc')).toHaveTextContent('CVC');
    expect(screen.getByTestId('marker-cvc')).toHaveStyle({ left: '47.1%', top: '16.8%' });
    expect(screen.getByTestId('marker-chest')).toHaveTextContent('Chest tube');
    expect(screen.getByTestId('marker-art')).toHaveTextContent('Arterial line');
    expect(screen.getByTestId('marker-art')).toHaveStyle({ left: '77.1%', top: '42.9%' });
    expect(screen.getByTestId('marker-io')).toHaveTextContent('IO');
    expect(screen.getByTestId('marker-nrbm')).toHaveStyle({ left: '46.8%', top: '3.9%' });
    expect(screen.queryByText('神經與疼痛')).not.toBeInTheDocument();
    expect(screen.getByTestId('neuro-pupils')).toHaveTextContent(
      '左 L 3mm 靈敏 Brisk · 右 R 3mm 靈敏 Brisk',
    );

    const dots2 = document.querySelectorAll('[data-schedule="2D1S"] .ui-prim-bag-track__dot');
    const dots3 = document.querySelectorAll('[data-schedule="3D2S"] .ui-prim-bag-track__dot');
    expect(dots2).toHaveLength(3);
    expect(dots3).toHaveLength(5);

    await user.click(screen.getByRole('radio', { name: '待給 Due' }));
    expect(screen.getByTestId('mar-row-mar-para')).toBeInTheDocument();
    expect(screen.queryByTestId('mar-row-mar-amlod')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('result-filter-labs'));
    expect(screen.getByTestId('result-cbc')).toBeInTheDocument();
    expect(screen.queryByTestId('result-cxr')).not.toBeInTheDocument();
    expect(screen.getByTestId('result-item-hb').querySelectorAll('.ui-prim-badge')).toHaveLength(5);
    await user.click(screen.getByTestId('result-filter-radiology'));
    expect(screen.getByTestId('result-cxr')).toHaveTextContent('CXR 胸片');

    const beforeNibp = screen.getByTestId('vital-bp').textContent;
    await user.click(screen.getByTestId('dock-observe'));
    await user.click(screen.getByRole('menuitem', { name: '量 NIBP' }));
    await user.click(screen.getByRole('menuitem', { name: '即時量度' }));
    await user.click(screen.getByRole('button', { name: '確認醫囑' }));
    expect(screen.getByTestId('vital-bp').textContent).not.toBe(beforeNibp);
    expect(screen.getByTestId('action-log')).toHaveTextContent('NIBP');
    expect(screen.getByTestId('chat-history')).toHaveTextContent('血壓量完喇');

    await user.click(screen.getByTestId('dock-treat'));
    await user.click(screen.getByRole('menuitem', { name: '氧氣' }));
    await user.click(screen.getByRole('menuitem', { name: 'NC' }));
    const sheet = screen.getByTestId('cascade-l3');
    expect(sheet.querySelector('button[name="NRBM"]')).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'NRBM' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'NC' })).not.toBeInTheDocument();
    expect(screen.getByTestId('preview-strip')).toHaveTextContent('NC');
    await user.click(screen.getByRole('button', { name: '確認醫囑' }));
    expect(screen.getByTestId('action-log')).toHaveTextContent('氧氣 NC');
    expect(screen.getByTestId('chat-history')).toHaveTextContent('氧氣調好喇');
    expect(screen.getByTestId('mar-card')).toHaveTextContent('Oxygen NC');
    expect(screen.getAllByTestId('chat-line').length).toBeLessThanOrEqual(6);

    await user.click(screen.getByRole('button', { name: '更新 疼痛 Pain' }));
    expect(screen.getByTestId('neuro-pain')).toHaveTextContent('3/10');

    await user.click(screen.getByTestId('hud-back'));
    await user.click(screen.getByTestId('landmark-pantry'));
    const hunger = screen.getByTestId('need-hunger').textContent;
    await user.click(screen.getByTestId('landmark-action-water'));
    expect(screen.getByTestId('need-hunger').textContent).not.toBe(hunger);

    await user.click(screen.getByTestId('hud-phone'));
    await user.type(screen.getByTestId('phone-search'), 'Lam');
    expect(screen.getByText('Dr Lam')).toBeInTheDocument();
    expect(screen.queryByText('Dr Chan')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: '專科會診' }));
    expect(screen.getByText('內科 Medicine')).toBeInTheDocument();
    expect(screen.getByText('ICU')).toBeInTheDocument();
    expect(screen.queryByText('沒有符合的聯絡人')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: '上級／下級' }));
    await user.type(screen.getByTestId('phone-search'), 'Lam');
    await user.click(screen.getByTestId('phone-contact-lam'));
    await user.type(screen.getByTestId('phone-composer'), '而家得唔得？');
    await user.click(screen.getByRole('button', { name: '傳送' }));
    expect(screen.getByText('而家得唔得？')).toBeInTheDocument();
    expect(screen.getByText(/你講嘅我記住咗/)).toBeInTheDocument();
  });
});
