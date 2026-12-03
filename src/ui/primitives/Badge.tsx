import { type BadgeTone, type PrimitiveHTMLProps, type ResultFlag, type RouteCode } from './types';

export type BadgeVariant =
  | { kind: 'tone'; tone: BadgeTone }
  | { kind: 'route'; route: RouteCode }
  | { kind: 'result-flag'; flag: ResultFlag; latest?: boolean };

export interface BadgeProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLSpanElement>> {
  variant: BadgeVariant;
  children: React.ReactNode;
}

function badgeClass(variant: BadgeVariant): string {
  if (variant.kind === 'tone') return `ui-prim-badge--${variant.tone}`;
  if (variant.kind === 'route') return `ui-prim-badge--route-${variant.route.toLowerCase()}`;
  const flag = variant.flag.toLowerCase();
  return `ui-prim-badge--result-${flag}`;
}

export function Badge({ variant, children, className, ...rest }: BadgeProps) {
  const classes = [
    'ui-prim-badge',
    badgeClass(variant),
    variant.kind === 'result-flag' && variant.latest ? 'ui-prim-badge--latest' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  );
}
