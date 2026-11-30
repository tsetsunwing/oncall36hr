import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CAUSE_OPTION_TO_ID,
  loadGameReferenceData,
  loadSnapshotFromDir,
  parseLines,
  planNotionSync,
  writeConvertedNotionOutputs,
  type NotionRow,
  type NotionSnapshotBundle,
} from './notion-sync-lib';

const noop = (): void => undefined;
const REFS = loadGameReferenceData(resolve(process.cwd(), 'src', 'content', 'data'));

const NS_ID = '44444444444444444444444444444444';
const VITALS_ID = '99999999999999999999999999999999';
const mention = (id: string, label: string): string =>
  `<mention url="https://app.notion.com/p/${id}">${label}</mention>`;

const tempDirs: string[] = [];
function makeTmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'notion-sync-test-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const VITAL_FIELDS = ['SBP', 'DBP', 'HR', 'RR', 'SpO2', '體溫'] as const;

function vitals(prefix: string, ranges: readonly [number, number][]): Record<string, number> {
  const out: Record<string, number> = {};
  VITAL_FIELDS.forEach((label, i) => {
    const range = ranges[i];
    if (!range) return;
    out[`${prefix}｜${label} 下限`] = range[0];
    out[`${prefix}｜${label} 上限`] = range[1];
  });
  return out;
}

const INITIAL_RANGES: [number, number][] = [
  [90, 100],
  [50, 60],
  [100, 120],
  [20, 24],
  [90, 94],
  [36.5, 37.5],
];

function caseRow(overrides: Record<string, unknown> = {}): NotionRow {
  return {
    url: 'https://www.notion.so/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    病例名稱: '急性腸阻塞',
    病例編號: 2001,
    病房代碼: '["SRG"]',
    主訴: '腹痛及嘔吐兩日',
    '診斷名稱（中）': '急性腸阻塞',
    'Code status': 'FULL',
    最低年齡: 50,
    最高年齡: 80,
    性別條件: '不限制',
    '關鍵處理時限（小時）': 4,
    ...vitals('初始', INITIAL_RANGES),
    '初始｜心律': 'SINUS_TACHYCARDIA',
    '初始｜症狀及徵象': '- 腹痛\n- 嘔吐',
    '初始｜化驗': 'K+ 3.1 mmol/L\nHb 11 g/dL',
    '初始｜影像及檢查': 'CXR：無明顯異常',
    '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} 500 mL IV STAT<br />${mention(VITALS_ID, 'Vital signs')}`,
    審核狀態: '待臨床審核',
    技術驗證狀態: '未驗證',
    遊戲啟用狀態: 'INACTIVE（未啟用）',
    ...overrides,
  };
}

function snapshot(cases: NotionRow[], rounds: NotionRow[] = []): NotionSnapshotBundle {
  return {
    cases,
    rounds,
    labCatalog: [
      {
        url: 'https://www.notion.so/11111111111111111111111111111111',
        檢查名稱: 'Potassium (K+)',
        單位: 'mmol/L',
        參考下限: 3.5,
        參考上限: 5.0,
        審核狀態: '待臨床審核',
      },
      {
        url: 'https://www.notion.so/22222222222222222222222222222222',
        檢查名稱: 'Hb',
        單位: 'g/dL',
        參考下限: 12,
        參考上限: 16,
      },
    ],
    radioCatalog: [
      {
        url: 'https://www.notion.so/33333333333333333333333333333333',
        檢查名稱: 'CXR',
        檢查分類: 'X-ray',
      },
    ],
    drugCatalog: [
      {
        url: 'https://www.notion.so/44444444444444444444444444444444',
        '藥物／輸液名稱': 'Normal saline',
        別名: '生理鹽水, NS',
        劑量單位: 'mL',
        單次劑量下限: 250,
        單次劑量上限: 1000,
        途徑: '["IV"]',
      },
    ],
    actionCatalog: [
      {
        url: 'https://www.notion.so/99999999999999999999999999999999',
        處理名稱: 'Vital signs',
        處理類別: '監測 Monitoring',
      },
    ],
  };
}

function errorsOf(plan: ReturnType<typeof planNotionSync>): string[] {
  return plan.issues.filter((i) => i.severity === 'error').map((i) => `${i.field}: ${i.reason}`);
}

describe('notion-sync parseLines', () => {
  it('去掉項目符號同編號，分行', () => {
    expect(parseLines('- 腹痛\n2) 嘔吐\n\n• 發燒')).toEqual(['腹痛', '嘔吐', '發燒']);
  });
});

describe('notion-sync 病例 Case Scenarios', () => {
  it('完整初始階段通過，並對應化驗、影像、藥物目錄', () => {
    const plan = planNotionSync(snapshot([caseRow()]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    const candidate = plan.cases[0];
    expect(candidate?.phases.INITIAL.labs.map((l) => l.catalog?.name)).toEqual([
      'Potassium (K+)',
      'Hb',
    ]);
    expect(candidate?.phases.INITIAL.imaging[0]?.catalog?.name).toBe('CXR');
    expect(candidate?.phases.INITIAL.criticalActions[0]?.catalog[0]?.name).toBe('Normal saline');
    expect(candidate?.status.review).toBe('PENDING_CLINICAL_REVIEW');
    expect(candidate?.status.activation).toBe('INACTIVE');
  });

  it('不再有病例類型欄位：舊欄位被忽略，輸出無 complexity', () => {
    const plan = planNotionSync(snapshot([caseRow({ 病例類型: 'COMPLEX' })]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    expect(JSON.stringify(plan.cases)).not.toContain('complexity');
  });

  it('初始階段缺生命徵象範圍、症狀、心律為錯誤', () => {
    const row = caseRow({ '初始｜SBP 上限': null, '初始｜症狀及徵象': '', '初始｜心律': '' });
    const errors = errorsOf(planNotionSync(snapshot([row]), REFS)).join('\n');
    expect(errors).toContain('生命徵象範圍未填齊：SBP');
    expect(errors).toContain('初始階段未填症狀及徵象');
    expect(errors).toContain('初始階段未選心律');
  });

  it('生命徵象下限大於上限、超出合理範圍為錯誤', () => {
    const row = caseRow({ '初始｜HR 下限': 130, '初始｜SpO2 上限': 120 });
    const errors = errorsOf(planNotionSync(snapshot([row]), REFS)).join('\n');
    expect(errors).toContain('下限 130 大於上限 120');
    expect(errors).toContain('超出合理範圍 0–100');
  });

  it('關鍵處理時限可留空：不是警告也不是錯誤（只有明確填寫才作時限）；時限必須大於 0；病房代碼無效為錯誤', () => {
    const row = caseRow({ '關鍵處理時限（小時）': null, 病房代碼: '["NOPE"]' });
    const plan = planNotionSync(snapshot([row]), REFS);
    expect(errorsOf(plan).join('\n')).not.toContain('關鍵處理時限');
    expect(errorsOf(plan).join('\n')).toContain('不是 wards.ts 內的病房代碼');
    const reasons = plan.issues.map((i) => i.reason).join('\n');
    expect(reasons).not.toContain('關鍵處理時限');
    expect(plan.cases[0]?.criticalDeadlineHours).toBeNull();

    const active = caseRow({
      '關鍵處理時限（小時）': null,
      遊戲啟用狀態: 'ACTIVE（已啟用）',
      審核狀態: '臨床已審核',
      技術驗證狀態: '驗證通過',
    });
    expect(
      planNotionSync(snapshot([active]), REFS)
        .issues.map((i) => i.reason)
        .join('\n'),
    ).not.toContain('關鍵處理時限');

    const bad = planNotionSync(snapshot([caseRow({ '關鍵處理時限（小時）': 0 })]), REFS);
    expect(errorsOf(bad).join('\n')).toContain('時限必須大於 0');
  });

  it('疼痛欄名稱的 en dash 與 hyphen 寫法都能讀取，超出 0–10 為錯誤', () => {
    const dash = planNotionSync(snapshot([caseRow({ '初始｜疼痛 0–10': 6 })]), REFS);
    const hyphen = planNotionSync(
      snapshot([caseRow({ '初始｜疼痛 0-10': 6, '惡化｜疼痛 0-10': 9 })]),
      REFS,
    );
    expect(dash.cases[0]?.phases.INITIAL.pain).toBe(6);
    expect(hyphen.cases[0]?.phases.INITIAL.pain).toBe(6);
    expect(hyphen.cases[0]?.phases.WORSE.pain).toBe(9);
    const bad = planNotionSync(snapshot([caseRow({ '初始｜疼痛 0-10': 11 })]), REFS);
    expect(errorsOf(bad).join('\n')).toContain('疼痛分數 11 必須是 0–10');
  });

  it('一行有兩個藥物提及（一袋多成分）尚未支援：報錯，不拆單也不靜默忽略其中一個', () => {
    const kclId = '55555555555555555555555555555555';
    const base = snapshot([
      caseRow({
        '初始｜選擇性處理': `${mention(NS_ID, 'Normal saline')} 1000 mL IV Q8H ${mention(kclId, 'Potassium chloride')}`,
      }),
    ]);
    const withKcl = {
      ...base,
      drugCatalog: [
        ...base.drugCatalog,
        {
          url: `https://www.notion.so/${kclId}`,
          '藥物／輸液名稱': 'Potassium chloride',
        },
      ],
    };
    const plan = planNotionSync(withKcl, REFS);
    expect(errorsOf(plan).join('\n')).toContain('一袋多成分的輸液醫囑尚未支援');
  });

  it('化驗單位與目錄不符、名稱與目錄不完全相同均為錯誤（不模糊猜測）', () => {
    const row = caseRow({ '初始｜化驗': 'K+ 3.1 mg/dL\nTroponin 40 ng/L' });
    const plan = planNotionSync(snapshot([row]), REFS);
    expect(errorsOf(plan).join('\n')).toContain('單位「mg/dL」與 Lab 目錄單位「mmol/L」不符');
    expect(errorsOf(plan).join('\n')).toContain(
      '化驗項目「Troponin」與 Lab 目錄的檢查名稱不完全相同',
    );
    const fuzzy = caseRow({ '初始｜化驗': 'Potassi 3.1 mmol/L' });
    expect(errorsOf(planNotionSync(snapshot([fuzzy]), REFS)).join('\n')).toContain('不會模糊猜測');
  });

  it('ACTIVE 病例必須臨床已審核同技術驗證通過', () => {
    const row = caseRow({ 遊戲啟用狀態: 'ACTIVE（已啟用）' });
    expect(errorsOf(planNotionSync(snapshot([row]), REFS)).join('\n')).toContain('不可設為 ACTIVE');
    const ok = caseRow({
      遊戲啟用狀態: 'ACTIVE（已啟用）',
      審核狀態: '臨床已審核',
      技術驗證狀態: '驗證通過',
    });
    expect(errorsOf(planNotionSync(snapshot([ok]), REFS))).toEqual([]);
  });
});

describe('notion-sync 5H5T / Code Blue', () => {
  it('每個 5H5T 選項都對應遊戲內存在的 CAUSE id 同閾值', () => {
    const causeIds = new Set(
      REFS.aclsTransitions.filter((r) => r.kind === 'CAUSE').map((r) => r.id),
    );
    for (const id of Object.values(CAUSE_OPTION_TO_ID)) expect(causeIds.has(id)).toBe(true);
    expect(Object.keys(CAUSE_OPTION_TO_ID)).toHaveLength(11);
  });

  it('標記 5H5T 並填時間：輸出 causeId、閾值同 worseToArrestMin', () => {
    const row = caseRow({
      '可逆病因 5H5T': '["H｜缺氧 Hypoxia","H｜高鉀 Hyperkalaemia"]',
      '惡化至心停時間（分鐘）': 45,
      ...vitals('惡化', INITIAL_RANGES),
      '惡化｜症狀及徵象': '氣促加重',
      '惡化｜關鍵處理（→穩定）': `${mention(NS_ID, 'Normal saline')} 500 mL IV STAT`,
    });
    const plan = planNotionSync(snapshot([row]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    const codeBlue = plan.cases[0]?.codeBlue;
    expect(codeBlue?.reversibleCauseIds).toEqual(['cause.hypoxia', 'cause.hyperkalaemia']);
    expect(codeBlue?.worseToArrestMin).toBe(45);
    expect(codeBlue?.monitors.map((m) => `${m.key}${m.direction}${String(m.threshold)}`)).toEqual([
      'spo2BELOW60',
      'kABOVE8',
    ]);
  });

  it('未知 5H5T 選項為錯誤；有時間但無病因為錯誤；有病因但無時間為警告', () => {
    const unknown = caseRow({ '可逆病因 5H5T': '["H｜不存在"]' });
    expect(errorsOf(planNotionSync(snapshot([unknown]), REFS)).join('\n')).toContain('未知選項');

    const noCause = caseRow({ '惡化至心停時間（分鐘）': 30 });
    expect(errorsOf(planNotionSync(snapshot([noCause]), REFS)).join('\n')).toContain(
      '未標記任何可逆病因',
    );

    const noTime = caseRow({ '可逆病因 5H5T': '["H｜缺氧 Hypoxia"]' });
    const plan = planNotionSync(snapshot([noTime]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    expect(plan.issues.map((i) => i.reason).join('\n')).toContain('未填惡化至心停時間');
  });

  it('惡化至心停時間必須大於 0', () => {
    const row = caseRow({ '可逆病因 5H5T': '["H｜缺氧 Hypoxia"]', '惡化至心停時間（分鐘）': 0 });
    expect(errorsOf(planNotionSync(snapshot([row]), REFS)).join('\n')).toContain('必須大於 0');
  });
});

function roundRow(overrides: Record<string, unknown> = {}): NotionRow {
  return {
    url: 'https://www.notion.so/55555555555555555555555555555555',
    問題編號: 1,
    巡房問題: '腸阻塞病人首先要做乜？',
    '選項 A': '禁食及靜脈輸液',
    '選項 B': '即刻開刀',
    '選項 C': '給予瀉藥',
    '選項 D': '出院',
    正確答案: 'A',
    答案重點: '先禁食、補液、放鼻胃喉減壓',
    題目分類: '病理 Pathology',
    技術驗證狀態: '未驗證',
    遊戲啟用狀態: 'INACTIVE（未啟用）',
    ...overrides,
  };
}

describe('notion-sync 巡房題（四選一）', () => {
  it('完整選擇題通過', () => {
    const plan = planNotionSync(snapshot([], [roundRow()]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    expect(plan.rounds[0]?.correct).toBe('A');
    expect(plan.rounds[0]?.category).toBe('PATHOLOGY');
  });

  it('缺選項、重複選項、答案不在 A–D、缺答案重點皆為錯誤', () => {
    const plan = planNotionSync(
      snapshot(
        [],
        [
          roundRow({ '選項 D': '' }),
          roundRow({ 問題編號: 2, '選項 B': '禁食及靜脈輸液' }),
          roundRow({ 問題編號: 3, 正確答案: 'E' }),
          roundRow({ 問題編號: 4, 答案重點: '' }),
        ],
      ),
      REFS,
    );
    const errors = errorsOf(plan).join('\n');
    expect(errors).toContain('選項 D 空白');
    expect(errors).toContain('有重複選項');
    expect(errors).toContain('必須係 A／B／C／D');
    expect(errors).toContain('答案重點空白');
  });
});

describe('notion-sync 目錄', () => {
  it('劑量範圍、參考範圍反轉同重複名稱為錯誤', () => {
    const base = snapshot([]);
    const bundle: NotionSnapshotBundle = {
      ...base,
      labCatalog: [
        ...base.labCatalog,
        {
          url: 'https://www.notion.so/66666666666666666666666666666666',
          檢查名稱: 'Hb',
          單位: 'g/dL',
        },
        {
          url: 'https://www.notion.so/77777777777777777777777777777777',
          檢查名稱: 'Na+',
          單位: 'mmol/L',
          參考下限: 145,
          參考上限: 135,
        },
      ],
      drugCatalog: [
        ...base.drugCatalog,
        {
          url: 'https://www.notion.so/88888888888888888888888888888888',
          '藥物／輸液名稱': 'Morphine',
          劑量單位: '',
          單次劑量下限: 10,
          單次劑量上限: 2,
        },
      ],
    };
    const errors = errorsOf(planNotionSync(bundle, REFS)).join('\n');
    expect(errors).toContain('與頁面');
    expect(errors).toContain('參考下限 145 大於參考上限 135');
    expect(errors).toContain('劑量下限 10 大於上限 2');
    expect(errors).toContain('有劑量範圍但未選劑量單位');
  });
});

describe('notion-sync 輸出', () => {
  it('有錯誤時拒絕寫入；無錯誤時寫入六個候選檔', () => {
    const bad = planNotionSync(snapshot([caseRow({ 主訴: '' })]), REFS);
    const outBad = makeTmpDir();
    expect(
      writeConvertedNotionOutputs(
        bad,
        { outDir: outBad, backupDir: join(outBad, '.backup'), dryRun: false },
        noop,
      ),
    ).toBe(false);

    const good = planNotionSync(snapshot([caseRow()], [roundRow()]), REFS);
    const out = makeTmpDir();
    expect(
      writeConvertedNotionOutputs(
        good,
        { outDir: out, backupDir: join(out, '.backup'), dryRun: false },
        noop,
      ),
    ).toBe(true);
    const written = JSON.parse(
      readFileSync(join(out, 'case-scenarios.candidate.json'), 'utf8'),
    ) as unknown[];
    expect(written).toHaveLength(1);
    for (const file of [
      'round-questions.candidate.json',
      'lab-catalog.candidate.json',
      'radio-catalog.candidate.json',
      'drug-catalog.candidate.json',
      'action-catalog.candidate.json',
    ]) {
      expect(JSON.parse(readFileSync(join(out, file), 'utf8'))).toBeInstanceOf(Array);
    }
  });

  it('loadSnapshotFromDir 讀取六個快照檔', () => {
    const dir = makeTmpDir();
    const bundle = snapshot([caseRow()], [roundRow()]);
    const files: Record<string, readonly NotionRow[]> = {
      '02_case_scenarios.json': bundle.cases,
      '03_round_questions.json': bundle.rounds,
      '12_action_catalog.json': bundle.actionCatalog,
      '09_drug_catalog.json': bundle.drugCatalog,
      '10_lab_catalog.json': bundle.labCatalog,
      '11_radio_catalog.json': bundle.radioCatalog,
    };
    for (const [name, rows] of Object.entries(files)) {
      writeFileSync(join(dir, name), JSON.stringify(rows), 'utf8');
    }
    const loaded = loadSnapshotFromDir(dir);
    expect(loaded.cases).toHaveLength(1);
    expect(loaded.rounds).toHaveLength(1);
    expect(planNotionSync(loaded, REFS).cases).toHaveLength(1);
  });
});

describe('notion-sync @ 提及（關鍵／選擇性處理）', () => {
  it('rows 模式匯出：提及以頁面 id 精確對應，<br /> 分行，其後文字為劑量同途徑', () => {
    const row = caseRow({
      '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} 500 mL IV STAT<br />${mention(VITALS_ID, 'Vital signs')}`,
      '初始｜選擇性處理': mention(VITALS_ID, 'Vital signs'),
    });
    const plan = planNotionSync(snapshot([row]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    const [saline, vitalsAction] = plan.cases[0]?.phases.INITIAL.criticalActions ?? [];
    expect(saline?.viaMention).toBe(true);
    expect(saline?.catalog).toEqual([{ kind: 'DRUG', name: 'Normal saline', pageId: NS_ID }]);
    expect(saline?.dose).toEqual({ value: 500, unit: 'mL' });
    expect(saline?.route).toBe('IV');
    expect(vitalsAction?.catalog[0]).toEqual({
      kind: 'ACTION',
      name: 'Vital signs',
      pageId: VITALS_ID,
    });
    expect(plan.cases[0]?.phases.INITIAL.optionalActions).toHaveLength(1);
  });

  it('@ 提及目錄以外的頁面為錯誤', () => {
    const row = caseRow({
      '初始｜關鍵處理（→治療中）': mention('abcdefabcdefabcdefabcdefabcdefab', 'Mystery'),
    });
    expect(errorsOf(planNotionSync(snapshot([row]), REFS)).join('\n')).toContain(
      '不在 Drug／Action／Lab／Radio 目錄內',
    );
  });

  it('藥物劑量超出範圍、單位不符或途徑不在目錄為錯誤', () => {
    const run = (detail: string): string =>
      errorsOf(
        planNotionSync(
          snapshot([
            caseRow({
              '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} ${detail}`,
            }),
          ]),
          REFS,
        ),
      ).join('\n');
    expect(run('5000 mL IV STAT')).toContain('超出目錄輸入範圍');
    expect(run('5000 mL IV STAT')).toContain('不代表臨床安全');
    expect(run('500 mg IV STAT')).toContain('劑量單位');
    expect(run('500 mL PO STAT')).toContain('途徑「PO」不在 Drug 目錄途徑');
    expect(run('0.5 L IV Q8H')).toBe('');
  });

  it('IV 與 IV infusion 不互相視為相容：目錄寫 IV，病例寫 IV infusion 為錯誤', () => {
    const run = (detail: string): string =>
      errorsOf(
        planNotionSync(
          snapshot([
            caseRow({
              '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} ${detail}`,
            }),
          ]),
          REFS,
        ),
      ).join('\n');
    expect(run('500 mL IV infusion STAT')).toContain('IV 與 IV infusion 視為不同途徑');
    expect(run('500 mL IV STAT')).toBe('');
  });

  it('藥物缺劑量、途徑或頻次、含無法辨識文字均為錯誤，並解析頻次', () => {
    const run = (detail: string): string =>
      errorsOf(
        planNotionSync(
          snapshot([
            caseRow({
              '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} ${detail}`,
            }),
          ]),
          REFS,
        ),
      ).join('\n');
    expect(run('IV STAT')).toContain('未填劑量');
    expect(run('500 mL STAT')).toContain('未填途徑');
    expect(run('500 mL IV')).toContain('未填頻次');
    expect(run('500 mL IV STAT 慢慢滴')).toContain('無法辨識的文字「慢慢滴」');
    const plan = planNotionSync(
      snapshot([
        caseRow({
          '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} 500 mL IV q8h`,
        }),
      ]),
      REFS,
    );
    expect(plan.cases[0]?.phases.INITIAL.criticalActions[0]?.frequency).toBe('Q8H');
  });

  it('Drug 目錄未填途徑或劑量單位時不能核對，明確報錯而不是放行', () => {
    const base = snapshot([
      caseRow({
        '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Normal saline')} 500 mL IV STAT`,
      }),
    ]);
    const bare: NotionSnapshotBundle = {
      ...base,
      drugCatalog: [{ ...(base.drugCatalog[0] ?? {}), 劑量單位: '', 途徑: '[]' }],
    };
    expect(errorsOf(planNotionSync(bare, REFS)).join('\n')).toContain('未填劑量單位及途徑');
  });

  it('提及顯示名稱與目錄現名不一致（改名或錯頁）為錯誤', () => {
    const row = caseRow({
      '初始｜關鍵處理（→治療中）': `${mention(NS_ID, 'Old saline name')} 500 mL IV STAT`,
    });
    expect(errorsOf(planNotionSync(snapshot([row]), REFS)).join('\n')).toContain(
      '與目錄現時名稱「Normal saline」不一致',
    );
  });

  it('沒有 @ 提及為錯誤，不按名稱猜測對應', () => {
    const row = caseRow({ '初始｜關鍵處理（→治療中）': 'Normal saline 500 mL IV STAT\n禁食' });
    const plan = planNotionSync(snapshot([row]), REFS);
    expect(errorsOf(plan).join('\n')).toContain('不會按名稱猜測對應');
    const first = plan.cases[0]?.phases.INITIAL.criticalActions[0];
    expect(first?.viaMention).toBe(false);
    expect(first?.catalog).toEqual([]);
    expect(plan.cases[0]?.phases.INITIAL.criticalActions[1]?.catalog).toEqual([]);
  });
});

describe('notion-sync 化驗／影像關聯欄與文字結果交叉檢查', () => {
  const PANEL_ID = 'dddddddddddddddddddddddddddddddd';
  const LAB_K = '11111111111111111111111111111111';
  const CXR = '33333333333333333333333333333333';

  function withPanel(): NotionSnapshotBundle {
    const base = snapshot([]);
    return {
      ...base,
      labCatalog: [
        { url: `https://www.notion.so/${PANEL_ID}`, 檢查名稱: 'U&E' },
        {
          ...base.labCatalog[0],
          所屬組合: `["https://www.notion.so/${PANEL_ID}"]`,
        },
        base.labCatalog[1] ?? {},
      ],
    };
  }

  it('選取組合或單項後，其成分結果通過；未選取的檢查結果為錯誤', () => {
    const bundle = withPanel();
    const ok = caseRow({
      '初始｜化驗項目': `["https://www.notion.so/${PANEL_ID}"]`,
      '初始｜化驗': 'K+ 3.1 mmol/L',
      '初始｜影像項目': `["https://www.notion.so/${CXR}"]`,
    });
    const okPlan = planNotionSync({ ...bundle, cases: [ok] }, REFS);
    expect(errorsOf(okPlan)).toEqual([]);
    expect(okPlan.cases[0]?.phases.INITIAL.labTests.map((t) => t.name)).toEqual(['U&E']);
    expect(okPlan.cases[0]?.phases.INITIAL.imagingTests.map((t) => t.name)).toEqual(['CXR']);

    const bad = caseRow({
      '初始｜化驗項目': `["https://www.notion.so/${PANEL_ID}"]`,
      '初始｜化驗': 'K+ 3.1 mmol/L\nHb 110 g/dL',
      '初始｜影像項目': `["https://www.notion.so/${CXR}"]`,
      '初始｜影像及檢查': 'CXR：肺水腫',
    });
    const badErrors = errorsOf(planNotionSync({ ...bundle, cases: [bad] }, REFS)).join('\n');
    expect(badErrors).toContain('化驗結果「Hb」不屬於');
    expect(badErrors).not.toContain('影像報告');
  });

  it('影像報告不屬於已選取的影像項目為錯誤；選取後但未填報告為警告', () => {
    const bundle = snapshot([]);
    const wrongRadio = {
      ...bundle,
      radioCatalog: [
        ...bundle.radioCatalog,
        { url: 'https://www.notion.so/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 檢查名稱: 'CT head' },
      ],
    };
    const row = caseRow({
      '初始｜影像項目': '["https://www.notion.so/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"]',
      '初始｜影像及檢查': 'CXR：無明顯異常',
    });
    const plan = planNotionSync({ ...wrongRadio, cases: [row] }, REFS);
    expect(errorsOf(plan).join('\n')).toContain('影像報告「CXR」不屬於');
    expect(plan.issues.map((i) => i.reason).join('\n')).toContain(
      '已選取影像項目但未填報告：CT head',
    );
  });

  it('有結果文字但未選取項目只是警告；關聯到錯誤目錄為錯誤', () => {
    const plan = planNotionSync(snapshot([caseRow()]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    expect(plan.issues.map((i) => i.reason).join('\n')).toContain('但未選取化驗項目');

    const wrong = caseRow({
      '初始｜化驗項目': `["https://www.notion.so/${CXR}"]`,
      '初始｜影像項目': `["https://www.notion.so/${LAB_K}"]`,
    });
    const errors = errorsOf(planNotionSync(snapshot([wrong]), REFS)).join('\n');
    expect(errors).toContain('不在 Lab 目錄內');
    expect(errors).toContain('不在 Radio 目錄內');
  });
});

const FULL_DIET_ID = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1';
const NPO_ID = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2';
const FLUID_RESTRICTION_ID = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa3';
const LOW_POTASSIUM_ID = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa4';

function dietSnapshot(cases: NotionRow[]): NotionSnapshotBundle {
  const base = snapshot(cases);
  const diet = (id: string, name: string, extra: Record<string, unknown>): NotionRow => ({
    url: `https://www.notion.so/${id}`,
    處理名稱: name,
    處理類別: '飲食 Diet',
    作用方式: '持續狀態',
    執行者: '["護士"]',
    ...extra,
  });
  return {
    ...base,
    actionCatalog: [
      ...base.actionCatalog,
      diet(FULL_DIET_ID, 'Full diet', { 互斥群組: '主飲食' }),
      diet(NPO_ID, 'NPO', { 互斥群組: '主飲食' }),
      diet(LOW_POTASSIUM_ID, 'Low potassium diet', { 互斥群組: '鉀飲食' }),
      diet(FLUID_RESTRICTION_ID, 'Fluid restriction', {
        參數單位: 'L/day',
      }),
    ],
  };
}

describe('notion-sync 飲食及 Action 目錄欄位', () => {
  const critical = (text: string): NotionRow => caseRow({ '初始｜關鍵處理（→治療中）': text });

  it('主飲食可與附加限制並存；Fluid restriction 讀出數值及單位', () => {
    const row = critical(
      [
        mention(NPO_ID, 'NPO'),
        mention(LOW_POTASSIUM_ID, 'Low potassium diet'),
        `${mention(FLUID_RESTRICTION_ID, 'Fluid restriction')} 1.5 L/day`,
      ].join('<br />'),
    );
    const plan = planNotionSync(dietSnapshot([row]), REFS);
    expect(errorsOf(plan)).toEqual([]);
    const actions = plan.cases[0]?.phases.INITIAL.criticalActions ?? [];
    expect(actions[2]?.param).toEqual({
      value: 1.5,
      unit: 'L/day',
      normalized: { value: 1500, unit: 'mL/day' },
    });
  });

  it('同一欄選兩種主飲食為互斥錯誤', () => {
    const row = critical(`${mention(NPO_ID, 'NPO')}<br />${mention(FULL_DIET_ID, 'Full diet')}`);
    expect(errorsOf(planNotionSync(dietSnapshot([row]), REFS)).join('\n')).toContain(
      '同屬互斥群組「主飲食」',
    );
  });

  it('Fluid restriction：只做格式驗證，不再有未經來源的範圍限制', () => {
    const run = (detail: string): string =>
      errorsOf(
        planNotionSync(
          dietSnapshot([
            critical(`${mention(FLUID_RESTRICTION_ID, 'Fluid restriction')} ${detail}`),
          ]),
          REFS,
        ),
      ).join('\n');
    expect(run('')).toContain('必須寫明數值、單位及時間');
    expect(run('1.5 L/min')).toContain('必須寫明數值、單位及時間');
    expect(run('1.5 L')).toContain('必須寫明數值、單位及時間');
    expect(run('1.5')).toContain('必須寫明數值、單位及時間');
    expect(run('abc')).toContain('不會猜測');
    expect(run('0 L/day')).toContain('必須大於 0');
    expect(run('1.25 L/day')).toContain('最多只可有一個小數位');
    expect(run('-1 L/day')).toContain('無法辨識的文字');
    expect(run('1.5 L/day 加水')).toContain('無法辨識的文字');
    expect(run('1 L/day')).toBe('');
    expect(run('1.2 L/day')).toBe('');
    expect(run('1500 mL/day')).toBe('');
    expect(run('9 L/day')).toBe('');
    expect(run('0.2 L/day')).toBe('');
  });

  it('Fluid restriction 單位換算不改變限制量（1.2 L/day＝1200 mL/day）', () => {
    const param = (detail: string) =>
      planNotionSync(
        dietSnapshot([critical(`${mention(FLUID_RESTRICTION_ID, 'Fluid restriction')} ${detail}`)]),
        REFS,
      ).cases[0]?.phases.INITIAL.criticalActions[0]?.param;
    expect(param('1.2 L/day')).toEqual({
      value: 1.2,
      unit: 'L/day',
      normalized: { value: 1200, unit: 'mL/day' },
    });
    expect(param('1200 mL/day')?.normalized).toEqual({ value: 1200, unit: 'mL/day' });
    expect(param('1.2 L/day')?.normalized).toEqual(param('1200 mL/day')?.normalized);
    expect(param('0.7 L/day')?.normalized?.value).toBe(700);
    expect(param('2.3 L/day')?.normalized?.value).toBe(2300);
  });

  it('Action 目錄輸出作用方式、執行者、互斥群組；未填作用方式為警告', () => {
    const plan = planNotionSync(dietSnapshot([]), REFS);
    const npo = plan.actions.find((a) => a.name === 'NPO');
    expect(npo).toMatchObject({ mode: 'STATE', executors: ['NURSE'], mutexGroup: '主飲食' });
    const vitals = plan.actions.find((a) => a.name === 'Vital signs');
    expect(vitals?.mode).toBeNull();
    expect(plan.issues.some((i) => i.severity === 'warning' && i.reason.includes('尚未填寫'))).toBe(
      true,
    );
  });

  it('Lab 勾選無單位：有參考範圍也不需單位；勾選後填單位為錯誤', () => {
    const base = snapshot([]);
    const noUnitRow = (extra: Record<string, unknown>): NotionRow => ({
      url: 'https://www.notion.so/55555555555555555555555555555555',
      檢查名稱: 'INR',
      無單位: '__YES__',
      參考下限: 0.8,
      參考上限: 1.2,
      ...extra,
    });
    const ok = planNotionSync({ ...base, labCatalog: [...base.labCatalog, noUnitRow({})] }, REFS);
    expect(errorsOf(ok)).toEqual([]);
    expect(ok.labs.find((l) => l.name === 'INR')?.noUnit).toBe(true);
    const missing = planNotionSync(
      { ...base, labCatalog: [...base.labCatalog, noUnitRow({ 無單位: '__NO__' })] },
      REFS,
    );
    expect(errorsOf(missing).join('\n')).toContain('有參考範圍但未填單位');
    const both = planNotionSync(
      { ...base, labCatalog: [...base.labCatalog, noUnitRow({ 單位: 'ratio' })] },
      REFS,
    );
    expect(errorsOf(both).join('\n')).toContain('已勾選無單位');
  });
});
