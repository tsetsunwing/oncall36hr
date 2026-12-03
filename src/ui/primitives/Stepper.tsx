import { useCallback } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Chip } from './Chip';
import { IconButton } from './IconButton';
import { type PrimitiveHTMLProps } from './types';

export interface StepperPreset {
  value: number;
  label: string;
}

export interface StepperProps extends PrimitiveHTMLProps<
  Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'>
> {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  presets?: StepperPreset[];
  'aria-label': string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  unit,
  presets,
  'aria-label': ariaLabel,
  className,
  ...rest
}: StepperProps) {
  const bump = useCallback(
    (delta: number) => {
      const next = clamp(Math.round((value + delta) / step) * step, min, max);
      onChange(next);
    },
    [max, min, onChange, step, value],
  );

  return (
    <div
      className={['ui-prim-stepper', className].filter(Boolean).join(' ')}
      aria-label={ariaLabel}
      {...rest}
    >
      <IconButton
        icon={Minus}
        aria-label="減少"
        variant="ghost"
        compact
        disabled={value <= min}
        onClick={() => bump(-step)}
      />
      <input
        className="ui-prim-stepper__value"
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={`${ariaLabel} 數值`}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(clamp(parsed, min, max));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            bump(step);
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            bump(-step);
          }
        }}
      />
      {unit ? (
        <span className="ui-prim-chip ui-prim-chip--selected ui-prim-chip--unit">{unit}</span>
      ) : null}
      <IconButton
        icon={Plus}
        aria-label="增加"
        variant="ghost"
        compact
        disabled={value >= max}
        onClick={() => bump(step)}
      />
      {presets?.map((p) => (
        <Chip
          key={p.value}
          kind="toggle"
          selected={value === p.value}
          onClick={() => onChange(p.value)}
        >
          {p.label}
        </Chip>
      ))}
    </div>
  );
}
