import { type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { type BannerTone, type PrimitiveHTMLProps } from './types';

export interface BannerAction {
  label: string;
  onClick: () => void;
}

export interface BannerProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLDivElement>> {
  tone: BannerTone;
  children: ReactNode;
  actions?: BannerAction[];
  onDismiss?: () => void;
}

export function Banner({ tone, children, actions, onDismiss, className, ...rest }: BannerProps) {
  return (
    <div
      className={['ui-prim-banner', `ui-prim-banner--${tone}`, className].filter(Boolean).join(' ')}
      role={tone === 'critical' ? 'alert' : 'status'}
      {...rest}
    >
      <div className="ui-prim-banner__body">{children}</div>
      {actions && actions.length > 0 ? (
        <div className="ui-prim-banner__actions">
          {actions.map((a) => (
            <Button
              key={a.label}
              size="sm"
              variant={tone === 'critical' ? 'hud' : 'secondary'}
              onClick={a.onClick}
            >
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
      {onDismiss ? (
        <div className="ui-prim-banner__dismiss">
          <IconButton
            icon={X}
            aria-label="關閉提示"
            variant="ghost"
            compact
            className="ui-prim-banner__dismiss-btn"
            onClick={onDismiss}
          />
        </div>
      ) : null}
    </div>
  );
}
