import { useMemo, useState } from 'react';
import {
  Button,
  Chip,
  ChipGroup,
  ChipOverflowSelect,
  PreviewStrip,
  Select,
  Stepper,
} from '@/ui/primitives';
import type { RouteCode } from '@/ui/primitives';
import {
  DRUG_CHOICES,
  type BagState,
  type MarRight,
  type MarRoute,
  type MarSection,
  type OrderDraft,
} from '@/ui/mock/clinicalMock';

const TARGETS = [
  { value: 'copd', label: '88–92% COPD' },
  { value: '95', label: '≥95%' },
  { value: '100', label: '100%' },
];

const SOLUTIONS = [
  { value: 'ns', label: 'NS' },
  { value: 'd5', label: 'D5' },
  { value: 'half', label: '1/2:1/2' },
  { value: 'lr', label: 'LR' },
];

const RATES = [
  { value: 'full', label: 'Full' },
  { value: '80', label: '80' },
  { value: '125', label: '125' },
  { value: 'qh', label: 'Q_H' },
];

const KCL = [
  { value: '0', label: '無' },
  { value: '10', label: '10' },
  { value: '20', label: '20' },
  { value: '40', label: '40' },
];

const INTERVALS = [
  { value: 'q15min', label: 'q15min' },
  { value: 'q1h', label: 'q1h' },
  { value: 'q4h', label: 'q4h' },
];

const ROUTES = [
  { value: 'IV', label: 'IV' },
  { value: 'PO', label: 'PO' },
  { value: 'IM', label: 'IM' },
];

const FREQS = [
  { value: 'STAT', label: 'STAT' },
  { value: 'q24h', label: 'q24h' },
  { value: 'Q8H', label: 'Q8H' },
];

const PRN_REASONS = [
  { value: 'Fever', label: 'Fever' },
  { value: 'Pain', label: 'Pain' },
  { value: 'Agitation', label: 'Agitation' },
];

function labelOf(options: { value: string; label: string }[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export function ConfirmSheet({
  detail,
  route,
  onConfirm,
}: {
  detail: string;
  route?: RouteCode;
  onConfirm: () => void;
}) {
  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <p>{detail}</p>
      {route ? (
        <PreviewStrip doseLine={detail} route={route} label="預覽" />
      ) : (
        <PreviewStrip doseLine={detail} label="預覽" />
      )}
      <Button className="bz-confirm" variant="primary" onClick={onConfirm}>
        確認醫囑
      </Button>
    </div>
  );
}

export function GcsForm({ onConfirm }: { onConfirm: (draft: OrderDraft) => void }) {
  const [eye, setEye] = useState(4);
  const [verbal, setVerbal] = useState(5);
  const [motor, setMotor] = useState(6);
  const total = eye + verbal + motor;
  const detail = `GCS ${String(total)} · E${String(eye)} V${String(verbal)} M${String(motor)}`;
  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <div className="ui-prim-field">
        <span className="ui-prim-field__label">E</span>
        <Stepper aria-label="GCS E" value={eye} min={1} max={4} onChange={setEye} />
      </div>
      <div className="ui-prim-field">
        <span className="ui-prim-field__label">V</span>
        <Stepper aria-label="GCS V" value={verbal} min={1} max={5} onChange={setVerbal} />
      </div>
      <div className="ui-prim-field">
        <span className="ui-prim-field__label">M</span>
        <Stepper aria-label="GCS M" value={motor} min={1} max={6} onChange={setMotor} />
      </div>
      <PreviewStrip doseLine={detail} label="預覽" />
      <Button
        className="bz-confirm"
        variant="primary"
        onClick={() =>
          onConfirm({
            category: 'observe',
            summary: detail,
            drug: 'GCS',
            doseLine: detail,
            route: 'NOTE',
            section: 'due',
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}

export function IntervalForm({ onConfirm }: { onConfirm: (draft: OrderDraft) => void }) {
  const [interval, setInterval] = useState('q1h');
  const detail = `監察間距 ${interval}`;
  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <ChipOverflowSelect
        aria-label="監察間距"
        overflowLabel="更多間距"
        visible={INTERVALS}
        overflowOptions={[
          { value: 'continuous', label: 'continuous' },
          { value: 'q2h', label: 'q2h' },
          { value: 'q8h', label: 'q8h' },
        ]}
        value={interval}
        onChange={setInterval}
      />
      <PreviewStrip doseLine={detail} label="預覽" />
      <Button
        className="bz-confirm"
        variant="primary"
        onClick={() =>
          onConfirm({
            category: 'observe',
            summary: detail,
            drug: '監察間距',
            doseLine: interval,
            route: 'NOTE',
            section: 'due',
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}

export function OxygenForm({
  device,
  onConfirm,
}: {
  device: string;
  onConfirm: (draft: OrderDraft) => void;
}) {
  const [flow, setFlow] = useState(2);
  const [target, setTarget] = useState('95');
  const [humid, setHumid] = useState(false);
  const [fixed, setFixed] = useState(true);
  const [skin, setSkin] = useState(false);
  const targetLabel = labelOf(TARGETS, target);
  const detail = `${device} ${String(flow)} L/min · ${targetLabel}${humid ? ' · 濕化' : ''}`;
  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <div className="ui-prim-field">
        <span className="ui-prim-field__label">流量</span>
        <Stepper
          aria-label="氧氣流量"
          value={flow}
          min={0.5}
          max={6}
          step={0.5}
          unit="L/min"
          onChange={setFlow}
        />
      </div>
      <ChipGroup
        aria-label="目標飽和度"
        options={TARGETS}
        value={target}
        onChange={(next) => {
          if (typeof next === 'string') setTarget(next);
        }}
      />
      <div className="bz-cycle">
        <Chip kind="toggle" selected={humid} onClick={() => setHumid((value) => !value)}>
          濕化
        </Chip>
        <Chip kind="toggle" selected={fixed} onClick={() => setFixed((value) => !value)}>
          固定妥當
        </Chip>
        <Chip kind="toggle" selected={skin} onClick={() => setSkin((value) => !value)}>
          皮膚無損
        </Chip>
      </div>
      <PreviewStrip doseLine={detail} label="MAR 預覽" />
      <Button
        className="bz-confirm"
        variant="primary"
        onClick={() =>
          onConfirm({
            category: 'oxygen',
            summary: `氧氣 ${detail}`,
            drug: `Oxygen ${device}`,
            doseLine: detail,
            route: 'O2',
            section: 'due',
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}

export function FluidForm({
  mode,
  onConfirm,
}: {
  mode: string;
  onConfirm: (draft: OrderDraft) => void;
}) {
  const [solution, setSolution] = useState('ns');
  const [rate, setRate] = useState('full');
  const [qh, setQh] = useState(100);
  const [kcl, setKcl] = useState('0');
  const [dCount, setDCount] = useState(2);
  const [sCount, setSCount] = useState(1);
  const [dKind, setDKind] = useState('D5');
  const [sKind, setSKind] = useState('NS');
  const solutionLabel = solution === 'cycle' ? 'Cycle' : labelOf(SOLUTIONS, solution);
  const rateLabel =
    rate === 'qh' ? `Q_H ${String(qh)} mL/h` : rate === 'full' ? 'Full Rate' : `${rate} mL/h`;
  const kclLabel = kcl === '0' ? '' : ` · KCl ${kcl} mmol`;
  const cycleLabel =
    solution === 'cycle' ? ` ${String(dCount)}${dKind}:${String(sCount)}${sKind}` : '';
  const detail = `${mode === 'bolus' ? '補液挑戰' : '維持'} ${solutionLabel}${cycleLabel} ${rateLabel}${kclLabel}`;
  const schedule = `${String(dCount)}D${String(sCount)}S`;
  const bagStates: BagState[] = Array.from({ length: dCount + sCount }, (_, index) =>
    index === 0 ? 'infusing' : 'pending',
  );
  const right: MarRight =
    solution === 'cycle'
      ? { kind: 'bags', schedule, states: bagStates }
      : { kind: 'inf', progress: mode === 'bolus' ? 5 : 12 };

  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <ChipOverflowSelect
        aria-label="溶液"
        overflowLabel="更多溶液"
        visible={SOLUTIONS}
        overflowOptions={[{ value: 'cycle', label: 'Cycle' }]}
        value={solution}
        onChange={setSolution}
      />
      {solution === 'cycle' ? (
        <div className="bz-cycle" data-testid="cycle-builder">
          <Stepper aria-label="D 袋數" value={dCount} min={1} max={5} onChange={setDCount} />
          <Select
            compact
            aria-label="D 溶液"
            value={dKind}
            onChange={setDKind}
            options={[
              { value: 'D5', label: 'D5' },
              { value: 'D10', label: 'D10' },
            ]}
          />
          <span aria-hidden="true">:</span>
          <Stepper aria-label="S 袋數" value={sCount} min={1} max={5} onChange={setSCount} />
          <Select
            compact
            aria-label="S 溶液"
            value={sKind}
            onChange={setSKind}
            options={[
              { value: 'NS', label: 'NS' },
              { value: '1/2NS', label: '1/2 NS' },
            ]}
          />
        </div>
      ) : null}
      <ChipGroup
        aria-label="輸液速率"
        options={RATES}
        value={rate}
        onChange={(next) => {
          if (typeof next === 'string') setRate(next);
        }}
      />
      {rate === 'qh' ? (
        <Stepper
          aria-label="Q_H 速率"
          value={qh}
          min={10}
          max={250}
          step={10}
          unit="mL/h"
          onChange={setQh}
        />
      ) : null}
      <div className="ui-prim-field">
        <span className="ui-prim-field__label">KCl mmol</span>
        <ChipGroup
          aria-label="KCl"
          options={KCL}
          value={kcl}
          onChange={(next) => {
            if (typeof next === 'string') setKcl(next);
          }}
        />
      </div>
      <PreviewStrip route="IVF" doseLine={detail} />
      <Button
        className="bz-confirm"
        variant="primary"
        onClick={() =>
          onConfirm({
            category: 'fluid',
            summary: detail,
            drug: solution === 'cycle' ? `Cycle ${schedule}` : solutionLabel,
            doseLine: detail,
            route: 'IVF',
            section: 'inf',
            right,
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}

export function DrugForm({
  mode,
  onConfirm,
}: {
  mode: 'reg' | 'prn' | 'inf';
  onConfirm: (draft: OrderDraft) => void;
}) {
  const [drug, setDrug] = useState('paracetamol');
  const [dose, setDose] = useState(1);
  const [unit, setUnit] = useState('g');
  const [route, setRoute] = useState(mode === 'inf' ? 'INF' : 'IV');
  const [freq, setFreq] = useState(mode === 'prn' ? 'Q8H' : 'STAT');
  const [prn, setPrn] = useState(mode === 'prn' ? 'Pain' : '');
  const [comparison, setComparison] = useState('＞');
  const [threshold, setThreshold] = useState(38);
  const [diluent, setDiluent] = useState('NS');
  const [volume, setVolume] = useState(100);
  const [rate, setRate] = useState(20);
  const [conc, setConc] = useState(1);
  const [infuse, setInfuse] = useState(30);
  const [titration, setTitration] = useState('');
  const [afterFood, setAfterFood] = useState(false);
  const [rapidFlush, setRapidFlush] = useState(false);

  const drugLabel = labelOf(DRUG_CHOICES, drug);
  const routeCode: MarRoute = route === 'INF' ? 'IVF' : (route as MarRoute);
  const previewRoute: RouteCode =
    routeCode === 'IV' ||
    routeCode === 'PO' ||
    routeCode === 'IM' ||
    routeCode === 'SC' ||
    routeCode === 'NEB' ||
    routeCode === 'SL' ||
    routeCode === 'IVF'
      ? routeCode
      : 'PO';
  const detail = useMemo(() => {
    const prnText =
      mode === 'prn' || prn ? ` PRN ${prn || 'Pain'} ${comparison} ${String(threshold)}` : '';
    const infText =
      mode === 'inf' || route === 'INF'
        ? ` · ${diluent} ${String(volume)} mL · ${String(conc)} · ${String(rate)} mL/h · ${String(infuse)} min`
        : '';
    const extra = `${afterFood ? ' · 飯後' : ''}${rapidFlush ? ' · 快速沖洗' : ''}${titration ? ` · ${titration}` : ''}`;
    return `${drugLabel} ${String(dose)} ${unit} ${route === 'INF' ? 'IV Infusion' : route} ${freq}${prnText}${infText}${extra}`;
  }, [
    afterFood,
    comparison,
    conc,
    diluent,
    dose,
    drugLabel,
    freq,
    infuse,
    mode,
    prn,
    rapidFlush,
    rate,
    route,
    threshold,
    titration,
    unit,
    volume,
  ]);

  const section: MarSection =
    mode === 'prn' ? 'prn' : mode === 'inf' || route === 'INF' ? 'inf' : 'reg';
  const right: MarRight =
    section === 'prn'
      ? { kind: 'prn', last: '—', next: freq }
      : section === 'inf'
        ? { kind: 'inf', progress: 8 }
        : { kind: 'reg', ticks: [{ label: freq, state: 'next' }] };

  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <ChipOverflowSelect
        aria-label="藥物"
        overflowLabel="更多藥物"
        visible={DRUG_CHOICES.slice(0, 3)}
        overflowOptions={DRUG_CHOICES.slice(3)}
        value={drug}
        onChange={setDrug}
      />
      <Stepper aria-label="劑量" value={dose} min={0.5} max={2000} step={0.5} onChange={setDose} />
      <ChipOverflowSelect
        aria-label="劑量單位"
        overflowLabel="更多單位"
        visible={[
          { value: 'mg', label: 'mg' },
          { value: 'g', label: 'g' },
          { value: 'mL', label: 'mL' },
        ]}
        overflowOptions={[
          { value: 'mcg', label: 'mcg' },
          { value: 'unit', label: 'unit' },
          { value: 'mmol', label: 'mmol' },
        ]}
        value={unit}
        onChange={setUnit}
      />
      <ChipOverflowSelect
        aria-label="途徑"
        overflowLabel="更多途徑"
        visible={ROUTES}
        overflowOptions={[
          { value: 'SC', label: 'SC' },
          { value: 'NEB', label: 'NEB' },
          { value: 'SL', label: 'SL' },
          { value: 'INF', label: 'IV Infusion' },
        ]}
        value={route}
        onChange={setRoute}
      />
      <ChipOverflowSelect
        aria-label="頻次"
        overflowLabel="更多頻次"
        visible={FREQS}
        overflowOptions={[
          { value: 'Q1H', label: 'Q1H' },
          { value: 'Q4H', label: 'Q4H' },
          { value: 'Q6H', label: 'Q6H' },
          { value: 'Q12H', label: 'Q12H' },
          { value: 'nocte', label: 'nocte' },
        ]}
        value={freq}
        onChange={setFreq}
      />
      <ChipOverflowSelect
        aria-label="PRN 原因"
        overflowLabel="更多 PRN 原因"
        visible={PRN_REASONS}
        overflowOptions={[{ value: 'Nausea', label: 'Nausea' }]}
        value={prn}
        onChange={setPrn}
      />
      <ChipOverflowSelect
        aria-label="PRN 比較"
        overflowLabel="更多比較"
        visible={[
          { value: '＞', label: '＞' },
          { value: '≥', label: '≥' },
          { value: '＜', label: '＜' },
        ]}
        overflowOptions={[
          { value: '≤', label: '≤' },
          { value: '=', label: '=' },
        ]}
        value={comparison}
        onChange={setComparison}
      />
      <Stepper aria-label="PRN 閾值" value={threshold} min={0} max={300} onChange={setThreshold} />
      <ChipOverflowSelect
        aria-label="稀釋液"
        overflowLabel="更多稀釋液"
        visible={[
          { value: 'NS', label: 'NS' },
          { value: 'D5', label: 'D5' },
          { value: 'none', label: '無' },
        ]}
        overflowOptions={[{ value: 'WFI', label: 'WFI' }]}
        value={diluent}
        onChange={setDiluent}
      />
      <Stepper
        aria-label="體積"
        value={volume}
        min={10}
        max={1000}
        step={10}
        unit="mL"
        onChange={setVolume}
      />
      <Stepper aria-label="濃度" value={conc} min={0} max={100} step={0.5} onChange={setConc} />
      <Stepper aria-label="速率" value={rate} min={1} max={250} unit="mL/h" onChange={setRate} />
      <Stepper
        aria-label="輸注時間"
        value={infuse}
        min={5}
        max={240}
        step={5}
        unit="min"
        onChange={setInfuse}
      />
      <ChipOverflowSelect
        aria-label="滴定目標"
        overflowLabel="更多滴定"
        visible={[
          { value: '', label: '無' },
          { value: 'MAP > 65', label: 'MAP > 65' },
          { value: 'HR 60-100', label: 'HR 60-100' },
        ]}
        overflowOptions={[{ value: 'BP < 140', label: 'BP < 140' }]}
        value={titration}
        onChange={setTitration}
      />
      <div className="bz-cycle">
        <Chip kind="toggle" selected={afterFood} onClick={() => setAfterFood((value) => !value)}>
          飯後
        </Chip>
        <Chip kind="toggle" selected={rapidFlush} onClick={() => setRapidFlush((value) => !value)}>
          快速沖洗
        </Chip>
      </div>
      <PreviewStrip route={previewRoute} doseLine={detail} />
      <Button
        className="bz-confirm"
        variant="primary"
        onClick={() =>
          onConfirm({
            category: 'drug',
            summary: detail,
            drug: drugLabel,
            doseLine: detail,
            route: routeCode,
            section,
            right,
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}

export function DefibForm({
  mode,
  onConfirm,
}: {
  mode: string;
  onConfirm: (draft: OrderDraft) => void;
}) {
  const [energy, setEnergy] = useState(150);
  const detail = `${mode} ${String(energy)} J`;
  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <Stepper
        aria-label="除顫能量"
        value={energy}
        min={120}
        max={200}
        step={10}
        unit="J"
        onChange={setEnergy}
      />
      <PreviewStrip doseLine={detail} label="預覽" />
      <Button
        className="bz-confirm"
        variant="danger"
        onClick={() =>
          onConfirm({
            category: 'resus',
            summary: detail,
            drug: mode,
            doseLine: detail,
            route: 'NOTE',
            section: 'due',
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}

export function ResusDrugForm({
  drug,
  onConfirm,
}: {
  drug: string;
  onConfirm: (draft: OrderDraft) => void;
}) {
  const [dose, setDose] = useState(drug === 'Amiodarone' ? 300 : 1);
  const detail = `${drug} ${String(dose)} ${drug === 'Amiodarone' ? 'mg' : 'mg'} IV`;
  return (
    <div className="bz-l3" data-testid="cascade-l3">
      <Stepper
        aria-label="搶救藥劑量"
        value={dose}
        min={1}
        max={300}
        unit="mg"
        onChange={setDose}
      />
      <PreviewStrip route="IV" doseLine={detail} />
      <Button
        className="bz-confirm"
        variant="danger"
        onClick={() =>
          onConfirm({
            category: 'resus',
            summary: detail,
            drug,
            doseLine: detail,
            route: 'IV',
            section: 'due',
          })
        }
      >
        確認醫囑
      </Button>
    </div>
  );
}
