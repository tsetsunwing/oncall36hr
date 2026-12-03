import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';
import { IconButton } from './IconButton';
import { useEscapeDismiss } from './hooks';

export interface ModalAction {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  onClick: () => void;
}

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footerActions?: ModalAction[];
  'aria-label'?: string;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footerActions,
  'aria-label': ariaLabel,
}: ModalProps) {
  const titleId = useId();
  useEscapeDismiss(open, onClose);

  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add('ui-prim-modal-open');
    return () => document.documentElement.classList.remove('ui-prim-modal-open');
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="ui-kit-host ui-prim-scope ui-prim-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ModalDialog titleId={titleId} ariaLabel={ariaLabel}>
        <Card variant="solid">
          <div className="ui-prim-card__header">
            <h2 id={titleId} className="ui-prim-card__title">
              {title}
            </h2>
            <IconButton
              icon={X}
              aria-label="關閉對話框"
              variant="ghost"
              compact
              onClick={onClose}
            />
          </div>
          <div className="ui-prim-modal__body">{children}</div>
          {footerActions && footerActions.length > 0 ? (
            <div className="ui-prim-modal__footer">
              {footerActions.map((action) => (
                <Button
                  key={action.label}
                  variant={action.variant ?? 'secondary'}
                  size="sm"
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          ) : null}
        </Card>
      </ModalDialog>
    </div>,
    document.body,
  );
}

function ModalDialog({
  titleId,
  ariaLabel,
  children,
}: {
  titleId: string;
  ariaLabel: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={ariaLabel}
      className="ui-prim-modal"
      data-testid="ui-prim-modal"
    >
      {children}
    </div>
  );
}
