import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createBlankCasePack } from './blankPack';
import {
  CASE_PACK_CSV_FILES,
  casePackFromCsvBundle,
  casePackFromJson,
  casePackToCsvBundle,
  casePackToJson,
} from './codec';

const root = join(process.cwd(), 'content-review/case-pack');

describe('case pack codec', () => {
  it('round-trips blank pack through JSON', () => {
    const pack = createBlankCasePack('t1');
    const again = casePackFromJson(casePackToJson(pack));
    expect(again.caseId).toBe('t1');
    expect(again.patient.bindPatientName).toBe(false);
    expect(again.treatment.antibiotics.setting).toBe('inpatient_ward_non_severe');
  });

  it('loads repo case-pack CSV example and exports same filenames', () => {
    const bundle = Object.fromEntries(
      CASE_PACK_CSV_FILES.map((name) => [name, readFileSync(join(root, name), 'utf8')]),
    ) as Parameters<typeof casePackFromCsvBundle>[0];
    const pack = casePackFromCsvBundle(bundle);
    expect(pack.caseId).toBe('cap-ward-01');
    expect(pack.diagnosis.id).toBe('pneumonia');
    expect(pack.treatment.oxygen.deviceId).toBe('nc');
    expect(pack.treatment.antibiotics.regimens.length).toBeGreaterThanOrEqual(2);
    expect(pack.radiology[0]?.textReport).toMatch(/consolidation/i);
    const out = casePackToCsvBundle(pack);
    for (const name of CASE_PACK_CSV_FILES) {
      expect(out[name]).toContain('case_id');
      expect(out[name].startsWith('\uFEFF') || out[name].includes('cap-ward-01')).toBe(true);
    }
  });
});
