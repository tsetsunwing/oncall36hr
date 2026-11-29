/**
 * 病人性別同年齡由遊戲抽（唔由病例模板或創作者寫死）。
 * 用 seed 同病人 id 做穩定雜湊，唔消耗遊戲 RNG，所以唔會打亂其他隨機序列；同 seed 必定同一個人。
 * 範圍同女性比例由 content/config 嘅 patient.demographics 決定。
 */
import type { EngineConfig } from '../core/config';
import { hashString } from '../core/rng';

export interface PatientDemographics {
  sex: 'M' | 'F';
  age: number;
}

function unitInterval(key: string): number {
  return (hashString(key) % 10000) / 10000;
}

export function pickDemographics(
  seed: string,
  patientId: string,
  config: EngineConfig,
): PatientDemographics {
  const { ageMin, ageMax, femaleShare } = config.patient.demographics;
  const sex = unitInterval(`${seed}\u0000demo-sex\u0000${patientId}`) < femaleShare ? 'F' : 'M';
  const span = ageMax - ageMin + 1;
  const age = ageMin + Math.floor(unitInterval(`${seed}\u0000demo-age\u0000${patientId}`) * span);
  return { sex, age };
}
