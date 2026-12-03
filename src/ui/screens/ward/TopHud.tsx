import { Button, Card, ProgressMeter } from '@/ui/primitives';
import {
  SPEEDS,
  clockFor,
  type Needs,
  type ShiftId,
  type SpeedId,
  type ZoneId,
} from '@/ui/mock/clinicalMock';

export function TopHud({
  shift,
  needs,
  speed,
  onSpeed,
  onSave,
  onBack,
  backDisabled,
  onPhone,
  zone,
  onZone,
  onShift,
  showFloorToggles,
}: {
  shift: ShiftId;
  needs: Needs;
  speed: SpeedId;
  onSpeed: (speed: SpeedId) => void;
  onSave: () => void;
  onBack: () => void;
  backDisabled: boolean;
  onPhone: () => void;
  zone: ZoneId;
  onZone: (zone: ZoneId) => void;
  onShift: (shift: ShiftId) => void;
  showFloorToggles: boolean;
}) {
  return (
    <header className="wp-hud" data-testid="top-hud">
      <div className="wp-hud-row">
        <Card variant="floating" className="wp-hud-card">
          <div className="wp-clock">
            <span>{shift === 'day' ? '日班' : '夜班'}</span>
            <strong data-testid="hud-clock">{clockFor(shift)}</strong>
          </div>
          <div className="wp-needs">
            <NeedMeter testId="need-energy" label="精力" value={needs.energy} />
            <NeedMeter testId="need-hunger" label="飢餓" value={needs.hunger} />
            <NeedMeter testId="need-bladder" label="如廁" value={needs.bladder} />
          </div>
        </Card>
        <Card variant="floating" className="wp-hud-card">
          <div className="wp-actions">
            {SPEEDS.map((item) => (
              <Button
                key={item}
                variant="hud"
                size="lg"
                aria-pressed={speed === item}
                data-testid={`speed-${item}`}
                onClick={() => onSpeed(item)}
              >
                {item}
              </Button>
            ))}
            <Button variant="hud" size="lg" data-testid="hud-save" onClick={onSave}>
              儲存
            </Button>
            <Button
              variant="hud"
              size="lg"
              data-testid="hud-back"
              disabled={backDisabled}
              onClick={onBack}
            >
              返回
            </Button>
            <Button variant="hud" size="lg" data-testid="hud-phone" onClick={onPhone}>
              電話
            </Button>
          </div>
        </Card>
      </div>
      {showFloorToggles ? (
        <div className="wp-hud-row">
          <Card variant="floating" className="wp-hud-card wp-zone">
            <div className="wp-toggles">
              <Button
                variant="hud"
                size="lg"
                aria-pressed={zone === 'A'}
                data-testid="zone-a"
                onClick={() => onZone('A')}
              >
                Zone A 14床
              </Button>
              <Button
                variant="hud"
                size="lg"
                aria-pressed={zone === 'B'}
                data-testid="zone-b"
                onClick={() => onZone('B')}
              >
                Zone B 5床
              </Button>
              <Button
                variant="hud"
                size="lg"
                aria-pressed={shift === 'day'}
                data-testid="shift-day"
                onClick={() => onShift('day')}
              >
                日班
              </Button>
              <Button
                variant="hud"
                size="lg"
                aria-pressed={shift === 'night'}
                data-testid="shift-night"
                onClick={() => onShift('night')}
              >
                夜班
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </header>
  );
}

function NeedMeter({ testId, label, value }: { testId: string; label: string; value: number }) {
  return (
    <div className="wp-need" data-testid={testId}>
      <span>
        {label} {value}
      </span>
      <ProgressMeter value={value} aria-label={label} />
    </div>
  );
}
