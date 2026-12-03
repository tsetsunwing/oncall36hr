import { Search, X } from 'lucide-react';
import { type PrimitiveHTMLProps, type TextFieldVariant } from './types';
import { Button } from './Button';
import { IconButton } from './IconButton';

export interface TextInputProps extends PrimitiveHTMLProps<
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'size'>
> {
  variant?: TextFieldVariant;
  label?: string;
  error?: string;
  onValueChange?: (value: string) => void;
  onSubmit?: () => void;
  submitLabel?: string;
}

export function TextInput({
  variant = 'default',
  label,
  error,
  disabled,
  readOnly,
  value,
  onValueChange,
  onSubmit,
  submitLabel = '傳送',
  className,
  id,
  ...rest
}: TextInputProps) {
  const inputId = id ?? (label ? `ui-prim-input-${label}` : undefined);
  const wrapClasses = [
    'ui-prim-input-wrap',
    variant === 'composer' ? 'ui-prim-input-wrap--composer' : '',
    error ? 'ui-prim-input-wrap--error' : '',
    disabled ? 'ui-prim-input-wrap--disabled' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const control = (
    <div className={wrapClasses}>
      {variant === 'search' ? <Search size={14} aria-hidden="true" /> : null}
      <input
        id={inputId}
        className="ui-prim-input"
        disabled={disabled}
        readOnly={readOnly}
        value={value}
        onChange={(e) => onValueChange?.(e.target.value)}
        onKeyDown={(e) => {
          if (variant === 'composer' && e.key === 'Enter' && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        {...rest}
      />
      {variant === 'search' && typeof value === 'string' && value.length > 0 ? (
        <IconButton
          icon={X}
          aria-label="清除搜尋"
          variant="ghost"
          compact
          type="button"
          onClick={() => onValueChange?.('')}
        />
      ) : null}
      {variant === 'composer' && onSubmit ? (
        <Button size="sm" variant="primary" type="button" onClick={onSubmit}>
          {submitLabel}
        </Button>
      ) : null}
    </div>
  );

  if (!label && !error) return control;

  return (
    <div className="ui-prim-field">
      {label ? (
        <label className="ui-prim-field__label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      {control}
      {error ? <span className="ui-prim-field__hint">{error}</span> : null}
    </div>
  );
}
