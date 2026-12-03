import { useState } from 'react';
import { Card, Tabs } from '@/ui/primitives';
import {
  previewAsset,
  type MarRow,
  type MockPatient,
  type ResultRow,
} from '@/ui/mock/clinicalMock';

const TABS = [
  { id: 'bg', label: '背景' },
  { id: 'complaint', label: '入院原因' },
  { id: 'pmh', label: 'PMH' },
  { id: 'allergy', label: '過敏' },
  { id: 'mar', label: 'MAR' },
  { id: 'results', label: '結果' },
  { id: 'dx', label: '診斷' },
];

export function ChartCard({
  patient,
  mar,
  results,
}: {
  patient: MockPatient;
  mar: MarRow[];
  results: ResultRow[];
}) {
  const [tab, setTab] = useState('bg');
  return (
    <Card
      variant="floating"
      className="bz-card bz-chart"
      title="病歷"
      collapsible
      data-testid="chart-card"
    >
      <Tabs aria-label="病歷分頁" options={TABS} value={tab} onChange={setTab} />
      <div className="bz-chart-body" role="tabpanel">
        {tab === 'bg' ? (
          <>
            <img
              className="bz-portrait"
              src={previewAsset(patient.art)}
              alt={`${patient.name} 床邊`}
            />
            <p>
              {patient.bedId} · {patient.name} · {patient.sex} · {patient.age} 歲
            </p>
          </>
        ) : null}
        {tab === 'complaint' ? <p>{patient.complaint}</p> : null}
        {tab === 'pmh' ? <p>{patient.pmh}</p> : null}
        {tab === 'allergy' ? <p>{patient.allergies}</p> : null}
        {tab === 'mar' ? (
          <ul>
            {mar.map((row) => (
              <li key={row.id}>
                {row.drug} · {row.doseLine}
              </li>
            ))}
          </ul>
        ) : null}
        {tab === 'results' ? (
          <ul>
            {results.map((row) => (
              <li key={row.id}>{row.title}</li>
            ))}
          </ul>
        ) : null}
        {tab === 'dx' ? <p>{patient.diagnosis}</p> : null}
      </div>
    </Card>
  );
}
