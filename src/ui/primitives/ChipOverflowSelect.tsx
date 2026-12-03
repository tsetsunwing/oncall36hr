import { Chip } from './Chip';
import { Select, type SelectOption } from './Select';
import type { ChipOption } from './ChipGroup';

export interface ChipOverflowSelectProps {
  visible: ChipOption[];
  overflowOptions: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  overflowLabel?: string;
  /** Shown in overflow select when a visible chip is selected */
  overflowPlaceholder?: string;
  'aria-label': string;
}

/** 常用 3–4 chip + ▾ 下拉（Figma P2 模式） */
export function ChipOverflowSelect({
  visible,
  overflowOptions,
  value,
  onChange,
  overflowLabel = '更多選項',
  overflowPlaceholder = '更多項目 ▾',
  'aria-label': ariaLabel,
}: ChipOverflowSelectProps) {
  const inVisible = visible.some((v) => v.value === value);
  const overflowValue = inVisible ? '' : value;

  return (
    <div className="ui-prim-chip-overflow" role="group" aria-label={ariaLabel}>
      {visible.map((opt) => (
        <Chip
          key={opt.value}
          kind="toggle"
          selected={value === opt.value}
          disabled={opt.disabled}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </Chip>
      ))}
      <Select
        compact
        value={overflowValue}
        placeholder={overflowPlaceholder}
        aria-label={overflowLabel}
        options={overflowOptions}
        onChange={(next) => {
          if (next) onChange(next);
        }}
      />
    </div>
  );
}
