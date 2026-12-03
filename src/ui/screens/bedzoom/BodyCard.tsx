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
  { id: 'pain', label: '疼痛 Pain', value: '未評估 Not assessed', next: '3/10' },
  { id: 'agitation', label: '煩躁 Agitation', value: '未評估 Not assessed', next: '1' },
  { id: 'nausea', label: '噁心 Nausea', value: '未評估 Not assessed', next: '0' },
  { id: 'gcs', label: '昏迷指數 GCS', value: '15 · E4 V5 M6', next: '14 · E4 V4 M6' },
  {
    id: 'pupils',
    label: '瞳孔 Pupils',
    value: '左 L 3mm 靈敏 Brisk · 右 R 3mm 靈敏 Brisk',
    next: '左 L 4mm 遲鈍 Sluggish · 右 R 3mm 靈敏 Brisk',
  },
];

function MarkerBadge({
  tone,
  label,
}: {
  tone: (typeof BODY_MARKERS)[number]['tone'];
  label: string;
}) {
  if (tone === 'iv') return <Badge variant={{ kind: 'route', route: 'IV' }}>{label}</Badge>;
  if (tone === 'oxygen') return <Badge variant={{ kind: 'route', route: 'IVF' }}>{label}</Badge>;
  if (tone === 'tube') return <Badge variant={{ kind: 'route', route: 'IM' }}>{label}</Badge>;
  if (tone === 'art') return <Badge variant={{ kind: 'tone', tone: 'danger' }}>{label}</Badge>;
  return <Badge variant={{ kind: 'route', route: 'PO' }}>{label}</Badge>;
}

export function BodyCard() {
  const [neuro, setNeuro] = useState(INITIAL_NEURO);

  return (
    <Card
      variant="floating"
      className="bz-card bz-body"
      title="身體圖 Body Diagram"
      collapsible
      data-testid="body-card"
    >
      <div className="bz-neuro" data-testid="neuro-strip">
        {neuro.map((row) => (
          <div key={row.id} className="bz-neuro-row" data-testid={`neuro-${row.id}`}>
            <span className="bz-neuro-copy">
              <span className="bz-neuro-label">{row.label}</span>
              <span className="bz-neuro-value">{row.value}</span>
            </span>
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
      <div className="bz-body-stage" data-testid="body-stage">
        <div className="bz-silhouette">
          <img src={previewAsset('body-silhouette.svg')} alt="" />
          {BODY_MARKERS.map((marker) => (
            <span
              key={marker.id}
              className={`bz-marker bz-marker--${marker.tone}`}
              data-testid={`marker-${marker.id}`}
              style={{ left: `${String(marker.x)}%`, top: `${String(marker.y)}%` }}
            >
              <MarkerBadge tone={marker.tone} label={marker.label} />
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}
