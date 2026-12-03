import { useEffect, useState, type ReactNode } from 'react';
import { Activity } from 'lucide-react';
import { Badge, IconButton } from '@/ui/primitives';
import { mewsTone, type NibpReading } from '@/ui/mock/clinicalMock';

const ECG = '0,14 18,14 24,14 28,4 32,22 36,14 58,14 66,14 70,6 74,20 78,14 120,14';
const PLETH = '0,14 16,14 24,6 32,18 44,14 70,14 78,8 86,16 104,14 120,14';
const ABP = '0,16 22,16 28,5 34,20 42,16 74,16 80,6 86,19 96,16 120,16';

function prefersReducedMotion(): boolean {
  if (typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function useGentle(base: number, span: number): number {
  const [value, setValue] = useState(base);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let step = 0;
    const id = window.setInterval(() => {
      step += 1;
      const delta = (step % (span * 2 + 1)) - span;
      setValue(base + delta);
    }, 1200);
    return () => window.clearInterval(id);
  }, [base, span]);
  return value;
}

/**
 * Figma「Cardiac Monitor Revised」（03e / 81:927）：
 * 左欄 header + 波形，右欄直排參數。不可收合，冇 ⌃。
 */
export function CardiacMonitor({
  bedId,
  patientName,
  age,
  sex,
  complaint,
  mews,
  nibp,
  onMeasureNibp,
}: {
  bedId: string;
  patientName: string;
  age: number;
  sex: '男' | '女';
  complaint: string;
  mews: number;
  nibp: NibpReading;
  onMeasureNibp: () => void;
}) {
  const hr = useGentle(91, 2);
  const spo2 = useGentle(92, 1);
  const rr = useGentle(20, 1);
  const abpSys = useGentle(120, 3);
  const abpDia = useGentle(73, 2);
  const sexMark = sex === '男' ? 'M' : 'F';

  return (
    <section
      className="bz-monitor"
      data-testid="cardiac-monitor"
      data-design="revised"
      aria-label="監察儀"
    >
      <div className="bz-mon-main">
        <header className="bz-mon-head">
          <strong>
            Bed {bedId} · {patientName}
          </strong>
          <span>
            {age}
            {sexMark} · {complaint}
          </span>
          <div className="bz-mon-rhythm">
            <span>節律 Rhythm：Sinus</span>
            <Badge variant={{ kind: 'tone', tone: mewsTone(mews) }}>MEWS {mews}</Badge>
          </div>
        </header>
        <div className="bz-mon-waves">
          <Wave label="II" tone="ecg" points={ECG} />
          <Wave label="Pleth" tone="pleth" points={PLETH} />
          <Wave label="ABP" tone="abp" points={ABP} />
        </div>
      </div>
      <ul className="bz-mon-params">
        <Param testId="vital-hr" tone="hr" label="HR" unit="bpm" value={String(hr)} />
        <Param testId="vital-spo2" tone="spo2" label="SpO2" unit="%" value={String(spo2)} />
        <Param
          testId="nibp-value"
          tone="nibp"
          label="NIBP"
          unit="mmHg"
          value={`${String(nibp.sys)}/${String(nibp.dia)}`}
          measure={
            <IconButton
              icon={Activity}
              compact
              variant="ghost"
              className="bz-mon-measure"
              aria-label="量 NIBP"
              data-testid="nibp-measure"
              onClick={onMeasureNibp}
            />
          }
        />
        <Param testId="vital-rr" tone="rr" label="RR" unit="/min" value={String(rr)} />
        <Param testId="vital-temp" tone="temp" label="Temp" unit="°C" value="36.8" />
        <Param
          testId="vital-abp"
          tone="abp"
          label="ABP"
          unit="mmHg"
          value={`${String(abpSys)}/${String(abpDia)}`}
        />
      </ul>
    </section>
  );
}

function Param({
  testId,
  tone,
  label,
  unit,
  value,
  measure,
}: {
  testId: string;
  tone: string;
  label: string;
  unit: string;
  value: string;
  measure?: ReactNode;
}) {
  return (
    <li className={`bz-mon-param bz-mon-param--${tone}`}>
      <span className="bz-mon-param-name">
        <span>{label}</span>
        <span className="bz-mon-unit">{unit}</span>
      </span>
      <span className="bz-mon-param-read">
        {measure}
        <strong data-testid={testId}>{value}</strong>
      </span>
    </li>
  );
}

function Wave({
  label,
  tone,
  points,
}: {
  label: string;
  tone: 'ecg' | 'pleth' | 'abp';
  points: string;
}) {
  return (
    <div className={`bz-mon-wave bz-mon-wave--${tone}`}>
      <span>{label}</span>
      <svg viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points} />
      </svg>
    </div>
  );
}
