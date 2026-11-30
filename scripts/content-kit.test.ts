import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv, parseDrugEffectTables } from '../src/content/drugEffectRows';
import { csvTableSchemas } from '../src/content/schema/csvTables';
import {
  caseFsmSchema,
  caseTemplateSchema,
  trajectorySchema,
} from '../src/content/schema/m2Tables';
import {
  CASE_COLUMNS,
  DRUG_REVIEW_COLUMNS,
  KitError,
  ROUNDS_COLUMNS,
  parseFlags,
  parseTable,
  planRoundsImport,
  runCommand,
  toCsv,
  type KitFlags,
  type KitPaths,
  type Row,
} from './content-kit-lib';

const DATA_FILES = [
  'treatment-drugs.json',
  'drug-class-effects.csv',
  'drug-effect-overrides.csv',
  'effect-categories.csv',
  'case-templates.json',
  'case-fsm.json',
  'trajectories.json',
  'rounds-topics.json',
] as const;

const NO_FLAGS: KitFlags = { dryRun: false, force: false };
const BOM = '\uFEFF';

let root = '';
let paths: KitPaths;
let logs: string[] = [];
const log = (line: string): void => {
  logs.push(line);
};

function dataText(name: string): string {
  return readFileSync(join(paths.dataDir, name), 'utf8');
}

function readJson(name: string): unknown {
  return JSON.parse(dataText(name)) as unknown;
}

function reviewPath(name: string): string {
  return join(paths.reviewDir, name);
}

function readReview(name: string): Row[] {
  return parseTable(readFileSync(reviewPath(name), 'utf8')).rows.map((item) => ({
    ...item.values,
  }));
}

function writeReview(name: string, columns: readonly string[], rows: readonly Row[]): void {
  writeFileSync(reviewPath(name), `${BOM}${toCsv(columns, rows)}`, 'utf8');
}

function drugNames(): string[] {
  const rows = (readJson('treatment-drugs.json') as { rows: { name: string }[] }).rows;
  return [...new Set(rows.map((row) => row.name))];
}

const ACTIVE_VALUES: Row = {
  status: 'ACTIVE',
  usual_dose_min: '2',
  usual_dose_max: '50',
  dose_unit: 'mg',
  ordinary_routes: 'IV|PO',
  delta_sbp: '-3',
  delta_hr: '4',
  delta_rr: '0',
  delta_temp_c: '0.2',
  sets_flags: 'ppi.iv|diuretic.iv',
  note: '示意內容，待臨床審核',
};

/** 改覆核表：第 index 行（由 0 起）套用 values。 */
function setDrugRow(index: number, values: Row): void {
  const rows = readReview('drug-review.csv');
  const target = rows[index];
  if (!target) throw new Error(`沒有第 ${String(index)} 行`);
  Object.assign(target, values);
  writeReview('drug-review.csv', DRUG_REVIEW_COLUMNS, rows);
}

function issuesOf(run: () => void): readonly { line: number | null; reason: string }[] {
  try {
    run();
  } catch (error) {
    if (error instanceof KitError) return error.issues;
    throw error;
  }
  return [];
}

function exportAll(): void {
  runCommand('drugs:export', paths, NO_FLAGS, log);
  runCommand('cases:export', paths, NO_FLAGS, log);
  runCommand('rounds:export', paths, NO_FLAGS, log);
}

function snapshotData(): Record<string, string> {
  return Object.fromEntries(DATA_FILES.map((name) => [name, dataText(name)]));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'content-kit-'));
  paths = {
    reviewDir: join(root, 'review'),
    dataDir: join(root, 'data'),
    backupDir: join(root, 'backup'),
  };
  mkdirSync(paths.reviewDir, { recursive: true });
  mkdirSync(paths.dataDir, { recursive: true });
  for (const name of DATA_FILES) {
    writeFileSync(
      join(paths.dataDir, name),
      readFileSync(join(process.cwd(), 'src/content/data', name), 'utf8'),
    );
  }
  logs = [];
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('旗標與參數', () => {
  it('parseFlags 認得 --dry-run 同 --force', () => {
    expect(parseFlags(['--dry-run', '--force'])).toEqual({ dryRun: true, force: true });
    expect(parseFlags([])).toEqual({ dryRun: false, force: false });
  });

  it('未知指令會丟錯，而唔係靜靜當冇事', () => {
    expect(() => {
      runCommand('drugs:bogus', paths, NO_FLAGS, log);
    }).toThrow('未知指令');
  });
});

describe('CSV 解析', () => {
  it('BOM、引號內逗號、引號內換行、中文都正確讀回', () => {
    const text = `${BOM}a,b,note\r\n1,"x, y","第一行\n第二行 ""引號"""\r\n`;
    const parsed = parseTable(text);
    expect(parsed.header).toEqual(['a', 'b', 'note']);
    expect(parsed.rows).toEqual([
      { line: 2, values: { a: '1', b: 'x, y', note: '第一行\n第二行 "引號"' } },
    ]);
  });

  it('行號係試算表實際行，計入引號內換行同空白行', () => {
    const text = 'a,b\n\n"x\ny",1\n2,3\n';
    const parsed = parseTable(text);
    expect(parsed.rows.map((row) => row.line)).toEqual([3, 5]);
  });
});

describe('藥物：匯出與欄名', () => {
  it('匯出用統一欄名，帶 BOM，行數同藥典一致', () => {
    runCommand('drugs:export', paths, NO_FLAGS, log);
    const text = readFileSync(reviewPath('drug-review.csv'), 'utf8');
    expect(text.startsWith(BOM)).toBe(true);
    const header = parseTable(text).header;
    expect(header).toEqual([...DRUG_REVIEW_COLUMNS]);
    expect(header).not.toContain('dose_min');
    expect(header).not.toContain('routes');
    expect(parseTable(text).rows).toHaveLength(
      (readJson('treatment-drugs.json') as { rows: unknown[] }).rows.length,
    );
  });

  it('覆寫既有覆核表要 --force，並先備份', () => {
    runCommand('drugs:export', paths, NO_FLAGS, log);
    const before = readFileSync(reviewPath('drug-review.csv'), 'utf8');
    const refused = issuesOf(() => {
      runCommand('drugs:export', paths, NO_FLAGS, log);
    });
    expect(refused[0]?.reason).toContain('--force');

    runCommand('drugs:export', paths, { dryRun: false, force: true }, log);
    const backups = readdirSync(paths.backupDir);
    expect(backups).toHaveLength(1);
    expect(readFileSync(join(paths.backupDir, backups[0] ?? '', 'drug-review.csv'), 'utf8')).toBe(
      before,
    );
  });

  it('dry-run 匯出唔寫檔', () => {
    runCommand('drugs:export', paths, { dryRun: true, force: false }, log);
    expect(existsSync(reviewPath('drug-review.csv'))).toBe(false);
    expect(logs.join('\n')).toContain('dry-run');
  });
});

describe('藥物：round-trip（匯出 → 填 ACTIVE → 匯入 → 引擎表驗證）', () => {
  it('ACTIVE 列的劑量、單位、途徑、旗標、狀態經引擎表讀回一致；EXAMPLE 列保留', () => {
    exportAll();
    const name = drugNames()[0] ?? '';
    setDrugRow(0, { name, ...ACTIVE_VALUES });
    setDrugRow(1, { status: 'PROVISIONAL', usual_dose_min: 'abc' });

    runCommand('drugs:import', paths, NO_FLAGS, log);

    const parsed = parseDrugEffectTables(
      dataText('drug-class-effects.csv'),
      dataText('drug-effect-overrides.csv'),
      dataText('effect-categories.csv'),
    );
    expect(() => csvTableSchemas['drug-effect-overrides'].parse(parsed.overrides)).not.toThrow();
    const row = parsed.overrides.find((item) => item.drug === name);
    expect(row).toMatchObject({
      status: 'ACTIVE',
      usualDoseMin: 2,
      usualDoseMax: 50,
      doseUnit: 'mg',
      ordinaryRoutes: ['IV', 'PO'],
      deltaSbp: -3,
      deltaHr: 4,
      deltaRr: 0,
      deltaTempC: 0.2,
      setsFlags: ['ppi.iv', 'diuretic.iv'],
    });
    expect(parsed.overrides.map((item) => item.status)).toEqual(['EXAMPLE', 'EXAMPLE', 'ACTIVE']);
  });

  it('ACTIVE 覆寫經 parseCsv 讀出嘅 sets_flags 欄與寫入一致', () => {
    exportAll();
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES });
    runCommand('drugs:import', paths, NO_FLAGS, log);
    const rows = parseCsv(dataText('drug-effect-overrides.csv'));
    expect(rows.find((row) => row.status === 'ACTIVE')?.setsFlags).toBe('ppi.iv|diuretic.iv');
  });
});

describe('藥物：驗證與錯誤報告', () => {
  const cases: [string, Row, RegExp][] = [
    ['藥名唔在藥典', { name: 'No Such Drug XYZ' }, /唔喺 treatment-drugs.json/u],
    ['劑量空白', { usual_dose_min: '' }, /usual_dose_min 空白/u],
    ['劑量唔係數字', { usual_dose_max: 'abc' }, /usual_dose_max 不是數字/u],
    ['劑量負數', { usual_dose_min: '-1' }, /不能是負數/u],
    ['下限大過上限', { usual_dose_min: '60', usual_dose_max: '50' }, /大過/u],
    ['單位唔認得', { dose_unit: 'kg' }, /dose_unit「kg」唔認得/u],
    ['途徑唔認得', { ordinary_routes: 'XX' }, /途徑「XX」唔認得/u],
    ['途徑空白', { ordinary_routes: '' }, /途徑|ordinary_routes 空白/u],
    ['delta 空白', { delta_sbp: '' }, /delta_sbp 空白（無變化請填 0）/u],
    ['旗標格式錯', { sets_flags: 'PPI IV' }, /sets_flags「PPI IV」格式錯/u],
  ];

  it.each(cases)('%s：列出行號同原因，並唔寫檔', (_label, patch, pattern) => {
    exportAll();
    const name = drugNames()[0] ?? '';
    const before = dataText('drug-effect-overrides.csv');
    setDrugRow(0, { name, ...ACTIVE_VALUES, ...patch });
    const issues = issuesOf(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some((item) => item.line === 2 && pattern.test(item.reason))).toBe(true);
    expect(dataText('drug-effect-overrides.csv')).toBe(before);
    expect(existsSync(paths.backupDir)).toBe(false);
  });

  it('status 打錯（ACTVE）會報錯，唔會靜靜跳過', () => {
    exportAll();
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES, status: 'ACTVE' });
    const issues = issuesOf(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    });
    expect(issues[0]?.reason).toContain('只可以係 ACTIVE');
  });

  it('非 ACTIVE 列唔會被驗證，亦唔會寫入', () => {
    exportAll();
    setDrugRow(0, { name: 'No Such Drug', status: 'EXAMPLE', usual_dose_min: 'junk' });
    expect(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    }).not.toThrow();
    expect(dataText('drug-effect-overrides.csv')).not.toContain('No Such Drug');
  });

  it('同一隻藥出現兩個 ACTIVE 列會報錯', () => {
    exportAll();
    const name = drugNames()[0] ?? '';
    setDrugRow(0, { name, ...ACTIVE_VALUES });
    setDrugRow(1, { name, ...ACTIVE_VALUES, usual_dose_max: '99' });
    const issues = issuesOf(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    });
    expect(issues.some((item) => item.line === 3 && item.reason.includes('已在第 2 行'))).toBe(
      true,
    );
  });

  it('行號計入引號內換行（備註多行）', () => {
    exportAll();
    const rows = readReview('drug-review.csv');
    rows[0] = { ...rows[0], note: '第一行\n第二行' };
    rows[1] = { ...rows[1], name: drugNames()[1] ?? '', ...ACTIVE_VALUES, usual_dose_min: '' };
    writeReview('drug-review.csv', DRUG_REVIEW_COLUMNS, rows);
    const issues = issuesOf(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    });
    expect(issues.some((item) => item.line === 4 && item.reason.includes('usual_dose_min'))).toBe(
      true,
    );
  });
});

describe('藥物：舊欄名、衝突、空白、BOM、中文、重複匯入', () => {
  function legacyText(rows: Row[]): string {
    const columns = [
      'drug_id',
      'name',
      'listed_name',
      'chapter',
      'class',
      'dose_min',
      'dose_max',
      'dose_unit',
      'routes',
      'delta_sbp',
      'delta_hr',
      'delta_rr',
      'delta_temp_c',
      'sets_flags',
      'status',
      'note',
    ];
    const mapped = rows.map((row) => ({
      ...row,
      dose_min: row.usual_dose_min ?? '',
      dose_max: row.usual_dose_max ?? '',
      routes: row.ordinary_routes ?? '',
    }));
    return `${BOM}${toCsv(columns, mapped)}`;
  }

  it('只用舊欄名（dose_min／dose_max／routes）仍可匯入', () => {
    exportAll();
    const name = drugNames()[0] ?? '';
    const rows = readReview('drug-review.csv');
    rows[0] = { ...(rows[0] ?? {}), name, ...ACTIVE_VALUES };
    writeFileSync(reviewPath('drug-review.csv'), legacyText(rows), 'utf8');
    runCommand('drugs:import', paths, NO_FLAGS, log);
    const parsed = parseDrugEffectTables(
      dataText('drug-class-effects.csv'),
      dataText('drug-effect-overrides.csv'),
      dataText('effect-categories.csv'),
    );
    expect(parsed.overrides.find((item) => item.drug === name)).toMatchObject({
      usualDoseMin: 2,
      usualDoseMax: 50,
      ordinaryRoutes: ['IV', 'PO'],
    });
  });

  it('新舊欄名並存而值唔同：報錯，列出兩欄', () => {
    exportAll();
    const rows = readReview('drug-review.csv');
    rows[0] = { ...(rows[0] ?? {}), name: drugNames()[0] ?? '', ...ACTIVE_VALUES, dose_min: '3' };
    writeReview('drug-review.csv', [...DRUG_REVIEW_COLUMNS, 'dose_min'], rows);
    const issues = issuesOf(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    });
    expect(issues.some((item) => item.reason.includes('usual_dose_min 同 dose_min'))).toBe(true);
  });

  it('新舊欄名並存而值相同：唔報錯', () => {
    exportAll();
    const rows = readReview('drug-review.csv');
    rows[0] = { ...(rows[0] ?? {}), name: drugNames()[0] ?? '', ...ACTIVE_VALUES, dose_min: '2' };
    writeReview('drug-review.csv', [...DRUG_REVIEW_COLUMNS, 'dose_min'], rows);
    expect(() => {
      runCommand('drugs:import', paths, NO_FLAGS, log);
    }).not.toThrow();
  });

  it('新欄空白、舊欄有值：用舊欄，唔會寫成空白', () => {
    exportAll();
    const rows = readReview('drug-review.csv');
    rows[0] = {
      ...(rows[0] ?? {}),
      name: drugNames()[0] ?? '',
      ...ACTIVE_VALUES,
      usual_dose_min: '',
      dose_min: '7',
    };
    writeReview('drug-review.csv', [...DRUG_REVIEW_COLUMNS, 'dose_min'], rows);
    runCommand('drugs:import', paths, NO_FLAGS, log);
    const parsed = parseDrugEffectTables(
      dataText('drug-class-effects.csv'),
      dataText('drug-effect-overrides.csv'),
      dataText('effect-categories.csv'),
    );
    expect(parsed.overrides.find((item) => item.status === 'ACTIVE')?.usualDoseMin).toBe(7);
  });

  it('無 ACTIVE 列時匯入唔改動覆寫表（位元組相同）', () => {
    exportAll();
    const before = dataText('drug-effect-overrides.csv');
    runCommand('drugs:import', paths, NO_FLAGS, log);
    expect(dataText('drug-effect-overrides.csv')).toBe(before);
    expect(logs.join('\n')).toContain('冇需要改動');
  });

  it('原覆寫表有 BOM 就寫回後仍有 BOM；冇 BOM 就仍冇', () => {
    exportAll();
    writeFileSync(
      join(paths.dataDir, 'drug-effect-overrides.csv'),
      `${BOM}${dataText('drug-effect-overrides.csv')}`,
      'utf8',
    );
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES });
    runCommand('drugs:import', paths, NO_FLAGS, log);
    expect(dataText('drug-effect-overrides.csv').startsWith(BOM)).toBe(true);
  });

  it('中文備註、逗號、引號原樣保留', () => {
    exportAll();
    const note = '示意內容，教學用途："待審核"';
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES, note });
    runCommand('drugs:import', paths, NO_FLAGS, log);
    const parsed = parseDrugEffectTables(
      dataText('drug-class-effects.csv'),
      dataText('drug-effect-overrides.csv'),
      dataText('effect-categories.csv'),
    );
    expect(parsed.overrides.find((item) => item.status === 'ACTIVE')?.note).toBe(note);
  });

  it('重複匯入同一份覆核表：第二次冇改動、冇新備份、檔案位元組相同', () => {
    exportAll();
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES });
    runCommand('drugs:import', paths, NO_FLAGS, log);
    const once = dataText('drug-effect-overrides.csv');
    const backupsAfterFirst = readdirSync(paths.backupDir).length;

    logs = [];
    runCommand('drugs:import', paths, NO_FLAGS, log);
    expect(dataText('drug-effect-overrides.csv')).toBe(once);
    expect(readdirSync(paths.backupDir).length).toBe(backupsAfterFirst);
    expect(logs.join('\n')).toContain('冇需要改動');
  });

  it('dry-run 匯入列出新增與更新嘅差異，但唔寫檔', () => {
    exportAll();
    const name = drugNames()[0] ?? '';
    setDrugRow(0, { name, ...ACTIVE_VALUES });
    const before = snapshotData();
    runCommand('drugs:import', paths, { dryRun: true, force: false }, log);
    expect(snapshotData()).toEqual(before);
    expect(existsSync(paths.backupDir)).toBe(false);
    expect(logs.join('\n')).toContain(`+ ${name}`);
  });

  it('寫入前會先備份原檔', () => {
    exportAll();
    const original = dataText('drug-effect-overrides.csv');
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES });
    runCommand('drugs:import', paths, NO_FLAGS, log);
    const [stamp] = readdirSync(paths.backupDir);
    expect(
      readFileSync(join(paths.backupDir, stamp ?? '', 'drug-effect-overrides.csv'), 'utf8'),
    ).toBe(original);
  });
});

describe('病例：匯出與匯入', () => {
  it('匯出冇 age／sex 欄，行數等於現有病例', () => {
    runCommand('cases:export', paths, NO_FLAGS, log);
    const parsed = parseTable(readFileSync(reviewPath('case-review.csv'), 'utf8'));
    expect(parsed.header).toEqual([...CASE_COLUMNS]);
    expect(parsed.header).not.toContain('age');
    expect(parsed.header).not.toContain('sex');
    expect(parsed.rows).toHaveLength((readJson('case-templates.json') as unknown[]).length);
  });

  function lastCaseLine(): number {
    const rows = parseTable(readFileSync(reviewPath('case-review.csv'), 'utf8')).rows;
    return rows[rows.length - 1]?.line ?? -1;
  }

  function addCase(values: Row, extraColumns: readonly string[] = []): void {
    runCommand('cases:export', paths, NO_FLAGS, log);
    const rows = readReview('case-review.csv');
    const base: Row = {
      case_id: 'kit-test-case',
      wards: 'MED',
      name: '測試病人',
      code: 'FULL',
      complaint: '發燒、咳嗽',
      diagnosis_id: 'pneumonia',
      complexity: 'SIMPLE',
      deteriorate_after_min: '15',
      symptoms_initial: '發燒|咳嗽',
      symptoms_deteriorating: '神志混亂',
      death_cause: '心臟停頓',
      arrest_rhythm: '',
    };
    const columns = [...CASE_COLUMNS, ...extraColumns];
    writeReview('case-review.csv', columns, [...rows, { ...base, ...values }]);
  }

  it('新增一個合格病例：三個 JSON 都通過 schema，原有病例不變', () => {
    const templatesBefore = readJson('case-templates.json') as unknown[];
    addCase({});
    runCommand('cases:import', paths, NO_FLAGS, log);

    const templates = readJson('case-templates.json') as Record<string, unknown>[];
    expect(templates).toHaveLength(templatesBefore.length + 1);
    expect(templates.slice(0, templatesBefore.length)).toEqual(templatesBefore);
    const added = templates.find((item) => item.id === 'kit-test-case');
    expect(() => caseTemplateSchema.parse(added)).not.toThrow();
    expect(added).not.toHaveProperty('age');
    expect(added).not.toHaveProperty('sex');

    const fsm = (readJson('case-fsm.json') as Record<string, unknown>[]).find(
      (item) => item.id === 'kit-test-case',
    );
    expect(() => caseFsmSchema.parse(fsm)).not.toThrow();
    const trajectories = readJson('trajectories.json') as Record<string, unknown>[];
    for (const id of ['kit-test-case-initial', 'kit-test-case-worse']) {
      expect(() =>
        trajectorySchema.parse(trajectories.find((item) => item.id === id)),
      ).not.toThrow();
    }
  });

  it('舊覆核表仍有 age／sex 欄：忽略並提示，唔會報錯', () => {
    addCase({ age: '70', sex: 'M' }, ['age', 'sex']);
    runCommand('cases:import', paths, NO_FLAGS, log);
    expect(logs.join('\n')).toContain('忽略已取消嘅欄：age、sex');
  });

  it('已存在嘅病例會跳過，唔會被更新', () => {
    runCommand('cases:export', paths, NO_FLAGS, log);
    const before = snapshotData();
    const rows = readReview('case-review.csv');
    rows[0] = { ...(rows[0] ?? {}), complaint: '改咗也唔會寫入' };
    writeReview('case-review.csv', CASE_COLUMNS, rows);
    runCommand('cases:import', paths, NO_FLAGS, log);
    expect(snapshotData()).toEqual(before);
  });

  it.each<[string, Row, RegExp]>([
    ['code 打錯', { code: 'XYZ' }, /code「XYZ」/u],
    ['code LIMITED 被拒', { code: 'LIMITED' }, /code「LIMITED」/u],
    ['code 空白唔再預設為 FULL', { code: '' }, /code「空白」/u],
    ['wards 舊代碼 SURG 被拒', { wards: 'SURG' }, /wards「SURG」/u],
    ['wards 舊代碼 AandE 被拒', { wards: 'AandE' }, /wards「AandE」/u],
    ['年齡下限大於上限', { age_min: '80', age_max: '60' }, /age_min（80）不能大於 age_max（60）/u],
    ['年齡與成人範圍交集為空', { age_min: '95', age_max: '100' }, /交集為空/u],
    ['性別限制唔合法', { sex_constraint: 'X' }, /sex_constraint「X」/u],
    ['情境難度唔合法', { difficulty: 'EXPERT' }, /difficulty「EXPERT」/u],
    ['診斷唔在名單', { diagnosis_id: 'not-a-disease' }, /diagnosis_id「not-a-disease」/u],
    ['主訴空白', { complaint: '' }, /complaint 空白/u],
    ['分鐘數唔係正數', { deteriorate_after_min: '-5' }, /deteriorate_after_min 必須係正數/u],
  ])('%s：逐行報錯，唔寫任何病例檔', (_label, patch, pattern) => {
    addCase(patch);
    const before = snapshotData();
    const issues = issuesOf(() => {
      runCommand('cases:import', paths, NO_FLAGS, log);
    });
    expect(issues.some((item) => item.line === lastCaseLine() && pattern.test(item.reason))).toBe(
      true,
    );
    expect(snapshotData()).toEqual(before);
  });

  it('支援可選尾欄 age_min、age_max、sex_constraint、difficulty；舊 CSV 缺尾欄仍向後相容', () => {
    addCase({
      age_min: '50',
      age_max: '75',
      sex_constraint: 'F',
      difficulty: 'INTERMEDIATE',
    });
    runCommand('cases:import', paths, NO_FLAGS, log);
    const templates = readJson('case-templates.json') as Record<string, unknown>[];
    const added = templates.find((item) => item.id === 'kit-test-case');
    expect(added).toMatchObject({
      ageMin: 50,
      ageMax: 75,
      sexConstraint: 'F',
      difficulty: 'INTERMEDIATE',
    });
  });

  it('舊 17 欄病例 CSV（無新尾欄）仍可正常匯入', () => {
    const legacyColumns = CASE_COLUMNS.slice(0, 17);
    runCommand('cases:export', paths, NO_FLAGS, log);
    const rows = readReview('case-review.csv');
    rows.push({
      case_id: 'kit-legacy-17cols',
      wards: 'MED|SRG',
      name: '測試舊欄',
      code: 'DNR',
      complaint: '發燒',
      diagnosis_id: 'pneumonia',
      complexity: 'SCENARIO',
      deteriorate_after_min: '10',
      symptoms_initial: '發燒',
      symptoms_deteriorating: '氣促',
      death_cause: '心臟停頓',
      arrest_rhythm: '',
    });
    writeReview('case-review.csv', legacyColumns, rows);
    runCommand('cases:import', paths, NO_FLAGS, log);
    const templates = readJson('case-templates.json') as Record<string, unknown>[];
    const added = templates.find((item) => item.id === 'kit-legacy-17cols');
    expect(added).toBeDefined();
    expect(added?.difficulty).toBeUndefined();
  });
});

describe('巡房題：匯出、空白保留與驗證', () => {
  it('無改動就唔寫檔、唔建備份', () => {
    runCommand('rounds:export', paths, NO_FLAGS, log);
    const before = snapshotData();
    runCommand('rounds:import', paths, NO_FLAGS, log);
    expect(snapshotData()).toEqual(before);
    expect(existsSync(paths.backupDir)).toBe(false);
  });

  it('空白欄保留原題目、原要點與原關鍵字', () => {
    runCommand('rounds:export', paths, NO_FLAGS, log);
    const topic = (
      readJson('rounds-topics.json') as {
        id: string;
        question?: string;
        keyFacts: { text: string; keywords?: string[] }[];
      }[]
    )[0];
    if (!topic) throw new Error('缺題目');
    const rows = readReview('rounds-topics.csv');
    rows[0] = { ...(rows[0] ?? {}), question: '', fact1_text: '', fact1_keywords: '' };
    writeReview('rounds-topics.csv', ROUNDS_COLUMNS, rows);
    runCommand('rounds:import', paths, NO_FLAGS, log);
    const next = (readJson('rounds-topics.json') as (typeof topic)[])[0];
    expect(next?.question).toBe(topic.question);
    expect(next?.keyFacts[0]).toEqual(topic.keyFacts[0]);
  });

  it('review_status 打錯、未知題目 id 都報錯', () => {
    runCommand('rounds:export', paths, NO_FLAGS, log);
    const rows = readReview('rounds-topics.csv');
    rows[0] = { ...(rows[0] ?? {}), review_status: 'DONE?' };
    rows[1] = { ...(rows[1] ?? {}), id: 'no-such-topic' };
    writeReview('rounds-topics.csv', ROUNDS_COLUMNS, rows);
    const issues = issuesOf(() => {
      runCommand('rounds:import', paths, NO_FLAGS, log);
    });
    expect(issues.some((item) => item.line === 2 && item.reason.includes('review_status'))).toBe(
      true,
    );
    expect(issues.some((item) => item.line === 3 && item.reason.includes('未知題目 id'))).toBe(
      true,
    );
  });

  it('題目只有兩個要點時，CSV 唔可以新增第三個', () => {
    const topics = [
      {
        id: 't1',
        diagnosisId: 'pneumonia',
        category: 'HISTORY',
        focus: '焦點',
        keyFacts: [
          { id: 'f1', text: 'a' },
          { id: 'f2', text: 'b' },
        ],
        reviewStatus: 'PENDING_CLINICAL_REVIEW',
        note: '',
      },
    ];
    const csv = toCsv(ROUNDS_COLUMNS, [
      { id: 't1', fact3_text: '新增要點', review_status: 'PENDING_CLINICAL_REVIEW' },
    ]);
    const plan = planRoundsImport({
      reviewFile: 'r.csv',
      reviewText: csv,
      topicsFile: 't.json',
      topics,
    });
    expect(plan.issues.some((item) => item.reason.includes('唔可以喺 CSV 新增 fact3'))).toBe(true);
  });
});

describe('import:all：先驗證後寫入', () => {
  it('任何一類有錯，三類都唔寫', () => {
    exportAll();
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES });
    const rows = readReview('case-review.csv');
    rows.push({
      case_id: 'kit-bad-case',
      complaint: '發燒',
      diagnosis_id: 'pneumonia',
      code: 'BAD',
    });
    writeReview('case-review.csv', CASE_COLUMNS, rows);
    const before = snapshotData();

    const issues = issuesOf(() => {
      runCommand('import:all', paths, NO_FLAGS, log);
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(snapshotData()).toEqual(before);
    expect(existsSync(paths.backupDir)).toBe(false);
  });

  it('三類都正確：一次寫入並各自備份', () => {
    exportAll();
    setDrugRow(0, { name: drugNames()[0] ?? '', ...ACTIVE_VALUES });
    runCommand('import:all', paths, NO_FLAGS, log);
    const [stamp] = readdirSync(paths.backupDir);
    expect(stamp).toBeDefined();
    expect(readdirSync(join(paths.backupDir, stamp ?? ''))).toContain('drug-effect-overrides.csv');
  });
});
