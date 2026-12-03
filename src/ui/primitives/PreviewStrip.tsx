import { Badge, type BadgeVariant } from './Badge';
import { type RouteCode } from './types';
import { type PrimitiveHTMLProps } from './types';

export interface PreviewStripProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLDivElement>> {
  route?: RouteCode;
  doseLine: string;
  label?: string;
}

export function PreviewStrip({
  route,
  doseLine,
  label = 'MAR 預覽',
  className,
  ...rest
}: PreviewStripProps) {
  const routeBadge: BadgeVariant | undefined = route
    ? { kind: 'route', route }
    : undefined;

  return (
    <div
      className={['ui-prim-preview-strip', className].filter(Boolean).join(' ')}
      aria-live="polite"
      data-testid="preview-strip"
      {...rest}
    >
      <span className="ui-prim-preview-strip__label">{label}</span>
      {routeBadge ? <Badge variant={routeBadge}>{route}</Badge> : null}
      <span>{doseLine}</span>
    </div>
  );
}