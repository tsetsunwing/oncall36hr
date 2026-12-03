import type { LucideIcon } from 'lucide-react';
import { type IconButtonVariant, type PrimitiveHTMLProps, type PrimitiveSize } from './types';

export interface IconButtonProps extends PrimitiveHTMLProps<
  React.ButtonHTMLAttributes<HTMLButtonElement>
> {
  icon: LucideIcon;
  /** 螢幕閱讀器及 tooltip 用嘅中文標籤（必填） */
  'aria-label': string;
  size?: PrimitiveSize;
  variant?: IconButtonVariant;
  /** 28×28 緊湊式（Bed Zoom ⌃、filter 掣） */
  compact?: boolean;
}

export function IconButton({
  icon: Icon,
  size = 'sm',
  variant = 'surface',
  compact = false,
  className,
  type = 'button',
  'aria-label': ariaLabel,
  ...rest
}: IconButtonProps) {
  const classes = [
    'ui-prim-icon-btn',
    compact ? 'ui-prim-icon-btn--compact' : `ui-prim-icon-btn--${size}`,
    `ui-prim-icon-btn--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      aria-label={ariaLabel}
      title={ariaLabel}
      {...rest}
    >
      <Icon size={compact || size === 'sm' ? 14 : 16} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}