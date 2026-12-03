/**
 * 惡化階段嘅可逆病因數值漂移（5H5T）：
 * 病例喺 FSM 惡化狀態（worsening）內，相關生命徵象／化驗由當前值線性漂向病因閾值，
 * 用時 worseToArrestMin 分鐘；到達閾值即心臟停頓。治療令 FSM 離開惡化狀態，漂移即停。
 * 呢度冇任何臨床數字：閾值全部來自 acls-transitions 嘅 CAUSE 列（待臨床審核）。
 */
import type {
  AclsCauseRow,
  CaseFsmRow,
  CaseTemplateRow,
  CauseMonitor,
  EngineTables,
  VitalKey,
  VitalNumbers,
} from './tables';
import type { Patient } from './patient';
import { roundVital } from './vitals';

export interface WorseningDrift {
  /** 0（剛入惡化階段）至 1（到達閾值） */
  readonly progress: number;
  readonly monitors: readonly CauseMonitor[];
}

function causeRows(tables: EngineTables, causeIds: readonly string[]): AclsCauseRow[] {
  const wanted = new Set(causeIds);
  return tables['acls-transitions'].flatMap((row) =>
    row.kind === 'CAUSE' && wanted.has(row.id) ? [row] : [],
  );
}

export function templateOf(patient: Patient, tables: EngineTables): CaseTemplateRow | undefined {
  return tables['case-templates'].find((c) => c.id === patient.hidden.caseTemplateId);
}

/** 呢個病人而家有冇數值漂移；冇就回 null（FSM 唔係惡化狀態、冇病因或冇 worseToArrestMin）。 */
export function worseningDrift(
  patient: Patient,
  fsm: CaseFsmRow,
  template: CaseTemplateRow | undefined,
  tables: EngineTables,
  t: number,
): WorseningDrift | null {
  const state = patient.hidden.fsm.state;
  if (!fsm.states[state]?.worsening) return null;
  const minutes = template?.worseToArrestMin;
  if (minutes === undefined || !template || template.reversibleCauseIds.length === 0) return null;
  const monitors = causeRows(tables, template.reversibleCauseIds).map((row) => row.monitor);
  if (monitors.length === 0) return null;
  const progress = Math.min(1, Math.max(0, (t - patient.hidden.fsm.enteredAt) / (minutes * 60)));
  return { progress, monitors };
}

function drifted(
  current: number,
  threshold: number,
  direction: CauseMonitor['direction'],
  progress: number,
): number {
  const target = current + (threshold - current) * progress;
  return direction === 'BELOW' ? Math.min(current, target) : Math.max(current, target);
}

/** 生命徵象取樣後疊加漂移；progress 為 0 時原值不變。 */
export function driftVitals(vitals: VitalNumbers, drift: WorseningDrift): VitalNumbers {
  const out: Record<VitalKey, number> = { ...vitals };
  for (const monitor of drift.monitors) {
    if (monitor.kind !== 'VITAL') continue;
    const key = monitor.key as VitalKey;
    if (!(key in out)) continue;
    out[key] = roundVital(
      key,
      drifted(out[key], monitor.threshold, monitor.direction, drift.progress),
    );
    for (const companion of monitor.companions ?? []) {
      out[companion.key] = roundVital(
        companion.key,
        drifted(out[companion.key], companion.threshold, monitor.direction, drift.progress),
      );
    }
  }
  return out;
}

/** 化驗採樣時疊加漂移；冇相關監察嘅項目原值不變。 */
export function driftLabValue(
  analyte: string,
  value: number,
  decimals: number,
  drift: WorseningDrift | null,
): number {
  if (!drift) return value;
  let out = value;
  for (const monitor of drift.monitors) {
    if (monitor.kind !== 'LAB' || monitor.key !== analyte) continue;
    out = drifted(out, monitor.threshold, monitor.direction, drift.progress);
  }
  const factor = 10 ** decimals;
  return Math.round(out * factor) / factor;
}

export function arrestStateOf(fsm: CaseFsmRow): string | undefined {
  return Object.entries(fsm.states).find(([, def]) => def.arrest)?.[0];
}

/** 漂移到達閾值：病人 FSM 直接跳去心停狀態（取代隨機心停轉移）。 */
export function forceArrestState(patient: Patient, fsm: CaseFsmRow, t: number): Patient | null {
  const arrestState = arrestStateOf(fsm);
  if (!arrestState) return null;
  return {
    ...patient,
    hidden: {
      ...patient.hidden,
      fsm: { ...patient.hidden.fsm, state: arrestState, enteredAt: t, rolled: [] },
    },
  };
}

/** 以病人當前狀態計漂移（化驗採樣用）；搵唔到 FSM／模板就當冇漂移。 */
export function worseningDriftFor(
  patient: Patient,
  tables: EngineTables,
  t: number,
): WorseningDrift | null {
  const template = templateOf(patient, tables);
  const fsm = tables['case-fsm'].find((f) => f.id === template?.fsmId);
  return fsm ? worseningDrift(patient, fsm, template, tables, t) : null;
}
