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

/** Figma 床圖示約 34px，座標係左上角。按鈕中心對準圖示中心。 */
const BED_ICON_X = (17 / 1920) * 100;
const BED_ICON_Y = (17 / 1080) * 100;

/**
 * 地標座標係膠囊左上角。膠囊高 30px，寬度按標籤：
 * 茶水間約 112px、休息室約 100px、洗手間約 94px。
 */
const LANDMARK_HALF_X: Record<LandmarkId, number> = {
  pantry: 56,
  rest: 50,
  wc: 47,
};
const LANDMARK_HALF_Y = (15 / 1080) * 100;

function pinStyle(x: number, y: number): { left: string; top: string } {
  return {
    left: `${String(x + BED_ICON_X)}%`,
    top: `${String(y + BED_ICON_Y)}%`,
  };
}

function landmarkStyle(id: LandmarkId, x: number, y: number): { left: string; top: string } {
  return {
    left: `${String(x + (LANDMARK_HALF_X[id] / 1920) * 100)}%`,
    top: `${String(y + LANDMARK_HALF_Y)}%`,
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
        <div key={pin.id} className="wp-hotspot" style={landmarkStyle(pin.id, pin.x, pin.y)}>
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
