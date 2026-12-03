import type { CSSProperties } from 'react';
import { CardiacMonitor } from './CardiacMonitor';
import { BodyCard } from './BodyCard';
import { ChartCard } from './ChartCard';
import { ClinicalDock } from './ClinicalDock';
import { MarCard } from './MarCard';
import { ResultsCard } from './ResultsCard';
import {
  mewsFor,
  previewAsset,
  type ChatLine,
  type LogEntry,
  type MarRow,
  type MockPatient,
  type NibpReading,
  type OrderDraft,
  type ResultRow,
} from '@/ui/mock/clinicalMock';

/** Figma 03e（1920×1080）卡片係疊喺全出血床位上面，唔係固定欄網格。 */
const FRAME_W = 1920;
const FRAME_H = 1080;

function slot(x: number, y: number, w: number, h: number): CSSProperties {
  return {
    left: `${String((x / FRAME_W) * 100)}%`,
    top: `${String((y / FRAME_H) * 100)}%`,
    width: `${String((w / FRAME_W) * 100)}%`,
    height: `${String((h / FRAME_H) * 100)}%`,
  };
}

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
    <div className="bz" data-testid="bedzoom" data-layout="overlay">
      <div className="bz-frame">
        <div
          className="bz-bleed"
          style={{ backgroundImage: `url("${previewAsset(patient.art)}")` }}
          aria-hidden="true"
        />
        <div className="bz-slot bz-slot--monitor" style={slot(24, 100, 470, 200)}>
          <CardiacMonitor
            bedId={patient.bedId}
            patientName={patient.name}
            age={patient.age}
            sex={patient.sex}
            complaint={patient.complaint}
            mews={mewsFor(patient.bedId)}
            nibp={nibp}
            onMeasureNibp={onMeasureNibp}
          />
        </div>
        <div className="bz-slot bz-slot--body" style={slot(24, 336, 322, 618)}>
          <BodyCard />
        </div>
        <div className="bz-slot bz-slot--mar" style={slot(1032, 100, 420, 525.4)}>
          <MarCard rows={mar} />
        </div>
        <div className="bz-slot bz-slot--chart" style={slot(1476, 100, 420, 293)}>
          <ChartCard patient={patient} results={results} />
        </div>
        <div className="bz-slot bz-slot--results" style={slot(1476, 547.6, 420, 424.4)}>
          <ResultsCard rows={results} log={log} />
        </div>
        <div className="bz-slot bz-slot--chat" style={slot(24, 710, 1344, 280)}>
          <div className="bz-chat" data-testid="chat-history" aria-live="polite">
            <div className="bz-chat-title">對話紀錄</div>
            {lines.map((line) => (
              <div
                key={line.id}
                className={
                  line.who === 'nurse' ? 'bz-chat-card bz-chat-card--nurse' : 'bz-chat-card'
                }
                data-testid="chat-line"
              >
                <span className="bz-chat-who">{line.who === 'nurse' ? '護士' : '你'}</span>
                <span>{line.text}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bz-slot bz-slot--dock" style={slot(24, 988, 1872, 72)}>
          <ClinicalDock onSubmit={onSubmit} onChat={onChat} />
        </div>
      </div>
    </div>
  );
}
