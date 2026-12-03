import { Card } from '@/ui/primitives';
import type { MockPatient, ResultRow } from '@/ui/mock/clinicalMock';

export function ChartCard({ patient, results }: { patient: MockPatient; results: ResultRow[] }) {
  const latest = results[0]?.title ?? '未有結果';
  return (
    <Card
      variant="floating"
      className="bz-card bz-chart"
      title="病歷"
      collapsible
      data-testid="chart-card"
    >
      <dl className="bz-fields">
        <Field label="背景" value={`${patient.name} · ${String(patient.age)} · ${patient.sex}`} />
        <Field label="入院原因" value={patient.complaint} />
        <Field label="既往病史 PMH" value={patient.pmh} />
        <Field label="過敏" value={patient.allergies} />
        <Field label="最近化驗與影像" value={latest} />
        <Field label="目前診斷" value={patient.diagnosis} />
      </dl>
    </Card>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="bz-field">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
