import { Badge, Button } from '@/ui/primitives';
import {
  bedsFor,
  floorArt,
  landmarksFor,
  mewsTone,
  previewAsset,
  type LandmarkId,
  type ShiftId,
  type ZoneId,
} from '@/ui/mock/clinicalMock';

export function WardFloor({
  zone,
  shift,
  onBed,
  onLandmark,
}: {
  zone: ZoneId;
  shift: ShiftId;
  onBed: (bedId: string) => void;
  onLandmark: (id: LandmarkId) => void;
}) {
  const art = floorArt(zone, shift);
  return (
    <div
      className="wp-scene"
      data-testid="ward-floor"
      data-art={art}
      style={{ backgroundImage: `url("${previewAsset(art)}")` }}
    >
      {bedsFor(zone).map((bed) => (
        <div
          key={bed.id}
          className="wp-hotspot"
          style={{ left: `${String(bed.x)}%`, top: `${String(bed.y)}%` }}
        >
          <Button
            variant="hud"
            size="lg"
            className="wp-bed"
            data-testid={`bed-${bed.id}`}
            onClick={() => onBed(bed.id)}
          >
            {bed.id}
            <span className="ui-prim-visually-hidden"> MEWS </span>
            <Badge variant={{ kind: 'tone', tone: mewsTone(bed.mews) }} className="wp-bed-badge">
              {bed.mews}
            </Badge>
            {bed.alert ? <span className="ui-prim-visually-hidden"> 不穩定</span> : null}
            {bed.alert ? <span className="wp-alert" aria-hidden="true" /> : null}
          </Button>
        </div>
      ))}
      {landmarksFor(zone).map((pin) => (
        <div
          key={pin.id}
          className="wp-hotspot"
          style={{ left: `${String(pin.x)}%`, top: `${String(pin.y)}%` }}
        >
          <Button
            variant="hud"
            size="lg"
            className="wp-landmark"
            data-testid={`landmark-${pin.id}`}
            onClick={() => onLandmark(pin.id)}
          >
            {pin.label}
          </Button>
        </div>
      ))}
    </div>
  );
}
