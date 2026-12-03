/**
 * 病人性別同年齡預設由遊戲抽；病例可選填 ageMin / ageMax / sexConstraint。
 * 用 seed 同病人 id 做穩定雜湊，唔消耗遊戲 RNG，所以唔會打亂其他隨機序列；同 seed 必定同一個人。
 * 當限制與設定無交集時一律報錯，絕不靜默放寬條件。
 */
import type { EngineConfig } from '../core/config';
import { hashString } from '../core/rng';

export interface PatientDemographics {
  sex: 'M' | 'F';
  age: number;
}

export interface DemographicConstraint {
  readonly ageMin?: number | undefined;
  readonly ageMax?: number | undefined;
  readonly sexConstraint?: 'M' | 'F' | undefined;
}

function unitInterval(key: string): number {
  return (hashString(key) % 10000) / 10000;
}

export function effectiveDemographicBounds(
  config: EngineConfig,
  constraint?: DemographicConstraint,
): { ageMin: number; ageMax: number; femaleShare: number; valid: boolean; reason?: string } {
  const cfg = config.patient.demographics;
  const ageMin = Math.max(cfg.ageMin, constraint?.ageMin ?? cfg.ageMin);
  const ageMax = Math.min(cfg.ageMax, constraint?.ageMax ?? cfg.ageMax);
  if (ageMin > ageMax) {
    return {
      ageMin,
      ageMax,
      femaleShare: cfg.femaleShare,
      valid: false,
      reason: `年齡限制 [${constraint?.ageMin ?? cfg.ageMin}, ${constraint?.ageMax ?? cfg.ageMax}] 與病人池 [${cfg.ageMin}, ${cfg.ageMax}] 無交集`,
    };
  }
  if (constraint?.sexConstraint === 'M' && cfg.femaleShare >= 1) {
    return {
      ageMin,
      ageMax,
      femaleShare: cfg.femaleShare,
      valid: false,
      reason: 'sexConstraint=M 但病人池 femaleShare=1',
    };
  }
  if (constraint?.sexConstraint === 'F' && cfg.femaleShare <= 0) {
    return {
      ageMin,
      ageMax,
      femaleShare: cfg.femaleShare,
      valid: false,
      reason: 'sexConstraint=F 但病人池 femaleShare=0',
    };
  }
  return { ageMin, ageMax, femaleShare: cfg.femaleShare, valid: true };
}

export function hasDemographicIntersection(
  config: EngineConfig,
  constraint?: DemographicConstraint,
): boolean {
  return effectiveDemographicBounds(config, constraint).valid;
}

export function fitsDemographicConstraint(
  demographics: PatientDemographics,
  constraint?: DemographicConstraint,
): boolean {
  if (!constraint) return true;
  if (constraint.ageMin !== undefined && demographics.age < constraint.ageMin) return false;
  if (constraint.ageMax !== undefined && demographics.age > constraint.ageMax) return false;
  if (constraint.sexConstraint !== undefined && demographics.sex !== constraint.sexConstraint) {
    return false;
  }
  return true;
}

export function pickDemographics(
  seed: string,
  patientId: string,
  config: EngineConfig,
  constraint?: DemographicConstraint,
): PatientDemographics {
  const bounds = effectiveDemographicBounds(config, constraint);
  if (!bounds.valid) {
    throw new Error(bounds.reason ?? '病人年齡／性別限制無交集');
  }
  const sex: 'M' | 'F' =
    constraint?.sexConstraint ??
    (unitInterval(`${seed}\u0000demo-sex\u0000${patientId}`) < bounds.femaleShare ? 'F' : 'M');
  const span = bounds.ageMax - bounds.ageMin + 1;
  const age =
    bounds.ageMin + Math.floor(unitInterval(`${seed}\u0000demo-age\u0000${patientId}`) * span);
  return { sex, age };
}

/**
 * 過敏屬於病人，唔屬於病例：用 seed 同病人 id 穩定抽（同 pickDemographics 一樣唔消耗遊戲 RNG）。
 * 每位病人有 `chance` 機會有一個過敏類別，類別按權重抽。
 */
export function pickAllergies(seed: string, patientId: string, config: EngineConfig): string[] {
  const { chance, classes } = config.patient.allergy;
  if (unitInterval(`${seed}\u0000allergy-has\u0000${patientId}`) >= chance) return [];
  const total = classes.reduce((sum, c) => sum + c.weight, 0);
  let roll = unitInterval(`${seed}\u0000allergy-class\u0000${patientId}`) * total;
  for (const c of classes) {
    if (roll < c.weight) return [c.id];
    roll -= c.weight;
  }
  const last = classes[classes.length - 1];
  return last ? [last.id] : [];
}
