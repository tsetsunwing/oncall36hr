import { type PrimitiveHTMLProps } from './types';

export type ListRowDensity = 'compact' | 'comfortable';

export interface ListRowProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLElement>> {
  primary: string;
  secondary?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  interactive?: boolean;
  density?: ListRowDensity;
  onActivate?: () => void;
}

export function ListRow({
  primary,
  secondary,
  leading,
  trailing,
  interactive = false,
  density = 'comfortable',
  onActivate,
  className,
  ...rest
}: ListRowProps) {
  const classes = [
    'ui-prim-list-row',
    interactive ? 'ui-prim-list-row--interactive' : '',
    density === 'compact' ? 'ui-prim-list-row--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const body = (
    <>
      {leading}
      <div className="ui-prim-list-row__main">
        <div className="ui-prim-list-row__primary">{primary}</div>
        {secondary ? <div className="ui-prim-list-row__secondary">{secondary}</div> : null}
      </div>
      {trailing ? <div className="ui-prim-list-row__trail">{trailing}</div> : null}
    </>
  );

  if (interactive) {
    return (
      <button type="button" className={classes} onClick={onActivate} {...rest}>
        {body}
      </button>
    );
  }

  return (
    <div className={classes} {...rest}>
      {body}
    </div>
  );
}
