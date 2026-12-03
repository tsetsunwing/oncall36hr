import { Button, Card } from '@/ui/primitives';
import {
  LANDMARK_COPY,
  landmarkArt,
  previewAsset,
  type LandmarkId,
  type ShiftId,
} from '@/ui/mock/clinicalMock';

export function LandmarkView({
  id,
  shift,
  onAction,
}: {
  id: LandmarkId;
  shift: ShiftId;
  onAction: (actionId: string) => void;
}) {
  const copy = LANDMARK_COPY[id];
  const art = landmarkArt(id, shift);
  return (
    <div
      className="wp-scene"
      data-testid="landmark-screen"
      data-art={art}
      style={{ backgroundImage: `url("${previewAsset(art)}")` }}
    >
      <Card variant="floating" className="wp-landmark-card" title={copy.title}>
        {copy.actions.map((action) => (
          <Button
            key={action.id}
            variant="primary"
            size="lg"
            data-testid={`landmark-action-${action.id}`}
            onClick={() => onAction(action.id)}
          >
            {action.label}
          </Button>
        ))}
      </Card>
    </div>
  );
}
