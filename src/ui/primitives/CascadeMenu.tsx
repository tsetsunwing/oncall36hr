import { type ReactNode } from 'react';

export interface CascadeLevel {
  id: string;
  title: string;
  options: { id: string; label: string }[];
}

export interface CascadeMenuProps {
  levels: CascadeLevel[];
  active: Record<string, string | undefined>;
  onSelect: (levelId: string, optionId: string) => void;
  footer?: ReactNode;
}

/** Bottom Dock L1 → L2 → L3 級聯選單（非定位元件，放入 Popover 內） */
export function CascadeMenu({ levels, active, onSelect, footer }: CascadeMenuProps) {
  return (
    <div className="ui-prim-cascade" data-testid="cascade-menu">
      {levels.map((level) => (
        <div key={level.id} className="ui-prim-cascade__col" role="menu" aria-label={level.title}>
          <div className="ui-prim-field__label">{level.title}</div>
          {level.options.map((opt) => {
            const isActive = active[level.id] === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                className={[
                  'ui-prim-cascade__item',
                  isActive ? 'ui-prim-cascade__item--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => onSelect(level.id, opt.id)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      ))}
      {footer}
    </div>
  );
}
