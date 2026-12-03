import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, Card, IconButton } from '@/ui/primitives';
import { BODY_MARKERS, previewAsset } from '@/ui/mock/clinicalMock';

interface NeuroRow {
  id: string;
  label: string;
  value: string;
  next: string;
}

const INITIAL_NEURO: NeuroRow[] = [
  { id: 'gcs', label: 'GCS', value: '15 · E4 V5 M6', next: '14 · E4 V4 M6' },
  { id: 'pupil-l', label: 'Pupils L', value: '3 mm Brisk', next: '4 mm Sluggish' },
  { id: 'pupil-r', label: 'Pupils R', value: '3 mm Brisk', next: '2 mm Brisk' },
  { id: 'pain', label: 'Pain', value: '未評估', next: '3/10' },
];

export function BodyCard() {
  const [neuro, setNeuro] = useState(INITIAL_NEURO);

  return (
    <Card
      variant="floating"
      className="bz-card bz-body"
      title="身體圖"
      collapsible
      data-testid="body-card"
    >
      <div className="bz-body-stage">
        <img src={previewAsset('body-silhouette.svg')} alt="" />
        {BODY_MARKERS.map((marker) => (
          <span
            key={marker.id}
            className="bz-marker"
            data-testid={`marker-${marker.id}`}
            style={{ left: `${String(marker.x)}%`, top: `${String(marker.y)}%` }}
          >
            {marker.tone === 'iv' ? (
              <Badge variant={{ kind: 'route', route: 'IV' }}>{marker.label}</Badge>
            ) : (
              <Badge variant={{ kind: 'tone', tone: marker.tone === 'warn' ? 'warn' : 'info' }}>
                {marker.label}
              </Badge>
            )}
          </span>
        ))}
      </div>
      <div className="bz-neuro" data-testid="neuro-strip">
        {neuro.map((row) => (
          <div key={row.id} className="bz-neuro-row" data-testid={`neuro-${row.id}`}>
            <span>{row.label}</span>
            <span className="bz-neuro-value">{row.value}</span>
            <IconButton
              icon={RefreshCw}
              compact
              variant="ghost"
              aria-label={`更新 ${row.label}`}
              onClick={() =>
                setNeuro((rows) =>
                  rows.map((item) => (item.id === row.id ? { ...item, value: item.next } : item)),
                )
              }
            />
          </div>
        ))}
      </div>
    </Card>
  );
}
