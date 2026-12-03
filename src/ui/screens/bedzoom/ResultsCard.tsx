import { useState } from 'react';
import { Droplets, FlaskConical, LayoutGrid, Radiation } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge, Card, EmptyState, IconButton, ListRow } from '@/ui/primitives';
import {
  resultVisible,
  type LogEntry,
  type ResultFilter,
  type ResultItem,
  type ResultRow,
} from '@/ui/mock/clinicalMock';

const FILTERS: { id: ResultFilter; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: '全部', icon: LayoutGrid },
  { id: 'labs', label: '化驗 Labs', icon: FlaskConical },
  { id: 'radiology', label: '放射 Radiology', icon: Radiation },
  { id: 'poct', label: 'POCT', icon: Droplets },
];

export function ResultsCard({ rows, log }: { rows: ResultRow[]; log: LogEntry[] }) {
  const [filter, setFilter] = useState<ResultFilter>('all');
  const visible = resultVisible(rows, filter);

  return (
    <div className="bz-right-lower">
      <Card
        variant="floating"
        className="bz-card bz-results"
        title="報告 Results"
        collapsible
        data-testid="results-card"
        headerAction={
          <div className="bz-filters" data-testid="result-filters">
            {FILTERS.map((item) => (
              <IconButton
                key={item.id}
                icon={item.icon}
                compact
                variant={filter === item.id ? 'surface' : 'ghost'}
                className={filter === item.id ? 'bz-filter bz-filter--on' : 'bz-filter'}
                aria-label={item.label}
                aria-pressed={filter === item.id}
                data-testid={`result-filter-${item.id}`}
                onClick={() => setFilter(item.id)}
              />
            ))}
          </div>
        }
      >
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 可捲動結果清單要俾鍵盤聚焦 */}
        <div className="bz-results-list" tabIndex={0} aria-label="結果清單">
          {visible.length === 0 ? <EmptyState title="沒有符合的結果" /> : null}
          {visible.map((row) =>
            row.kind === 'group' ? (
              <GroupRow key={row.id} row={row} />
            ) : (
              <SingleRow key={row.id} row={row} />
            ),
          )}
        </div>
      </Card>
      <Card
        variant="floating"
        className="bz-card bz-log-card"
        title="行動記錄 Action Log"
        collapsible
        data-testid="action-log"
      >
        {log.length === 0 ? <EmptyState title="未有行動" /> : null}
        {log.map((entry) => (
          <ListRow
            key={entry.id}
            density="compact"
            data-testid={`log-${entry.id}`}
            leading={<span>{entry.time}</span>}
            primary={entry.summary}
            secondary={entry.detail ?? ''}
            trailing={
              <Badge variant={{ kind: 'tone', tone: 'info' }}>
                {entry.status === '已開立' ? '已開立 ORDERED' : entry.status}
              </Badge>
            }
          />
        ))}
      </Card>
    </div>
  );
}

function GroupRow({ row }: { row: Extract<ResultRow, { kind: 'group' }> }) {
  return (
    <div data-testid={`result-${row.id}`}>
      <div className="bz-section">
        <Badge variant={{ kind: 'tone', tone: 'danger' }}>{row.badge}</Badge> {row.title}
      </div>
      {row.items.map((item) => (
        <ValueLine key={item.id} item={item} />
      ))}
    </div>
  );
}

function SingleRow({ row }: { row: Extract<ResultRow, { kind: 'single' }> }) {
  return (
    <div data-testid={`result-${row.id}`}>
      <div className="bz-result-item">
        <div>
          <Badge variant={{ kind: 'tone', tone: row.filter === 'radiology' ? 'warn' : 'info' }}>
            {row.badge}
          </Badge>{' '}
          <strong>{row.title}</strong>
          {row.time ? <div className="bz-section">{row.time}</div> : null}
        </div>
        <div className="bz-result-ref">{row.ref ?? ''}</div>
        <div className="bz-result-values">
          {row.report ? <p className="bz-report">{row.report}</p> : null}
          {row.chips?.slice(0, 5).map((chip, index) => (
            <Badge
              key={`${chip.label}-${chip.value}-${String(index)}`}
              variant={
                chip.latest === true
                  ? { kind: 'result-flag', flag: chip.flag, latest: true }
                  : { kind: 'result-flag', flag: chip.flag }
              }
            >
              {chip.label ? `${chip.label} ` : ''}
              {chip.value}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}

function ValueLine({ item }: { item: ResultItem }) {
  return (
    <div className="bz-result-item" data-testid={`result-item-${item.id}`}>
      <span>{item.label}</span>
      <span className="bz-result-ref">{item.ref}</span>
      <span className="bz-result-values">
        {item.chips.slice(0, 5).map((chip, index) => (
          <Badge
            key={`${chip.value}-${String(index)}`}
            variant={
              chip.latest === true
                ? { kind: 'result-flag', flag: chip.flag, latest: true }
                : { kind: 'result-flag', flag: chip.flag }
            }
          >
            {chip.value}
          </Badge>
        ))}
      </span>
    </div>
  );
}
