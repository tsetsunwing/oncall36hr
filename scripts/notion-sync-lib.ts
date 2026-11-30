/**
 * Notion 工作區快照 → 驗證與遊戲內容轉換工具（純函式計畫 + 檔案 I/O）。
 *
 * 安全不變量：
 * - 三態嚴格分離：審核狀態（reviewStatus）、技術驗證狀態、遊戲啟用狀態（activation）獨立管理。
 * - 待臨床審核（PENDING_CLINICAL_REVIEW）項目絕不自動升格為 REVIEWED 或 ACTIVE。
 * - 缺值、缺報告、單位不符、U&E vs RFT 混淆、未拆分複合醫囑、缺結構化狀態轉移條件等，
 *   一律精確回報來源資料庫、Notion Page ID、欄位與原因，絕不猜測或偽造正常結果。
 * - 只讀快照並輸出候選檔／報告；寫入前先備份，任一錯誤即中止寫入。
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  CONSCIOUSNESS_OPTIONS,
  RHYTHM_OPTIONS,
  VITAL_BANDS,
  investigationByCatalogId,
  normalizeFluidSolutionRef,
} from '../src/content/casePack/creatorLibrary';
import { compileCasePackResults, type CaseResultDraft } from '../src/content/casePack/caseResults';
import {
  casePackToCsvBundle,
  casePackToJson,
  type CasePackCsvBundle,
} from '../src/content/casePack/codec';
import type {
  CasePack,
  CasePackFluid,
  CasePackLabRow,
  CasePackRadiology,
  CasePackState,
  CasePackTransition,
} from '../src/content/casePack/types';
import { isWardCode } from '../src/content/wards';
import { ROUND_CATEGORIES, roundTopicSchema } from '../src/content/schema/m6Tables';
import type { Tables } from '../src/content/schema/tables';

export type NotionIssueSeverity = 'error' | 'warning';

export interface NotionIssue {
  readonly severity: NotionIssueSeverity;
  readonly sourceDb: string;
  readonly pageId: string;
  readonly pageUrl?: string | undefined;
  readonly label?: string | undefined;
  readonly field: string;
  readonly reason: string;
}

export interface NotionRow {
  readonly id: string;
  readonly url?: string;
  readonly [key: string]: unknown;
}

export interface NotionSnapshotBundle {
  readonly cases: readonly NotionRow[];
  readonly rounds: readonly NotionRow[];
  readonly radiologyDrafts: readonly NotionRow[];
  readonly drugFluidDrafts: readonly NotionRow[];
  readonly states: readonly NotionRow[];
  readonly transitions: readonly NotionRow[];
  readonly labDrafts: readonly NotionRow[];
  readonly drugCatalog: readonly NotionRow[];
  readonly labCatalog: readonly NotionRow[];
  readonly radioCatalog: readonly NotionRow[];
  readonly loadIssues?: readonly NotionIssue[] | undefined;
}

export interface RoundTopicCandidate {
  readonly mode: 'UPDATE_EXISTING' | 'CREATE_NEW';
  readonly pageId: string;
  readonly topic: Record<string, unknown>;
}

export interface ConvertedCaseOutput {
  readonly caseId: string;
  readonly pageId: string;
  readonly pack: CasePack;
  readonly csvBundle: CasePackCsvBundle;
  readonly caseResults: readonly CaseResultDraft[];
  readonly compileIssues: readonly string[];
}

export interface NotionSyncPlan {
  readonly issues: readonly NotionIssue[];
  readonly convertedCases: readonly ConvertedCaseOutput[];
  readonly roundCandidates: readonly RoundTopicCandidate[];
  readonly summary: readonly string[];
}

export interface GameReferenceData {
  readonly orderCatalog: Tables['order-catalog'];
  readonly results: Tables['results'];
  readonly formulary: Tables['formulary'];
  readonly rhythms: Tables['rhythms'];
  readonly aclsTransitions: Tables['acls-transitions'];
  readonly caseTemplates: Tables['case-templates'];
  readonly roundsTopics: Tables['rounds-topics'];
}

const VALID_VITAL_BAND_IDS = new Set(VITAL_BANDS.map((b) => b.id));
const VALID_CONSCIOUSNESS = new Set(CONSCIOUSNESS_OPTIONS.map((c) => c.id));
const VALID_FALLBACK_RHYTHMS = new Set(RHYTHM_OPTIONS.map((r) => r.id));

const LAB_ANALYTE_UNIT_SYNONYMS: Readonly<Record<string, string>> = {
  '10^9/l': '×10⁹/l',
  'x10^9/l': '×10⁹/l',
  '×10^9/l': '×10⁹/l',
  '×10⁹/l': '×10⁹/l',
  'umol/l': 'µmol/l',
  'µmol/l': 'µmol/l',
  'μmol/l': 'µmol/l',
  'u/l': 'u/l',
  'mg/l': 'mg/l',
  'mmol/l': 'mmol/l',
  'g/l': 'g/l',
  'g/dl': 'g/dl',
  'ng/l': 'ng/l',
  kpa: 'kpa',
};

export function normalizeLabUnit(raw: string): string {
  const key = raw.trim().toLowerCase();
  return LAB_ANALYTE_UNIT_SYNONYMS[key] ?? key;
}

export function normalizePageId(raw: string): string {
  const trimmed = raw.trim();
  const match =
    /([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/iu.exec(trimmed);
  if (!match?.[1]) return trimmed.toLowerCase();
  return match[1].replace(/-/gu, '').toLowerCase();
}

export function extractRelationIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      .map(normalizePageId);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
            .map(normalizePageId);
        }
      } catch {
        // Fall through to single string parsing
      }
    }
    return [normalizePageId(trimmed)];
  }
  return [];
}

function str(row: NotionRow, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value.trim() : '';
}

function num(row: NotionRow, key: string): number | null {
  const value = row[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function bool(row: NotionRow, key: string): boolean | null {
  const value = row[key];
  if (typeof value === 'boolean') return value;
  if (value === '__YES__' || value === 'true') return true;
  if (value === '__NO__' || value === 'false') return false;
  return null;
}

function multiSelect(row: NotionRow, key: string): string[] {
  const value = row[key];
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      .map((item) => item.trim());
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
            .map((item) => item.trim());
        }
      } catch {
        // Fall through to delimiter split
      }
    }
    return trimmed
      .split(/[|,、\n]/u)
      .map((item) => item.trim())
      .filter((item) => item !== '');
  }
  return [];
}

function parseList(raw: string): string[] {
  return raw
    .split(/[|,、\n]/u)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function mapReviewStatus(raw: string): 'PENDING_CLINICAL_REVIEW' | 'REVIEWED' {
  const norm = raw.trim();
  if (norm === '已臨床審核' || norm === 'REVIEWED') return 'REVIEWED';
  return 'PENDING_CLINICAL_REVIEW';
}

function isRowMarkedActive(row: NotionRow): boolean {
  const val = str(row, '遊戲啟用狀態');
  return val.startsWith('ACTIVE');
}

function isCompositeUnsplitOrder(name: string, note: string, reminder: string): boolean {
  const combined = `${name} ${note} ${reminder}`.toLowerCase();
  return (
    reminder !== '' ||
    combined.includes('with kcl') ||
    combined.includes('+ kcl') ||
    combined.includes('未拆分')
  );
}

function mapRoundCategory(raw: string): 'HISTORY' | 'PATHOLOGY' | 'PHARMACOLOGY' | null {
  const norm = raw.trim().toUpperCase();
  if (norm === 'HISTORY' || norm === '病史') return 'HISTORY';
  if (norm === 'PATHOLOGY' || norm === '病理') return 'PATHOLOGY';
  if (norm === 'PHARMACOLOGY' || norm === '藥理') return 'PHARMACOLOGY';
  return null;
}

function mapSexConstraint(raw: string): 'M' | 'F' | undefined | 'INVALID' {
  const norm = raw.trim().toUpperCase();
  if (norm === '' || norm === '不限制' || norm === 'RANDOM' || norm === 'NONE') return undefined;
  if (norm === 'M' || norm === '男' || norm === 'MALE') return 'M';
  if (norm === 'F' || norm === '女' || norm === 'FEMALE') return 'F';
  return 'INVALID';
}

function mapRoute(raw: string): string {
  const norm = raw.trim().toUpperCase();
  if (norm === 'IV' || norm === 'IV DRIP' || norm === '靜脈滴注') return 'IV';
  if (norm === 'PO' || norm === '口服') return 'PO';
  if (norm === 'IM' || norm === '肌肉注射') return 'IM';
  if (norm === 'SC' || norm === '皮下注射') return 'SC';
  return raw.trim();
}

function validateCatalogs(
  snapshot: NotionSnapshotBundle,
  refs: GameReferenceData,
  issues: NotionIssue[],
): void {
  const catalogById = new Map(refs.orderCatalog.map((row) => [row.id, row]));
  const formularyById = new Map(refs.formulary.map((row) => [row.id, row]));

  // Lab catalog checks (including strict U&E vs RFT separation)
  let ueRow: NotionRow | undefined;
  let rftRow: NotionRow | undefined;
  for (const row of snapshot.labCatalog) {
    const title = str(row, '檢查名稱') || row.id;
    const orderId = str(row, 'Order ID（待核對）');
    if (title.toLowerCase() === 'u&e' || orderId === 'lab.ue') ueRow = row;
    if (title.toLowerCase() === 'rft' || orderId === 'lab.rft') rftRow = row;

    if (isRowMarkedActive(row) && mapReviewStatus(str(row, '審核狀態')) !== 'REVIEWED') {
      issues.push({
        severity: 'error',
        sourceDb: 'Lab｜化驗檢查目錄',
        pageId: row.id,
        pageUrl: row.url,
        label: title,
        field: '遊戲啟用狀態',
        reason: '審核狀態仍為待臨床審核，不可設為 ACTIVE',
      });
    }
  }

  if (ueRow) {
    const ueOrderId = str(ueRow, 'Order ID（待核對）');
    const ueChildren = extractRelationIds(ueRow['包含項目（同一庫）']);
    if (ueOrderId === '') {
      issues.push({
        severity: 'error',
        sourceDb: 'Lab｜化驗檢查目錄',
        pageId: ueRow.id,
        pageUrl: ueRow.url,
        label: 'U&E',
        field: 'Order ID（待核對）',
        reason:
          'U&E 的 Order ID（待核對）空白（遊戲內為 lab.ue / res.ue，且必須與 lab.rft / res.rft 分開）',
      });
    } else if (ueOrderId === 'lab.rft') {
      issues.push({
        severity: 'error',
        sourceDb: 'Lab｜化驗檢查目錄',
        pageId: ueRow.id,
        pageUrl: ueRow.url,
        label: 'U&E',
        field: 'Order ID（待核對）',
        reason: 'U&E 不可共用 lab.rft；必須使用獨立的 lab.ue / res.ue',
      });
    }
    if (rftRow && ueOrderId !== '' && ueOrderId === str(rftRow, 'Order ID（待核對）')) {
      issues.push({
        severity: 'error',
        sourceDb: 'Lab｜化驗檢查目錄',
        pageId: ueRow.id,
        pageUrl: ueRow.url,
        label: 'U&E',
        field: 'Order ID（待核對）',
        reason: 'U&E 與 RFT 不可共用同一個 Order ID',
      });
    }
    if (ueChildren.length === 0) {
      issues.push({
        severity: 'warning',
        sourceDb: 'Lab｜化驗檢查目錄',
        pageId: ueRow.id,
        pageUrl: ueRow.url,
        label: 'U&E',
        field: '包含項目（同一庫）',
        reason: 'U&E 尚未連結子項目（遊戲 res.ue 含 na、k、cl、hco3、urea，不含 creat）',
      });
    }
  }

  // Radio catalog checks against order-catalog.json
  for (const row of snapshot.radioCatalog) {
    const title = str(row, '檢查名稱') || row.id;
    const orderId = str(row, 'Order ID（待核對）');
    const suggestedId = str(row, '遊戲標準 Order ID（建議／待核對）');
    if (orderId !== '' && !catalogById.has(orderId)) {
      issues.push({
        severity: 'error',
        sourceDb: 'Radio｜影像及其他檢查目錄',
        pageId: row.id,
        pageUrl: row.url,
        label: title,
        field: 'Order ID（待核對）',
        reason: `Order ID「${orderId}」不在 order-catalog.json${suggestedId ? `（建議核對：${suggestedId}）` : ''}`,
      });
    }
    if (orderId !== '' && catalogById.get(orderId)?.type === 'CT') {
      const part = str(row, 'CT 部位 ctProtocol.bodyPart');
      const contrast = str(row, '造影劑 ctProtocol.contrast');
      const screen = bool(row, '需先問對比劑過敏及懷孕');
      if (part === '' || contrast === '') {
        issues.push({
          severity: 'error',
          sourceDb: 'Radio｜影像及其他檢查目錄',
          pageId: row.id,
          pageUrl: row.url,
          label: title,
          field: 'CT 部位 ctProtocol.bodyPart',
          reason: 'CT 檢查必須填寫 CT 部位與造影劑（ctProtocol）',
        });
      }
      if (contrast === 'CONTRAST' && screen !== true) {
        issues.push({
          severity: 'error',
          sourceDb: 'Radio｜影像及其他檢查目錄',
          pageId: row.id,
          pageUrl: row.url,
          label: title,
          field: '需先問對比劑過敏及懷孕',
          reason: '使用造影劑的 CT 必須勾選「需先問對比劑過敏及懷孕」',
        });
      }
    }
    if (isRowMarkedActive(row) && mapReviewStatus(str(row, '審核狀態')) !== 'REVIEWED') {
      issues.push({
        severity: 'error',
        sourceDb: 'Radio｜影像及其他檢查目錄',
        pageId: row.id,
        pageUrl: row.url,
        label: title,
        field: '遊戲啟用狀態',
        reason: '審核狀態仍為待臨床審核，不可設為 ACTIVE',
      });
    }
  }

  // Drug catalog checks
  for (const row of snapshot.drugCatalog) {
    const title = str(row, '藥物／項目名稱') || str(row, '名稱') || row.id;
    const formularyId = str(row, '藥典 ID formularyId');
    const catalogId = str(row, 'Order ID catalogId');
    if (formularyId !== '' && !formularyById.has(formularyId)) {
      issues.push({
        severity: 'error',
        sourceDb: 'Drug｜藥物及輸液目錄',
        pageId: row.id,
        pageUrl: row.url,
        label: title,
        field: '藥典 ID formularyId',
        reason: `formularyId「${formularyId}」不在 formulary.json`,
      });
    }
    if (catalogId !== '' && !catalogById.has(catalogId)) {
      issues.push({
        severity: 'error',
        sourceDb: 'Drug｜藥物及輸液目錄',
        pageId: row.id,
        pageUrl: row.url,
        label: title,
        field: 'Order ID catalogId',
        reason: `catalogId「${catalogId}」不在 order-catalog.json`,
      });
    }
    if (isRowMarkedActive(row) && mapReviewStatus(str(row, '審核狀態')) !== 'REVIEWED') {
      issues.push({
        severity: 'error',
        sourceDb: 'Drug｜藥物及輸液目錄',
        pageId: row.id,
        pageUrl: row.url,
        label: title,
        field: '遊戲啟用狀態',
        reason: '審核狀態仍為待臨床審核，不可設為 ACTIVE',
      });
    }
  }
}

export function planNotionSync(
  snapshot: NotionSnapshotBundle,
  refs: GameReferenceData,
): NotionSyncPlan {
  const issues: NotionIssue[] = [];
  const convertedCases: ConvertedCaseOutput[] = [];
  const roundCandidates: RoundTopicCandidate[] = [];

  issues.push(...(snapshot.loadIssues ?? []));
  validateCatalogs(snapshot, refs, issues);

  const labCatalogByPageId = new Map(snapshot.labCatalog.map((r) => [normalizePageId(r.id), r]));
  const radioCatalogByPageId = new Map(
    snapshot.radioCatalog.map((r) => [normalizePageId(r.id), r]),
  );
  const drugCatalogByPageId = new Map(snapshot.drugCatalog.map((r) => [normalizePageId(r.id), r]));
  const resultById = new Map(refs.results.map((r) => [r.id, r]));
  const orderById = new Map(refs.orderCatalog.map((r) => [r.id, r]));
  const rhythmIds = new Set(refs.rhythms.map((r) => r.id));
  for (const r of VALID_FALLBACK_RHYTHMS) rhythmIds.add(r);
  const causeIds = new Set(
    refs.aclsTransitions.flatMap((row) => (row.kind === 'CAUSE' ? [row.id] : [])),
  );
  const existingTopicById = new Map(refs.roundsTopics.map((t) => [t.id, t]));
  const caseByPageId = new Map(snapshot.cases.map((c) => [normalizePageId(c.id), c]));

  // Check duplicate caseIds
  const seenCaseIds = new Map<string, string>();

  // Index child rows by linked case page ID
  const indexByCase = (rows: readonly NotionRow[], ...relationFields: string[]) => {
    const map = new Map<string, NotionRow[]>();
    for (const row of rows) {
      const seenForRow = new Set<string>();
      for (const field of relationFields) {
        for (const cid of extractRelationIds(row[field])) {
          if (seenForRow.has(cid)) continue;
          seenForRow.add(cid);
          const list = map.get(cid) ?? [];
          list.push(row);
          map.set(cid, list);
        }
      }
    }
    return map;
  };

  const statesByCase = indexByCase(snapshot.states, '病例');
  const transitionsByCase = indexByCase(snapshot.transitions, '病例');
  const labsByCase = indexByCase(snapshot.labDrafts, '病例');
  const radsByCase = indexByCase(snapshot.radiologyDrafts, '病例');
  const drugsByCase = indexByCase(snapshot.drugFluidDrafts, '相關病例', '病例');

  for (const caseRow of snapshot.cases) {
    const casePageId = normalizePageId(caseRow.id);
    const caseLabel = str(caseRow, '病例名稱') || str(caseRow, '病例 ID / caseId') || caseRow.id;
    const caseId = str(caseRow, '病例 ID / caseId');
    const caseIssueStart = issues.length;

    const pushCaseIssue = (
      severity: NotionIssueSeverity,
      sourceDb: string,
      row: NotionRow,
      field: string,
      reason: string,
      label?: string,
    ): void => {
      issues.push({
        severity,
        sourceDb,
        pageId: row.id,
        pageUrl: row.url,
        label: label ?? caseLabel,
        field,
        reason,
      });
    };

    if (caseId === '') {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '病例 ID / caseId', '病例 ID 空白');
    } else {
      const prev = seenCaseIds.get(caseId);
      if (prev) {
        pushCaseIssue(
          'error',
          '病例 Case Scenarios',
          caseRow,
          '病例 ID / caseId',
          `caseId「${caseId}」重複（已出現於頁面 ${prev}）`,
        );
      } else {
        seenCaseIds.set(caseId, caseRow.id);
      }
    }

    const reviewStatus = mapReviewStatus(str(caseRow, '審核狀態'));
    if (isRowMarkedActive(caseRow) && reviewStatus !== 'REVIEWED') {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '遊戲啟用狀態',
        '審核狀態仍為待臨床審核，不可設為 ACTIVE',
      );
    }

    // Wards: 病房代碼 is a multi-select tag column; older snapshots used
    // 標準病房代碼 (tags) plus 病房代碼 (plain text), so both layouts are read.
    const rawWardCell = caseRow['病房代碼'];
    const wardCellIsTags =
      Array.isArray(rawWardCell) ||
      (typeof rawWardCell === 'string' && rawWardCell.trim().startsWith('['));
    const stdWards = wardCellIsTags
      ? multiSelect(caseRow, '病房代碼')
      : multiSelect(caseRow, '標準病房代碼');
    const legacyWards = parseList(
      wardCellIsTags ? str(caseRow, '病房代碼（舊文字欄）') : str(caseRow, '病房代碼'),
    );
    if (stdWards.length > 0 && legacyWards.length > 0) {
      const a = [...stdWards].sort().join('|');
      const b = [...legacyWards].sort().join('|');
      if (a !== b) {
        pushCaseIssue(
          'error',
          '病例 Case Scenarios',
          caseRow,
          '病房代碼',
          `病房代碼（${stdWards.join(', ')}）與舊文字欄（${legacyWards.join(', ')}）不一致`,
        );
      }
    }
    const wards = stdWards.length > 0 ? stdWards : legacyWards;
    if (wards.length === 0) {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '病房代碼', '至少須選填一個病房代碼');
    } else {
      for (const w of wards) {
        if (!isWardCode(w)) {
          pushCaseIssue(
            'error',
            '病例 Case Scenarios',
            caseRow,
            '病房代碼',
            `無效病房代碼「${w}」（必須來自 src/content/wards.ts）`,
          );
        }
      }
    }

    // Sex constraint: prefer 標準性別條件, cross-check legacy 性別條件
    const stdSexRaw = str(caseRow, '標準性別條件');
    const legacySexRaw = str(caseRow, '性別條件');
    const stdSex = mapSexConstraint(stdSexRaw);
    const legacySex = mapSexConstraint(legacySexRaw);
    if (stdSex === 'INVALID') {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '標準性別條件',
        `無效性別條件「${stdSexRaw}」（只允許 不限制、M、F）`,
      );
    }
    if (
      stdSexRaw !== '' &&
      legacySexRaw !== '' &&
      stdSex !== 'INVALID' &&
      legacySex !== 'INVALID'
    ) {
      if (stdSex !== legacySex) {
        pushCaseIssue(
          'error',
          '病例 Case Scenarios',
          caseRow,
          '標準性別條件',
          `標準性別條件（${stdSexRaw}）與舊欄性別條件（${legacySexRaw}）衝突`,
        );
      }
    }
    const sexConstraint =
      stdSexRaw !== ''
        ? stdSex === 'INVALID'
          ? undefined
          : stdSex
        : legacySex === 'INVALID'
          ? undefined
          : legacySex;

    // Age bounds
    const ageMin = num(caseRow, '年齡下限');
    const ageMax = num(caseRow, '年齡上限');
    if (ageMin !== null && (!Number.isInteger(ageMin) || ageMin < 0 || ageMin > 120)) {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '年齡下限', '必須為 0–120 整數');
    }
    if (ageMax !== null && (!Number.isInteger(ageMax) || ageMax < 0 || ageMax > 120)) {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '年齡上限', '必須為 0–120 整數');
    }
    if (ageMin !== null && ageMax !== null && ageMin > ageMax) {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '年齡下限',
        '年齡下限不可大於年齡上限',
      );
    }

    const codeStatusRaw = str(caseRow, '救急意向 codeStatus');
    if (codeStatusRaw !== 'FULL' && codeStatusRaw !== 'DNR') {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '救急意向 codeStatus',
        `無效 codeStatus「${codeStatusRaw || '(空)'}」（只允許 FULL 或 DNR）`,
      );
    }

    const complexityRaw = str(caseRow, '病例類型 complexity');
    if (complexityRaw !== 'SIMPLE' && complexityRaw !== 'COMPLEX' && complexityRaw !== 'SCENARIO') {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '病例類型 complexity',
        `無效 complexity「${complexityRaw || '(空)'}」（必須選擇 SIMPLE / COMPLEX / SCENARIO）`,
      );
    }

    const difficultyRaw = str(caseRow, '難度');
    if (
      difficultyRaw !== '' &&
      difficultyRaw !== 'BASIC' &&
      difficultyRaw !== 'INTERMEDIATE' &&
      difficultyRaw !== 'ADVANCED'
    ) {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '難度',
        `無效難度「${difficultyRaw}」（只允許 BASIC / INTERMEDIATE / ADVANCED）`,
      );
    }

    const diagnosisId = str(caseRow, '診斷 ID');
    const diagnosisNameZh = str(caseRow, '診斷名稱（中）');
    const diagnosisNameEn = str(caseRow, '診斷名稱（英）');
    const searchTerms = parseList(str(caseRow, '搜尋關鍵詞'));
    if (diagnosisId === '') {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '診斷 ID', '診斷 ID 空白');
    }
    if (diagnosisNameZh === '' && diagnosisNameEn === '') {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '診斷名稱（中）',
        '必須至少填寫診斷名稱（中）或（英）',
      );
    }
    if (searchTerms.length === 0) {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '搜尋關鍵詞', '搜尋關鍵詞空白');
    }

    const complaint = str(caseRow, '主訴');
    if (complaint === '') {
      pushCaseIssue('error', '病例 Case Scenarios', caseRow, '主訴', '主訴空白');
    }

    const reversibleCauseIds = multiSelect(caseRow, '可逆病因 reversibleCauseIds');
    for (const c of reversibleCauseIds) {
      if (!causeIds.has(c)) {
        pushCaseIssue(
          'error',
          '病例 Case Scenarios',
          caseRow,
          '可逆病因 reversibleCauseIds',
          `未知可逆病因代碼「${c}」`,
        );
      }
    }

    // States
    const caseStateRows = statesByCase.get(casePageId) ?? [];
    const statesByKey = new Map<string, CasePackState>();
    const stateByPageId = new Map<string, string>();
    let initialStateKey = '';

    for (const stRow of caseStateRows) {
      const stLabel = str(stRow, '狀態名稱') || stRow.id;
      const stdKey = str(stRow, '標準狀態鍵 stateKey');
      const legacyKey = str(stRow, '狀態鍵');
      if (stdKey !== '' && legacyKey !== '' && stdKey !== legacyKey) {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準狀態鍵 stateKey',
          `標準狀態鍵（${stdKey}）與舊欄狀態鍵（${legacyKey}）不一致`,
          stLabel,
        );
      }
      const key = stdKey || legacyKey;
      if (key === '') {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準狀態鍵 stateKey',
          '狀態鍵空白',
          stLabel,
        );
        continue;
      }
      if (statesByKey.has(key)) {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準狀態鍵 stateKey',
          `狀態鍵「${key}」重複`,
          stLabel,
        );
        continue;
      }
      stateByPageId.set(normalizePageId(stRow.id), key);
      if (bool(stRow, '是否初始狀態') === true || key === 'INITIAL') {
        if (initialStateKey === '' || bool(stRow, '是否初始狀態') === true) {
          initialStateKey = key;
        }
      }

      const pickBand = (
        stdField: string,
        legacyField: string,
        label: string,
        altLegacyField?: string,
      ): string => {
        const s = str(stRow, stdField);
        const l = str(stRow, legacyField) || (altLegacyField ? str(stRow, altLegacyField) : '');
        if (s !== '' && l !== '' && s !== l) {
          pushCaseIssue(
            'error',
            '病情狀態 Case States',
            stRow,
            stdField,
            `${label} 標準欄（${s}）與舊欄（${l}）不一致`,
            stLabel,
          );
        }
        const val = s || l;
        if (val === '') {
          pushCaseIssue('error', '病情狀態 Case States', stRow, stdField, `${label} 空白`, stLabel);
        } else if (!VALID_VITAL_BAND_IDS.has(val)) {
          pushCaseIssue(
            'error',
            '病情狀態 Case States',
            stRow,
            stdField,
            `${label}「${val}」不是有效的生命徵象帶 ID`,
            stLabel,
          );
        }
        return val;
      };

      const hr = pickBand('標準心率帶 HR', '心率帶 HR', 'HR', '心率 HR');
      const sbp = pickBand('標準收縮壓帶 SBP', '收縮壓帶 SBP', 'SBP', '收縮壓 SBP');
      const dbp = pickBand('標準舒張壓帶 DBP', '舒張壓帶 DBP', 'DBP', '舒張壓 DBP');
      const spo2 = pickBand('標準血氧帶 SpO2', '血氧帶 SpO2', 'SpO2', '血氧 SpO2');
      const rr = pickBand('標準呼吸帶 RR', '呼吸帶 RR', 'RR', '呼吸 RR');
      const temp = pickBand('標準體溫帶 Temp', '體溫帶 Temp', 'Temp', '體溫');

      const stdRhythm = str(stRow, '標準心律 Rhythm');
      const legacyRhythm = str(stRow, '心律 Rhythm') || str(stRow, '心律');
      if (stdRhythm !== '' && legacyRhythm !== '' && stdRhythm !== legacyRhythm) {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準心律 Rhythm',
          `標準心律（${stdRhythm}）與舊欄（${legacyRhythm}）不一致`,
          stLabel,
        );
      }
      const rhythm = stdRhythm || legacyRhythm;
      if (rhythm !== '' && !rhythmIds.has(rhythm)) {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準心律 Rhythm',
          `未知心律「${rhythm}」`,
          stLabel,
        );
      }

      const stdAvpu = str(stRow, '標準意識 AVPU');
      const legacyAvpu = str(stRow, '意識 AVPU') || str(stRow, '意識');
      if (stdAvpu !== '' && legacyAvpu !== '' && stdAvpu !== legacyAvpu) {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準意識 AVPU',
          `標準意識（${stdAvpu}）與舊欄（${legacyAvpu}）不一致`,
          stLabel,
        );
      }
      const consciousness = stdAvpu || legacyAvpu;
      if (consciousness !== '' && !VALID_CONSCIOUSNESS.has(consciousness)) {
        pushCaseIssue(
          'error',
          '病情狀態 Case States',
          stRow,
          '標準意識 AVPU',
          `無效意識狀態「${consciousness}」（只允許 A、V、P、U）`,
          stLabel,
        );
      }

      const pain = num(stRow, '疼痛 0–10');
      statesByKey.set(key, {
        key,
        labelZh: stLabel,
        symptoms: parseList(str(stRow, '症狀列表') || str(stRow, '症狀')),
        vitals: {
          hr: { bandId: hr },
          sbp: { bandId: sbp },
          dbp: { bandId: dbp },
          spo2: { bandId: spo2 },
          rr: { bandId: rr },
          temp: { bandId: temp },
        },
        ...(rhythm !== '' ? { rhythm } : {}),
        ...(consciousness !== '' ? { consciousness } : {}),
        ...(pain !== null ? { pain0to10: pain } : {}),
      });
    }

    if (statesByKey.size === 0) {
      pushCaseIssue(
        'error',
        '病例 Case Scenarios',
        caseRow,
        '病情狀態',
        '病例尚未連結任何病情狀態',
      );
    }

    // Transitions
    const caseTransitionRows = transitionsByCase.get(casePageId) ?? [];
    const transitions: CasePackTransition[] = [];
    for (const trRow of caseTransitionRows) {
      const trLabel = str(trRow, '變化名稱') || trRow.id;
      const fromIds = extractRelationIds(trRow['關聯由狀態']);
      const toIds = extractRelationIds(trRow['關聯至狀態']);
      const fromRelKey = fromIds[0] ? stateByPageId.get(fromIds[0]) : undefined;
      const toRelKey = toIds[0] ? stateByPageId.get(toIds[0]) : undefined;
      const fromText = str(trRow, '由狀態');
      const toText = str(trRow, '至狀態');

      if (fromRelKey && fromText !== '' && fromRelKey !== fromText) {
        pushCaseIssue(
          'error',
          '病程變化 Case Transitions',
          trRow,
          '關聯由狀態',
          `關聯由狀態（${fromRelKey}）與舊欄由狀態（${fromText}）不一致`,
          trLabel,
        );
      }
      if (toRelKey && toText !== '' && toRelKey !== toText) {
        pushCaseIssue(
          'error',
          '病程變化 Case Transitions',
          trRow,
          '關聯至狀態',
          `關聯至狀態（${toRelKey}）與舊欄至狀態（${toText}）不一致`,
          trLabel,
        );
      }

      const from = fromRelKey ?? fromText;
      const to = toRelKey ?? toText;
      if (from === '' || !statesByKey.has(from)) {
        pushCaseIssue(
          'error',
          '病程變化 Case Transitions',
          trRow,
          '關聯由狀態',
          `無效由狀態「${from || '(空)'}」`,
          trLabel,
        );
      }
      if (to === '' || !statesByKey.has(to)) {
        pushCaseIssue(
          'error',
          '病程變化 Case Transitions',
          trRow,
          '關聯至狀態',
          `無效至狀態「${to || '(空)'}」`,
          trLabel,
        );
      }

      const requireAll = parseList(str(trRow, '需滿足治療鍵／旗標 requireAllKeys'));
      const failMissing = parseList(str(trRow, '缺少則觸發 failIfMissingAny'));
      const windowMinutes = num(trRow, '時間窗（分鐘）');
      const windowHours = num(trRow, '時間窗（小時）');
      const plainRuleZh = str(trRow, '變化條件');

      if (
        requireAll.length === 0 &&
        failMissing.length === 0 &&
        windowMinutes === null &&
        windowHours === null
      ) {
        pushCaseIssue(
          'error',
          '病程變化 Case Transitions',
          trRow,
          '需滿足治療鍵／旗標 requireAllKeys',
          '只有純文字變化條件，缺機器觸發鍵（requireAllKeys／failIfMissingAny）或時間窗，不可猜測轉移條件與時間',
          trLabel,
        );
      }

      transitions.push({
        from,
        to,
        plainRuleZh,
        requireTreatmentAll: requireAll,
        failIfMissingAny: failMissing,
        ...(windowHours !== null ? { windowHours } : {}),
        ...(windowMinutes !== null ? { windowMinutes } : {}),
      });
    }

    // Lab drafts
    const caseLabRows = labsByCase.get(casePageId) ?? [];
    const labs: CasePackLabRow[] = [];
    const seenCaseLabKeys = new Set<string>();
    for (const labRow of caseLabRows) {
      const labPanel = str(labRow, '檢查／Panel');
      const labItem = str(labRow, '結果項目');
      const labLabel = labPanel || labItem ? `${labPanel}/${labItem}` : labRow.id;
      const panelRelIds = extractRelationIds(labRow['對應化驗']);
      const panelRow = panelRelIds[0] ? labCatalogByPageId.get(panelRelIds[0]) : undefined;
      const rowOrderId = str(labRow, '檢查 ID（待核對）');
      const catalogOrderId = panelRow ? str(panelRow, 'Order ID（待核對）') : '';

      if (panelRow && rowOrderId !== '' && catalogOrderId !== '' && rowOrderId !== catalogOrderId) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '檢查 ID（待核對）',
          `檢查 ID（${rowOrderId}）與目錄「對應化驗」的 Order ID（${catalogOrderId}）不一致`,
          labLabel,
        );
      }

      const testRef = rowOrderId || catalogOrderId;
      if (testRef === '') {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '檢查 ID（待核對）',
          '缺少有效的檢查 Order ID（對應化驗目錄亦未填入 Order ID）',
          labLabel,
        );
        continue;
      }

      const meta = investigationByCatalogId(testRef);
      if (!meta) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '檢查 ID（待核對）',
          `未知檢查 ID「${testRef}」（不在 order-catalog.json 或缺少對應 results.json）`,
          labLabel,
        );
        continue;
      }

      const analyteRelIds = extractRelationIds(labRow['對應分析子項']);
      const analyteRow = analyteRelIds[0] ? labCatalogByPageId.get(analyteRelIds[0]) : undefined;
      const relAnalyte = analyteRow ? str(analyteRow, '遊戲結果代碼 analyte') : '';
      const colAnalyte = str(labRow, '分析項代碼 analyte');
      if (relAnalyte !== '' && colAnalyte !== '' && relAnalyte !== colAnalyte) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '分析項代碼 analyte',
          `分析項代碼（${colAnalyte}）與對應分析子項（${relAnalyte}）不一致`,
          labLabel,
        );
      }
      const rawResultLabel = str(labRow, '結果項目').toLowerCase();
      const matchedFromAnyResult =
        rawResultLabel !== ''
          ? (refs.results
              .flatMap((r) => r.items)
              .find(
                (x) =>
                  x.id.toLowerCase() === rawResultLabel ||
                  x.label.toLowerCase() === rawResultLabel ||
                  (rawResultLabel === 'creatinine' && x.id === 'creat') ||
                  (rawResultLabel === 'sodium' && x.id === 'na') ||
                  (rawResultLabel === 'potassium' && x.id === 'k'),
              )?.id ?? '')
          : '';
      const analyte = colAnalyte || relAnalyte || matchedFromAnyResult;
      const value = num(labRow, '數值');
      const textResult = str(labRow, '文字結果');
      const stateKey = str(labRow, '病例狀態') || '*';
      const unit = str(labRow, '單位');
      const bandId = str(labRow, '數值等級 Band ID（選填）');
      const required = bool(labRow, '是否必須 required') ?? true;

      if (stateKey !== '*' && !statesByKey.has(stateKey)) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '病例狀態',
          `病例沒有狀態「${stateKey}」`,
          labLabel,
        );
      }

      if (value === null && textResult === '') {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '數值',
          '數值與文字結果皆空白，不可偽造正常數值',
          labLabel,
        );
        continue;
      }

      if (meta.kind === 'REPORT') {
        if (value !== null && textResult === '') {
          pushCaseIssue(
            'error',
            '病例項目｜草稿（化驗結果）',
            labRow,
            '數值',
            `${testRef}（${meta.resultId}）在遊戲 results.json 目前為 REPORT（文字報告），不支援 ANALYTE 數值輸出`,
            labLabel,
          );
        }
        continue;
      }

      if (analyte === '') {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '分析項代碼 analyte',
          '缺少分析項代碼 analyte',
          labLabel,
        );
        continue;
      }

      const item = resultById.get(meta.resultId)?.items.find((x) => x.id === analyte);
      if (!item) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '分析項代碼 analyte',
          `${testRef}（${meta.resultId}）不含項目「${analyte}」（不可跨 Panel 靜默改用其他檢查）`,
          labLabel,
        );
        continue;
      }

      if (unit !== '' && normalizeLabUnit(unit) !== normalizeLabUnit(item.unit)) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '單位',
          `單位「${unit}」與遊戲標準單位「${item.unit}」不符（不可靜默換算）`,
          labLabel,
        );
        continue;
      }

      const dupKey = `${meta.resultId}/${analyte}/${stateKey}`;
      if (seenCaseLabKeys.has(dupKey)) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（化驗結果）',
          labRow,
          '結果項目',
          `重複的化驗項目（${dupKey}）`,
          labLabel,
        );
        continue;
      }
      seenCaseLabKeys.add(dupKey);

      labs.push({
        testRef: meta.catalogId,
        resultId: meta.resultId,
        required,
        stateKey,
        analyte,
        ...(bandId !== '' ? { bandId } : {}),
        value,
        unit: item.unit,
      });
    }

    // Radiology drafts
    const caseRadRows = radsByCase.get(casePageId) ?? [];
    const radiology: CasePackRadiology[] = [];
    const seenCaseRadKeys = new Set<string>();
    for (const radRow of caseRadRows) {
      const radLabel = str(radRow, '檢查名稱') || radRow.id;
      const radRelIds = extractRelationIds(radRow['對應檢查']);
      const radCatRow = radRelIds[0] ? radioCatalogByPageId.get(radRelIds[0]) : undefined;
      const rowStudyId = str(radRow, '檢查 ID（待核對）');
      const catOrderId = radCatRow ? str(radCatRow, 'Order ID（待核對）') : '';

      if (radCatRow && rowStudyId !== '' && catOrderId !== '' && rowStudyId !== catOrderId) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（影像報告）',
          radRow,
          '檢查 ID（待核對）',
          `檢查 ID（${rowStudyId}）與目錄「對應檢查」的 Order ID（${catOrderId}）不一致`,
          radLabel,
        );
      }

      const studyRef = rowStudyId || catOrderId;
      if (studyRef === '') {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（影像報告）',
          radRow,
          '檢查 ID（待核對）',
          '檢查 ID（待核對）空白，不可猜測（須先在遊戲 order-catalog.json 確認或補齊對應檢查）',
          radLabel,
        );
        continue;
      }

      const meta = investigationByCatalogId(studyRef);
      if (!meta) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（影像報告）',
          radRow,
          '檢查 ID（待核對）',
          `未知影像檢查 ID「${studyRef}」（不在 order-catalog.json）`,
          radLabel,
        );
        continue;
      }

      if (radLabel.includes('立位') && studyRef === 'img.cxr' && orderById.has('img.cxr.erect')) {
        pushCaseIssue(
          'warning',
          '病例項目｜草稿（影像報告）',
          radRow,
          '檢查 ID（待核對）',
          '檢查名稱註明「立位」但 ID 為 img.cxr；遊戲另有 img.cxr.erect，請臨床確認',
          radLabel,
        );
      }

      const reportText = str(radRow, '報告內容');
      if (reportText === '') {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（影像報告）',
          radRow,
          '報告內容',
          '報告內容空白，不可偽造正常報告',
          radLabel,
        );
        continue;
      }

      const stateKey = str(radRow, '病例狀態') || '*';
      if (stateKey !== '*' && !statesByKey.has(stateKey)) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（影像報告）',
          radRow,
          '病例狀態',
          `病例沒有狀態「${stateKey}」`,
          radLabel,
        );
      }

      const dupKey = `${meta.resultId}/${stateKey}`;
      if (seenCaseRadKeys.has(dupKey)) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（影像報告）',
          radRow,
          '檢查 ID（待核對）',
          `重複的影像報告（${dupKey}）`,
          radLabel,
        );
        continue;
      }
      seenCaseRadKeys.add(dupKey);

      radiology.push({
        studyRef: meta.catalogId,
        resultId: meta.resultId,
        required: bool(radRow, '是否必須 required') ?? true,
        stateKey,
        textReport: reportText,
      });
    }

    // Drug / fluid drafts
    const caseDrugRows = drugsByCase.get(casePageId) ?? [];
    const fluids: CasePackFluid[] = [];
    for (const drugRow of caseDrugRows) {
      const drugLabel = str(drugRow, '藥物／方案') || str(drugRow, '藥物／輸液名稱') || drugRow.id;
      const reminder = str(drugRow, '附加說明／未拆分醫囑提醒');
      const note = str(drugRow, '來源及備註');
      const doseText = str(drugRow, '劑量及單位');
      if (isCompositeUnsplitOrder(drugLabel, `${note} ${doseText}`, reminder)) {
        pushCaseIssue(
          'error',
          '病例項目｜草稿（藥物及輸液方案）',
          drugRow,
          '附加說明／未拆分醫囑提醒',
          `複合或未拆分醫囑「${drugLabel}」尚未獨立拆分（不可自動拆分或改寫為純生理食鹽水）`,
          drugLabel,
        );
        continue;
      }

      const linkedDrugIds = extractRelationIds(drugRow['對應藥物／輸液']);
      const linkedCatalog = linkedDrugIds[0]
        ? drugCatalogByPageId.get(linkedDrugIds[0])
        : undefined;
      if (linkedCatalog && mapReviewStatus(str(linkedCatalog, '審核狀態')) !== 'REVIEWED') {
        if (isRowMarkedActive(drugRow)) {
          pushCaseIssue(
            'error',
            '病例項目｜草稿（藥物及輸液方案）',
            drugRow,
            '遊戲啟用狀態',
            '對應藥物目錄仍為待臨床審核，不可設為 ACTIVE',
            drugLabel,
          );
        }
      }

      const planType = str(drugRow, '方案類型') || str(drugRow, '類別');
      if (planType === '輸液 Fluid' || str(drugRow, '溶液代碼 solutionRef') !== '') {
        const solutionRef = normalizeFluidSolutionRef(
          str(drugRow, '溶液代碼 solutionRef') || drugLabel,
        );
        const volumeMl = num(drugRow, '數值劑量／容量');
        const unit = str(drugRow, '標準劑量單位');
        if (volumeMl === null || volumeMl <= 0) {
          pushCaseIssue(
            'error',
            '病例項目｜草稿（藥物及輸液方案）',
            drugRow,
            '數值劑量／容量',
            '輸液方案必須填入大於 0 的容量數值',
            drugLabel,
          );
          continue;
        }
        if (unit !== 'mL') {
          pushCaseIssue(
            'error',
            '病例項目｜草稿（藥物及輸液方案）',
            drugRow,
            '標準劑量單位',
            `輸液單位應為 mL（收到「${unit || '(空)'}」）`,
            drugLabel,
          );
          continue;
        }
        fluids.push({
          solutionRef,
          route: mapRoute(str(drugRow, '途徑') || 'IV'),
          volumeMl,
          frequencyOrBolus: str(drugRow, '頻次／速度') || str(drugRow, '頻率／療程') || 'bolus',
          displayLine: str(drugRow, '方案詳細說明') || drugLabel,
          attainmentKey: str(drugRow, '達標鍵 attainmentKey') || 'fluid_complete',
        });
      }
    }

    // Only emit a CasePack output if this case had zero errors
    const hasCaseError = issues.slice(caseIssueStart).some((item) => item.severity === 'error');
    if (!hasCaseError && caseId !== '' && initialStateKey !== '') {
      const pack: CasePack = {
        packVersion: 1,
        reviewStatus: reviewStatus === 'REVIEWED' ? 'REVIEWED' : 'DRAFT',
        caseId,
        wardCode: wards[0] ?? 'SRG',
        diagnosis: {
          id: diagnosisId,
          nameZh: diagnosisNameZh || diagnosisNameEn,
          nameEn: diagnosisNameEn || diagnosisNameZh,
          searchTerms,
        },
        patient: {
          codeStatus: codeStatusRaw as 'FULL' | 'DNR',
          complexity: complexityRaw as 'SIMPLE' | 'COMPLEX' | 'SCENARIO',
          ...(difficultyRaw !== ''
            ? { difficulty: difficultyRaw as 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' }
            : {}),
          ...(ageMin !== null ? { ageMin } : {}),
          ...(ageMax !== null ? { ageMax } : {}),
          ...(sexConstraint ? { sexConstraint } : {}),
          complaint,
          allergies: parseList(str(caseRow, '過敏史')),
          symptomsInitial: statesByKey.get(initialStateKey)?.symptoms ?? [],
          pastHistory: parseList(str(caseRow, '既往史')),
          bindPatientName: false,
        },
        course: {
          initialState: initialStateKey,
          states: [...statesByKey.values()],
          transitions,
        },
        labs,
        radiology,
        treatment: {
          oxygen: {
            deviceId: 'nc',
            flowLmin: 2,
            spo2TargetId: 'standard_94_98',
            attainmentKey: 'oxygen_complete',
          },
          fluids,
          antibiotics: {
            setting: 'inpatient_ward_non_severe',
            attainmentKey: 'abx_ward_regimen',
            match: 'ANY_REGIMEN',
            regimens: [],
            allergyDoNotBlock: true,
            allergyPenicillinClasses: ['penicillin'],
          },
        },
        rounds: [],
        notesForMerge: str(caseRow, '來源及備註'),
      };

      const compiled = compileCasePackResults(pack, { results: refs.results });
      convertedCases.push({
        caseId,
        pageId: caseRow.id,
        pack,
        csvBundle: casePackToCsvBundle(pack),
        caseResults: compiled.rows,
        compileIssues: compiled.issues,
      });
    }
  }

  // Round Questions validation & conversion (supports both UPDATE_EXISTING and CREATE_NEW)
  for (const roundRow of snapshot.rounds) {
    const qText = str(roundRow, '巡房問題') || roundRow.id;
    const opType = str(roundRow, '題目操作類型');
    const topicId = str(roundRow, '遊戲題目 ID（待核對）');
    const reviewStatus = mapReviewStatus(str(roundRow, '審核狀態'));

    if (isRowMarkedActive(roundRow) && reviewStatus !== 'REVIEWED') {
      issues.push({
        severity: 'error',
        sourceDb: '巡房題 Round Questions',
        pageId: roundRow.id,
        pageUrl: roundRow.url,
        label: qText,
        field: '遊戲啟用狀態',
        reason: '審核狀態仍為待臨床審核，不可設為 ACTIVE',
      });
    }

    const newRelIds = extractRelationIds(roundRow['病例（雙向）']);
    const legacyRelIds = extractRelationIds(roundRow['舊病例關聯（保留）']);
    if (
      newRelIds.length > 0 &&
      legacyRelIds.length > 0 &&
      newRelIds.join('|') !== legacyRelIds.join('|')
    ) {
      issues.push({
        severity: 'error',
        sourceDb: '巡房題 Round Questions',
        pageId: roundRow.id,
        pageUrl: roundRow.url,
        label: qText,
        field: '病例（雙向）',
        reason: '病例（雙向）與舊病例關聯（保留）指向不同病例，請先對齊',
      });
    }
    const linkedCasePageId = newRelIds[0] ?? legacyRelIds[0];
    const linkedCase = linkedCasePageId ? caseByPageId.get(linkedCasePageId) : undefined;
    const linkedCaseId = linkedCase ? str(linkedCase, '病例 ID / caseId') : '';
    const linkedDiagnosisId = linkedCase ? str(linkedCase, '診斷 ID') : '';

    if (opType === '' || opType === '待確認') {
      issues.push({
        severity: 'error',
        sourceDb: '巡房題 Round Questions',
        pageId: roundRow.id,
        pageUrl: roundRow.url,
        label: qText,
        field: '題目操作類型',
        reason: '必須明確選擇「修改已有題目（必須填遊戲題目 ID）」或「新增診斷／病例題目」',
      });
      continue;
    }

    if (opType.startsWith('修改已有題目')) {
      if (topicId === '') {
        issues.push({
          severity: 'error',
          sourceDb: '巡房題 Round Questions',
          pageId: roundRow.id,
          pageUrl: roundRow.url,
          label: qText,
          field: '遊戲題目 ID（待核對）',
          reason: '修改已有題目時必須填寫遊戲題目 ID（不可為空）',
        });
        continue;
      }
      const existing = existingTopicById.get(topicId);
      if (!existing) {
        issues.push({
          severity: 'error',
          sourceDb: '巡房題 Round Questions',
          pageId: roundRow.id,
          pageUrl: roundRow.url,
          label: qText,
          field: '遊戲題目 ID（待核對）',
          reason: `未知遊戲題目 ID「${topicId}」（不在 rounds-topics.json）`,
        });
        continue;
      }
      const nextFacts = existing.keyFacts.map((fact, idx) => {
        const n = String(idx + 1);
        const fText = str(roundRow, `答案要點 ${n}`);
        const fKeywords = parseList(str(roundRow, `要點 ${n} 關鍵字`));
        return {
          id: fact.id,
          text: fText !== '' ? fText : fact.text,
          ...(fKeywords.length > 0
            ? { keywords: fKeywords }
            : fact.keywords
              ? { keywords: fact.keywords }
              : {}),
        };
      });
      const catRaw = str(roundRow, '題目分類');
      const cat = catRaw === '' ? existing.category : mapRoundCategory(catRaw);
      if (!cat) {
        issues.push({
          severity: 'error',
          sourceDb: '巡房題 Round Questions',
          pageId: roundRow.id,
          pageUrl: roundRow.url,
          label: qText,
          field: '題目分類',
          reason: `無效題目分類「${catRaw}」（必須為 ${ROUND_CATEGORIES.join(' / ')}）`,
        });
        continue;
      }
      const focus = str(roundRow, '題目焦點 focus') || existing.focus;
      const hints = parseList(str(roundRow, '提示'));
      const candidate: Record<string, unknown> = {
        ...existing,
        category: cat,
        focus,
        keyFacts: nextFacts,
        ...(str(roundRow, '巡房問題') !== '' ? { question: str(roundRow, '巡房問題') } : {}),
        ...(hints.length > 0 ? { hints } : {}),
        reviewStatus,
        ...(str(roundRow, '來源及備註') !== '' ? { note: str(roundRow, '來源及備註') } : {}),
      };
      const parsed = roundTopicSchema.safeParse(candidate);
      if (!parsed.success) {
        issues.push({
          severity: 'error',
          sourceDb: '巡房題 Round Questions',
          pageId: roundRow.id,
          pageUrl: roundRow.url,
          label: qText,
          field: 'schema',
          reason: parsed.error.issues.map((i) => i.message).join('；'),
        });
        continue;
      }
      roundCandidates.push({ mode: 'UPDATE_EXISTING', pageId: roundRow.id, topic: candidate });
      continue;
    }

    // CREATE_NEW
    const diagId = str(roundRow, '適用診斷 ID') || linkedDiagnosisId;
    const catRaw = str(roundRow, '題目分類');
    const cat = mapRoundCategory(catRaw);
    const focus = str(roundRow, '題目焦點 focus');
    const hints = parseList(str(roundRow, '提示'));
    const factInputs = [1, 2, 3]
      .map((n) => ({
        id: `f${String(n)}`,
        text: str(roundRow, `答案要點 ${String(n)}`),
        keywords: parseList(str(roundRow, `要點 ${String(n)} 關鍵字`)),
      }))
      .filter((f) => f.text !== '');

    const roundErrorsBefore = issues.length;
    const failRound = (field: string, reason: string): void => {
      issues.push({
        severity: 'error',
        sourceDb: '巡房題 Round Questions',
        pageId: roundRow.id,
        pageUrl: roundRow.url,
        label: qText,
        field,
        reason,
      });
    };

    if (diagId === '')
      failRound('適用診斷 ID', '新增巡房題必須填寫適用診斷 ID（或連結已有診斷 ID 之病例）');
    if (!cat)
      failRound(
        '題目分類',
        `無效或空白題目分類「${catRaw}」（必須為 HISTORY / PATHOLOGY / PHARMACOLOGY）`,
      );
    if (focus === '') failRound('題目焦點 focus', '新增巡房題必須填寫題目焦點 focus');
    if (factInputs.length < 2) {
      failRound(
        '答案要點 1',
        `新增巡房題至少須填寫 2 個結構化答案要點（目前只有 ${String(factInputs.length)} 個）`,
      );
    }

    if (issues.length > roundErrorsBefore || !cat) continue;

    const generatedId =
      topicId !== ''
        ? topicId
        : `${linkedCaseId || diagId}-${cat.toLowerCase()}-${normalizePageId(roundRow.id).slice(0, 8)}`;

    if (existingTopicById.has(generatedId)) {
      failRound(
        '遊戲題目 ID（待核對）',
        `題目 ID「${generatedId}」已存在；若要修改請改選「修改已有題目」`,
      );
      continue;
    }

    const candidate: Record<string, unknown> = {
      id: generatedId,
      diagnosisId: diagId,
      ...(linkedCaseId !== '' ? { caseTemplateId: linkedCaseId } : {}),
      category: cat,
      focus,
      keyFacts: factInputs.map((f) => ({
        id: f.id,
        text: f.text,
        ...(f.keywords.length > 0 ? { keywords: f.keywords } : {}),
      })),
      ...(str(roundRow, '巡房問題') !== '' ? { question: str(roundRow, '巡房問題') } : {}),
      ...(hints.length > 0 ? { hints } : {}),
      reviewStatus,
      note: str(roundRow, '來源及備註') || 'Notion 草稿匯入，待臨床審核。',
    };

    const parsed = roundTopicSchema.safeParse(candidate);
    if (!parsed.success) {
      failRound('schema', parsed.error.issues.map((i) => i.message).join('；'));
      continue;
    }
    roundCandidates.push({ mode: 'CREATE_NEW', pageId: roundRow.id, topic: candidate });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const summary = [
    `Notion 驗證摘要：錯誤 ${String(errorCount)} 筆、警告 ${String(warningCount)} 筆`,
    `可轉換病例：${String(convertedCases.length)} / ${String(snapshot.cases.length)}；可轉換巡房題：${String(roundCandidates.length)} / ${String(snapshot.rounds.length)}`,
  ];

  return { issues, convertedCases, roundCandidates, summary };
}

export function formatNotionIssue(issue: NotionIssue): string {
  const tag = issue.severity === 'error' ? 'ERROR' : 'WARN ';
  const who = issue.label ? `${issue.label} (${issue.pageId})` : issue.pageId;
  return `[${tag}] ${issue.sourceDb} | ${who} | ${issue.field}: ${issue.reason}`;
}

function readRowsFile(path: string): NotionRow[] {
  if (!existsSync(path)) {
    throw new Error(`找不到 Notion 快照檔案：${path}`);
  }
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (Array.isArray(parsed)) return parsed as NotionRow[];
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    Array.isArray((parsed as { results?: unknown }).results)
  ) {
    return (parsed as { results: NotionRow[] }).results;
  }
  throw new Error(`快照檔案格式不符（預期陣列或 { results: [...] }）：${path}`);
}

export const CASE_ITEMS_DB_NAME = '病例項目｜草稿';
export const CASE_ITEMS_SNAPSHOT_FILE = '13_case_items.json';
export const CASE_ITEM_TYPE_LAB = '化驗結果';
export const CASE_ITEM_TYPE_RADIOLOGY = '影像報告';
export const CASE_ITEM_TYPE_DRUG = '藥物及輸液方案';

export interface SplitCaseItemsResult {
  readonly labDrafts: readonly NotionRow[];
  readonly radiologyDrafts: readonly NotionRow[];
  readonly drugFluidDrafts: readonly NotionRow[];
  readonly issues: readonly NotionIssue[];
}

/**
 * 將合併後的「病例項目｜草稿」資料庫列，按「項目類型」拆回化驗／影像／藥物三組，
 * 並補上舊欄位名稱（結果項目／檢查名稱／藥物／輸液名稱），令後續驗證與轉換邏輯不變。
 * 項目類型空白或不認識的列不會被猜測歸類，只會回報錯誤。
 */
export function splitCaseItems(rows: readonly NotionRow[]): SplitCaseItemsResult {
  const labDrafts: NotionRow[] = [];
  const radiologyDrafts: NotionRow[] = [];
  const drugFluidDrafts: NotionRow[] = [];
  const issues: NotionIssue[] = [];

  for (const row of rows) {
    const type = str(row, '項目類型');
    const title = str(row, '項目名稱');
    const withTitle = (legacyKey: string): NotionRow =>
      str(row, legacyKey) === '' && title !== '' ? { ...row, [legacyKey]: title } : row;

    if (type === CASE_ITEM_TYPE_LAB) {
      labDrafts.push(withTitle('結果項目'));
    } else if (type === CASE_ITEM_TYPE_RADIOLOGY) {
      radiologyDrafts.push(withTitle('檢查名稱'));
    } else if (type === CASE_ITEM_TYPE_DRUG) {
      drugFluidDrafts.push(withTitle('藥物／輸液名稱'));
    } else {
      issues.push({
        severity: 'error',
        sourceDb: CASE_ITEMS_DB_NAME,
        pageId: row.id,
        pageUrl: row.url,
        label: title !== '' ? title : undefined,
        field: '項目類型',
        reason:
          type === ''
            ? `項目類型空白；必須是「${CASE_ITEM_TYPE_LAB}」、「${CASE_ITEM_TYPE_RADIOLOGY}」或「${CASE_ITEM_TYPE_DRUG}」`
            : `項目類型「${type}」不是有效選項；此列不會被轉換`,
      });
    }
  }

  return { labDrafts, radiologyDrafts, drugFluidDrafts, issues };
}

export function loadSnapshotFromDir(dir: string): NotionSnapshotBundle {
  const common = {
    cases: readRowsFile(join(dir, '02_case_scenarios.json')),
    rounds: readRowsFile(join(dir, '03_round_questions.json')),
    states: readRowsFile(join(dir, '06_case_states.json')),
    transitions: readRowsFile(join(dir, '07_case_transitions.json')),
    drugCatalog: readRowsFile(join(dir, '09_drug_catalog.json')),
    labCatalog: readRowsFile(join(dir, '10_lab_catalog.json')),
    radioCatalog: readRowsFile(join(dir, '11_radio_catalog.json')),
  };

  const unifiedPath = join(dir, CASE_ITEMS_SNAPSHOT_FILE);
  if (existsSync(unifiedPath)) {
    const split = splitCaseItems(readRowsFile(unifiedPath));
    return {
      ...common,
      labDrafts: split.labDrafts,
      radiologyDrafts: split.radiologyDrafts,
      drugFluidDrafts: split.drugFluidDrafts,
      loadIssues: split.issues,
    };
  }

  return {
    ...common,
    radiologyDrafts: readRowsFile(join(dir, '04_case_radiology_drafts.json')),
    drugFluidDrafts: readRowsFile(join(dir, '05_case_drug_fluid_regimens_drafts.json')),
    labDrafts: readRowsFile(join(dir, '08_case_lab_results_drafts.json')),
  };
}

export function loadGameReferenceData(dataDir: string): GameReferenceData {
  const readJson = (file: string): unknown => JSON.parse(readFileSync(join(dataDir, file), 'utf8'));
  return {
    orderCatalog: readJson('order-catalog.json') as GameReferenceData['orderCatalog'],
    results: readJson('results.json') as GameReferenceData['results'],
    formulary: readJson('formulary.json') as GameReferenceData['formulary'],
    rhythms: readJson('rhythms.json') as GameReferenceData['rhythms'],
    aclsTransitions: readJson('acls-transitions.json') as GameReferenceData['aclsTransitions'],
    caseTemplates: readJson('case-templates.json') as GameReferenceData['caseTemplates'],
    roundsTopics: readJson('rounds-topics.json') as GameReferenceData['roundsTopics'],
  };
}

export interface WriteOutputsOptions {
  readonly outDir: string;
  readonly backupDir: string;
  readonly dryRun: boolean;
}

export function writeConvertedNotionOutputs(
  plan: NotionSyncPlan,
  options: WriteOutputsOptions,
  log: (line: string) => void = console.log,
): boolean {
  const errors = plan.issues.filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    log(`❌ 尚有 ${String(errors.length)} 筆錯誤，拒絕寫入任何輸出檔。`);
    return false;
  }

  const stamp = new Date().toISOString().replace(/[:.]/gu, '-');
  const writeAtomicWithBackup = (targetPath: string, content: string): void => {
    if (options.dryRun) {
      log(`🔍 dry-run：預計寫入 ${targetPath}`);
      return;
    }
    if (existsSync(targetPath)) {
      const backupPath = join(options.backupDir, stamp, basename(targetPath));
      mkdirSync(dirname(backupPath), { recursive: true });
      copyFileSync(targetPath, backupPath);
      log(`🗄️ 已備份舊檔 → ${backupPath}`);
    }
    mkdirSync(dirname(targetPath), { recursive: true });
    const tmp = `${targetPath}.tmp-${String(process.pid)}`;
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, targetPath);
    log(`✅ 已寫入 ${targetPath}`);
  };

  for (const converted of plan.convertedCases) {
    const caseDir = join(options.outDir, 'cases', converted.caseId);
    writeAtomicWithBackup(join(caseDir, 'case-pack.json'), casePackToJson(converted.pack));
    for (const [csvName, csvBody] of Object.entries(converted.csvBundle)) {
      writeAtomicWithBackup(join(caseDir, 'csv', csvName), `\uFEFF${csvBody}`);
    }
    writeAtomicWithBackup(
      join(caseDir, 'case-results.candidate.json'),
      `${JSON.stringify(converted.caseResults, null, 2)}\n`,
    );
  }

  if (plan.roundCandidates.length > 0) {
    writeAtomicWithBackup(
      join(options.outDir, 'rounds-candidates.json'),
      `${JSON.stringify(plan.roundCandidates, null, 2)}\n`,
    );
  }

  return true;
}
