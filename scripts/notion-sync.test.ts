import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { casePackFromCsvBundle } from '../src/content/casePack/codec';
import {
  CASE_ITEMS_SNAPSHOT_FILE,
  loadGameReferenceData,
  loadSnapshotFromDir,
  planNotionSync,
  splitCaseItems,
  writeConvertedNotionOutputs,
  type NotionRow,
  type NotionSnapshotBundle,
} from './notion-sync-lib';

const noop = (): void => undefined;

const DATA_DIR = resolve(process.cwd(), 'src', 'content', 'data');
const REFS = loadGameReferenceData(DATA_DIR);
const REAL_BACKUP_DIR =
  '/cursor/stores/bc-01a1580f-85e5-77f9-8495-8214d0ec0a41/internal/notion-content-backup/2026-11-30_2040_HKT/rows';

const tempDirs: string[] = [];
function makeTmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'notion-sync-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeNegativeSnapshotFixture(): NotionSnapshotBundle {
  const casePageId = 'e7fa5600-562a-8265-89dc-812de62d60ff';
  const stateInitId = '11111111-1111-1111-1111-111111111111';
  const stateDecompId = '22222222-2222-2222-2222-222222222222';
  const labUeId = 'b45a5600-562a-821b-9628-01e1f20de4eb';
  const labCbcId = 'c45a5600-562a-821b-9628-01e1f20de4eb';
  const labPoctGluId = 'd45a5600-562a-821b-9628-01e1f20de4eb';
  const radioCtId = '2f3a5600-562a-821b-9628-01e1f20de4eb';
  const radioCxrId = '3f3a5600-562a-821b-9628-01e1f20de4eb';

  return {
    cases: [
      {
        id: casePageId,
        病例名稱: '急性腸阻塞個案',
        '病例 ID / caseId': 'srg-io-draft-01',
        標準病房代碼: ['SRG'],
        病房代碼: 'SRG',
        標準性別條件: '不限制',
        性別條件: '不限制',
        年齡下限: 50,
        年齡上限: 70,
        '救急意向 codeStatus': 'FULL',
        '病例類型 complexity': 'COMPLEX',
        難度: 'INTERMEDIATE',
        '診斷 ID': 'intestinal_obstruction',
        '診斷名稱（中）': '急性腸阻塞',
        '診斷名稱（英）': 'Acute Intestinal Obstruction',
        搜尋關鍵詞: '腸阻塞|intestinal obstruction',
        主訴: '腹痛及嘔吐兩日',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
    ],
    states: [
      {
        id: stateInitId,
        狀態名稱: '初期',
        病例: [casePageId],
        '標準狀態鍵 stateKey': 'INITIAL',
        是否初始狀態: true,
        症狀列表: '腹痛|嘔吐',
        '標準心率帶 HR': 'hr_high_110_120',
        '標準收縮壓帶 SBP': 'sbp_normal',
        '標準舒張壓帶 DBP': 'dbp_normal',
        '標準血氧帶 SpO2': 'spo2_ge_96',
        '標準呼吸帶 RR': 'rr_near_normal',
        '標準體溫帶 Temp': 'temp_near_normal',
        '標準心律 Rhythm': 'SINUS_TACHYCARDIA',
        '標準意識 AVPU': 'A',
      },
      {
        id: stateDecompId,
        狀態名稱: '惡化期',
        病例: [casePageId],
        '標準狀態鍵 stateKey': 'DETERIORATING',
        是否初始狀態: false,
        症狀列表: '嚴重腹脹|低血壓',
        '標準心率帶 HR': 'hr_very_high',
        '標準收縮壓帶 SBP': 'sbp_shock',
        '標準舒張壓帶 DBP': 'dbp_shock',
        '標準血氧帶 SpO2': 'spo2_92_95',
        '標準呼吸帶 RR': 'rr_high_22_26',
        '標準體溫帶 Temp': 'temp_fever_38_38_9',
        '標準心律 Rhythm': 'SINUS_TACHYCARDIA',
        '標準意識 AVPU': 'V',
      },
    ],
    transitions: [
      {
        id: 'tr-unstructured-01',
        變化名稱: '未及時治療惡化',
        病例: [casePageId],
        關聯由狀態: [stateInitId],
        關聯至狀態: [stateDecompId],
        變化條件: '如病人持續沒有禁食及輸液，數小時後惡化',
        // 故意缺少 requireAllKeys / failIfMissingAny / 時間窗
      },
    ],
    labCatalog: [
      {
        id: labUeId,
        檢查名稱: 'U&E',
        'Order ID（待核對）': 'lab.ue',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
      {
        id: labCbcId,
        檢查名稱: 'CBC',
        'Order ID（待核對）': 'lab.cbc',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
      {
        id: labPoctGluId,
        檢查名稱: 'POCT Glucose',
        'Order ID（待核對）': 'poct.glucose',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
    ],
    labDrafts: [
      {
        id: 'lab-ue-creat-err',
        '檢查／Panel': 'U&E',
        結果項目: 'Creatinine',
        病例: [casePageId],
        對應化驗: [labUeId],
        '檢查 ID（待核對）': 'lab.ue',
        '分析項代碼 analyte': 'creat',
        數值: 112,
        單位: 'µmol/L',
        病例狀態: 'INITIAL',
      },
      {
        id: 'lab-cbc-hb-unit-err',
        '檢查／Panel': 'CBC',
        結果項目: 'Hb',
        病例: [casePageId],
        對應化驗: [labCbcId],
        '檢查 ID（待核對）': 'lab.cbc',
        '分析項代碼 analyte': 'hb',
        數值: 155,
        單位: 'g/L',
        病例狀態: 'INITIAL',
      },
      {
        id: 'lab-poct-glu-report-err',
        '檢查／Panel': 'POCT Glucose',
        結果項目: 'Glucose',
        病例: [casePageId],
        對應化驗: [labPoctGluId],
        '檢查 ID（待核對）': 'poct.glucose',
        '分析項代碼 analyte': 'glucose',
        數值: 6.2,
        單位: 'mmol/L',
        病例狀態: 'INITIAL',
      },
    ],
    radioCatalog: [
      {
        id: radioCtId,
        檢查名稱: 'CT Abdomen and Pelvis',
        'Order ID（待核對）': 'img.ct.abdopelvis',
        '遊戲標準 Order ID（建議／待核對）': 'img.ct.abdomen',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
      {
        id: radioCxrId,
        檢查名稱: 'CXR',
        'Order ID（待核對）': 'img.cxr',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'ACTIVE（已啟用）', // 故意違反三態保護：未審卻標 ACTIVE
      },
    ],
    radiologyDrafts: [
      {
        id: 'rad-axr-empty-id',
        檢查名稱: 'AXR',
        病例: [casePageId],
        '檢查 ID（待核對）': '',
        報告內容: 'Dilated small bowel loops with air-fluid levels',
        病例狀態: 'INITIAL',
      },
      {
        id: 'rad-erect-cxr-warn',
        檢查名稱: '立位 CXR',
        病例: [casePageId],
        對應檢查: [radioCxrId],
        '檢查 ID（待核對）': 'img.cxr',
        報告內容: 'No free gas under diaphragm',
        病例狀態: 'INITIAL',
      },
    ],
    drugCatalog: [],
    drugFluidDrafts: [
      {
        id: 'drug-unsplit-kcl',
        '藥物／方案': '0.9% Sodium Chloride with KCl',
        病例: [casePageId],
        方案類型: '輸液 Fluid',
        '溶液代碼 solutionRef': '0.9% Sodium Chloride',
        '數值劑量／容量': 500,
        標準劑量單位: 'mL',
        '附加說明／未拆分醫囑提醒': '含 KCl 複合輸液，須待臨床拆分',
      },
    ],
    rounds: [
      {
        id: 'round-missing-fields',
        巡房問題: '腹部 X 光看到什麼？',
        '病例（雙向）': [casePageId],
        題目操作類型: '新增診斷／病例題目',
        // 故意缺 題目分類、題目焦點 focus、答案要點
      },
    ],
  };
}

function makeCleanPositiveSnapshotFixture(): NotionSnapshotBundle {
  const casePageId = 'aaaa5600-562a-8265-89dc-812de62d6001';
  const stateInitId = 'bbbb5600-562a-8265-89dc-812de62d6001';
  const stateImprId = 'cccc5600-562a-8265-89dc-812de62d6001';
  const labRftId = 'dddd5600-562a-8265-89dc-812de62d6001';
  const labCbcId = 'eeee5600-562a-8265-89dc-812de62d6001';
  const radioCxrId = 'ffff5600-562a-8265-89dc-812de62d6001';
  const existingTopicId = REFS.roundsTopics[0]?.id ?? 'pna-hist-01';

  return {
    cases: [
      {
        id: casePageId,
        病例名稱: '乾淨測試病例',
        '病例 ID / caseId': 'srg-clean-test-01',
        標準病房代碼: ['SRG'],
        標準性別條件: '不限制',
        年齡下限: 40,
        年齡上限: 70,
        '救急意向 codeStatus': 'FULL',
        '病例類型 complexity': 'SIMPLE',
        難度: 'BASIC',
        '診斷 ID': 'intestinal_obstruction',
        '診斷名稱（中）': '單純性腸阻塞',
        '診斷名稱（英）': 'Simple Intestinal Obstruction',
        搜尋關鍵詞: '腸阻塞|obstruction',
        主訴: '腹痛半日',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
    ],
    states: [
      {
        id: stateInitId,
        狀態名稱: '入院初期',
        病例: [casePageId],
        '標準狀態鍵 stateKey': 'INITIAL',
        是否初始狀態: true,
        症狀列表: '腹痛',
        '標準心率帶 HR': 'hr_near_normal',
        '標準收縮壓帶 SBP': 'sbp_normal',
        '標準舒張壓帶 DBP': 'dbp_normal',
        '標準血氧帶 SpO2': 'spo2_ge_96',
        '標準呼吸帶 RR': 'rr_near_normal',
        '標準體溫帶 Temp': 'temp_near_normal',
        '標準心律 Rhythm': 'SINUS_RHYTHM',
        '標準意識 AVPU': 'A',
      },
      {
        id: stateImprId,
        狀態名稱: '改善期',
        病例: [casePageId],
        '標準狀態鍵 stateKey': 'IMPROVED',
        是否初始狀態: false,
        症狀列表: '腹痛減輕',
        '標準心率帶 HR': 'hr_near_normal',
        '標準收縮壓帶 SBP': 'sbp_normal',
        '標準舒張壓帶 DBP': 'dbp_normal',
        '標準血氧帶 SpO2': 'spo2_ge_96',
        '標準呼吸帶 RR': 'rr_near_normal',
        '標準體溫帶 Temp': 'temp_near_normal',
        '標準心律 Rhythm': 'SINUS_RHYTHM',
        '標準意識 AVPU': 'A',
      },
    ],
    transitions: [
      {
        id: 'tr-clean-01',
        變化名稱: '輸液後改善',
        病例: [casePageId],
        關聯由狀態: [stateInitId],
        關聯至狀態: [stateImprId],
        變化條件: '給予靜脈補液後 60 分鐘內逐步穩定',
        '需滿足治療鍵／旗標 requireAllKeys': 'fluid_complete',
        '時間窗（分鐘）': 60,
      },
    ],
    labCatalog: [
      {
        id: labRftId,
        檢查名稱: 'RFT',
        'Order ID（待核對）': 'lab.rft',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
      {
        id: labCbcId,
        檢查名稱: 'CBC',
        'Order ID（待核對）': 'lab.cbc',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
    ],
    labDrafts: [
      {
        id: 'lab-rft-creat-ok',
        '檢查／Panel': 'RFT',
        結果項目: 'Creatinine',
        病例: [casePageId],
        對應化驗: [labRftId],
        '檢查 ID（待核對）': 'lab.rft',
        '分析項代碼 analyte': 'creat',
        數值: 112,
        單位: 'umol/L',
        病例狀態: 'INITIAL',
        '是否必須 required': true,
      },
      {
        id: 'lab-cbc-hb-ok',
        '檢查／Panel': 'CBC',
        結果項目: 'Hb',
        病例: [casePageId],
        對應化驗: [labCbcId],
        '檢查 ID（待核對）': 'lab.cbc',
        '分析項代碼 analyte': 'hb',
        數值: 15.5,
        單位: 'g/dL',
        病例狀態: 'INITIAL',
        '是否必須 required': true,
      },
    ],
    radioCatalog: [
      {
        id: radioCxrId,
        檢查名稱: 'CXR',
        'Order ID（待核對）': 'img.cxr',
        審核狀態: '待臨床審核',
        遊戲啟用狀態: 'INACTIVE（未啟用）',
      },
    ],
    radiologyDrafts: [
      {
        id: 'rad-cxr-ok',
        檢查名稱: 'CXR',
        病例: [casePageId],
        對應檢查: [radioCxrId],
        '檢查 ID（待核對）': 'img.cxr',
        報告內容: 'Clear lung fields, no pneumoperitoneum.',
        病例狀態: 'INITIAL',
        '是否必須 required': true,
      },
    ],
    drugCatalog: [],
    drugFluidDrafts: [
      {
        id: 'fluid-ns-ok',
        '藥物／方案': '0.9% Sodium Chloride',
        病例: [casePageId],
        方案類型: '輸液 Fluid',
        '溶液代碼 solutionRef': 'NORMAL_SALINE',
        '數值劑量／容量': 500,
        標準劑量單位: 'mL',
        途徑: 'IV',
        '頻次／速度': 'over 1 hr',
        '達標鍵 attainmentKey': 'fluid_complete',
      },
    ],
    rounds: [
      {
        id: 'round-update-existing',
        巡房問題: '更新題幹示範',
        題目操作類型: '修改已有題目（必須填遊戲題目 ID）',
        '遊戲題目 ID（待核對）': existingTopicId,
        '答案要點 1': '經 Notion 補充臨床要點',
        審核狀態: '待臨床審核',
      },
      {
        id: 'round-create-case-specific',
        巡房問題: '急性腸阻塞為何要先禁食與胃減壓？',
        '病例（雙向）': [casePageId],
        題目操作類型: '新增診斷／病例題目',
        '適用診斷 ID': 'intestinal_obstruction',
        題目分類: 'PATHOLOGY',
        '題目焦點 focus': '腸阻塞減壓與補液機轉',
        '答案要點 1': '減少腸腔內積氣積液，減低腸壁張力及穿孔風險',
        '要點 1 關鍵字': '減壓|穿孔',
        '答案要點 2': '嘔吐及第三間隙流失須靜脈補液維持灌流',
        '要點 2 關鍵字': '補液|灌流',
        審核狀態: '待臨床審核',
      },
    ],
  };
}

describe('Notion 快照驗證與轉換工具', () => {
  it('負面驗證能精準捉出 U&E+Creatinine、Hb 單位、poct.glucose、img.ct.abdopelvis、with KCl、缺時間窗與未審 ACTIVE', () => {
    const plan = planNotionSync(makeNegativeSnapshotFixture(), REFS);
    const messages = plan.issues.map((i) => `${i.sourceDb}|${i.field}|${i.reason}`);

    expect(messages.some((m) => m.includes('不含項目「creat」'))).toBe(true);
    expect(messages.some((m) => m.includes('g/L') && m.includes('g/dL'))).toBe(true);
    expect(messages.some((m) => m.includes('poct.glucose') && m.includes('REPORT'))).toBe(true);
    expect(messages.some((m) => m.includes('img.ct.abdopelvis'))).toBe(true);
    expect(messages.some((m) => m.includes('ACTIVE'))).toBe(true);
    expect(messages.some((m) => m.includes('檢查 ID（待核對）空白'))).toBe(true);
    expect(messages.some((m) => m.includes('img.cxr.erect'))).toBe(true);
    expect(messages.some((m) => m.includes('複合或未拆分醫囑'))).toBe(true);
    expect(messages.some((m) => m.includes('缺機器觸發鍵'))).toBe(true);
    expect(messages.some((m) => m.includes('無效或空白題目分類'))).toBe(true);
    expect(messages.some((m) => m.includes('至少須填寫 2 個結構化答案要點'))).toBe(true);
    expect(plan.convertedCases).toHaveLength(0);

    const outDir = makeTmpDir();
    const written = writeConvertedNotionOutputs(
      plan,
      { outDir, backupDir: join(outDir, '.backup'), dryRun: false },
      noop,
    );
    expect(written).toBe(false);
  });

  if (existsSync(REAL_BACKUP_DIR)) {
    it('對真實備份之 Notion 快照執行驗證可精準抓出所有已知衝突且唔產生非法輸出', () => {
      const realSnapshot = loadSnapshotFromDir(REAL_BACKUP_DIR);
      const plan = planNotionSync(realSnapshot, REFS);
      const errors = plan.issues.filter((i) => i.severity === 'error');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.reason.includes('img.ct.abdopelvis'))).toBe(true);
      expect(errors.some((e) => e.reason.includes('with KCl'))).toBe(true);
      expect(errors.some((e) => e.reason.includes('creat'))).toBe(true);
      expect(plan.convertedCases).toHaveLength(0);
    });
  }

  it('正向轉換：完整資料可輸出 CasePack、CSV bundle、INACTIVE CaseResultDraft 與雙模式巡房題，寫入前會備份', () => {
    const plan = planNotionSync(makeCleanPositiveSnapshotFixture(), REFS);
    expect(plan.issues).toEqual([]);
    expect(plan.convertedCases).toHaveLength(1);

    const converted = plan.convertedCases[0]!;
    expect(converted.caseId).toBe('srg-clean-test-01');
    expect(converted.pack.reviewStatus).toBe('DRAFT');
    // CSV 往返一致
    const reparsed = casePackFromCsvBundle(converted.csvBundle);
    expect(reparsed.caseId).toBe('srg-clean-test-01');
    expect(reparsed.labs).toHaveLength(2);
    expect(reparsed.radiology).toHaveLength(1);
    expect(reparsed.treatment.fluids).toHaveLength(1);

    // 三態保護：所有匯出 CaseResultDraft 必為 INACTIVE + PENDING_CLINICAL_REVIEW
    expect(converted.caseResults.length).toBeGreaterThan(0);
    for (const draft of converted.caseResults) {
      expect(draft.activation).toBe('INACTIVE');
      expect(draft.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');
    }

    // 雙模式巡房題：既有更新 + 新增（含 caseTemplateId），全維持待審
    expect(plan.roundCandidates).toHaveLength(2);
    const updated = plan.roundCandidates.find((r) => r.mode === 'UPDATE_EXISTING');
    const created = plan.roundCandidates.find((r) => r.mode === 'CREATE_NEW');
    expect(updated?.topic.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');
    expect(created?.topic.caseTemplateId).toBe('srg-clean-test-01');
    expect(created?.topic.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');

    // 寫檔與重複寫入時自動備份
    const outDir = makeTmpDir();
    const backupDir = join(outDir, '.backup');
    const firstWrite = writeConvertedNotionOutputs(
      plan,
      { outDir, backupDir, dryRun: false },
      noop,
    );
    expect(firstWrite).toBe(true);
    const packPath = join(outDir, 'cases', 'srg-clean-test-01', 'case-pack.json');
    expect(existsSync(packPath)).toBe(true);
    expect(existsSync(join(outDir, 'rounds-candidates.json'))).toBe(true);

    // 修改既有檔案後再寫，確認會備份舊檔
    writeFileSync(packPath, '{"old":true}\n', 'utf8');
    const secondWrite = writeConvertedNotionOutputs(
      plan,
      { outDir, backupDir, dryRun: false },
      noop,
    );
    expect(secondWrite).toBe(true);
    expect(existsSync(backupDir)).toBe(true);
    expect(readFileSync(packPath, 'utf8')).toContain('srg-clean-test-01');
  });

  it('splitCaseItems 按項目類型拆分合併庫，補回舊標題欄位，並拒絕空白或無效類型', () => {
    const result = splitCaseItems([
      { id: 'a', 項目類型: '化驗結果', 項目名稱: 'Hb' },
      { id: 'b', 項目類型: '影像報告', 項目名稱: 'CXR' },
      { id: 'c', 項目類型: '藥物及輸液方案', 項目名稱: '0.9% Sodium Chloride' },
      { id: 'd', 項目名稱: '未分類項目' },
      { id: 'e', 項目類型: '其他', 項目名稱: '無效類型項目' },
    ]);

    expect(result.labDrafts.map((r) => r['結果項目'])).toEqual(['Hb']);
    expect(result.radiologyDrafts.map((r) => r['檢查名稱'])).toEqual(['CXR']);
    expect(result.drugFluidDrafts.map((r) => r['藥物／輸液名稱'])).toEqual([
      '0.9% Sodium Chloride',
    ]);
    expect(result.issues).toHaveLength(2);
    expect(result.issues.every((i) => i.severity === 'error' && i.field === '項目類型')).toBe(true);
    expect(result.issues.map((i) => i.pageId)).toEqual(['d', 'e']);
  });

  it('合併庫快照（13_case_items.json）轉換結果與三個分開草稿庫一致', () => {
    const legacy = makeCleanPositiveSnapshotFixture();
    const dir = makeTmpDir();
    const writeRows = (file: string, rows: readonly unknown[]): void => {
      writeFileSync(join(dir, file), JSON.stringify({ results: rows }), 'utf8');
    };

    writeRows('02_case_scenarios.json', legacy.cases);
    writeRows('03_round_questions.json', legacy.rounds);
    writeRows('06_case_states.json', legacy.states);
    writeRows('07_case_transitions.json', legacy.transitions);
    writeRows('09_drug_catalog.json', legacy.drugCatalog);
    writeRows('10_lab_catalog.json', legacy.labCatalog);
    writeRows('11_radio_catalog.json', legacy.radioCatalog);

    const unified = [
      ...legacy.labDrafts.map(({ 結果項目, ...rest }) => ({
        ...rest,
        項目類型: '化驗結果',
        項目名稱: String(結果項目),
      })),
      ...legacy.radiologyDrafts.map(({ 檢查名稱, ...rest }) => ({
        ...rest,
        項目類型: '影像報告',
        項目名稱: String(檢查名稱),
      })),
      ...legacy.drugFluidDrafts.map(({ '藥物／方案': drugTitle, ...rest }) => ({
        ...rest,
        項目類型: '藥物及輸液方案',
        項目名稱: String(drugTitle),
      })),
    ];
    writeRows(CASE_ITEMS_SNAPSHOT_FILE, unified);

    const fromUnified = planNotionSync(loadSnapshotFromDir(dir), REFS);
    const fromLegacy = planNotionSync(legacy, REFS);

    expect(fromUnified.issues).toEqual([]);
    expect(fromUnified.convertedCases).toHaveLength(1);
    expect(fromUnified.convertedCases[0]?.pack).toEqual(fromLegacy.convertedCases[0]?.pack);
    expect(fromUnified.convertedCases[0]?.caseResults).toEqual(
      fromLegacy.convertedCases[0]?.caseResults,
    );
  });

  it('合併庫快照內項目類型無效時 planNotionSync 會回報錯誤並保留該 issue', () => {
    const dir = makeTmpDir();
    const writeRows = (file: string, rows: readonly unknown[]): void => {
      writeFileSync(join(dir, file), JSON.stringify(rows), 'utf8');
    };
    const legacy = makeCleanPositiveSnapshotFixture();
    writeRows('02_case_scenarios.json', legacy.cases);
    writeRows('03_round_questions.json', []);
    writeRows('06_case_states.json', legacy.states);
    writeRows('07_case_transitions.json', legacy.transitions);
    writeRows('09_drug_catalog.json', []);
    writeRows('10_lab_catalog.json', legacy.labCatalog);
    writeRows('11_radio_catalog.json', legacy.radioCatalog);
    writeRows(CASE_ITEMS_SNAPSHOT_FILE, [{ id: 'orphan-item', 項目名稱: '未選類型' }]);

    const plan = planNotionSync(loadSnapshotFromDir(dir), REFS);
    expect(
      plan.issues.some(
        (i) => i.pageId === 'orphan-item' && i.field === '項目類型' && i.severity === 'error',
      ),
    ).toBe(true);
  });
  it('病房代碼已改為標籤欄：標籤值可被讀取，並與舊文字欄交叉核對、拒絕無效代碼', () => {
    const base = makeCleanPositiveSnapshotFixture();
    const withWards = (cells: Record<string, unknown>): NotionSnapshotBundle => ({
      ...base,
      cases: base.cases.map((row) => ({
        ...(Object.fromEntries(
          Object.entries(row).filter(([key]) => key !== '標準病房代碼'),
        ) as unknown as NotionRow),
        ...cells,
      })),
    });
    const wardIssues = (bundle: NotionSnapshotBundle): readonly string[] =>
      planNotionSync(bundle, REFS)
        .issues.filter((i) => i.field === '病房代碼' && i.severity === 'error')
        .map((i) => i.reason);

    expect(wardIssues(withWards({ 病房代碼: ['SRG'] }))).toEqual([]);
    expect(wardIssues(withWards({ 病房代碼: '["SRG","CRS"]' }))).toEqual([]);
    expect(wardIssues(withWards({ 病房代碼: ['SRG'], '病房代碼（舊文字欄）': 'SRG' }))).toEqual([]);
    expect(wardIssues(withWards({ 病房代碼: ['SRG'], '病房代碼（舊文字欄）': 'MED' })).length).toBe(
      1,
    );
    expect(wardIssues(withWards({ 病房代碼: ['NOPE'] })).length).toBe(1);
    expect(wardIssues(withWards({ 病房代碼: [] })).length).toBe(1);
  });
});
