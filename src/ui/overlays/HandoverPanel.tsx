import { useMemo, useState } from 'react';
import { Banner, Button, Card, ChipGroup, TextArea } from '@/ui/primitives';
import { HANDOVER_BEDS } from '@/ui/mock/outerMock';

export interface HandoverPanelProps {
  onFeedback?: (msg: string) => void;
}

function initialTaskState(): Record<string, string[]> {
  return Object.fromEntries(HANDOVER_BEDS.map((b) => [b.bed, []]));
}

export function HandoverPanel({ onFeedback }: HandoverPanelProps) {
  const [notes, setNotes] = useState('夜班重點：B3 敗血症 lactate 趨勢、A5 利尿反應。');
  const [signed, setSigned] = useState(false);
  const [checkedByBed, setCheckedByBed] = useState<Record<string, string[]>>(initialTaskState);

  const checkedCount = useMemo(
    () => Object.values(checkedByBed).reduce((sum, list) => sum + list.length, 0),
    [checkedByBed],
  );

  return (
    <section className="outer-overlay-panel" data-testid="outer-handover-panel">
      <Banner tone="info">ISBAR 交更 · 19 床摘要（mock 3 床）· 已勾選 {checkedCount} 項</Banner>
      {HANDOVER_BEDS.map((bed) => (
        <Card key={bed.bed} variant="solid" className="outer-handover__bed">
          <p className="outer-end__row-title">
            {bed.bed} · {bed.patient}
          </p>
          <p className="outer-end__row-detail">{bed.situation}</p>
          <ChipGroup
            aria-label={`${bed.bed} 待辦`}
            multi
            options={bed.criticalTasks.map((t) => ({ value: t, label: t }))}
            value={checkedByBed[bed.bed] ?? []}
            onChange={(v) => {
              const next = Array.isArray(v) ? v : [];
              setCheckedByBed((prev) => ({ ...prev, [bed.bed]: next }));
              onFeedback?.(`${bed.bed} 待辦：${next.length} 項已勾選`);
            }}
          />
        </Card>
      ))}
      <Card variant="solid" title="交更備註 Handover notes">
        <TextArea aria-label="交更備註" rows={3} value={notes} onValueChange={setNotes} />
      </Card>
      <Button
        variant="primary"
        onClick={() => {
          setSigned(true);
          onFeedback?.('交更已完成簽署');
        }}
        data-testid="outer-handover-sign"
      >
        完成交更
      </Button>
      {signed ? <Banner tone="info">ISBAR 交更已簽署（mock）</Banner> : null}
    </section>
  );
}
