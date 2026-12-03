import { Card } from '@/ui/primitives';
import type { MockPatient, ResultRow } from '@/ui/mock/clinicalMock';

const RESULT_LINES = [
  '01:40 · CXR：Right lower zone consolidation. No pleural effusion or pneumothorax.',
  '01:51 · ABG：pH 7.43 · pCO₂ 4.4 · pO₂ 8.6 L · HCO₃ 22.5 · Lac 2.4 H',
];

export function ChartCard({ patient, results }: { patient: MockPatient; results: ResultRow[] }) {
  const sex = patient.sex === '女' ? '女 Female' : '男 Male';
  const complaint =
    patient.bedId === 'A5' ? `${patient.complaint} SOB / sputum` : patient.complaint;
  const lines = results.length > 0 ? RESULT_LINES : ['未有結果'];
  return (
    <Card
      variant="floating"
      className="bz-card bz-chart"
      title="病歷 Medical Record"
      collapsible
      data-testid="chart-card"
    >
      <dl className="bz-fields">
        <Field
          label="背景 Background"
          value={`${patient.name} · ${String(patient.age)} · ${sex}`}
        />
        <Field label="入院原因 Reason for Admission" value={complaint} />
        <Field label="既往病史 PMH" value={patient.pmh} />
        <Field label="過敏 Allergies" value={patient.allergies} />
        <div className="bz-field">
          <dt>最近化驗與影像 Results</dt>
          {lines.map((line) => (
            <dd key={line}>{line}</dd>
          ))}
        </div>
        <Field label="目前診斷 Diagnosis" value={patient.diagnosis} />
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
