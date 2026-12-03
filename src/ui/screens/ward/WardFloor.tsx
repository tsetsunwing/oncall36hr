import { Badge, Button } from '@/ui/primitives';
import {
  bedsFor,
  floorArt,
  landmarksFor,
  mewsTone,
  type LandmarkId,
  type ShiftId,
  type ZoneId,
} from '@/ui/mock/clinicalMock';

/** Figma 床點／地標座標是圖示左上角。按鈕中心要落在圖示中心（約半個 34px 圖示）。 */
const ICON_CENTER_X = (17 / 1920) * 100;
const ICON_CENTER_Y = (17 / 1080) * 100;

function pinStyle(x: number, y: number): { left: string; top: string } {
  return {
    left: `${String(x + ICON_CENTER_X)}%`,
    top: `${String(y + ICON_CENTER_Y)}%`,
  };
}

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
    <div className="wp-scene" data-testid="ward-floor" data-art={art}>
      {bedsFor(zone).map((bed) => (
        <div key={bed.id} className="wp-hotspot" style={pinStyle(bed.x, bed.y)}>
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
        <div key={pin.id} className="wp-hotspot" style={pinStyle(pin.x, pin.y)}>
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
