import {
  cloneElement,
  isValidElement,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useClickOutside, useEscapeDismiss } from './hooks';
import { type PrimitiveHTMLProps } from './types';

export interface PopoverProps extends PrimitiveHTMLProps<React.HTMLAttributes<HTMLDivElement>> {
  trigger: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  clamp?: boolean;
  placement?: 'above' | 'below';
}

export function Popover({
  trigger,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
  clamp = true,
  placement = 'above',
  className,
  ...rest
}: PopoverProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolled;
  const setOpen = (next: boolean) => {
    onOpenChange?.(next);
    if (controlledOpen === undefined) setUncontrolled(next);
  };
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  useClickOutside(wrapRef, open, () => setOpen(false));
  useEscapeDismiss(open, () => setOpen(false));

  const triggerNode = isValidElement(trigger) ? (
    cloneElement(
      trigger as ReactElement<{
        onClick?: (e: React.MouseEvent) => void;
        'aria-expanded'?: boolean;
        'aria-controls'?: string;
      }>,
      {
        onClick: (e: React.MouseEvent) => {
          (trigger as ReactElement<{ onClick?: (ev: React.MouseEvent) => void }>).props.onClick?.(
            e,
          );
          if (!e.defaultPrevented) setOpen(!open);
        },
        'aria-expanded': open,
        'aria-controls': panelId,
      },
    )
  ) : (
    <button
      type="button"
      className="ui-prim-btn ui-prim-btn--secondary ui-prim-btn--md"
      onClick={() => setOpen(!open)}
    >
      {trigger}
    </button>
  );

  return (
    <div
      ref={wrapRef}
      className={['ui-prim-popover-anchor', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {triggerNode}
      {open ? (
        <div
          id={panelId}
          role="dialog"
          className={[
            'ui-prim-popover-panel',
            clamp ? 'ui-prim-popover-panel--clamp' : '',
            placement === 'above' ? 'ui-prim-popover-panel--above' : 'ui-prim-popover-panel--below',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
