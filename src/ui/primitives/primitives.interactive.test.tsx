import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ensureLayoutGTokensInjected } from '@/demo/layout-g/applyTokens';
import { ChipGroup } from './ChipGroup';
import { ChipOverflowSelect } from './ChipOverflowSelect';
import { Modal } from './Modal';
import { ProgressMeter } from './ProgressMeter';
import { Stepper } from './Stepper';
import { Tabs } from './Tabs';

function host(ui: React.ReactNode) {
  ensureLayoutGTokensInjected();
  return render(<div className="ui-kit-host ui-prim-scope">{ui}</div>);
}

describe('Stepper', () => {
  it('increments and decrements within bounds', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    host(<Stepper aria-label="測試步進" value={5} onChange={onChange} min={1} max={10} step={1} />);
    await user.click(screen.getByRole('button', { name: '增加' }));
    expect(onChange).toHaveBeenCalledWith(6);
    await user.click(screen.getByRole('button', { name: '減少' }));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it('disables bump buttons at min and max', () => {
    const { rerender } = host(
      <Stepper aria-label="邊界" value={1} onChange={vi.fn()} min={1} max={10} />,
    );
    expect(screen.getByRole('button', { name: '減少' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '增加' })).toBeEnabled();
    rerender(
      <div className="ui-kit-host ui-prim-scope">
        <Stepper aria-label="邊界" value={10} onChange={vi.fn()} min={1} max={10} />
      </div>,
    );
    expect(screen.getByRole('button', { name: '增加' })).toBeDisabled();
  });
});

describe('ChipGroup', () => {
  it('toggles multi-select chips', async () => {
    const user = userEvent.setup();
    function Demo() {
      const [value, setValue] = useState<string[]>([]);
      return (
        <ChipGroup
          aria-label="多選"
          multi
          value={value}
          onChange={(v) => setValue(Array.isArray(v) ? v : [v])}
          options={[
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ]}
        />
      );
    }
    host(<Demo />);
    await user.click(screen.getByRole('checkbox', { name: 'A' }));
    await user.click(screen.getByRole('checkbox', { name: 'B' }));
    expect(screen.getByRole('checkbox', { name: 'A' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: 'B' })).toHaveAttribute('aria-checked', 'true');
  });
});

describe('ChipOverflowSelect', () => {
  it('selects visible chip and overflow option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    host(
      <ChipOverflowSelect
        aria-label="途徑"
        value="PO"
        onChange={onChange}
        visible={[
          { value: 'IV', label: 'IV' },
          { value: 'PO', label: 'PO' },
        ]}
        overflowOptions={[{ value: 'NEB', label: 'NEB' }]}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'IV' }));
    expect(onChange).toHaveBeenCalledWith('IV');
    await user.selectOptions(screen.getByLabelText('更多選項'), 'NEB');
    expect(onChange).toHaveBeenCalledWith('NEB');
  });
});

describe('ProgressMeter bag-track', () => {
  it('renders 3 dots for 2D1S and 5 for 3D2S', () => {
    const { rerender } = host(<ProgressMeter variant="bag-track" schedule="2D1S" />);
    let track = screen.getByTestId('bag-track');
    expect(within(track).getAllByTitle(/·/)).toHaveLength(3);

    rerender(
      <div className="ui-kit-host ui-prim-scope">
        <ProgressMeter variant="bag-track" schedule="3D2S" />
      </div>,
    );
    track = screen.getByTestId('bag-track');
    expect(within(track).getAllByTitle(/·/)).toHaveLength(5);
  });
});

describe('Modal', () => {
  it('calls onClose when Escape pressed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    host(
      <Modal open title="測試" onClose={onClose}>
        內容
      </Modal>,
    );
    expect(screen.getByTestId('ui-prim-modal')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Tabs', () => {
  it('switches active tab', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    host(
      <Tabs
        aria-label="分頁"
        value="a"
        onChange={onChange}
        options={[
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ]}
      />,
    );
    await user.click(screen.getByRole('tab', { name: 'B' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('moves selection with arrow keys', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    host(
      <Tabs
        aria-label="分頁"
        value="a"
        onChange={onChange}
        options={[
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ]}
      />,
    );
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
