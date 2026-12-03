import { useMemo, useState } from 'react';
import { Badge, Banner, Button, Card, ChipGroup, ListRow, TextArea } from '@/ui/primitives';
import { ROUND_CASES } from '@/ui/mock/outerMock';

function mewsTone(mews: number): 'mews-low' | 'mews-mid' | 'mews-high' {
  if (mews >= 5) return 'mews-high';
  if (mews >= 3) return 'mews-mid';
  return 'mews-low';
}

export type RoundPhase = 'question' | 'verdict';

export interface DoctorRoundScreenProps {
  onFeedback?: (msg: string) => void;
}

export function DoctorRoundScreen({ onFeedback }: DoctorRoundScreenProps) {
  const [caseIndex, setCaseIndex] = useState(0);
  const [phase, setPhase] = useState<RoundPhase>('question');
  const [pick, setPick] = useState<string | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [rationale, setRationale] = useState('');
  const [hintsOpen, setHintsOpen] = useState(true);

  const current =
    ROUND_CASES[caseIndex % ROUND_CASES.length] ?? ROUND_CASES[0] ?? ROUND_CASES.at(0);
  if (!current) {
    throw new Error('ROUND_CASES must not be empty');
  }
  const ok = pick === current.correct;
  const chosen = current.choices.find((c) => c.id === pick);

  const hintOptions = useMemo(
    () => current.hints.map((h) => ({ value: h, label: h })),
    [current.hints],
  );

  const nextPatient = () => {
    setCaseIndex((i) => (i + 1) % ROUND_CASES.length);
    setPhase('question');
    setPick(null);
    setHints([]);
    setRationale('');
    onFeedback?.('已載入下一位巡房病人');
  };

  if (phase === 'verdict') {
    return (
      <section className="outer-round" data-testid="outer-round-verdict">
        <header className="outer-round__head">
          <div>
            <h1 className="outer-round__title">巡房 · 判決 Verdict</h1>
            <p className="outer-round__host">莫教授 Prof. Mok · AC 的回覆</p>
          </div>
        </header>
        <div className="outer-round__verdict-body">
          <Banner tone={ok ? 'info' : 'warn'}>
            <strong>{ok ? '答對 CORRECT' : '再想想 Review'}</strong>
            <br />
            你的回答：{chosen?.text ?? '—'}
            {pick ? `（MCQ ${pick}）` : ''}
          </Banner>
          <Card variant="paper">
            <p className="outer-round__section-label">教學要點 Teaching points</p>
            <p className="outer-round__teach outer-round__teach--ok">✓ 已答中：{current.hit}</p>
            <p className="outer-round__teach outer-round__teach--miss">✗ 未提及：{current.miss}</p>
            <p className="outer-round__teach">{current.scoring}</p>
            {rationale.trim() ? (
              <p className="outer-round__teach">自由作答紀錄：{rationale.trim()}</p>
            ) : null}
          </Card>
          <div className="outer-round__actions">
            <Button variant="primary" onClick={nextPatient} data-testid="outer-round-next">
              下一位病人
            </Button>
            <Button variant="ghost" onClick={() => setPhase('question')}>
              返回題目
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="outer-round" data-testid="outer-round-screen">
      <header className="outer-round__head">
        <div>
          <h1 className="outer-round__title">巡房 Doctor Round</h1>
          <p className="outer-round__host">莫教授 Prof. Mok · AC · 主持巡房</p>
        </div>
        <Badge variant={{ kind: 'tone', tone: 'info' }}>
          第 {(caseIndex % ROUND_CASES.length) + 1} 次 · 共 {ROUND_CASES.length} 次
        </Badge>
      </header>
      <Banner tone="info">⏸ 時間暫停 · 巡房期間不會有來電及護士呼叫</Banner>
      <Card variant="solid" className="outer-round__case">
        <div className="outer-round__case-meta">
          <span className="outer-round__host">
            {current.bedLabel} {current.patient}
          </span>
          <Badge variant={{ kind: 'tone', tone: 'neutral' }}>病史 HISTORY</Badge>
          <Badge variant={{ kind: 'tone', tone: mewsTone(current.mews) }}>
            MEWS {current.mews}
          </Badge>
        </div>
        <p className="outer-round__question">{current.promptChi}</p>
      </Card>
      <p className="outer-round__section-label">選擇答案 MCQ — 選一項</p>
      <div className="outer-round__mcq-list" role="radiogroup" aria-label="MCQ 選項">
        {current.choices.map((choice) => (
          <ListRow
            key={choice.id}
            className="outer-round__mcq-row"
            interactive
            primary={`${choice.id}. ${choice.text}`}
            leading={
              <Badge variant={{ kind: 'tone', tone: pick === choice.id ? 'info' : 'neutral' }}>
                {choice.id}
              </Badge>
            }
            aria-checked={pick === choice.id}
            onActivate={() => {
              setPick(choice.id);
              onFeedback?.(`已選 MCQ ${choice.id}`);
            }}
          />
        ))}
      </div>
      <p className="outer-round__section-label">或自由回答 · 臨床理據</p>
      <TextArea
        aria-label="自由回答"
        placeholder="輸入你的回答與理據…"
        value={rationale}
        onValueChange={setRationale}
        rows={3}
      />
      <div className="outer-round__actions">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setHintsOpen((v) => !v)}
          data-testid="outer-round-hint-toggle"
        >
          {hintsOpen ? '收起提示' : '展開提示'}
        </Button>
      </div>
      {hintsOpen ? (
        <>
          <p className="outer-round__section-label">提示 Hints（可多選）</p>
          <ChipGroup
            aria-label="巡房提示"
            multi
            options={hintOptions}
            value={hints}
            onChange={(next) => {
              setHints(Array.isArray(next) ? next : next ? [next] : []);
            }}
          />
        </>
      ) : null}
      <div className="outer-round__actions">
        <Button
          variant="primary"
          disabled={!pick}
          onClick={() => {
            setPhase('verdict');
            onFeedback?.('已提交巡房答案');
          }}
          data-testid="outer-round-submit"
        >
          回答 Submit
        </Button>
        <Button variant="ghost" onClick={() => onFeedback?.('跳過此題')}>
          不作答 Pass
        </Button>
      </div>
    </section>
  );
}
