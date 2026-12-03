import { isWardPatientActive } from '../ward/departure';
/**
 * Case 模組：病人建立、vitals 取樣排程、FSM 轉移、MEWS、rhythm。
 * 全部由 content 表驅動；呢度冇任何臨床數字。
 */
import { beginArrest, resusOf } from '../acls/arrest';
import { abnormalOf, patientTokens, queueDialogue, vitalTokens, type Beat } from '../chat/dialogue';
import { enqueue } from '../core/eventQueue';
import type { EngineContext, EngineModule } from '../core/module';
import type { GameState, NewGameParams } from '../core/state';
import { logEvent } from '../log/log';
import { trackBandUrgency } from '../score/priority';
import { scoreStateExit } from '../score/requiredOrders';
import { awayOf } from './away';
import { evaluateFsm } from './fsm';
import { pickAllergies, pickDemographics } from './demographics';
import { pickHkName } from './hkNames';
import { seedLabs } from './labs';
import { NORMAL_PUPILS, gcsForConsciousness } from './patient';
import { symptomFor } from './pain';
import { computeMews } from './mews';
import type { Patient } from './patient';
import type {
  CaseFsmRow,
  CaseTemplateRow,
  EngineTables,
  TrajectoryRow,
  VitalNumbers,
} from './tables';
import { nextSample, resolveRhythm } from './vitals';
import { driftVitals, forceArrestState, templateOf, worseningDrift } from './worsening';
import type { Effect, Reduction } from '../core/events';
import { interruptsSuppressed } from '../shift/suppress';

export const VITALS_SAMPLE_EVENT = 'VITALS_SAMPLE';
export const VITALS_SAMPLE_PRIORITY = 10;

function isSamplePayload(payload: unknown): payload is { patientId: string } {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'patientId' in payload &&
    typeof payload.patientId === 'string'
  );
}

export function trajectoryFor(
  tables: EngineTables,
  fsm: CaseFsmRow,
  stateId: string,
): TrajectoryRow {
  const def = fsm.states[stateId];
  const row = def && tables.trajectories.find((t) => t.id === def.trajectory);
  if (!row) throw new Error(`case ${fsm.id} 狀態 ${stateId} 冇對應 trajectory`);
  return row;
}

function sampleIntervalSec(ctx: EngineContext, alert: string): number {
  return alert === 'ALARM'
    ? ctx.config.vitals.criticalSampleIntervalSeconds
    : ctx.config.vitals.sampleIntervalSeconds;
}

function scheduleSample(state: GameState, patientId: string, at: number): GameState {
  return {
    ...state,
    scheduler: enqueue(state.scheduler, {
      time: at,
      priority: VITALS_SAMPLE_PRIORITY,
      kind: VITALS_SAMPLE_EVENT,
      payload: { patientId },
    }),
  };
}

function applySample(
  state: GameState,
  patient: Patient,
  fsm: CaseFsmRow,
  ctx: EngineContext,
  t: number,
): {
  state: GameState;
  patient: Patient;
  alert: string;
  bandId: string;
  arresting: boolean;
  effects: Effect[];
} {
  const mewsTable = ctx.tables.mews[0];
  if (!mewsTable) throw new Error('缺少 MEWS 表');

  const suppressed = interruptsSuppressed(state, ctx.config);
  const template = templateOf(patient, ctx.tables);
  const driftBefore = worseningDrift(patient, fsm, template, ctx.tables, t);
  let evaluated = evaluateFsm(patient, fsm, t, state.rng, {
    blockArrest: suppressed || driftBefore !== null,
  });
  const drift = worseningDrift(evaluated.patient, fsm, template, ctx.tables, t);
  if (drift && drift.progress >= 1 && !suppressed) {
    const forced = forceArrestState(evaluated.patient, fsm, t);
    if (forced) evaluated = { ...evaluated, patient: forced };
  }
  const fsmState = evaluated.patient.hidden.fsm.state;
  let working: GameState = { ...state, rng: evaluated.rng };
  if (fsmState !== patient.hidden.fsm.state) {
    working = scoreStateExit(working, patient, ctx, t);
  }
  const effects: Effect[] = [];

  const arrestDef = fsm.states[fsmState]?.arrest;
  const enteredArrest = fsmState !== patient.hidden.fsm.state;
  if (
    arrestDef &&
    ctx.tables['acls-transitions'].length > 0 &&
    (enteredArrest || working.resus[patient.id] === undefined)
  ) {
    const begun = beginArrest(working, patient.id, arrestDef.rhythm, ctx, { rearrest: false });
    working = begun.state;
    effects.push(...begun.effects);
  }

  const trajectory = trajectoryFor(ctx.tables, fsm, fsmState);
  const resus = resusOf(working, patient.id) ?? null;
  const arresting = resus?.status === 'ARREST';

  let vitals: VitalNumbers;
  let base: VitalNumbers;
  let rng = working.rng;
  if (arresting) {
    vitals = { ...trajectory.target, temp: patient.visible.vitals.temp };
    base = vitals;
  } else {
    const sample = nextSample({
      patient: evaluated.patient,
      orders: working.orders,
      tables: ctx.tables,
      config: ctx.config,
      trajectory,
      rng,
      t,
    });
    vitals =
      drift && !fsm.states[fsmState]?.arrest ? driftVitals(sample.vitals, drift) : sample.vitals;
    base = sample.base;
    rng = sample.rng;
  }
  const consciousness = arresting ? 'U' : trajectory.consciousness;
  const mews = computeMews(vitals, consciousness, mewsTable);
  let rhythm: string;
  if (arresting) rhythm = resus.rhythm;
  else if (resus?.status === 'ROSC' && resus.roscRhythm) {
    rhythm = resolveRhythm(resus.roscRhythm, vitals.hr, ctx.tables);
  } else rhythm = resolveRhythm(trajectory.rhythm, vitals.hr, ctx.tables);
  const history = [...evaluated.patient.visible.vitalsHistory, { t, ...vitals }].slice(
    -ctx.config.vitals.historyLimit,
  );

  const updated: Patient = {
    ...evaluated.patient,
    hidden: { ...evaluated.patient.hidden, base, lastSampleAt: t },
    visible: {
      ...evaluated.patient.visible,
      vitals: { t, ...vitals },
      vitalsHistory: history,
      rhythm,
      consciousness,
      mews: { score: mews.score, band: mews.band, components: mews.components },
    },
  };
  return {
    state: { ...working, rng },
    patient: updated,
    alert: arresting ? 'ALARM' : mews.alert,
    bandId: mews.band,
    arresting,
    effects,
  };
}

export function createPatientState(
  state: GameState,
  template: CaseTemplateRow,
  ctx: EngineContext,
  opts: { id?: string; bed?: number; logStart?: boolean } = {},
): GameState {
  const fsm = ctx.tables['case-fsm'].find((f) => f.id === template.fsmId);
  if (!fsm) throw new Error(`case ${template.id} 缺少 FSM ${template.fsmId}`);
  const trajectory = trajectoryFor(ctx.tables, fsm, fsm.initial);
  const t = state.clock.t;
  const base: VitalNumbers = { ...trajectory.target };
  const id = opts.id ?? 'p1';
  const usedNames = new Set(Object.values(state.patients).map((p) => p.demographics.name));
  const demographics = pickDemographics(state.seed, id, ctx.config, {
    ageMin: template.ageMin,
    ageMax: template.ageMax,
    sexConstraint: template.sexConstraint,
  });
  const blank: Patient = {
    id,
    bed: opts.bed ?? template.bed,
    demographics: {
      name: pickHkName(state.seed, id, demographics.sex, usedNames),
      age: demographics.age,
      sex: demographics.sex,
      code: template.demographics.code,
    },
    presentingComplaint: template.presentingComplaint,
    ...(template.pastMedicalHistory
      ? { pastMedicalHistory: [...template.pastMedicalHistory] }
      : {}),
    ...(template.knownDiagnoses ? { knownDiagnoses: [...template.knownDiagnoses] } : {}),
    allergies: pickAllergies(state.seed, id, ctx.config),
    hidden: {
      caseTemplateId: template.id,
      diagnosisIds: [...template.diagnosisIds],
      // New admissions have a peripheral IV access. Older saves retain their existing flags.
      fsm: { state: fsm.initial, enteredAt: t, rolled: [], flags: ['piv.in'] },
      base,
      lastSampleAt: t,
      alertedBand: null,
      lastAlertAt: null,
      activeEffects: [],
      labModifiers: [],
    },
    visible: {
      vitals: { t, ...base },
      cuff: { sbp: base.sbp, dbp: base.dbp },
      vitalsHistory: [],
      reports: [],
      labs: seedLabs({
        patientId: id,
        seed: state.seed,
        sex: demographics.sex,
        age: demographics.age,
        diagnosisIds: template.diagnosisIds,
        state: fsm.initial,
        tables: ctx.tables,
        t,
      }),
      rhythm: trajectory.rhythm,
      consciousness: trajectory.consciousness,
      pain: null,
      agitation: null,
      nausea: null,
      neuro: {
        gcs: gcsForConsciousness(trajectory.consciousness),
        pupils: NORMAL_PUPILS,
      },
      mews: { score: 0, band: '', components: {} },
      drains: [],
    },
  };
  const applied = applySample(
    { ...state, patients: { ...state.patients, [blank.id]: blank } },
    blank,
    fsm,
    ctx,
    t,
  );
  const sampled = applied.patient.visible.vitals;
  const admitted: Patient = {
    ...applied.patient,
    visible: {
      ...applied.patient.visible,
      cuff: { sbp: sampled.sbp, dbp: sampled.dbp },
    },
  };
  const next: GameState = {
    ...applied.state,
    patients: {
      ...applied.state.patients,
      [blank.id]: { ...admitted, hidden: { ...admitted.hidden, alertedBand: null } },
    },
  };
  return scheduleSample(
    opts.logStart === false ? next : logEvent(next, { patientId: null, reasonCode: 'SHIFT_START' }),
    blank.id,
    t + sampleIntervalSec(ctx, applied.alert),
  );
}

export const caseModule: EngineModule = {
  name: 'case',

  handleIntent(state, intent, ctx) {
    if (intent.type === 'ASSESS_GCS') {
      const patient = state.patients[intent.patientId];
      if (!patient) {
        return {
          state,
          effects: [{ type: 'NOTICE', kind: 'PATIENT_UNKNOWN', tone: 'warn' }],
        };
      }
      if (awayOf(state, patient.id, ctx)) {
        return { state, effects: [{ type: 'NOTICE', kind: 'PATIENT_AWAY', tone: 'warn' }] };
      }
      // 評估 GCS 只讀當下嘅清醒程度，唔另外發明數字。瞳孔要玩家自己睇，唔會自動變。
      return {
        state: {
          ...state,
          patients: {
            ...state.patients,
            [patient.id]: {
              ...patient,
              visible: {
                ...patient.visible,
                neuro: {
                  ...patient.visible.neuro,
                  gcs: gcsForConsciousness(patient.visible.consciousness),
                },
              },
            },
          },
        },
        effects: [],
      };
    }
    if (
      intent.type === 'ASSESS_PAIN' ||
      intent.type === 'ASSESS_AGITATION' ||
      intent.type === 'ASSESS_NAUSEA'
    ) {
      const patient = state.patients[intent.patientId];
      if (!patient) {
        return {
          state,
          effects: [{ type: 'NOTICE', kind: 'PATIENT_UNKNOWN', tone: 'warn' }],
        };
      }
      if (awayOf(state, patient.id, ctx)) {
        return { state, effects: [{ type: 'NOTICE', kind: 'PATIENT_AWAY', tone: 'warn' }] };
      }
      // 分數只由病例狀態表決定；評估前一律 null，唔會靠 AI 估。
      const kind =
        intent.type === 'ASSESS_PAIN'
          ? 'pain'
          : intent.type === 'ASSESS_AGITATION'
            ? 'agitation'
            : 'nausea';
      const value = symptomFor(state, patient, ctx.tables, kind);
      const visible =
        kind === 'pain'
          ? { ...patient.visible, pain: value }
          : kind === 'agitation'
            ? { ...patient.visible, agitation: value }
            : { ...patient.visible, nausea: value };
      return {
        state: {
          ...state,
          patients: { ...state.patients, [patient.id]: { ...patient, visible } },
        },
        effects: [],
      };
    }
    if (intent.type !== 'MEASURE_NIBP') return undefined;
    const patient = state.patients[intent.patientId];
    if (!patient) {
      return {
        state,
        effects: [{ type: 'NOTICE', kind: 'PATIENT_UNKNOWN', tone: 'warn' }],
      };
    }
    if (awayOf(state, patient.id, ctx)) {
      return { state, effects: [{ type: 'NOTICE', kind: 'PATIENT_AWAY', tone: 'warn' }] };
    }
    const { sbp, dbp } = patient.visible.vitals;
    return {
      state: {
        ...state,
        patients: {
          ...state.patients,
          [patient.id]: {
            ...patient,
            visible: { ...patient.visible, cuff: { sbp, dbp } },
          },
        },
      },
      effects: [],
    };
  },

  init(state: GameState, params: NewGameParams, ctx: EngineContext) {
    if (params.ward) return state;
    const template = params.caseId
      ? ctx.tables['case-templates'].find((c) => c.id === params.caseId)
      : ctx.tables['case-templates'][0];
    if (!template) return state;
    return createPatientState(state, template, ctx);
  },

  handleScheduled(state, event, ctx): Reduction | undefined {
    if (event.kind !== VITALS_SAMPLE_EVENT) return undefined;
    if (!isSamplePayload(event.payload)) return { state, effects: [] };
    const patient = state.patients[event.payload.patientId];
    if (!patient || (state.ward.enabled && !isWardPatientActive(patient)))
      return { state, effects: [] };
    const template = ctx.tables['case-templates'].find(
      (c) => c.id === patient.hidden.caseTemplateId,
    );
    const fsm = ctx.tables['case-fsm'].find((f) => f.id === template?.fsmId);
    if (!fsm) return { state, effects: [] };

    const t = event.time;
    const applied = applySample(state, patient, fsm, ctx, t);
    let next: GameState = {
      ...applied.state,
      patients: { ...applied.state.patients, [patient.id]: applied.patient },
    };
    const effects: Reduction['effects'] = [...applied.effects];

    const mewsTable = ctx.tables.mews[0];
    const rank = (band: string | null) => mewsTable?.bands.find((b) => b.id === band)?.min ?? -1;
    const previous = applied.patient.hidden;
    let alertedBand = previous.alertedBand;
    let lastAlertAt = previous.lastAlertAt;
    if (interruptsSuppressed(state, ctx.config)) {
      // 巡房期間：唔發護士惡化提示，亦唔改提示紀錄
    } else if (applied.arresting) {
      // 心臟停頓由 acls 模組嘅「ARREST_ANNOUNCED」呼叫，唔再行 MEWS 惡化提示
    } else if (applied.alert === 'NONE') {
      alertedBand = null;
    } else if (applied.alert === 'ALARM') {
      const escalated = alertedBand === null || rank(applied.bandId) > rank(alertedBand);
      const cooled =
        lastAlertAt === null || t - lastAlertAt >= ctx.config.chat.alertCooldownSeconds;
      if (escalated && cooled) {
        alertedBand = applied.bandId;
        lastAlertAt = t;
        const tokens = {
          ...vitalTokens(applied.patient, ctx.tables),
          ...patientTokens(applied.patient),
        };
        const beat: Beat = {
          type: 'ALERT_DETERIORATION',
          speaker: 'NURSE',
          tokens: [...ALERT_TOKENS],
          abnormal: abnormalOf(applied.patient, ctx.tables),
        };
        const queued = queueDialogue(
          next,
          { patientId: patient.id, beats: [beat], tokens, addressed: [] },
          ctx,
        );
        if (queued) {
          next = queued.state;
          if (queued.effect) effects.push(queued.effect);
        }
      }
    }
    const current = next.patients[patient.id];
    if (current) {
      next = {
        ...next,
        patients: {
          ...next.patients,
          [patient.id]: { ...current, hidden: { ...current.hidden, alertedBand, lastAlertAt } },
        },
      };
    }
    next = trackBandUrgency(next, patient.id, ctx);
    next = scheduleSample(next, patient.id, t + sampleIntervalSec(ctx, applied.alert));
    return { state: next, effects };
  },
};

const ALERT_TOKENS = [
  'mews.score',
  'vital.hr',
  'vital.sbp',
  'vital.dbp',
  'vital.spo2',
  'vital.rr',
  'vital.temp',
  'patient.bed',
] as const;
