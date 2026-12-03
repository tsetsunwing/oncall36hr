import { CardiacMonitor } from './CardiacMonitor';
import { BodyCard } from './BodyCard';
import { ChartCard } from './ChartCard';
import { ClinicalDock } from './ClinicalDock';
import { MarCard } from './MarCard';
import { ResultsCard } from './ResultsCard';
import type {
  ChatLine,
  LogEntry,
  MarRow,
  MockPatient,
  NibpReading,
  OrderDraft,
  ResultRow,
} from '@/ui/mock/clinicalMock';

export function BedZoom({
  patient,
  mar,
  results,
  log,
  chat,
  nibp,
  onSubmit,
  onChat,
  onMeasureNibp,
}: {
  patient: MockPatient;
  mar: MarRow[];
  results: ResultRow[];
  log: LogEntry[];
  chat: ChatLine[];
  nibp: NibpReading;
  onSubmit: (draft: OrderDraft) => void;
  onChat: (text: string) => void;
  onMeasureNibp: () => void;
}) {
  const lines = chat.slice(-6);
  return (
    <div className="bz" data-testid="bedzoom">
      <div className="bz-grid">
        <CardiacMonitor
          bedId={patient.bedId}
          patientName={patient.name}
          nibp={nibp}
          onMeasureNibp={onMeasureNibp}
        />
        <MarCard rows={mar} />
        <ChartCard patient={patient} mar={mar} results={results} />
        <BodyCard />
        <ResultsCard rows={results} log={log} />
        <div className="bz-chat" data-testid="chat-history" aria-live="polite">
          {lines.map((line) => (
            <div
              key={line.id}
              className={line.who === 'nurse' ? 'bz-chat-card bz-chat-card--nurse' : 'bz-chat-card'}
              data-testid="chat-line"
            >
              <span className="bz-chat-who">{line.who === 'nurse' ? '護士' : '你'}</span>
              <span>{line.text}</span>
            </div>
          ))}
        </div>
      </div>
      <ClinicalDock onSubmit={onSubmit} onChat={onChat} />
    </div>
  );
}
