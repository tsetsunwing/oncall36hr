import { useCallback } from 'react';
import { Chip, type ChipProps } from './Chip';

export interface ChipOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ChipGroupProps {
  options: ChipOption[];
  value: string | string[];
  onChange: (next: string | string[]) => void;
  multi?: boolean;
  'aria-label': string;
}

export function ChipGroup({
  options,
  value,
  onChange,
  multi = false,
  'aria-label': ariaLabel,
}: ChipGroupProps) {
  const selectedSet = new Set(Array.isArray(value) ? value : [value]);

  const toggle = useCallback(
    (optionValue: string) => {
      if (multi) {
        const current = Array.isArray(value) ? [...value] : value ? [value] : [];
        const next = current.includes(optionValue)
          ? current.filter((v) => v !== optionValue)
          : [...current, optionValue];
        onChange(next);
        return;
      }
      onChange(optionValue);
    },
    [multi, onChange, value],
  );

  return (
    <div
      className="ui-prim-chip-group"
      role={multi ? 'group' : 'radiogroup'}
      aria-label={ariaLabel}
    >
      {options.map((opt) => (
        <Chip
          key={opt.value}
          kind="toggle"
          selected={selectedSet.has(opt.value)}
          disabled={opt.disabled}
          onClick={() => toggle(opt.value)}
          aria-checked={selectedSet.has(opt.value)}
          role={multi ? 'checkbox' : 'radio'}
        >
          {opt.label}
        </Chip>
      ))}
    </div>
  );
}

export type { ChipProps };
