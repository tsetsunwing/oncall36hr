import { useEffect, useState } from 'react';
import { Banner } from '@/ui/primitives';
import {
  INITIAL_CHAT,
  INITIAL_LOG,
  INITIAL_MAR,
  INITIAL_NEEDS,
  INITIAL_NIBP,
  INITIAL_RESULTS,
  applySelfCare,
  categoryLabel,
  clockFor,
  floorArt,
  landmarkArt,
  nextNibp,
  nurseReply,
  orderToMar,
  patientFor,
  previewAsset,
  type ChatLine,
  type LandmarkId,
  type LogEntry,
  type MarRow,
  type Needs,
  type NibpReading,
  type OrderDraft,
  type ShiftId,
  type SpeedId,
  type ZoneId,
} from '@/ui/mock/clinicalMock';
import { LandmarkView } from './ward/LandmarkView';
import { PhoneOverlay } from './ward/PhoneOverlay';
import { TopHud } from './ward/TopHud';
import { WardFloor } from './ward/WardFloor';
import { BedZoom } from './bedzoom/BedZoom';
import './ward/ward.css';
import './bedzoom/bedzoom.css';

type View =
  { name: 'floor' } | { name: 'landmark'; id: LandmarkId } | { name: 'bed'; bedId: string };

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 899px)');
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return narrow;
}

export function UiPreviewPage() {
  const narrow = useNarrow();
  const [zone, setZone] = useState<ZoneId>('A');
  const [shift, setShift] = useState<ShiftId>('day');
  const [speed, setSpeed] = useState<SpeedId>('1x');
  const [needs, setNeeds] = useState<Needs>(INITIAL_NEEDS);
  const [view, setView] = useState<View>({ name: 'floor' });
  const [phone, setPhone] = useState(false);
  const [saved, setSaved] = useState(false);
  const [mar, setMar] = useState<MarRow[]>(INITIAL_MAR);
  const [log, setLog] = useState<LogEntry[]>(INITIAL_LOG);
  const [chat, setChat] = useState<ChatLine[]>(INITIAL_CHAT);
  const [nibp, setNibp] = useState<NibpReading>(INITIAL_NIBP);
  const [seq, setSeq] = useState(1);

  const submit = (draft: OrderDraft) => {
    const id = `ord-${String(seq)}`;
    const time = clockFor(shift);
    let summary = draft.summary;
    let doseLine = draft.doseLine;
    if (draft.category === 'nibp') {
      const reading = nextNibp(nibp);
      setNibp(reading);
      summary = `量 NIBP ${String(reading.sys)}/${String(reading.dia)}`;
      doseLine = `${String(reading.sys)}/${String(reading.dia)}`;
    }
    const stamped: OrderDraft = { ...draft, summary, doseLine };
    setSeq((value) => value + 1);
    setLog((rows) => [
      { id, time, summary: `${categoryLabel(stamped.category)} · ${summary}`, status: '已開立' },
      ...rows,
    ]);
    setChat((rows) => [
      ...rows,
      { id: `${id}-you`, who: 'you', text: summary },
      { id: `${id}-rn`, who: 'nurse', text: nurseReply(stamped.category) },
    ]);
    setMar((rows) => [orderToMar(stamped, id, time), ...rows]);
  };

  const sendChat = (text: string) => {
    const id = `chat-${String(seq)}`;
    setSeq((value) => value + 1);
    setChat((rows) => [
      ...rows,
      { id: `${id}-you`, who: 'you', text },
      { id: `${id}-rn`, who: 'nurse', text: nurseReply('chat') },
    ]);
  };

  const sceneArt =
    view.name === 'floor'
      ? floorArt(zone, shift)
      : view.name === 'landmark'
        ? landmarkArt(view.id, shift)
        : patientFor(view.bedId).art;

  return (
    <div className="ui-preview ui-prim-scope" data-testid="ui-preview">
      {narrow ? (
        <Banner tone="info" data-testid="rotate-hint">
          請將裝置轉為橫向，或改用桌面瀏覽器。
        </Banner>
      ) : null}
      {saved ? (
        <Banner tone="info" data-testid="save-banner" onDismiss={() => setSaved(false)}>
          已儲存示範進度
        </Banner>
      ) : null}
      <div className="ui-preview__stage">
        <div
          className="ui-preview__scene"
          data-testid="scene-art"
          data-art={sceneArt}
          style={{ backgroundImage: `url("${previewAsset(sceneArt)}")` }}
        >
          <TopHud
            shift={shift}
            needs={needs}
            speed={speed}
            onSpeed={setSpeed}
            onSave={() => setSaved(true)}
            onBack={() => setView({ name: 'floor' })}
            backDisabled={view.name === 'floor'}
            onPhone={() => setPhone(true)}
            zone={zone}
            onZone={setZone}
            onShift={setShift}
            showFloorToggles={view.name !== 'bed'}
            bedId={view.name === 'bed' ? view.bedId : undefined}
          />
          {view.name === 'floor' ? (
            <WardFloor
              zone={zone}
              shift={shift}
              onBed={(bedId) => setView({ name: 'bed', bedId })}
              onLandmark={(id) => setView({ name: 'landmark', id })}
            />
          ) : null}
          {view.name === 'landmark' ? (
            <LandmarkView
              id={view.id}
              shift={shift}
              onAction={(actionId) => setNeeds((current) => applySelfCare(current, actionId))}
            />
          ) : null}
          {view.name === 'bed' ? (
            <BedZoom
              patient={patientFor(view.bedId)}
              mar={mar}
              results={INITIAL_RESULTS}
              log={log}
              chat={chat}
              nibp={nibp}
              onSubmit={submit}
              onChat={sendChat}
              onMeasureNibp={() =>
                submit({
                  category: 'nibp',
                  summary: '量 NIBP',
                  drug: 'NIBP',
                  doseLine: 'cuff',
                  route: 'NOTE',
                  section: 'given',
                })
              }
            />
          ) : null}
        </div>
      </div>
      {phone ? <PhoneOverlay onClose={() => setPhone(false)} /> : null}
    </div>
  );
}
