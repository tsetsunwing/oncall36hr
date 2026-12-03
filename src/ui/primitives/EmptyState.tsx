import { type ReactNode } from 'react';
import { type PrimitiveHTMLProps } from './types';

export interface EmptyStateProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLDivElement>> {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action, className, ...rest }: EmptyStateProps) {
  return (
    <div className={['ui-prim-empty', className].filter(Boolean).join(' ')} {...rest}>
      <p>
        <strong>{title}</strong>
      </p>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}
