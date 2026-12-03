import { type BagTrackState, type PrimitiveHTMLProps, type ProgressMeterVariant } from './types';

export type BagScheduleCode = string;

export interface ProgressMeterProps extends PrimitiveHTMLProps<
  React.HTMLAttributes<HTMLDivElement>
> {
  variant?: ProgressMeterVariant;
  /** 0–100 for bar variant */
  value?: number;
  label?: string;
  /** Multi-bag schedule e.g. 2D1S → D-S-D, 3D2S → D-S-D-S-D */
  schedule?: BagScheduleCode;
  /** Per-dot state, length must match expanded schedule */
  bagStates?: BagTrackState[];
}

function expandSchedule(code: BagScheduleCode): ('D' | 'S')[] {
  const normalized = code.toUpperCase();
  const match = /^(\d+)D(\d+)S$/.exec(normalized);
  if (!match) return ['D', 'S', 'D'];
  const dCount = Number(match[1]);
  const sCount = Number(match[2]);
  const out: ('D' | 'S')[] = [];
  let dLeft = dCount;
  let sLeft = sCount;
  while (dLeft > 0 || sLeft > 0) {
    if (dLeft > 0) {
      out.push('D');
      dLeft -= 1;
    }
    if (sLeft > 0) {
      out.push('S');
      sLeft -= 1;
    }
  }
  return out.length > 0 ? out : ['D', 'S', 'D'];
}

export function ProgressMeter({
  variant = 'bar',
  value = 0,
  label,
  schedule = '2D1S',
  bagStates,
  className,
  ...rest
}: ProgressMeterProps) {
  if (variant === 'bag-track') {
    const bags = expandSchedule(schedule);
    const states =
      bagStates ??
      bags.map(
        (_, i) => (i === 0 ? 'done' : i === 1 ? 'infusing' : 'pending') satisfies BagTrackState,
      );

    const nodes: React.ReactNode[] = [];
    bags.forEach((kind, index) => {
      const state = states[index] ?? 'pending';
      nodes.push(
        <span
          key={`dot-${String(index)}`}
          className={['ui-prim-bag-track__dot', `ui-prim-bag-track__dot--${state}`].join(' ')}
          title={`${kind} · ${state}`}
          data-kind={kind}
        />,
      );
      if (index < bags.length - 1) {
        nodes.push(
          <span
            key={`conn-${String(index)}`}
            className="ui-prim-bag-track__connector"
            aria-hidden="true"
          />,
        );
      }
    });

    return (
      <div
        className={['ui-prim-progress', className].filter(Boolean).join(' ')}
        aria-label={label ?? `輸液進度 ${schedule}`}
        data-schedule={schedule}
        data-testid="bag-track"
        {...rest}
      >
        <div className="ui-prim-bag-track" role="img" aria-label={label ?? schedule}>
          {nodes}
        </div>
      </div>
    );
  }

  const pct = Math.min(100, Math.max(0, value));
  return (
    <div className={['ui-prim-progress', className].filter(Boolean).join(' ')} {...rest}>
      {label ? <div className="ui-prim-field__label">{label}</div> : null}
      <progress
        className="ui-prim-progress__native"
        value={pct}
        max={100}
        aria-label={label ?? '進度'}
      />
    </div>
  );
}
