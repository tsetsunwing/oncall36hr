import { useState } from 'react';
import { Button, Card, Tabs } from '@/ui/primitives';
import {
  REVIEW_BED_OUTCOMES,
  REVIEW_SAFETY_SCORES,
  REVIEW_TAKEAWAYS,
  REVIEW_TIMELINE,
} from '@/ui/mock/outerMock';

export interface DetailedReviewScreenProps {
  onBack: () => void;
  onHome: () => void;
}

export function DetailedReviewScreen({ onBack, onHome }: DetailedReviewScreenProps) {
  const [tab, setTab] = useState('timeline');

  return (
    <section className="outer-review" data-testid="outer-review-page">
      <header className="outer-round__head">
        <p className="outer-round__title">詳細回顧 Detailed Review</p>
        <div className="outer-end__actions">
          <Button variant="ghost" size="sm" onClick={onBack}>
            返回成績表
          </Button>
          <Button variant="ghost" size="sm" onClick={onHome}>
            主設定
          </Button>
        </div>
      </header>
      <Tabs
        aria-label="回顧分頁"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'timeline', label: '決策時間線' },
          { id: 'beds', label: '逐床結果' },
          { id: 'safety', label: '安全評分' },
          { id: 'learn', label: '學習重點' },
        ]}
      />
      {tab === 'timeline' ? (
        <Card variant="solid" title="決策時間線 Chronological timeline">
          <div className="outer-review__timeline">
            {REVIEW_TIMELINE.map((item) => (
              <Card key={item.id} variant="floating">
                <strong>{item.time}</strong>
                {item.bed ? ` · ${item.bed}` : ''} — {item.summary}
              </Card>
            ))}
          </div>
        </Card>
      ) : null}
      {tab === 'beds' ? (
        <Card variant="solid" title="逐床結果 Per-bed outcomes">
          <table className="outer-review__table">
            <thead>
              <tr>
                <th scope="col">床位</th>
                <th scope="col">病人</th>
                <th scope="col">結果</th>
                <th scope="col">安全分</th>
              </tr>
            </thead>
            <tbody>
              {REVIEW_BED_OUTCOMES.map((row) => (
                <tr key={row.bed}>
                  <td>{row.bed}</td>
                  <td>{row.patient}</td>
                  <td>{row.outcome}</td>
                  <td>{row.safety}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
      {tab === 'safety' ? (
        <Card variant="solid" title="臨床安全評分 Clinical safety scores">
          <table className="outer-review__table">
            <thead>
              <tr>
                <th scope="col">項目</th>
                <th scope="col">分數</th>
              </tr>
            </thead>
            <tbody>
              {REVIEW_SAFETY_SCORES.map((row) => (
                <tr key={row.id}>
                  <td>{row.label}</td>
                  <td>{row.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
      {tab === 'learn' ? (
        <Card variant="solid" title="學習重點 Learning takeaways">
          <ul className="outer-review__takeaways">
            {REVIEW_TAKEAWAYS.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </section>
  );
}
