import { type ChipKind, type PrimitiveHTMLProps } from './types';

export interface ChipProps extends PrimitiveHTMLProps<
  React.ButtonHTMLAttributes<HTMLButtonElement>
> {
  kind?: ChipKind;
  selected?: boolean;
  children: React.ReactNode;
}

export function Chip({
  kind = 'toggle',
  selected = false,
  disabled,
  children,
  className,
  type = 'button',
  ...rest
}: ChipProps) {
  const classes = [
    'ui-prim-chip',
    selected ? 'ui-prim-chip--selected' : '',
    disabled ? 'ui-prim-chip--disabled' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const toggleRole = rest.role;
  const useAriaPressed = kind === 'toggle' && toggleRole !== 'checkbox' && toggleRole !== 'radio';

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled}
      aria-pressed={useAriaPressed ? selected : undefined}
      data-kind={kind}
      {...rest}
    >
      {children}
    </button>
  );
}
