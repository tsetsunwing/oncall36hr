import { useCallback, useRef } from 'react';

export interface TabOption {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface TabsProps {
  options: TabOption[];
  value: string;
  onChange: (id: string) => void;
  'aria-label': string;
}

export function Tabs({ options, value, onChange, 'aria-label': ariaLabel }: TabsProps) {
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const focusTab = useCallback((id: string) => {
    tabRefs.current.get(id)?.focus();
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const enabled = options.filter((o) => !o.disabled);
      const idx = enabled.findIndex((o) => o.id === value);
      if (idx < 0) return;

      let nextId: string | undefined;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        nextId = enabled[(idx + 1) % enabled.length]?.id;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        nextId = enabled[(idx - 1 + enabled.length) % enabled.length]?.id;
      } else if (e.key === 'Home') {
        e.preventDefault();
        nextId = enabled[0]?.id;
      } else if (e.key === 'End') {
        e.preventDefault();
        nextId = enabled[enabled.length - 1]?.id;
      }

      if (nextId) {
        onChange(nextId);
        focusTab(nextId);
      }
    },
    [focusTab, onChange, options, value],
  );

  return (
    <div
      className="ui-prim-tabs"
      role="tablist"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          ref={(el) => {
            if (el) tabRefs.current.set(opt.id, el);
            else tabRefs.current.delete(opt.id);
          }}
          type="button"
          role="tab"
          className="ui-prim-tab"
          aria-selected={value === opt.id}
          disabled={opt.disabled}
          tabIndex={value === opt.id ? 0 : -1}
          onClick={() => onChange(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/** 與 Tabs 同一套 pill switch（Zone A/B、Phone、Shift） */
export function SegmentedControl(props: TabsProps) {
  return <Tabs {...props} />;
}
