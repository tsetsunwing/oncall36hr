import { useState } from 'react';
import { Badge, Button, Card, ProgressMeter } from '@/ui/primitives';
import {
  END_GRADE_ROWS,
  END_KEY_METRICS,
  END_OUTCOME_TAGS,
  END_SHIFT_GRADE,
} from '@/ui/mock/outerMock';
import { DetailedReviewScreen } from './DetailedReviewScreen';

export interface EndReviewScreenProps {
  onRestart?: () => void;
  onBackSetup?: () => void;
  onFeedback?: (msg: string) => void;
}

export function EndReviewScreen({ onRestart, onBackSetup, onFeedback }: EndReviewScreenProps) {
  const [showReview, setShowReview] = useState(false);

  if (showReview) {
    return (
      <DetailedReviewScreen
        onBack={() => setShowReview(false)}
        onHome={() => {
          setShowReview(false);
          onBackSetup?.();
        }}
      />
    );
  }

  return (
    <section className="outer-end" data-testid="outer-end-screen">
      <Card variant="paper">
        <p className="outer-end__grade">{END_SHIFT_GRADE}</p>
        <div className="outer-end__tags">
          {END_OUTCOME_TAGS.map((tag) => (
            <Badge key={tag.label} variant={{ kind: 'tone', tone: tag.tone }}>
              {tag.label}
            </Badge>
          ))}
        </div>
        <ul className="outer-end__metrics">
          {END_KEY_METRICS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="outer-end__rows">
          {END_GRADE_ROWS.map((row) => (
            <Card key={row.id} variant="solid">
              <div className="outer-end__row-title">{row.title}</div>
              <div className="outer-end__row-detail">{row.detail}</div>
              <ProgressMeter variant="bar" value={(row.filled / 4) * 100} label={row.grade} />
            </Card>
          ))}
        </div>
      </Card>
      <div className="outer-end__actions">
        <Button
          variant="primary"
          onClick={() => {
            setShowReview(true);
            onFeedback?.('已開啟詳細回顧');
          }}
          data-testid="outer-end-review"
        >
          查看詳細回顧
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            onRestart?.();
            onFeedback?.('重新值班');
          }}
        >
          重新值班
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            onBackSetup?.();
            onFeedback?.('返回主設定');
          }}
          data-testid="outer-end-home"
        >
          返回主設定
        </Button>
      </div>
    </section>
  );
}
