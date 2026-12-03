import { useEffect, useState } from 'react';
import { Button, Card } from '@/ui/primitives';
import type { NibpReading } from '@/ui/mock/clinicalMock';

const WAVE = '0,18 8,18 14,18 18,6 22,30 26,18 40,18 48,18 52,8 56,28 60,18 80,18 120,18';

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

export function CardiacMonitor({
  bedId,
  patientName,
  nibp,
  onMeasureNibp,
}: {
  bedId: string;
  patientName: string;
  nibp: NibpReading;
  onMeasureNibp: () => void;
}) {
  const hr = useGentle(92, 2);
  const spo2 = useGentle(94, 1);
  const rr = useGentle(22, 1);
  const abpSys = useGentle(108, 3);
  const abpDia = useGentle(64, 2);

  return (
    <Card variant="floating" className="bz-monitor bz-mon" data-testid="cardiac-monitor">
      <div className="bz-monitor-grid">
        <div className="bz-waves">
          <header>
            <span>
              監察儀 · {bedId} · {patientName}
            </span>
            <span>Lead II</span>
          </header>
          <Wave tone="ecg" />
          <Wave tone="pleth" />
          <Wave tone="abp" />
        </div>
        <div>
          <ul className="bz-params">
            <Param testId="vital-hr" tone="hr" label="HR" value={String(hr)} />
            <Param testId="vital-spo2" tone="spo2" label="SpO2" value={String(spo2)} />
            <Param testId="vital-rr" tone="rr" label="RR" value={String(rr)} />
            <Param
              testId="vital-abp"
              tone="abp"
              label="ABP"
              value={`${String(abpSys)}/${String(abpDia)}`}
            />
            <Param
              testId="nibp-value"
              tone="nibp"
              label="NIBP"
              value={`${String(nibp.sys)}/${String(nibp.dia)}`}
            />
          </ul>
          <Button size="sm" variant="secondary" data-testid="nibp-measure" onClick={onMeasureNibp}>
            量 NIBP
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Param({
  testId,
  tone,
  label,
  value,
}: {
  testId: string;
  tone: string;
  label: string;
  value: string;
}) {
  return (
    <li>
      <span className={`bz-param bz-param--${tone}`}>{label}</span>
      <strong data-testid={testId}>{value}</strong>
    </li>
  );
}

function Wave({ tone }: { tone: 'ecg' | 'pleth' | 'abp' }) {
  return (
    <svg className="bz-wave" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true">
      <polyline className={`bz-wave-line bz-wave-line--${tone}`} points={WAVE} />
    </svg>
  );
}
