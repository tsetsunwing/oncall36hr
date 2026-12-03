import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { type ButtonVariant, type PrimitiveHTMLProps, type PrimitiveSize } from './types';

export interface ButtonProps extends PrimitiveHTMLProps<
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'>
> {
  variant?: ButtonVariant;
  size?: PrimitiveSize;
  leadingIcon?: LucideIcon;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  leadingIcon: LeadingIcon,
  loading = false,
  disabled,
  children,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const isDisabled = disabled === true || loading;
  const classes = [
    'ui-prim-btn',
    `ui-prim-btn--${variant}`,
    `ui-prim-btn--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span className="ui-prim-btn__spinner" aria-hidden="true" />
      ) : LeadingIcon ? (
        <span className="ui-prim-btn__icon" aria-hidden="true">
          <LeadingIcon size={size === 'lg' ? 18 : 16} strokeWidth={2} />
        </span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}