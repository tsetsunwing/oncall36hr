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
  return (
    <div className="ui-prim-tabs" role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          className="ui-prim-tab"
          aria-selected={value === opt.id}
          disabled={opt.disabled}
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
