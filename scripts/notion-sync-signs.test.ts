import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateSignsSymptoms } from '../src/content/crossRefs';
import { signSymptomSchema, type SignSymptom } from '../src/content/schema/signSymptomTables';
import { symptomFor } from '../src/engine/case/pain';
import {
  loadGameReferenceData,
  parseSymptoms,
  planNotionSync,
  type NotionRow,
  type NotionSnapshotBundle,
} from './notion-sync-lib';
import {
  loadExistingSignCodes,
  loadSignSnapshotExtras,
  planAllWithSigns,
  planSignsSymptoms,
  slugifySignCode,
  writeSignOutputs,
  type SignSnapshotExtras,
} from './notion-sync-signs';

const REFS = loadGameReferenceData(resolve(process.cwd(), 'src', 'content', 'data'));
const noop = (): void => undefined;

const CASE_ID = 'cccccccccccccccccccccccccccccccc';
const PAIN_ID = '11111111111111111111111111111111';
const VOMIT_ID = '22222222222222222222222222222222';
const NAUSEA_ID = '33333333333333333333333333333333';
const TENDER_ID = '44444444444444444444444444444444';
const BACK_PAIN_ID = '55555555555555555555555555555555';
const url = (id: string): string => `https://app.notion.com/p/${id}`;
const rel = (id: string): string => JSON.stringify([url(id)]);

const tempDirs: string[] = [];
function makeTmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'notion-signs-test-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function catalogRow(id: string, over: Record<string, unknown>): NotionRow {
  return {
    url: url(id),
    '名稱（中文）': '腹痛',
    英文名稱: 'Abdominal pain',
    類型: '症狀',
    身體系統: '消化',
    程度量表: '疼痛分數 0–10',
    遊戲連動: '疼痛分數',
    遊戲接通狀態: '已接通（數值機制）',
    審核狀態: '草稿',
    技術驗證狀態: '未驗證',
    遊戲啟用狀態: 'INACTIVE（未啟用）',
    ...over,
  };
}

const CATALOG: NotionRow[] = [
  catalogRow(PAIN_ID, {}),
  catalogRow(VOMIT_ID, {
    '名稱（中文）': '嘔吐',
    英文名稱: 'Vomiting',
    程度量表: '次數（每 24 小時）',
    遊戲連動: '無',
    遊戲接通狀態: '未接通（只儲存）',
  }),
  catalogRow(NAUSEA_ID, {
    '名稱（中文）': '噁心',
    英文名稱: 'Nausea',
    程度量表: '分級 0–3（無、輕、中、重）',
    遊戲連動: '噁心程度',
  }),
  catalogRow(TENDER_ID, {
    '名稱（中文）': '腹部壓痛',
    英文名稱: 'Abdominal tenderness',
    類型: '體徵',
    程度量表: '不適用（只記錄有或沒有）',
    遊戲連動: '無',
    遊戲接通狀態: '未接通（只儲存）',
  }),
  catalogRow(BACK_PAIN_ID, {
    '名稱（中文）': '腰背痛',
    英文名稱: 'Back pain',
    身體系統: '肌肉骨骼',
  }),
];

let settingCounter = 0;
function setting(over: Record<string, unknown>): NotionRow {
  settingCounter += 1;
  return {
    url: url(`66666666666666666666666666${String(settingCounter).padStart(6, '0')}`),
    設定名稱: `設定 ${String(settingCounter)}`,
    病例: rel(CASE_ID),
    病程階段: '初始',
    '症狀／體徵': rel(PAIN_ID),
    狀態: '有',
    部位: '["腹部中央"]',
    審核狀態: '草稿',
    ...over,
  };
}

function caseRow(over: Record<string, unknown> = {}): NotionRow {
  return {
    url: url(CASE_ID),
    病例名稱: '示範腸梗阻',
    病例編號: 9001,
    '初始｜疼痛 0-10': 6,
    '惡化｜疼痛 0-10': 9,
    '穩定｜疼痛 0-10': 1,
    '初始｜症狀及徵象': '陣發性腹絞痛、反覆嘔吐、腹脹',
    '惡化｜症狀及徵象': '持續劇烈腹痛、發熱',
    ...over,
  };
}

function snapshot(
  settings: readonly NotionRow[],
  catalog: readonly NotionRow[] = CATALOG,
  cases: readonly NotionRow[] = [caseRow()],
): NotionSnapshotBundle & SignSnapshotExtras {
  return {
    cases,
    rounds: [],
    drugCatalog: [],
    labCatalog: [],
    radioCatalog: [],
    actionCatalog: [],
    signCatalog: catalog,
    caseSignSettings: settings,
  };
}

const errorsOf = (plan: { issues: readonly { severity: string; reason: string }[] }): string =>
  plan.issues
    .filter((i) => i.severity === 'error')
    .map((i) => i.reason)
    .join('\n');
const warningsOf = (plan: { issues: readonly { severity: string; reason: string }[] }): string =>
  plan.issues
    .filter((i) => i.severity === 'warning')
    .map((i) => i.reason)
    .join('\n');

const THREE_PHASES = (): NotionRow[] => [
  setting({
    病程階段: '初始',
    程度: 6,
    性質: '間歇性',
    部位: '["腹部中央"]',
  }),
  setting({
    病程階段: '惡化',
    程度: 9,
    性質: '持續性',
    部位: '["腹部中央"]',
  }),
  setting({
    病程階段: '穩定',
    程度: 1,
    性質: '間歇性',
    部位: '["腹部中央"]',
  }),
];

describe('症狀及體徵目錄', () => {
  it('代碼由英文名稱按固定規則產生，並且沿用已入表的代碼', () => {
    expect(slugifySignCode('Abdominal pain')).toBe('ss.abdominal_pain');
    expect(slugifySignCode('Shortness of breath (SOB)')).toBe('ss.shortness_of_breath_sob');
    expect(slugifySignCode('腹痛')).toBeNull();

    const first = planSignsSymptoms(snapshot([]));
    expect(first.issues).toEqual([]);
    expect(first.catalog.map((c) => c.id)).toContain('ss.abdominal_pain');

    const renamed = CATALOG.map((row) =>
      row.url === url(PAIN_ID) ? { ...row, 英文名稱: 'Abdominal pain, generalised' } : row,
    );
    const stable = planSignsSymptoms(snapshot([], renamed), [
      { id: 'ss.abdominal_pain', notionPageId: PAIN_ID },
    ]);
    expect(stable.catalog.find((c) => c.notionPageId === PAIN_ID)?.id).toBe('ss.abdominal_pain');
  });

  it('只有疼痛、煩躁、噁心有數值機制；其他項目一律只儲存', () => {
    const plan = planSignsSymptoms(snapshot([]));
    const byName = new Map(plan.catalog.map((c) => [c.nameZh, c]));
    expect(byName.get('腹痛')?.wiring).toBe('NUMERIC_MECHANISM');
    expect(byName.get('噁心')?.link).toBe('NAUSEA');
    expect(byName.get('嘔吐')?.wiring).toBe('STORED_ONLY');
    expect(byName.get('腹部壓痛')?.wiring).toBe('STORED_ONLY');
    expect(plan.catalog.every((c) => c.activation === 'INACTIVE')).toBe(true);
    expect(plan.catalog.every((c) => c.reviewStatus === 'PENDING_CLINICAL_REVIEW')).toBe(true);
  });

  it('重複名稱、無效選項、缺英文名稱、連動與量表不符、未審核卻啟用都會報錯', () => {
    const bad = (over: Record<string, unknown>): string =>
      errorsOf(
        planSignsSymptoms(
          snapshot(
            [],
            [
              ...CATALOG,
              catalogRow('77777777777777777777777777777777', {
                '名稱（中文）': '測試項目',
                英文名稱: 'Test item',
                ...over,
              }),
            ],
          ),
        ),
      );
    expect(bad({ '名稱（中文）': '嘔吐', 英文名稱: 'Vomiting again' })).toContain(
      '與另一個項目重複',
    );
    expect(bad({ 英文名稱: 'Abdominal pain' })).toContain('已被另一個項目使用');
    expect(bad({ 身體系統: '火星' })).toContain('無效的身體系統：火星');
    expect(bad({ 類型: '徵兆' })).toContain('無效類型');
    expect(bad({ 英文名稱: '' })).toContain('必須填寫英文名稱');
    expect(bad({ 程度量表: '不適用（只記錄有或沒有）', 遊戲連動: '疼痛分數' })).toContain(
      '必須使用量表',
    );
    expect(bad({ 遊戲連動: '噁心程度', 程度量表: '分級 0–3（無、輕、中、重）' })).toContain(
      '不可再有第二個項目',
    );
    expect(bad({ 遊戲啟用狀態: 'ACTIVE（已啟用）' })).toContain('不可設為 ACTIVE');
    expect(bad({ 遊戲接通狀態: '未接通（只儲存）' })).toContain('接通狀態與「遊戲連動」不一致');
  });
});

describe('病例設定：階段、狀態及程度', () => {
  it('1. 同一症狀在不同階段可有不同程度、性質', () => {
    const plan = planSignsSymptoms(snapshot(THREE_PHASES()));
    expect(plan.issues).toEqual([]);
    const byPhase = new Map(plan.settings.map((s) => [s.phase, s]));
    expect(byPhase.get('INITIAL')).toMatchObject({
      severity: 6,
      quality: 'INTERMITTENT',
      sites: ['CENTRAL_ABDOMEN'],
    });
    expect(byPhase.get('WORSE')).toMatchObject({ severity: 9, quality: 'CONTINUOUS' });
    expect(byPhase.get('STABLE')).toMatchObject({ severity: 1, quality: 'INTERMITTENT' });
    const pains = new Map(plan.phases.map((p) => [p.phase, p.gameValues.pain]));
    expect(pains.get('INITIAL')).toBe(6);
    expect(pains.get('WORSE')).toBe(9);
    expect(pains.get('STABLE')).toBe(1);
    expect(plan.phases.find((p) => p.phase === 'WORSE')?.hintText).toEqual([
      '腹部中央腹痛（持續性）',
    ]);
  });

  it('2. 有、沒有、未評估能分清楚；沒有設定列不等於沒有', () => {
    const plan = planSignsSymptoms(
      snapshot([
        setting({ '症狀／體徵': rel(NAUSEA_ID), 狀態: '沒有', 部位: undefined }),
        setting({ '症狀／體徵': rel(VOMIT_ID), 狀態: '未知／未評估', 部位: undefined }),
        setting({ '症狀／體徵': rel(TENDER_ID), 狀態: '有', 部位: undefined }),
      ]),
    );
    expect(plan.issues).toEqual([]);
    const states = new Map(plan.settings.map((s) => [s.signId, s]));
    expect(states.get('ss.nausea')).toMatchObject({ state: 'ABSENT', severity: 0 });
    expect(states.get('ss.vomiting')).toMatchObject({ state: 'UNKNOWN', severity: null });
    expect(states.get('ss.abdominal_tenderness')).toMatchObject({
      state: 'PRESENT',
      severity: null,
    });
    const initial = plan.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.gameValues.nausea).toBe(0);
    expect(initial?.gameValues.agitation).toBeNull();
    expect(initial?.hintText).toEqual(['沒有噁心', '腹部壓痛']);
    expect(initial?.hintText.join('')).not.toMatch(/\d/u);
  });

  it('3. 無效 ID、無效選項及重複項目會被識別', () => {
    const run = (row: NotionRow, extra: NotionRow[] = []): string =>
      errorsOf(planSignsSymptoms(snapshot([row, ...extra])));
    expect(run(setting({ 病例: rel('99999999999999999999999999999999') }))).toContain('找不到病例');
    expect(run(setting({ '症狀／體徵': rel('88888888888888888888888888888888') }))).toContain(
      '目錄內找不到此項目',
    );
    expect(run(setting({ 病例: '[]' }))).toContain('必須選擇一個病例');
    expect(run(setting({ 病程階段: '尾聲' }))).toContain('無效的病程階段：尾聲');
    expect(run(setting({ 狀態: '可能有' }))).toContain('無效的狀態：可能有');
    expect(run(setting({ 性質: '陣陣' }))).toContain('無效的性質：陣陣');
    expect(run(setting({ 部位: '["肚臍旁"]' }))).toContain('無效的部位：肚臍旁');
    expect(run(setting({ 側別: '中間' }))).toContain('無效的側別：中間');
    expect(run(setting({ 程度: 11 }))).toContain('必須是 疼痛分數 0–10 範圍內的整數');
    expect(run(setting({ 程度: 6.5 }))).toContain('必須是 疼痛分數 0–10 範圍內的整數');
    expect(run(setting({ '症狀／體徵': rel(TENDER_ID), 程度: 3 }))).toContain('不使用程度量表');
    expect(run(setting({ 狀態: '未知／未評估', 程度: 3 }))).toContain('不可填程度');
    expect(run(setting({ 狀態: '沒有', 程度: 4 }))).toContain('必須留空或為 0');
    expect(run(setting({ 程度: '很痛' }))).toContain('程度必須是數字');
    expect(run(setting({ '持續時間（小時）': -1 }))).toContain('持續時間');
    const tender = (): NotionRow => setting({ '症狀／體徵': rel(TENDER_ID) });
    expect(run(tender(), [tender()])).toContain('同一病例、同一階段已有這個項目的設定');
  });

  it('同一階段的不同項目（例如腹痛及腰背痛）不算重複', () => {
    const plan = planSignsSymptoms(
      snapshot([
        setting({ 程度: 6 }),
        setting({ '症狀／體徵': rel(BACK_PAIN_ID), 部位: '["腰背"]', 程度: 4 }),
      ]),
    );
    expect(errorsOf(plan)).toBe('');
  });
});

describe('4. 多部位疼痛（部位＋分數＝一個疼痛項目）', () => {
  it('疼痛項目必須有單一部位及分數，不從補充文字推斷', () => {
    const run = (...rows: NotionRow[]): string => errorsOf(planSignsSymptoms(snapshot(rows)));
    expect(run(setting({ 部位: undefined, 程度: 6 }))).toContain('疼痛項目必須選一個部位');
    expect(run(setting({ 部位: '["腹部中央","腰背"]', 程度: 6 }))).toContain(
      '疼痛項目必須選一個部位',
    );
    expect(
      run(setting({ 部位: undefined, 程度: 6, '補充文字（不作對應依據）': '右下腹痛' })),
    ).toContain('疼痛項目必須選一個部位');
    expect(run(setting({ 程度: undefined }))).toContain('疼痛項目必須填 0–10 分數');
  });

  it('同一階段不同部位可各有分數；同一部位重複為錯誤', () => {
    const ok = planSignsSymptoms(
      snapshot([
        setting({ 程度: 6 }),
        setting({ 部位: '["腰背"]', 程度: 4 }),
        setting({ 部位: '["右下腹"]', 程度: 8, '症狀／體徵': rel(BACK_PAIN_ID) }),
      ]),
    );
    expect(errorsOf(ok)).toBe('');
    const dup = planSignsSymptoms(
      snapshot([
        setting({ 程度: 6 }),
        setting({ '症狀／體徵': rel(BACK_PAIN_ID), 部位: '["腹部中央"]', 程度: 4 }),
      ]),
    );
    expect(errorsOf(dup)).toContain('同一部位已有疼痛項目');
  });

  it('兩個或以上疼痛項目：全部儲存、不自行彙總；遊戲只讀階段疼痛欄', () => {
    const plan = planSignsSymptoms(
      snapshot([setting({ 程度: 3 }), setting({ 部位: '["腰背"]', 程度: 9 })]),
    );
    expect(errorsOf(plan)).toBe('');
    expect(warningsOf(plan)).toContain('彙總規則尚未決定');
    const initial = plan.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.painItems.map((i) => [i.area, i.score])).toEqual([
      ['CENTRAL_ABDOMEN', 3],
      ['LUMBAR_BACK', 9],
    ]);
    expect(initial?.painAggregation).toBe('UNDECIDED');
    expect(initial?.gameValues.pain).toBe(6);
    expect(initial?.painSource).toBe('PHASE_PAIN_FIELD');
  });

  it('兩個疼痛項目而階段疼痛欄空白：遊戲疼痛分數保持未設定，不取最高或平均', () => {
    const plan = planSignsSymptoms(
      snapshot([setting({ 程度: 3 }), setting({ 部位: '["腰背"]', 程度: 9 })], CATALOG, [
        caseRow({ '初始｜疼痛 0-10': undefined }),
      ]),
    );
    const initial = plan.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.gameValues.pain).toBeNull();
    expect(initial?.painSource).toBe('NONE');
  });

  it('只有一個疼痛項目時不需要彙總；階段疼痛欄不一致為錯誤，空白則採用並警告', () => {
    const mismatch = planSignsSymptoms(snapshot([setting({ 程度: 7 })]));
    expect(errorsOf(mismatch)).toContain('階段疼痛欄 6 與唯一疼痛項目 7 不一致');

    const blank = planSignsSymptoms(
      snapshot([setting({ 程度: 5 })], CATALOG, [caseRow({ '初始｜疼痛 0-10': undefined })]),
    );
    expect(errorsOf(blank)).toBe('');
    expect(warningsOf(blank)).toContain('階段疼痛欄空白');
    const initial = blank.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.gameValues.pain).toBe(5);
    expect(initial?.painSource).toBe('SINGLE_PAIN_ITEM');
    expect(initial?.painAggregation).toBe('NOT_NEEDED');

    const none = planSignsSymptoms(
      snapshot([], CATALOG, [caseRow({ '初始｜疼痛 0-10': undefined })]),
    );
    expect(none.phases.find((p) => p.phase === 'INITIAL')?.gameValues.pain).toBeNull();
  });

  it('「沒有疼痛」與有分數的疼痛項目不可並存；單獨「沒有疼痛」代表已評估為 0', () => {
    const conflict = planSignsSymptoms(
      snapshot([setting({ 程度: 6 }), setting({ 狀態: '沒有', 部位: undefined })]),
    );
    expect(errorsOf(conflict)).toContain('同時有「沒有疼痛」');
    const absent = planSignsSymptoms(
      snapshot([setting({ 狀態: '沒有', 部位: undefined })], CATALOG, [
        caseRow({ '初始｜疼痛 0-10': undefined }),
      ]),
    );
    expect(errorsOf(absent)).toBe('');
    const initial = absent.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.painAbsent).toBe(true);
    expect(initial?.gameValues.pain).toBe(0);
  });

  it('未知／未評估不會被當成 0，並標示為 explicitUnknown', () => {
    const plan = planSignsSymptoms(
      snapshot(
        [
          setting({ 狀態: '未知／未評估', 部位: undefined, 程度: undefined }),
          setting({ '症狀／體徵': rel(NAUSEA_ID), 狀態: '未知／未評估', 部位: undefined }),
        ],
        CATALOG,
        [caseRow({ '初始｜疼痛 0-10': undefined })],
      ),
    );
    expect(errorsOf(plan)).toBe('');
    const initial = plan.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.gameValues.pain).toBeNull();
    expect(initial?.gameValues.nausea).toBeNull();
    expect(initial?.explicitUnknown).toEqual(['PAIN', 'NAUSEA']);
  });

  it('已停用的「作為主要疼痛」被忽略並提示', () => {
    const plan = planSignsSymptoms(
      snapshot([setting({ 程度: 6, '（已停用）作為主要疼痛': '__YES__' })]),
    );
    expect(errorsOf(plan)).toBe('');
    expect(warningsOf(plan)).toContain('此欄已停用並被忽略');
  });

  it('結構化數值經遊戲的 symptomFor 讀出，與設定一致（疼痛、噁心、煩躁）', () => {
    const plan = planSignsSymptoms(
      snapshot([
        ...THREE_PHASES(),
        setting({ 病程階段: '惡化', '症狀／體徵': rel(NAUSEA_ID), 程度: 2 }),
        setting({ 病程階段: '穩定', '症狀／體徵': rel(NAUSEA_ID), 狀態: '沒有' }),
      ]),
    );
    expect(errorsOf(plan)).toBe('');
    const states: Record<string, { trajectory: string; pain?: number; nausea?: number }> = {};
    for (const phase of plan.phases) {
      states[phase.phase] = {
        trajectory: 't',
        ...(phase.gameValues.pain === null ? {} : { pain: phase.gameValues.pain }),
        ...(phase.gameValues.nausea === null ? {} : { nausea: phase.gameValues.nausea }),
      };
    }
    const tables = {
      'case-templates': [{ id: 'tpl', fsmId: 'fsm' }],
      'case-fsm': [{ id: 'fsm', states }],
      formulary: [],
    } as unknown as Parameters<typeof symptomFor>[2];
    const at = (phase: string) =>
      ({
        id: 'p1',
        hidden: { caseTemplateId: 'tpl', fsm: { state: phase } },
      }) as unknown as Parameters<typeof symptomFor>[1];
    const state = { orders: {}, clock: { t: 0 } } as unknown as Parameters<typeof symptomFor>[0];
    expect(symptomFor(state, at('INITIAL'), tables, 'pain')).toBe(6);
    expect(symptomFor(state, at('WORSE'), tables, 'pain')).toBe(9);
    expect(symptomFor(state, at('STABLE'), tables, 'pain')).toBe(1);
    expect(symptomFor(state, at('WORSE'), tables, 'nausea')).toBe(2);
    expect(symptomFor(state, at('STABLE'), tables, 'nausea')).toBe(0);
    expect(symptomFor(state, at('INITIAL'), tables, 'nausea')).toBe(0);
    expect(symptomFor(state, at('WORSE'), tables, 'agitation')).toBe(0);
  });
});

describe('5. 舊文字不被改壞', () => {
  it('舊症狀文字逐項原文保留，沒有對應的短語列為待人工配對，病例轉換結果不變', () => {
    const rows = THREE_PHASES();
    const withSigns = planAllWithSigns(snapshot(rows), REFS);
    const without = planNotionSync(snapshot(rows), REFS);
    const caseWith = withSigns.cases[0];
    const caseWithout = without.cases[0];
    expect(caseWith).toBeDefined();
    expect(caseWith?.phases.INITIAL.symptoms).toEqual(caseWithout?.phases.INITIAL.symptoms);
    expect(caseWith?.phases.INITIAL.pain).toBe(6);

    const initial = withSigns.signs.phases.find((p) => p.phase === 'INITIAL');
    expect(initial?.legacySymptoms).toEqual(parseSymptoms('陣發性腹絞痛、反覆嘔吐、腹脹'));
    expect(initial?.legacyOnly).toEqual(['陣發性腹絞痛', '反覆嘔吐', '腹脹']);
    const worse = withSigns.signs.phases.find((p) => p.phase === 'WORSE');
    expect(worse?.legacyOnly).toEqual(['發熱']);
  });

  it('沒有 S&S 快照時完全略過，不影響其他轉換', () => {
    const plain = { ...snapshot([]), signCatalog: undefined, caseSignSettings: undefined };
    const plan = planAllWithSigns(plain, REFS);
    expect(plan.signs.catalog).toEqual([]);
    expect(plan.signs.settings).toEqual([]);
    expect(plan.signs.issues).toEqual([]);
  });
});

describe('6. 匯入及匯出保留資料', () => {
  it('候選檔寫出後可原樣讀回，遊戲目錄表通過 schema，再轉換代碼不變', () => {
    const dir = makeTmpDir();
    const plan = planSignsSymptoms(snapshot(THREE_PHASES()));
    expect(plan.issues).toEqual([]);
    const gameTable = join(dir, 'signs-symptoms.json');
    const ok = writeSignOutputs(
      plan,
      { outDir: dir, backupDir: join(dir, '.backup'), dryRun: false, gameTablePath: gameTable },
      noop,
    );
    expect(ok).toBe(true);

    const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
    expect(read('signs-symptoms.candidate.json')).toEqual(JSON.parse(JSON.stringify(plan.catalog)));
    expect(read('case-sign-settings.candidate.json')).toEqual(
      JSON.parse(JSON.stringify(plan.settings)),
    );
    expect(read('case-phase-signs.candidate.json')).toEqual(
      JSON.parse(JSON.stringify(plan.phases)),
    );
    const table = JSON.parse(readFileSync(gameTable, 'utf8')) as SignSymptom[];
    for (const row of table) expect(signSymptomSchema.safeParse(row).success).toBe(true);

    const existing = loadExistingSignCodes(dir);
    expect(existing.map((e) => e.id)).toEqual(plan.catalog.map((c) => c.id));
    const again = planSignsSymptoms(snapshot(THREE_PHASES()), existing);
    expect(again.catalog).toEqual(plan.catalog);
  });

  it('有錯誤時拒絕寫入；dry-run 不寫檔', () => {
    const dir = makeTmpDir();
    const bad = planSignsSymptoms(snapshot([setting({ 狀態: '可能有' })]));
    expect(writeSignOutputs(bad, { outDir: dir, backupDir: dir, dryRun: false }, noop)).toBe(false);
    const good = planSignsSymptoms(snapshot(THREE_PHASES()));
    expect(writeSignOutputs(good, { outDir: dir, backupDir: dir, dryRun: true }, noop)).toBe(true);
    expect(() => readFileSync(join(dir, 'signs-symptoms.candidate.json'))).toThrow();
  });

  it('沒有 14、15 號快照檔時載入為空', () => {
    const dir = makeTmpDir();
    expect(loadSignSnapshotExtras(dir)).toEqual({
      signCatalog: undefined,
      caseSignSettings: undefined,
    });
  });
});

describe('遊戲目錄表', () => {
  const row = (over: Partial<SignSymptom>): SignSymptom => ({
    id: 'ss.test',
    notionPageId: 'a'.repeat(32),
    nameZh: '測試',
    nameEn: 'Test',
    aliases: [],
    type: 'SYMPTOM',
    system: 'GENERAL',
    scale: 'NONE',
    link: 'NONE',
    wiring: 'STORED_ONLY',
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    technicalStatus: '未驗證',
    activation: 'INACTIVE',
    source: '',
    note: '',
    legacyPhrases: [],
    ...over,
  });

  it('schema 拒絕代碼格式錯誤、連動與量表不符、未審核卻啟用', () => {
    expect(signSymptomSchema.safeParse(row({})).success).toBe(true);
    expect(signSymptomSchema.safeParse(row({ id: 'abdominal_pain' })).success).toBe(false);
    expect(signSymptomSchema.safeParse(row({ id: 'ss.Abdominal Pain' })).success).toBe(false);
    expect(
      signSymptomSchema.safeParse(row({ link: 'PAIN', wiring: 'NUMERIC_MECHANISM' })).success,
    ).toBe(false);
    expect(signSymptomSchema.safeParse(row({ wiring: 'NUMERIC_MECHANISM' })).success).toBe(false);
    expect(signSymptomSchema.safeParse(row({ activation: 'ACTIVE' })).success).toBe(false);
  });

  it('跨表檢查：Notion 頁面、名稱及別名重複、專屬機制重複會報錯', () => {
    const issues: string[] = [];
    validateSignsSymptoms(
      [
        row({ id: 'ss.a', nameZh: '腹痛', nameEn: 'Abdominal pain' }),
        row({ id: 'ss.b', nameZh: '腹疼', nameEn: 'Abdominal ache', aliases: ['腹痛'] }),
        row({
          id: 'ss.n1',
          notionPageId: 'b'.repeat(32),
          nameZh: '噁心',
          nameEn: 'Nausea',
          scale: 'GRADE_0_3',
          link: 'NAUSEA',
          wiring: 'NUMERIC_MECHANISM',
        }),
        row({
          id: 'ss.n2',
          notionPageId: 'c'.repeat(32),
          nameZh: '想吐',
          nameEn: 'Queasy',
          scale: 'GRADE_0_3',
          link: 'NAUSEA',
          wiring: 'NUMERIC_MECHANISM',
        }),
      ],
      (_table, _path, message) => issues.push(message),
    );
    const text = issues.join('\n');
    expect(text).toContain('Notion 頁面重複');
    expect(text).toContain('同時指向');
    expect(text).toContain('數值機制 NAUSEA 已由 ss.n1 使用');
  });
});
