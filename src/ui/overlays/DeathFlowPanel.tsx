import { useState } from 'react';
import { Banner, Button, Card, Chip, ChipGroup, TextArea, TextInput } from '@/ui/primitives';

const CHECKLIST = [
  { value: 'pulse', label: '無脈搏 No pulse' },
  { value: 'resp', label: '無呼吸 No respiration' },
  { value: 'heart', label: '無心音 No heart sounds' },
  { value: 'pupils', label: '瞳孔散大固定 Fixed pupils' },
];

export interface DeathFlowPanelProps {
  onFeedback?: (msg: string) => void;
}

export function DeathFlowPanel({ onFeedback }: DeathFlowPanelProps) {
  const [checks, setChecks] = useState<string[]>([]);
  const [timeOfDeath, setTimeOfDeath] = useState('22:48');
  const [notes, setNotes] = useState('');
  const [coroner, setCoroner] = useState(false);
  const [done, setDone] = useState(false);

  const allChecked = CHECKLIST.every((c) => checks.includes(c.value));

  return (
    <section className="outer-overlay-panel" data-testid="outer-death-panel">
      <Banner tone="warn">死亡流程 · 正式宣告</Banner>
      <Card variant="solid" title="宣告前核對 Pronouncement checklist">
        <ChipGroup
          aria-label="死亡核對"
          multi
          options={CHECKLIST}
          value={checks}
          onChange={(v) => setChecks(Array.isArray(v) ? v : [typeof v === 'string' ? v : ''])}
        />
      </Card>
      <Card variant="solid" title="死亡時間 Time of death">
        <TextInput label="時間（24h）" value={timeOfDeath} onValueChange={setTimeOfDeath} />
      </Card>
      <Card variant="solid" title="家屬溝通 Family notes">
        <TextArea
          aria-label="家屬溝通紀錄"
          rows={3}
          value={notes}
          onValueChange={setNotes}
          placeholder="已聯絡誰、交代內容…"
        />
      </Card>
      <Chip
        kind="toggle"
        selected={coroner}
        onClick={() => setCoroner((v) => !v)}
        aria-pressed={coroner}
      >
        轉介死因裁判官 Coroner referral
      </Chip>
      <Button
        variant="primary"
        disabled={!allChecked}
        onClick={() => {
          setDone(true);
          onFeedback?.(`已宣告死亡 · ${timeOfDeath}`);
        }}
        data-testid="outer-death-confirm"
      >
        確認宣告 Confirm pronouncement
      </Button>
      {done ? <Banner tone="info">死亡已正式記錄 · 請完成交更及家屬文件（mock）</Banner> : null}
    </section>
  );
}
