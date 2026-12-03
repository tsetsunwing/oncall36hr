import { useState } from 'react';
import { Check, CircleCheck } from 'lucide-react';
import { Badge, Card, ChipGroup, EmptyState, ListRow, ProgressMeter } from '@/ui/primitives';
import type { RouteCode } from '@/ui/primitives';
import {
  INITIAL_MAR,
  MAR_FILTERS,
  MAR_SECTION_TITLE,
  marVisible,
  type MarFilter,
  type MarRight,
  type MarRoute,
  type MarRow,
  type MarSection,
} from '@/ui/mock/clinicalMock';

const ROUTE_CODES: readonly RouteCode[] = ['PO', 'IV', 'IVF', 'IM', 'SC', 'NEB', 'SL'];
const ROUTE_LABEL: Record<RouteCode, string> = {
  PO: '口服 PO',
  IV: '靜注 IV',
  IVF: '輸液 IVF',
  IM: '肌注 IM',
  SC: '皮下 SC',
  NEB: '霧化 NEB',
  SL: '舌下 SL',
};
const SECTIONS: MarSection[] = ['due', 'inf', 'reg', 'prn', 'given'];

function isRoute(route: MarRoute): route is RouteCode {
  return (ROUTE_CODES as readonly string[]).includes(route);
}

export function MarCard({ rows = INITIAL_MAR }: { rows?: MarRow[] }) {
  const [filter, setFilter] = useState<MarFilter>('all');
  const visible = marVisible(rows, filter);
  const sections = SECTIONS.filter((section) => visible.some((row) => row.section === section));

  return (
    <Card
      variant="floating"
      className="bz-card bz-mar"
      title="藥物醫囑及給藥 Medication / MAR"
      collapsible
      data-testid="mar-card"
    >
      <ChipGroup
        aria-label="醫囑篩選"
        options={MAR_FILTERS}
        value={filter}
        onChange={(next) => {
          if (typeof next === 'string') setFilter(next as MarFilter);
        }}
      />
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 可捲動醫囑清單要俾鍵盤聚焦 */}
      <div className="bz-mar-list" tabIndex={0} aria-label="藥物醫囑">
        {visible.length === 0 ? <EmptyState title="沒有符合的醫囑" /> : null}
        {sections.map((section) => (
          <section key={section}>
            <div className="bz-section">{MAR_SECTION_TITLE[section]}</div>
            {visible
              .filter((row) => row.section === section)
              .map((row) => (
                <ListRow
                  key={row.id}
                  density="compact"
                  className="bz-mar-row"
                  data-testid={`mar-row-${row.id}`}
                  data-section={row.section}
                  leading={
                    <span className="bz-mar-lead">
                      <span className="bz-mar-date">{row.startDate}</span>
                      <RouteMark route={row.route} vetted={row.vetted === true} />
                    </span>
                  }
                  primary={row.drug}
                  secondary={row.aside ? `${row.doseLine}\n${row.aside}` : row.doseLine}
                  trailing={<MarTrail right={row.right} />}
                />
              ))}
          </section>
        ))}
      </div>
    </Card>
  );
}

function RouteMark({ route, vetted }: { route: MarRoute; vetted: boolean }) {
  return (
    <>
      {isRoute(route) ? (
        <Badge variant={{ kind: 'route', route }}>{ROUTE_LABEL[route]}</Badge>
      ) : (
        <Badge variant={{ kind: 'tone', tone: 'info' }}>{route === 'O2' ? 'O2' : '醫囑'}</Badge>
      )}
      {vetted ? <CircleCheck className="bz-vetted" aria-label="藥劑部已核對" /> : null}
    </>
  );
}

function MarTrail({ right }: { right: MarRight }) {
  if (right.kind === 'due') return <span>{right.time}</span>;
  if (right.kind === 'inf') {
    return (
      <div className="bz-bag">
        <ProgressMeter value={right.progress} />
        <span>剩 12 min</span>
      </div>
    );
  }
  if (right.kind === 'bags') {
    const current = right.states.findIndex((state) => state === 'infusing');
    const bagNo = current >= 0 ? current + 1 : 1;
    return (
      <div className="bz-bag">
        <ProgressMeter variant="bag-track" schedule={right.schedule} bagStates={right.states} />
        <span>
          瓶 Bag {bagNo}/{right.states.length}
        </span>
      </div>
    );
  }
  if (right.kind === 'reg') {
    return (
      <div className="bz-reg-strip">
        {right.ticks.map((tick, index) => (
          <Badge
            key={`${tick.label}-${String(index)}`}
            variant={{ kind: 'tone', tone: tickTone(tick.state) }}
          >
            {tick.label}
          </Badge>
        ))}
      </div>
    );
  }
  if (right.kind === 'prn') {
    return (
      <div className="bz-prn-strip">
        <span>
          {right.last} · {right.next}
        </span>
        {right.note ? (
          <Badge variant={{ kind: 'tone', tone: 'success' }}>{right.note}</Badge>
        ) : null}
      </div>
    );
  }
  return (
    <span className="bz-given">
      <Check className="bz-check" aria-hidden="true" />
      {right.time}
    </span>
  );
}

function tickTone(
  state: 'given' | 'next' | 'up' | 'cancelled',
): 'success' | 'info' | 'neutral' | 'danger' {
  if (state === 'given') return 'success';
  if (state === 'next') return 'info';
  if (state === 'cancelled') return 'danger';
  return 'neutral';
}
