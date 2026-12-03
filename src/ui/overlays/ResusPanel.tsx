import { useEffect, useState } from 'react';
import { Badge, Button, Banner, Card, ChipGroup, ProgressMeter, Stepper } from '@/ui/primitives';

const RHYTHMS = [
  { value: 'VF', label: 'VF' },
  { value: 'pVT', label: 'pVT' },
  { value: 'PEA', label: 'PEA' },
  { value: 'Asystole', label: 'Asystole' },
];

const AIRWAY = [
  { value: 'o2', label: '高流量 O₂' },
  { value: 'ett', label: '考慮 ETT' },
  { value: 'bvm', label: 'BVM 通氣' },
];

export interface ResusPanelProps {
  onFeedback?: (msg: string) => void;
}

export function ResusPanel({ onFeedback }: ResusPanelProps) {
  const [rhythm, setRhythm] = useState('VF');
  const [cycleSec, setCycleSec] = useState(120);
  const [compressions, setCompressions] = useState(0);
  const [joules, setJoules] = useState(200);
  const [airway, setAirway] = useState<string[]>(['o2']);
  const [rosc, setRosc] = useState(false);
  const [terminated, setTerminated] = useState(false);

  const cprActive = !rosc && !terminated;

  useEffect(() => {
    if (!cprActive) return;
    const timer = window.setInterval(() => {
      setCycleSec((s) => (s > 0 ? s - 1 : 120));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cprActive]);

  return (
    <section className="outer-overlay-panel" data-testid="outer-resus-panel">
      <Banner tone="critical">ACLS Code Blue · 床邊復甦</Banner>
      <Card variant="solid" title="心律 Rhythm">
        <div className="outer-resus__row">
          <Badge variant={{ kind: 'tone', tone: 'danger' }}>{rhythm}</Badge>
          <ChipGroup
            aria-label="心律選擇"
            options={RHYTHMS}
            value={rhythm}
            onChange={(v) => {
              const next = Array.isArray(v) ? (v[0] ?? rhythm) : v;
              setRhythm(next);
              onFeedback?.(`心律：${next}`);
            }}
          />
        </div>
      </Card>
      <div className="outer-overlay__grid-2">
        <Card variant="solid" title="CPR 週期">
          <p className="outer-resus__counter">倒數 {cycleSec}s</p>
          <ProgressMeter variant="bar" value={((120 - cycleSec) / 120) * 100} label="2-min cycle" />
          <p className="outer-resus__counter">按壓次數 {compressions}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={!cprActive}
            onClick={() => setCompressions((c) => c + 1)}
            data-testid="outer-resus-compression"
          >
            +1 按壓
          </Button>
        </Card>
        <Card variant="solid" title="Defibrillation">
          <Stepper
            aria-label="除顫能量 Joules"
            value={joules}
            min={120}
            max={360}
            step={20}
            unit="J"
            onChange={setJoules}
          />
          <Button
            variant="danger"
            disabled={!cprActive}
            onClick={() => onFeedback?.(`Shock ${joules} J delivered (mock)`)}
            data-testid="outer-resus-shock"
          >
            Shock
          </Button>
        </Card>
      </div>
      <Card variant="solid" title="IV 藥物 Quick orders">
        <div className="outer-resus__row">
          <Button
            variant="primary"
            size="sm"
            onClick={() => onFeedback?.('已落 Adrenaline 1 mg IV')}
          >
            Adrenaline 1 mg IV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onFeedback?.('已落 Amiodarone 300 mg IV')}
          >
            Amiodarone 300 mg IV
          </Button>
        </div>
      </Card>
      <Card variant="solid" title="氣道 Airway checklist">
        <ChipGroup
          aria-label="氣道步驟"
          multi
          options={AIRWAY}
          value={airway}
          onChange={(v) => setAirway(Array.isArray(v) ? v : [typeof v === 'string' ? v : ''])}
        />
      </Card>
      <div className="outer-resus__row">
        <Button
          variant="primary"
          disabled={!cprActive}
          onClick={() => {
            setRosc(true);
            onFeedback?.('ROSC 已記錄');
          }}
        >
          ROSC
        </Button>
        <Button
          variant="danger"
          disabled={terminated || rosc}
          data-testid="outer-resus-terminate"
          onClick={() => {
            setTerminated(true);
            onFeedback?.('已終止復甦');
          }}
        >
          Terminate
        </Button>
      </div>
      {rosc ? <Banner tone="info">已達 ROSC · 轉 ICU 監察（mock）</Banner> : null}
      {terminated ? (
        <Banner tone="warn" data-testid="outer-resus-terminated">
          復甦已終止 · CPR 計時已停止
        </Banner>
      ) : null}
    </section>
  );
}
