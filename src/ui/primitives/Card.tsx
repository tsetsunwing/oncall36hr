import { useState, type ReactNode } from 'react';
import { ChevronUp } from 'lucide-react';
import { IconButton } from './IconButton';
import { type CardVariant, type PrimitiveHTMLProps } from './types';

export interface CardProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLDivElement>> {
  variant?: CardVariant;
  title?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function Card({
  variant = 'solid',
  title,
  collapsible = false,
  defaultCollapsed = false,
  headerAction,
  children,
  className,
  ...rest
}: CardProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const classes = ['ui-prim-card', `ui-prim-card--${variant}`, className].filter(Boolean).join(' ');

  return (
    <div className={classes} data-collapsed={collapsed ? true : undefined} {...rest}>
      {(Boolean(title) || collapsible || headerAction != null) && (
        <div className="ui-prim-card__header">
          {title ? <h3 className="ui-prim-card__title">{title}</h3> : <span />}
          <div className="ui-prim-list-row__trail">
            {headerAction}
            {collapsible ? (
              <IconButton
                icon={ChevronUp}
                aria-label={collapsed ? '展開卡片' : '收起卡片'}
                compact
                variant="ghost"
                onClick={() => setCollapsed((c) => !c)}
                data-testid="card-collapse"
              />
            ) : null}
          </div>
        </div>
      )}
      {collapsible && collapsed ? null : children}
    </div>
  );
}
