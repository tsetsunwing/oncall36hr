import { type PrimitiveHTMLProps } from './types';

export interface TextAreaProps extends PrimitiveHTMLProps<
  Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'>
> {
  label?: string;
  error?: string;
  onValueChange?: (value: string) => void;
}

export function TextArea({
  label,
  error,
  disabled,
  readOnly,
  value,
  onValueChange,
  className,
  id,
  ...rest
}: TextAreaProps) {
  const inputId = id ?? (label ? `ui-prim-textarea-${label}` : undefined);
  const areaClass = [
    'ui-prim-textarea',
    error ? 'ui-prim-textarea--error' : '',
    disabled ? 'ui-prim-input-wrap--disabled' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const control = (
    <textarea
      id={inputId}
      className={areaClass}
      disabled={disabled}
      readOnly={readOnly}
      value={value}
      onChange={(e) => onValueChange?.(e.target.value)}
      {...rest}
    />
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
