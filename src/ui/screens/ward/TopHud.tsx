import { Phone } from 'lucide-react';
import { Button, IconButton, ProgressMeter } from '@/ui/primitives';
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
  bedId,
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
  bedId?: string | undefined;
}) {
  const night = shift === 'night';
  return (
    <header className="wp-hud" data-testid="top-hud">
      <div className="wp-hud-row">
        <div className="wp-chip wp-clock">
          <strong data-testid="hud-clock">
            {night ? '☾' : '☀'} {clockFor(shift)}
          </strong>
          <span>
            {bedId ? `Bed ${bedId}` : night ? '深夜輪值 Night shift' : '日間輪值 Day shift'}
          </span>
        </div>
        <NeedMeter testId="need-energy" label="疲倦 Fatigue" value={needs.energy} />
        <NeedMeter testId="need-hunger" label="飢餓 Hunger" value={needs.hunger} />
        <NeedMeter testId="need-bladder" label="內急 Urgency" value={needs.bladder} />
        <div className="wp-hud-spacer" />
        {showFloorToggles ? (
          <>
            <Button
              variant="hud"
              size="lg"
              aria-pressed={zone === 'A'}
              data-testid="zone-a"
              onClick={() => onZone('A')}
            >
              A區 Zone A · 14床 beds
            </Button>
            <Button
              variant="hud"
              size="lg"
              aria-pressed={zone === 'B'}
              data-testid="zone-b"
              onClick={() => onZone('B')}
            >
              B區 Zone B · 5床 beds
            </Button>
            <Button
              variant="hud"
              size="lg"
              aria-pressed={shift === 'night'}
              data-testid="shift-toggle"
              onClick={() => onShift(shift === 'day' ? 'night' : 'day')}
            >
              {shift === 'day' ? '日 Day' : '夜 Night'}
            </Button>
          </>
        ) : null}
        {bedId ? <span className="wp-speed-label">時間流速 Time Speed</span> : null}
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
          儲存 Save
        </Button>
        <Button
          variant="hud"
          size="lg"
          data-testid="hud-back"
          disabled={backDisabled}
          onClick={onBack}
        >
          ← 返回 Back
        </Button>
        <IconButton
          icon={Phone}
          aria-label="電話"
          data-testid="hud-phone"
          className="wp-hud-phone"
          onClick={onPhone}
        />
      </div>
    </header>
  );
}

function NeedMeter({ testId, label, value }: { testId: string; label: string; value: number }) {
  return (
    <div className="wp-chip wp-need" data-testid={testId}>
      <span>
        {label} {value}%
      </span>
      <ProgressMeter value={value} aria-label={label} />
    </div>
  );
}
