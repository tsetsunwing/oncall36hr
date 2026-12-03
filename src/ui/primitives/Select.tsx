import { type PrimitiveHTMLProps } from './types';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends PrimitiveHTMLProps<
  Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'>
> {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
  placeholder?: string;
  /** 隱藏括號內臨床備註，只顯示主要標籤 */
  maskParenthetical?: boolean;
  'aria-label': string;
}

function displayLabel(label: string, mask: boolean): string {
  if (!mask) return label;
  const idx = label.indexOf('（');
  if (idx === -1) return label;
  return label.slice(0, idx).trim();
}

export function Select({
  options,
  value,
  onChange,
  compact = false,
  placeholder,
  maskParenthetical = false,
  disabled,
  className,
  'aria-label': ariaLabel,
  ...rest
}: SelectProps) {
  const wrapClass = ['ui-prim-select', compact ? 'ui-prim-select--compact' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <label className={wrapClass}>
      <select
        className="ui-prim-select__native"
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      >
        {placeholder !== undefined ? (
          <option value="">{placeholder}</option>
        ) : null}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {displayLabel(opt.label, maskParenthetical)}
          </option>
        ))}
      </select>
    </label>
  );
}