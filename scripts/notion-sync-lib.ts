/**
 * Notion 工作區快照 → 驗證與候選內容轉換（純函式計畫 + 檔案 I/O）。
 *
 * 快照＝Notion 資料庫查詢結果（每個資料庫一個 JSON 陣列，列內以欄位名稱為 key）：
 *   02_case_scenarios.json  病例 Case Scenarios（四個病程階段全部在同一列）
 *   03_round_questions.json 巡房題 Round Questions（四選一選擇題）
 *   09_drug_catalog.json    Drug｜藥物及輸液目錄
 *   10_lab_catalog.json     Lab｜化驗檢查目錄
 *   11_radio_catalog.json   Radio｜影像及其他檢查目錄
 *
 * 安全不變量：
 * - 三態嚴格分離：審核狀態、技術驗證狀態、遊戲啟用狀態各自獨立；待臨床審核項目絕不自動升格。
 * - Notion 草稿不含遊戲 id（遊戲 id 於所有 Notion 草稿完成後在遊戲程式碼內建立），
 *   所以輸出係「以名稱為本」嘅候選檔，唔會直接覆寫 src/content/data。
 * - 缺值、單位不符、對應不到目錄、5H5T 設定不完整等，一律精確回報來源資料庫、Page ID、欄位及原因，
 *   絕不猜測或偽造正常結果。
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
import { isWardCode } from '../src/content/wards';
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
  readonly id?: string;
  readonly url?: string;
  readonly [key: string]: unknown;
}

export interface NotionSnapshotBundle {
  readonly cases: readonly NotionRow[];
  readonly rounds: readonly NotionRow[];
  readonly drugCatalog: readonly NotionRow[];
  readonly labCatalog: readonly NotionRow[];
  readonly radioCatalog: readonly NotionRow[];
  readonly actionCatalog: readonly NotionRow[];
}

export interface GameReferenceData {
  readonly rhythms: Tables['rhythms'];
  readonly aclsTransitions: Tables['acls-transitions'];
}

export type PhaseId = 'INITIAL' | 'STABILISING' | 'STABLE' | 'WORSE';
export type VitalKey = 'sbp' | 'dbp' | 'hr' | 'rr' | 'spo2' | 'temp';
export type CatalogKind = 'DRUG' | 'LAB' | 'RADIO' | 'ACTION';

export interface VitalRange {
  readonly min: number | null;
  readonly max: number | null;
}

export interface CatalogMatch {
  readonly kind: CatalogKind;
  readonly name: string;
  readonly pageId: string;
}

export interface ActionDose {
  readonly value: number;
  readonly unit: string;
}

export interface ActionCandidate {
  readonly text: string;
  /** 提及之後的文字，例如劑量及途徑（「500 mL IV」）。 */
  readonly detail: string;
  /** true＝用 Notion @ 提及目錄頁面（以頁面 id 精確對應）；false＝只靠名稱估計。 */
  readonly viaMention: boolean;
  readonly catalog: readonly CatalogMatch[];
  readonly dose: ActionDose | null;
  readonly route: string;
  /** 藥物處理的頻次（STAT、Q8H 等）；沒有或不是藥物時為空字串。 */
  readonly frequency: string;
  /** Action 目錄「參數單位」所要求的數值（例如 Fluid restriction 1.5 L/day）。 */
  readonly param: ActionParam | null;
}

export interface ActionParam {
  /** 作者原文的數值及單位。 */
  readonly value: number;
  readonly unit: string;
  /** 單位屬可換算家族（例如 L/day）時，換算後的標準數值及單位；不可換算時為 null。 */
  readonly normalized: { readonly value: number; readonly unit: string } | null;
}

export interface LabValueCandidate {
  readonly text: string;
  readonly name: string;
  readonly value: number | null;
  readonly unit: string;
  readonly panel: string;
  readonly catalog: CatalogMatch | null;
}

export interface ImagingCandidate {
  readonly text: string;
  readonly name: string;
  readonly report: string;
  readonly catalog: CatalogMatch | null;
}

export interface PhaseCandidate {
  readonly phase: PhaseId;
  readonly vitals: Readonly<Record<VitalKey, VitalRange>>;
  readonly rhythm: string;
  readonly avpu: string;
  readonly pain: number | null;
  readonly symptoms: readonly string[];
  /** 「X｜化驗項目」關聯欄選取的化驗（遊戲要執行的檢查）。 */
  readonly labTests: readonly CatalogMatch[];
  readonly labs: readonly LabValueCandidate[];
  /** 「X｜影像項目」關聯欄選取的影像／檢查。 */
  readonly imagingTests: readonly CatalogMatch[];
  readonly imaging: readonly ImagingCandidate[];
  readonly criticalActions: readonly ActionCandidate[];
  readonly optionalActions: readonly ActionCandidate[];
}

export interface CauseMonitorSummary {
  readonly causeId: string;
  readonly kind: 'VITAL' | 'LAB';
  readonly key: string;
  readonly direction: 'BELOW' | 'ABOVE';
  readonly threshold: number;
  readonly unit: string;
}

export interface CaseCandidate {
  readonly pageId: string;
  readonly caseNumber: number | null;
  readonly name: string;
  readonly wards: readonly string[];
  readonly patient: {
    readonly ageMin: number | null;
    readonly ageMax: number | null;
    readonly sexConstraint: 'M' | 'F' | null;
    readonly complaint: string;
    readonly pastHistory: string;
    readonly codeStatus: string;
    readonly difficulty: string;
  };
  readonly diagnosis: {
    readonly nameZh: string;
    readonly nameEn: string;
    readonly searchTerms: readonly string[];
  };
  readonly criticalDeadlineHours: number | null;
  readonly codeBlue: {
    readonly reversibleCauseIds: readonly string[];
    readonly worseToArrestMin: number | null;
    readonly monitors: readonly CauseMonitorSummary[];
  };
  readonly deathCause: string;
  readonly phases: Readonly<Record<PhaseId, PhaseCandidate>>;
  readonly status: {
    readonly review: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
    readonly technical: string;
    readonly activation: 'INACTIVE' | 'ACTIVE';
  };
  readonly note: string;
}

export interface RoundCandidate {
  readonly pageId: string;
  readonly questionNumber: number | null;
  readonly category: 'HISTORY' | 'PATHOLOGY' | 'PHARMACOLOGY' | null;
  readonly question: string;
  readonly options: Readonly<Record<'A' | 'B' | 'C' | 'D', string>>;
  readonly correct: 'A' | 'B' | 'C' | 'D';
  readonly explanation: string;
  readonly status: {
    readonly technical: string;
    readonly activation: 'INACTIVE' | 'ACTIVE';
  };
}

export interface LabCatalogCandidate {
  readonly pageId: string;
  readonly name: string;
  readonly category: string;
  readonly unit: string;
  /** 目錄標明此項目沒有單位（例如 INR、pH）。 */
  readonly noUnit: boolean;
  readonly refLow: number | null;
  readonly refHigh: number | null;
  readonly panelOf: readonly string[];
  readonly review: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
  readonly activation: 'INACTIVE' | 'ACTIVE';
}

export interface RadioCatalogCandidate {
  readonly pageId: string;
  readonly name: string;
  readonly category: string;
  readonly bodyPart: string;
  readonly contrast: string;
  readonly review: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
  readonly activation: 'INACTIVE' | 'ACTIVE';
}

export type ActionMode = 'ONE_OFF' | 'STATE' | 'MONITOR' | 'READING' | 'RESUS_STEP';
export type ActionExecutor = 'NURSE' | 'SUBORDINATE' | 'PLAYER';

export interface ActionCatalogCandidate {
  readonly pageId: string;
  readonly name: string;
  readonly category: string;
  /** 遊戲內作用方式；未填為 null。 */
  readonly mode: ActionMode | null;
  readonly executors: readonly ActionExecutor[];
  /** 同一群組內同一時間只可有一項生效；空字串＝不互斥。 */
  readonly mutexGroup: string;
  readonly durationMinutes: number | null;
  /** 需要填數值的處理之單位（例如 L/day）；空字串＝不需數值。 */
  readonly paramUnit: string;
  readonly paramMin: number | null;
  readonly paramMax: number | null;
  readonly effect: string;
  readonly review: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
  readonly activation: 'INACTIVE' | 'ACTIVE';
}

export interface DrugCatalogCandidate {
  readonly pageId: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly classes: readonly string[];
  readonly allergyClasses: readonly string[];
  readonly routes: readonly string[];
  readonly doseUnit: string;
  readonly doseMin: number | null;
  readonly doseMax: number | null;
  readonly warnings: string;
  readonly review: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
  readonly activation: 'INACTIVE' | 'ACTIVE';
}

export interface NotionSyncPlan {
  readonly issues: readonly NotionIssue[];
  readonly cases: readonly CaseCandidate[];
  readonly rounds: readonly RoundCandidate[];
  readonly labs: readonly LabCatalogCandidate[];
  readonly radios: readonly RadioCatalogCandidate[];
  readonly drugs: readonly DrugCatalogCandidate[];
  readonly actions: readonly ActionCatalogCandidate[];
  readonly summary: readonly string[];
}

const DB_CASES = '病例 Case Scenarios';
const DB_ROUNDS = '巡房題 Round Questions';
const DB_LAB = 'Lab｜化驗檢查目錄';
const DB_RADIO = 'Radio｜影像及其他檢查目錄';
const DB_DRUG = 'Drug｜藥物及輸液目錄';
const DB_ACTION = 'Action｜處理及護理目錄';

export const PHASES: readonly {
  readonly id: PhaseId;
  readonly prefix: string;
  readonly criticalField: string;
}[] = [
  { id: 'INITIAL', prefix: '初始', criticalField: '初始｜關鍵處理（→治療中）' },
  { id: 'STABILISING', prefix: '治療中', criticalField: '治療中｜關鍵處理（→穩定）' },
  { id: 'STABLE', prefix: '穩定', criticalField: '穩定｜關鍵處理（維持穩定）' },
  { id: 'WORSE', prefix: '惡化', criticalField: '惡化｜關鍵處理（→穩定）' },
];

const VITALS: readonly {
  readonly key: VitalKey;
  readonly label: string;
  readonly lo: number;
  readonly hi: number;
}[] = [
  { key: 'sbp', label: 'SBP', lo: 0, hi: 300 },
  { key: 'dbp', label: 'DBP', lo: 0, hi: 200 },
  { key: 'hr', label: 'HR', lo: 0, hi: 300 },
  { key: 'rr', label: 'RR', lo: 0, hi: 80 },
  { key: 'spo2', label: 'SpO2', lo: 0, hi: 100 },
  { key: 'temp', label: '體溫', lo: 25, hi: 45 },
];

/** 病例「可逆病因 5H5T」選項 → 遊戲 acls-transitions 嘅 CAUSE id */
export const CAUSE_OPTION_TO_ID: Readonly<Record<string, string>> = {
  'H｜缺氧 Hypoxia': 'cause.hypoxia',
  'H｜血容不足 Hypovolaemia': 'cause.hypovolaemia',
  'H｜酸中毒 Hydrogen ion': 'cause.acidosis',
  'H｜高鉀 Hyperkalaemia': 'cause.hyperkalaemia',
  'H｜低鉀 Hypokalaemia': 'cause.hypokalaemia',
  'H｜低體溫 Hypothermia': 'cause.hypothermia',
  'T｜張力性氣胸 Tension pneumothorax': 'cause.tension-pneumothorax',
  'T｜心包填塞 Tamponade': 'cause.tamponade',
  'T｜中毒 Toxins': 'cause.toxins',
  'T｜冠狀動脈血栓 Thrombosis coronary': 'cause.thrombosis-coronary',
  'T｜肺栓塞 Thrombosis pulmonary': 'cause.thrombosis-pulmonary',
};

const LAB_UNIT_SYNONYMS: Readonly<Record<string, string>> = {
  '10^9/l': '×10⁹/l',
  'x10^9/l': '×10⁹/l',
  '×10^9/l': '×10⁹/l',
  '×10⁹/l': '×10⁹/l',
  'umol/l': 'µmol/l',
  'µmol/l': 'µmol/l',
  'μmol/l': 'µmol/l',
  kpa: 'kpa',
};

export function normalizeLabUnit(raw: string): string {
  const key = raw.trim().toLowerCase();
  return LAB_UNIT_SYNONYMS[key] ?? key;
}

export function normalizePageId(raw: string): string {
  const trimmed = raw.trim();
  const match =
    /([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/iu.exec(trimmed);
  if (!match?.[1]) return trimmed.toLowerCase();
  return match[1].replace(/-/gu, '').toLowerCase();
}

export function extractRelationIds(value: unknown): string[] {
  const clean = (items: readonly unknown[]): string[] =>
    items
      .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      .map(normalizePageId);
  if (Array.isArray(value)) return clean(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return clean(parsed);
      } catch {
        // 當作單一 id 處理
      }
    }
    return [normalizePageId(trimmed)];
  }
  return [];
}

export function rowId(row: NotionRow): string {
  return normalizePageId(row.id ?? row.url ?? '');
}

const MENTION_TAG = /<mention\s+url="([^"]+)"[^>]*?(?:\/>|>([^<]*)<\/mention>)/gu;

/** rows 模式用 `<br />` 表示換行，並以反斜線跳脫 Markdown 符號。 */
function unescapeRich(raw: string): string {
  return raw.replace(/<br\s*\/?>/giu, '\n').replace(/\\([\\_*~`[\]|])/gu, '$1');
}

/** 保留 `<mention>` 標籤的原文（用來讀取 @ 提及）。 */
function rawRich(row: NotionRow, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? unescapeRich(value).trim() : '';
}

/** 純文字：提及只留標籤文字。 */
export function str(row: NotionRow, key: string): string {
  return rawRich(row, key)
    .replace(MENTION_TAG, (_m, _url, label) => String(label ?? ''))
    .trim();
}

export function num(row: NotionRow, key: string): number | null {
  const value = row[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function checkbox(row: NotionRow, key: string): boolean {
  const value = row[key];
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string')
    return ['__yes__', 'true', 'yes'].includes(value.trim().toLowerCase());
  return false;
}

export function multiSelect(row: NotionRow, key: string): string[] {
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
        // 退回分隔符拆分
      }
    }
    return trimmed
      .split(/[|,、\n]/u)
      .map((item) => item.trim())
      .filter((item) => item !== '');
  }
  return [];
}

export function splitAliases(raw: string): string[] {
  return raw
    .split(/[|,、;；\n/]/u)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function mapReview(raw: string): 'PENDING_CLINICAL_REVIEW' | 'REVIEWED' {
  return raw.trim() === '臨床已審核' ? 'REVIEWED' : 'PENDING_CLINICAL_REVIEW';
}

export function mapActivation(raw: string): 'INACTIVE' | 'ACTIVE' {
  return raw.trim().startsWith('ACTIVE') ? 'ACTIVE' : 'INACTIVE';
}

function mapRoundCategory(raw: string): 'HISTORY' | 'PATHOLOGY' | 'PHARMACOLOGY' | null {
  const norm = raw.trim().toLowerCase();
  if (norm.includes('history') || norm.includes('病史')) return 'HISTORY';
  if (norm.includes('pathology') || norm.includes('病理')) return 'PATHOLOGY';
  if (norm.includes('pharmacology') || norm.includes('藥理')) return 'PHARMACOLOGY';
  return null;
}

export class IssueSink {
  readonly issues: NotionIssue[] = [];

  add(
    severity: NotionIssueSeverity,
    sourceDb: string,
    row: NotionRow,
    label: string,
    field: string,
    reason: string,
  ): void {
    this.issues.push({
      severity,
      sourceDb,
      pageId: rowId(row),
      pageUrl: row.url,
      label: label === '' ? undefined : label,
      field,
      reason,
    });
  }
}

/** 一行一項；去掉項目符號同編號。 */
export function parseLines(raw: string): string[] {
  return raw
    .split(/\r?\n/u)
    .map((line) => line.replace(/^\s*(?:[-•*·]|\d+[.)、])\s*/u, '').trim())
    .filter((line) => line !== '');
}

/** 症狀可以逐行，或用「、」分隔。 */
export function parseSymptoms(raw: string): string[] {
  return parseLines(raw)
    .flatMap((line) => line.split(/[、，,]/u))
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function normalizeName(raw: string): string {
  return raw.toLowerCase().replace(/[\s（）()[\]]+/gu, '');
}

interface CatalogEntry {
  readonly kind: CatalogKind;
  readonly name: string;
  readonly pageId: string;
  readonly keys: readonly string[];
  readonly unit: string;
  /** 化驗：所屬組合頁面 id */
  readonly panelOfIds?: readonly string[];
  readonly noUnit?: boolean;
  readonly action?: {
    readonly mutexGroup: string;
    readonly paramUnit: string;
    readonly paramMin: number | null;
    readonly paramMax: number | null;
  };
  readonly drug?: {
    readonly doseUnit: string;
    readonly doseMin: number | null;
    readonly doseMax: number | null;
    readonly routes: readonly string[];
  };
}

function buildCatalogIndex(snapshot: NotionSnapshotBundle): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  for (const row of snapshot.drugCatalog) {
    const name = str(row, '藥物／輸液名稱');
    if (name === '') continue;
    entries.push({
      kind: 'DRUG',
      name,
      pageId: rowId(row),
      keys: [name, ...splitAliases(str(row, '別名'))]
        .map(normalizeName)
        .filter((k) => k.length >= 2),
      unit: '',
      drug: {
        doseUnit: str(row, '劑量單位'),
        doseMin: num(row, '單次劑量下限'),
        doseMax: num(row, '單次劑量上限'),
        routes: multiSelect(row, '途徑'),
      },
    });
  }
  for (const row of snapshot.actionCatalog) {
    const name = str(row, '處理名稱');
    if (name === '') continue;
    entries.push({
      kind: 'ACTION',
      name,
      pageId: rowId(row),
      keys: [name].map(normalizeName).filter((k) => k.length >= 2),
      unit: '',
      action: {
        mutexGroup: str(row, '互斥群組'),
        paramUnit: str(row, '參數單位'),
        paramMin: num(row, '參數下限'),
        paramMax: num(row, '參數上限'),
      },
    });
  }
  for (const row of snapshot.labCatalog) {
    const name = str(row, '檢查名稱');
    if (name === '') continue;
    const bracket = /[（(]([^）)]+)[）)]/u.exec(name)?.[1];
    entries.push({
      kind: 'LAB',
      name,
      pageId: rowId(row),
      keys: [name, ...(bracket ? [bracket] : []), name.replace(/[（(][^）)]*[）)]/gu, '')]
        .map(normalizeName)
        .filter((k) => k.length >= 1),
      unit: str(row, '單位'),
      noUnit: checkbox(row, '無單位'),
      panelOfIds: extractRelationIds(row['所屬組合']),
    });
  }
  for (const row of snapshot.radioCatalog) {
    const name = str(row, '檢查名稱');
    if (name === '') continue;
    entries.push({
      kind: 'RADIO',
      name,
      pageId: rowId(row),
      keys: [name].map(normalizeName).filter((k) => k.length >= 2),
      unit: '',
    });
  }
  return entries;
}

function toMatch(entry: CatalogEntry): CatalogMatch {
  return { kind: entry.kind, name: entry.name, pageId: entry.pageId };
}

/** 動作句子入面出現嘅目錄名稱（取最長嘅匹配，同一類型最多一個）。 */
function matchActionToCatalog(text: string, index: readonly CatalogEntry[]): CatalogMatch[] {
  const normalized = normalizeName(text);
  const best = new Map<CatalogKind, { entry: CatalogEntry; length: number }>();
  for (const entry of index) {
    for (const key of entry.keys) {
      if (!normalized.includes(key)) continue;
      const current = best.get(entry.kind);
      if (!current || key.length > current.length)
        best.set(entry.kind, { entry, length: key.length });
    }
  }
  return [...best.values()].map((hit) => toMatch(hit.entry));
}

/** 化驗／影像結果名稱只接受與目錄名稱、別名或括號縮寫完全相同（不分大小寫及空白），不做模糊猜測。 */
function findCatalogByName(
  name: string,
  kind: CatalogKind,
  index: readonly CatalogEntry[],
): CatalogEntry | null {
  const key = normalizeName(name);
  if (key === '') return null;
  return index.find((e) => e.kind === kind && e.keys.includes(key)) ?? null;
}

const LAB_LINE = /^(.*?)(?:\s*[:：=]\s*|\s+)(-?\d+(?:\.\d+)?)\s*(.*)$/u;

function parseLabLine(
  text: string,
  index: readonly CatalogEntry[],
  report: (severity: NotionIssueSeverity, reason: string) => void,
): LabValueCandidate {
  const parsed = LAB_LINE.exec(text);
  if (!parsed?.[1] || parsed[1].trim() === '') {
    report(
      'warning',
      `化驗行「${text}」格式應為「項目 數值 單位」（例：K+ 6.8 mmol/L）；已當作文字描述保留`,
    );
    return { text, name: text, value: null, unit: '', panel: '', catalog: null };
  }
  const name = parsed[1].trim();
  const value = Number(parsed[2]);
  const tail = (parsed[3] ?? '').trim();
  const panelMatch = /[（(]([^）)]*)[）)]\s*$/u.exec(tail);
  const panel = panelMatch?.[1]?.trim() ?? '';
  const unit = (panelMatch ? tail.slice(0, panelMatch.index) : tail).trim();
  const entry = findCatalogByName(name, 'LAB', index);
  if (!entry) {
    report(
      'error',
      `化驗項目「${name}」與 Lab 目錄的檢查名稱不完全相同，不會模糊猜測；請改用目錄名稱或括號內縮寫`,
    );
    return { text, name, value, unit, panel, catalog: null };
  }
  if (unit !== '' && entry.noUnit === true) {
    report('warning', `化驗「${name}」在 Lab 目錄標明無單位，不應填寫單位「${unit}」`);
  }
  if (unit !== '' && entry.unit !== '' && normalizeLabUnit(unit) !== normalizeLabUnit(entry.unit)) {
    report('error', `化驗「${name}」單位「${unit}」與 Lab 目錄單位「${entry.unit}」不符`);
  }
  return {
    text,
    name,
    value,
    unit: unit !== '' ? unit : entry.unit,
    panel,
    catalog: toMatch(entry),
  };
}

function parseImagingLine(
  text: string,
  index: readonly CatalogEntry[],
  report: (severity: NotionIssueSeverity, reason: string) => void,
): ImagingCandidate {
  const split = /^(.*?)[:：]\s*(.*)$/u.exec(text);
  const name = (split?.[1] ?? text).trim();
  const reportText = (split?.[2] ?? '').trim();
  const entry = findCatalogByName(name, 'RADIO', index);
  if (!entry) {
    report(
      'error',
      `影像／檢查「${name}」與 Radio 目錄的檢查名稱不完全相同，不會模糊猜測；請改用目錄名稱`,
    );
  }
  if (reportText === '')
    report('error', `影像／檢查「${name}」未填報告內容（格式：檢查名稱：報告）`);
  return { text, name, report: reportText, catalog: entry ? toMatch(entry) : null };
}

const DOSE_UNITS: Readonly<Record<string, { unit: string; factor: number }>> = {
  mg: { unit: 'mg', factor: 1 },
  g: { unit: 'mg', factor: 1000 },
  microgram: { unit: 'microgram', factor: 1 },
  mcg: { unit: 'microgram', factor: 1 },
  µg: { unit: 'microgram', factor: 1 },
  ml: { unit: 'mL', factor: 1 },
  l: { unit: 'mL', factor: 1000 },
  mmol: { unit: 'mmol', factor: 1 },
  unit: { unit: 'unit', factor: 1 },
  units: { unit: 'unit', factor: 1 },
  iu: { unit: 'unit', factor: 1 },
};

const ROUTE_TOKENS: readonly string[] = ['IV infusion', 'IV', 'IM', 'SC', 'SL', 'PO', 'NEB', 'IO'];

const FREQUENCY_PATTERN =
  /(?:^|[^A-Za-z0-9])(STAT|ONCE|OD|QD|BD|BID|TDS|TID|QID|NOCTE|ON|PRN|Q(?:1|2|3|4|6|8|12|24)H)(?![A-Za-z0-9])/iu;

export interface ParsedDoseDetail {
  readonly dose: ActionDose | null;
  readonly route: string;
  readonly frequency: string;
  /** 劑量、途徑、頻次都拆走之後剩下的文字；不是空的代表有東西轉換不了。 */
  readonly leftover: string;
}

/** 「500 mL IV STAT」→ 劑量（換算至目錄單位）、途徑、頻次，及無法辨識的剩餘文字。 */
export function parseDoseDetail(detail: string): ParsedDoseDetail {
  let rest = detail;
  const doseMatch = /(\d+(?:\.\d+)?)\s*(microgram|mcg|µg|mg|g|ml|l|mmol|units?|iu)\b/iu.exec(rest);
  let dose: ActionDose | null = null;
  if (doseMatch?.[1] && doseMatch[2]) {
    const conv = DOSE_UNITS[doseMatch[2].toLowerCase()];
    if (conv) {
      dose = { value: Number(doseMatch[1]) * conv.factor, unit: conv.unit };
      rest = rest.replace(doseMatch[0], ' ');
    }
  }
  let route = '';
  for (const token of ROUTE_TOKENS) {
    const pattern = new RegExp(`(^|[^A-Za-z])${token}(?![A-Za-z])`, 'iu');
    const hit = pattern.exec(rest);
    if (hit) {
      route = token;
      rest = rest.replace(pattern, '$1 ');
      break;
    }
  }
  let frequency = '';
  const freqMatch = FREQUENCY_PATTERN.exec(rest);
  if (freqMatch?.[1]) {
    frequency = freqMatch[1].toUpperCase();
    rest = rest.replace(freqMatch[1], ' ');
  }
  return { dose, route, frequency, leftover: rest.replace(/[\s,，、；;|]+/gu, ' ').trim() };
}

const VOLUME_PER_DAY_UNITS: Readonly<Record<string, number>> = { 'ml/day': 1, 'l/day': 1000 };

/**
 * 每日液體量（例如 Fluid restriction）：數值必須大於 0、最多一個小數位，
 * 單位只接受 L/day 或 mL/day（兩者都要寫明時間）；換算用整數運算，不產生浮點誤差。
 * 通過只代表格式正確，不代表臨床上安全或合適。
 */
export function parseVolumePerDay(
  name: string,
  detail: string,
  report: (severity: NotionIssueSeverity, reason: string) => void,
): ActionParam | null {
  const example = `例：${name} 1.5 L/day 或 ${name} 1500 mL/day`;
  const match = /(?<![\d.])(\d+(?:\.\d+)?)\s*(mL|L)\s*\/\s*day(?![A-Za-z])/iu.exec(detail);
  if (!match?.[1] || !match[2]) {
    report(
      'error',
      `處理「${name}」必須寫明數值、單位及時間（${example}）；無法辨識「${detail}」，不會猜測`,
    );
    return null;
  }
  const leftover = detail
    .replace(match[0], ' ')
    .replace(/[\s,，、；;]+/gu, ' ')
    .trim();
  if (leftover !== '') {
    report('error', `處理「${name}」有無法辨識的文字「${leftover}」，未能轉換`);
    return null;
  }
  const decimals = /\.(\d+)/u.exec(match[1])?.[1] ?? '';
  if (decimals.length > 1) {
    report('error', `處理「${name}」數值「${match[1]}」最多只可有一個小數位（${example}）`);
    return null;
  }
  const tenths = Math.round(Number(match[1]) * 10);
  if (tenths <= 0) {
    report('error', `處理「${name}」數值必須大於 0`);
    return null;
  }
  const unit = match[2] === 'L' || match[2] === 'l' ? 'L/day' : 'mL/day';
  const factor = VOLUME_PER_DAY_UNITS[unit.toLowerCase()] ?? 1;
  return {
    value: tenths / 10,
    unit,
    normalized: { value: (tenths * factor) / 10, unit: 'mL/day' },
  };
}

function parseActionLine(
  line: string,
  byId: ReadonlyMap<string, CatalogEntry>,
  index: readonly CatalogEntry[],
  report: (severity: NotionIssueSeverity, reason: string) => void,
): ActionCandidate {
  const mentions = [...line.matchAll(MENTION_TAG)];
  const text = line.replace(MENTION_TAG, (_m, _url, label) => String(label ?? '')).trim();
  const detail = line.replace(MENTION_TAG, '').replace(/\s+/gu, ' ').trim();
  if (mentions.length === 0) {
    const suggestion = matchActionToCatalog(text, index)
      .map((m) => m.name)
      .join('、');
    report(
      'error',
      `處理「${text}」沒有用 @ 提及目錄頁面，不會按名稱猜測對應${suggestion === '' ? '（目錄內也找不到相近名稱）' : `（相近目錄項目：${suggestion}）`}；請 @ 提及 Drug／Action 目錄頁面`,
    );
    return {
      text,
      detail: '',
      viaMention: false,
      catalog: [],
      dose: null,
      route: '',
      frequency: '',
      param: null,
    };
  }
  const catalog: CatalogMatch[] = [];
  for (const mention of mentions) {
    const id = normalizePageId(mention[1] ?? '');
    const entry = byId.get(id);
    if (!entry) {
      report(
        'error',
        `@ 提及的頁面「${mention[2] ?? id}」不在 Drug／Action／Lab／Radio 目錄內，無法對應遊戲`,
      );
      continue;
    }
    if (normalizeName(mention[2] ?? '') !== normalizeName(entry.name)) {
      report(
        'error',
        `@ 提及顯示「${mention[2] ?? ''}」與目錄現時名稱「${entry.name}」不一致（可能改名或提及指向錯頁），請重新 @ 提及`,
      );
    }
    catalog.push(toMatch(entry));
  }
  const drugEntry = mentions
    .map((m) => byId.get(normalizePageId(m[1] ?? '')))
    .find((e): e is CatalogEntry => e?.kind === 'DRUG');
  const drugMentions = mentions
    .map((m) => byId.get(normalizePageId(m[1] ?? '')))
    .filter((e): e is CatalogEntry => e?.kind === 'DRUG');
  if (drugMentions.length > 1) {
    report(
      'error',
      `一行有 ${String(drugMentions.length)} 個藥物提及（${drugMentions.map((e) => e.name).join('、')}）：一袋多成分的輸液醫囑尚未支援，轉換工具不會拆成兩張醫囑，也不會忽略其中一個成分；請待輸液格式確定後再填寫，或暫時只留一個藥物`,
    );
  }
  const parsed = parseDoseDetail(detail);
  const { dose, route, frequency } = parsed;
  if (drugEntry?.drug) {
    const d = drugEntry.drug;
    const checkable = d.doseUnit !== '' && d.routes.length > 0;
    if (!checkable) {
      report(
        'error',
        `「${drugEntry.name}」在 Drug 目錄未填${d.doseUnit === '' ? '劑量單位' : ''}${d.doseUnit === '' && d.routes.length === 0 ? '及' : ''}${d.routes.length === 0 ? '途徑' : ''}，無法核對劑量及途徑；請先補目錄，不會用猜的`,
      );
    }
    if (!dose) {
      report('error', `藥物「${drugEntry.name}」未填劑量（例：${drugEntry.name} 40 mg IV STAT）`);
    } else if (d.doseUnit !== '') {
      if (d.doseUnit !== dose.unit) {
        report(
          'error',
          `「${drugEntry.name}」劑量單位「${dose.unit}」與 Drug 目錄劑量單位「${d.doseUnit}」不一致`,
        );
      } else if (
        (d.doseMin !== null && dose.value < d.doseMin) ||
        (d.doseMax !== null && dose.value > d.doseMax)
      ) {
        report(
          'error',
          `「${drugEntry.name}」劑量 ${String(dose.value)} ${dose.unit} 超出目錄輸入範圍 ${String(d.doseMin ?? '—')}–${String(d.doseMax ?? '—')}（只是輸入防呆，不代表臨床安全；範圍內亦須臨床審核）`,
        );
      }
    }
    if (route === '') {
      report(
        'error',
        `藥物「${drugEntry.name}」未填途徑（目錄途徑：${d.routes.join('／') || '未填'}）`,
      );
    } else if (
      d.routes.length > 0 &&
      !d.routes.some((r) => r.toUpperCase() === route.toUpperCase())
    ) {
      report(
        'error',
        `「${drugEntry.name}」途徑「${route}」不在 Drug 目錄途徑 ${d.routes.join('／')}；IV 與 IV infusion 視為不同途徑，不會自動互換，請改寫或由臨床審核後修改目錄`,
      );
    }
    if (frequency === '') {
      report(
        'error',
        `藥物「${drugEntry.name}」未填頻次（例：STAT、Q8H、TDS、PRN）；不會自行假設頻次`,
      );
    }
    if (parsed.leftover !== '') {
      report(
        'error',
        `「${drugEntry.name}」處理行有無法辨識的文字「${parsed.leftover}」，未能轉換`,
      );
    }
  }
  let param: ActionParam | null = null;
  const actionEntry = mentions
    .map((m) => byId.get(normalizePageId(m[1] ?? '')))
    .find((e): e is CatalogEntry => e?.kind === 'ACTION');
  const spec = actionEntry?.action;
  if (actionEntry && spec && spec.paramUnit !== '') {
    if (VOLUME_PER_DAY_UNITS[spec.paramUnit.toLowerCase()]) {
      param = parseVolumePerDay(actionEntry.name, detail, report);
    } else {
      const unitPattern = spec.paramUnit.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      const paramMatch = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${unitPattern}(?![\\w/])`, 'iu').exec(
        detail,
      );
      if (!paramMatch?.[1]) {
        report(
          'error',
          `處理「${actionEntry.name}」需要填數值及單位（例：${actionEntry.name} 1.5 ${spec.paramUnit}）`,
        );
      } else {
        const value = Number(paramMatch[1]);
        param = { value, unit: spec.paramUnit, normalized: null };
        if (
          (spec.paramMin !== null && value < spec.paramMin) ||
          (spec.paramMax !== null && value > spec.paramMax)
        ) {
          report(
            'error',
            `「${actionEntry.name}」數值 ${String(value)} ${spec.paramUnit} 超出目錄輸入範圍 ${String(spec.paramMin ?? '—')}–${String(spec.paramMax ?? '—')}（只是輸入防呆，不是臨床規則）`,
          );
        }
      }
    }
  }
  if (spec?.paramUnit === '' && detail !== '') {
    report(
      'warning',
      `處理「${actionEntry?.name ?? text}」不帶參數，後面的文字「${detail}」不會轉換成遊戲資料`,
    );
  }
  return { text, detail, viaMention: true, catalog, dose, route, frequency, param };
}

/** 同一欄內不可同時選取同一互斥群組的兩項處理（例如兩種主飲食）。 */
function checkActionMutex(
  actions: readonly ActionCandidate[],
  byId: ReadonlyMap<string, CatalogEntry>,
  report: (severity: NotionIssueSeverity, reason: string) => void,
): void {
  const seen = new Map<string, string>();
  for (const action of actions) {
    for (const match of action.catalog) {
      if (match.kind !== 'ACTION') continue;
      const group = byId.get(match.pageId)?.action?.mutexGroup ?? '';
      if (group === '') continue;
      const earlier = seen.get(group);
      if (earlier !== undefined && earlier !== match.name) {
        report('error', `「${earlier}」與「${match.name}」同屬互斥群組「${group}」，不可同時選取`);
      } else seen.set(group, match.name);
    }
  }
}

function selectedTests(
  row: NotionRow,
  field: string,
  kind: CatalogKind,
  byId: ReadonlyMap<string, CatalogEntry>,
  report: (severity: NotionIssueSeverity, field: string, reason: string) => void,
): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const id of extractRelationIds(row[field])) {
    const entry = byId.get(id);
    if (entry?.kind !== kind) {
      report('error', field, `關聯頁面 ${id} 不在 ${kind === 'LAB' ? 'Lab' : 'Radio'} 目錄內`);
      continue;
    }
    out.push(entry);
  }
  return out;
}

/** Notion 資料庫結構用「0–10」（en dash），資料列匯出時欄名常變成「0-10」（hyphen）；兩種都接受。 */
export function painFieldName(row: NotionRow, prefix: string): string {
  const dash = `${prefix}｜疼痛 0–10`;
  const hyphen = `${prefix}｜疼痛 0-10`;
  if (dash in row) return dash;
  if (hyphen in row) return hyphen;
  return dash;
}

function readPhase(
  row: NotionRow,
  phase: (typeof PHASES)[number],
  index: readonly CatalogEntry[],
  byId: ReadonlyMap<string, CatalogEntry>,
  report: (severity: NotionIssueSeverity, field: string, reason: string) => void,
): PhaseCandidate {
  const vitals = {} as Record<VitalKey, VitalRange>;
  for (const vital of VITALS) {
    const minField = `${phase.prefix}｜${vital.label} 下限`;
    const maxField = `${phase.prefix}｜${vital.label} 上限`;
    const min = num(row, minField);
    const max = num(row, maxField);
    if (min !== null && (min < vital.lo || min > vital.hi)) {
      report(
        'error',
        minField,
        `數值 ${String(min)} 超出合理範圍 ${String(vital.lo)}–${String(vital.hi)}`,
      );
    }
    if (max !== null && (max < vital.lo || max > vital.hi)) {
      report(
        'error',
        maxField,
        `數值 ${String(max)} 超出合理範圍 ${String(vital.lo)}–${String(vital.hi)}`,
      );
    }
    if (min !== null && max !== null && min > max) {
      report('error', minField, `下限 ${String(min)} 大於上限 ${String(max)}`);
    }
    vitals[vital.key] = { min, max };
  }
  const painField = painFieldName(row, phase.prefix);
  const pain = num(row, painField);
  if (pain !== null && (pain < 0 || pain > 10)) {
    report('error', painField, `疼痛分數 ${String(pain)} 必須是 0–10 的數值`);
  }
  const labField = `${phase.prefix}｜化驗`;
  const imgField = `${phase.prefix}｜影像及檢查`;
  const labTestEntries = selectedTests(row, `${phase.prefix}｜化驗項目`, 'LAB', byId, report);
  const imgTestEntries = selectedTests(row, `${phase.prefix}｜影像項目`, 'RADIO', byId, report);
  const labs = parseLines(str(row, labField)).map((line) =>
    parseLabLine(line, index, (severity, reason) => {
      report(severity, labField, reason);
    }),
  );
  const imaging = parseLines(str(row, imgField)).map((line) =>
    parseImagingLine(line, index, (severity, reason) => {
      report(severity, imgField, reason);
    }),
  );

  const labIds = new Set(labTestEntries.map((e) => e.pageId));
  if (labTestEntries.length === 0 && labs.length > 0) {
    report(
      'warning',
      `${phase.prefix}｜化驗項目`,
      `已填化驗數值但未選取化驗項目；請在「${phase.prefix}｜化驗項目」選取要做的檢查，遊戲才知道要執行哪一項`,
    );
  } else {
    for (const lab of labs) {
      if (!lab.catalog) continue;
      const entry = byId.get(lab.catalog.pageId);
      const covered =
        labIds.has(lab.catalog.pageId) || (entry?.panelOfIds ?? []).some((id) => labIds.has(id));
      if (!covered) {
        report(
          'error',
          labField,
          `化驗結果「${lab.name}」不屬於「${phase.prefix}｜化驗項目」已選取的任何檢查或組合`,
        );
      }
    }
    const empty = labTestEntries.filter(
      (t) =>
        !labs.some(
          (lab) =>
            lab.catalog !== null &&
            (lab.catalog.pageId === t.pageId ||
              (byId.get(lab.catalog.pageId)?.panelOfIds ?? []).includes(t.pageId)),
        ),
    );
    if (empty.length > 0) {
      report(
        'warning',
        labField,
        `已選取化驗項目但未填數值：${empty.map((t) => t.name).join('、')}（遊戲會按診斷自動產生結果）`,
      );
    }
  }

  const imgIds = new Set(imgTestEntries.map((e) => e.pageId));
  if (imgTestEntries.length === 0 && imaging.length > 0) {
    report(
      'warning',
      `${phase.prefix}｜影像項目`,
      `已填影像報告但未選取影像項目；請在「${phase.prefix}｜影像項目」選取要做的檢查`,
    );
  } else {
    for (const img of imaging) {
      if (img.catalog && !imgIds.has(img.catalog.pageId)) {
        report(
          'error',
          imgField,
          `影像報告「${img.name}」不屬於「${phase.prefix}｜影像項目」已選取的檢查`,
        );
      }
    }
    const noReport = imgTestEntries.filter(
      (t) => !imaging.some((img) => img.catalog?.pageId === t.pageId && img.report !== ''),
    );
    if (noReport.length > 0) {
      report(
        'warning',
        imgField,
        `已選取影像項目但未填報告：${noReport.map((t) => t.name).join('、')}`,
      );
    }
  }

  const actions = (field: string): ActionCandidate[] => {
    const parsedActions = parseLines(rawRich(row, field)).map((line) =>
      parseActionLine(line, byId, index, (severity, reason) => {
        report(severity, field, reason);
      }),
    );
    checkActionMutex(parsedActions, byId, (severity, reason) => {
      report(severity, field, reason);
    });
    return parsedActions;
  };
  return {
    phase: phase.id,
    vitals,
    rhythm: str(row, `${phase.prefix}｜心律`),
    avpu: str(row, `${phase.prefix}｜意識 AVPU`),
    pain,
    symptoms: parseSymptoms(str(row, `${phase.prefix}｜症狀及徵象`)),
    labTests: labTestEntries.map(toMatch),
    labs,
    imagingTests: imgTestEntries.map(toMatch),
    imaging,
    criticalActions: actions(phase.criticalField),
    optionalActions: actions(`${phase.prefix}｜選擇性處理`),
  };
}

function phaseHasContent(phase: PhaseCandidate): boolean {
  return (
    phase.symptoms.length > 0 ||
    phase.labs.length > 0 ||
    phase.labTests.length > 0 ||
    phase.imaging.length > 0 ||
    phase.imagingTests.length > 0 ||
    phase.criticalActions.length > 0 ||
    phase.optionalActions.length > 0 ||
    phase.rhythm !== '' ||
    phase.avpu !== '' ||
    Object.values(phase.vitals).some((range) => range.min !== null || range.max !== null)
  );
}

function causeMonitorsOf(refs: GameReferenceData): Map<string, CauseMonitorSummary> {
  const out = new Map<string, CauseMonitorSummary>();
  for (const row of refs.aclsTransitions) {
    if (row.kind !== 'CAUSE') continue;
    out.set(row.id, {
      causeId: row.id,
      kind: row.monitor.kind,
      key: row.monitor.key,
      direction: row.monitor.direction,
      threshold: row.monitor.threshold,
      unit: row.monitor.unit,
    });
  }
  return out;
}

function planCases(
  snapshot: NotionSnapshotBundle,
  refs: GameReferenceData,
  index: readonly CatalogEntry[],
  sink: IssueSink,
): CaseCandidate[] {
  const rhythms = new Set(refs.rhythms.map((r) => r.id));
  const byId = new Map(index.map((e) => [e.pageId, e]));
  const monitors = causeMonitorsOf(refs);
  const seenNumbers = new Map<number, string>();
  const out: CaseCandidate[] = [];

  for (const row of snapshot.cases) {
    const name = str(row, '病例名稱');
    const label = name;
    const err = (field: string, reason: string): void => {
      sink.add('error', DB_CASES, row, label, field, reason);
    };
    const warn = (field: string, reason: string): void => {
      sink.add('warning', DB_CASES, row, label, field, reason);
    };

    if (name === '') err('病例名稱', '病例名稱空白');
    const caseNumber = num(row, '病例編號');
    if (caseNumber === null) {
      warn('病例編號', '病例編號空白（編號由 Notion 自動產生；只用於人手核對）');
    } else {
      const earlier = seenNumbers.get(caseNumber);
      if (earlier) err('病例編號', `病例編號 ${String(caseNumber)} 與頁面 ${earlier} 重複`);
      else seenNumbers.set(caseNumber, rowId(row));
    }

    const wards = multiSelect(row, '病房代碼');
    if (wards.length === 0) err('病房代碼', '至少要選一個病房代碼');
    for (const ward of wards) {
      if (!isWardCode(ward)) err('病房代碼', `「${ward}」不是 wards.ts 內的病房代碼`);
    }

    const complaint = str(row, '主訴');
    if (complaint === '') err('主訴', '主訴空白');
    const nameZh = str(row, '診斷名稱（中）');
    if (nameZh === '') err('診斷名稱（中）', '診斷名稱（中）空白');
    const codeStatus = str(row, 'Code status');
    if (codeStatus !== 'FULL' && codeStatus !== 'DNR') {
      err('Code status', `Code status「${codeStatus || '空白'}」必須係 FULL 或 DNR`);
    }

    const ageMin = num(row, '最低年齡');
    const ageMax = num(row, '最高年齡');
    for (const [field, value] of [
      ['最低年齡', ageMin],
      ['最高年齡', ageMax],
    ] as const) {
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 120)) {
        err(field, `${field}必須係 0–120 的整數`);
      }
    }
    if (ageMin !== null && ageMax !== null && ageMin > ageMax) {
      err('最低年齡', `最低年齡 ${String(ageMin)} 大於最高年齡 ${String(ageMax)}`);
    }
    if (Math.max(18, ageMin ?? 18) > Math.min(90, ageMax ?? 90)) {
      err('最低年齡', '年齡限制與成人隨機範圍 [18, 90] 沒有交集');
    }
    const sexRaw = str(row, '性別條件');
    if (sexRaw !== '' && sexRaw !== '不限制' && sexRaw !== 'M' && sexRaw !== 'F') {
      err('性別條件', `性別條件「${sexRaw}」必須係 不限制／M／F`);
    }

    const deadline = num(row, '關鍵處理時限（小時）');
    if (deadline !== null && deadline <= 0) err('關鍵處理時限（小時）', '時限必須大於 0');

    const phases = {} as Record<PhaseId, PhaseCandidate>;
    for (const phase of PHASES) {
      phases[phase.id] = readPhase(row, phase, index, byId, (severity, field, reason) => {
        sink.add(severity, DB_CASES, row, label, field, reason);
      });
    }

    for (const phase of PHASES) {
      const candidate = phases[phase.id];
      if (candidate.rhythm !== '' && !rhythms.has(candidate.rhythm)) {
        err(`${phase.prefix}｜心律`, `心律「${candidate.rhythm}」不在遊戲 rhythms 表`);
      }
      if (candidate.avpu !== '' && !['A', 'V', 'P', 'U'].includes(candidate.avpu)) {
        err(`${phase.prefix}｜意識 AVPU`, `意識「${candidate.avpu}」必須係 A／V／P／U`);
      }
      if (!phaseHasContent(candidate)) continue;
      const missing = VITALS.filter(
        (v) => candidate.vitals[v.key].min === null || candidate.vitals[v.key].max === null,
      );
      if (missing.length > 0) {
        const detail = missing.map((v) => v.label).join('、');
        const reason = `生命徵象範圍未填齊：${detail}（每項需要下限及上限）`;
        if (phase.id === 'INITIAL') err(`${phase.prefix}｜生命徵象`, reason);
        else warn(`${phase.prefix}｜生命徵象`, reason);
      }
    }
    if (!phaseHasContent(phases.INITIAL)) err('初始｜症狀及徵象', '初始階段完全未填寫');
    if (phases.INITIAL.symptoms.length === 0) err('初始｜症狀及徵象', '初始階段未填症狀及徵象');
    if (phases.INITIAL.rhythm === '') err('初始｜心律', '初始階段未選心律');
    if (phaseHasContent(phases.WORSE) && phases.WORSE.criticalActions.length === 0) {
      warn('惡化｜關鍵處理（→穩定）', '有惡化階段內容但未填惡化關鍵處理；玩家將無法由惡化救返');
    }

    const causeOptions = multiSelect(row, '可逆病因 5H5T');
    const causeIds: string[] = [];
    for (const option of causeOptions) {
      const id = CAUSE_OPTION_TO_ID[option];
      if (!id) {
        err('可逆病因 5H5T', `未知選項「${option}」`);
        continue;
      }
      if (!monitors.has(id)) {
        err('可逆病因 5H5T', `遊戲 acls-transitions 未有病因 ${id}（選項「${option}」）`);
        continue;
      }
      causeIds.push(id);
    }
    const worseToArrestMin = num(row, '惡化至心停時間（分鐘）');
    if (worseToArrestMin !== null && worseToArrestMin <= 0) {
      err('惡化至心停時間（分鐘）', '時間必須大於 0');
    }
    if (worseToArrestMin !== null && causeIds.length === 0) {
      err(
        '惡化至心停時間（分鐘）',
        '已填惡化至心停時間，但未標記任何可逆病因 5H5T，遊戲不知道要漂移邊個數值',
      );
    }
    if (causeIds.length > 0 && worseToArrestMin === null) {
      warn(
        '惡化至心停時間（分鐘）',
        '已標記 5H5T 但未填惡化至心停時間；遊戲不會做數值漂移，亦不會因此心停',
      );
    }
    if (causeIds.length > 0 && !phaseHasContent(phases.WORSE)) {
      warn('可逆病因 5H5T', '已標記 5H5T 但惡化階段完全未填寫');
    }

    const reviewRaw = str(row, '審核狀態');
    const technical = str(row, '技術驗證狀態');
    const activation = mapActivation(str(row, '遊戲啟用狀態'));
    if (activation === 'ACTIVE') {
      if (mapReview(reviewRaw) !== 'REVIEWED')
        err('遊戲啟用狀態', '病例未經臨床審核，不可設為 ACTIVE');
      if (technical !== '驗證通過') err('遊戲啟用狀態', '病例技術驗證未通過，不可設為 ACTIVE');
    }

    out.push({
      pageId: rowId(row),
      caseNumber,
      name,
      wards,
      patient: {
        ageMin,
        ageMax,
        sexConstraint: sexRaw === 'M' || sexRaw === 'F' ? sexRaw : null,
        complaint,
        pastHistory: str(row, '既往史'),
        codeStatus,
        difficulty: str(row, '病例難度'),
      },
      diagnosis: {
        nameZh,
        nameEn: str(row, '診斷名稱（英）'),
        searchTerms: splitAliases(str(row, '搜尋關鍵詞')),
      },
      criticalDeadlineHours: deadline,
      codeBlue: {
        reversibleCauseIds: causeIds,
        worseToArrestMin,
        monitors: causeIds.flatMap((id) => {
          const monitor = monitors.get(id);
          return monitor ? [monitor] : [];
        }),
      },
      deathCause: str(row, '死亡原因'),
      phases,
      status: { review: mapReview(reviewRaw), technical, activation },
      note: str(row, '待確認／備註'),
    });
  }
  return out;
}

function planRounds(snapshot: NotionSnapshotBundle, sink: IssueSink): RoundCandidate[] {
  const out: RoundCandidate[] = [];
  const seen = new Map<number, string>();
  const letters = ['A', 'B', 'C', 'D'] as const;
  for (const row of snapshot.rounds) {
    const question = str(row, '巡房問題');
    const err = (field: string, reason: string): void => {
      sink.add('error', DB_ROUNDS, row, question.slice(0, 30), field, reason);
    };
    if (question === '') err('巡房問題', '題目空白');
    const options = {} as Record<(typeof letters)[number], string>;
    for (const letter of letters) {
      options[letter] = str(row, `選項 ${letter}`);
      if (options[letter] === '')
        err(`選項 ${letter}`, `選項 ${letter} 空白（四選一，必須有四個選項）`);
    }
    const filled = letters.map((l) => options[l]).filter((o) => o !== '');
    if (new Set(filled.map((o) => o.toLowerCase())).size !== filled.length) {
      err('選項 A–D', '有重複選項');
    }
    const correctRaw = str(row, '正確答案');
    const correct = letters.find((l) => l === correctRaw);
    if (!correct) err('正確答案', `正確答案「${correctRaw || '空白'}」必須係 A／B／C／D`);
    const explanation = str(row, '答案重點');
    if (explanation === '') err('答案重點', '答案重點空白（用來解釋點解係呢個答案）');
    const category = mapRoundCategory(str(row, '題目分類'));
    if (category === null) {
      sink.add(
        'warning',
        DB_ROUNDS,
        row,
        question.slice(0, 30),
        '題目分類',
        '題目分類未歸入病史／病理／藥理，遊戲暫時不會使用',
      );
    }
    const questionNumber = num(row, '問題編號');
    if (questionNumber !== null) {
      const earlier = seen.get(questionNumber);
      if (earlier) err('問題編號', `問題編號 ${String(questionNumber)} 與頁面 ${earlier} 重複`);
      else seen.set(questionNumber, rowId(row));
    }
    const technical = str(row, '技術驗證狀態');
    const activation = mapActivation(str(row, '遊戲啟用狀態'));
    if (activation === 'ACTIVE' && technical !== '驗證通過') {
      err('遊戲啟用狀態', '題目技術驗證未通過，不可設為 ACTIVE');
    }
    if (!correct) continue;
    out.push({
      pageId: rowId(row),
      questionNumber,
      category,
      question,
      options,
      correct,
      explanation,
      status: { technical, activation },
    });
  }
  return out;
}

function planLabs(snapshot: NotionSnapshotBundle, sink: IssueSink): LabCatalogCandidate[] {
  const nameById = new Map(snapshot.labCatalog.map((row) => [rowId(row), str(row, '檢查名稱')]));
  const seen = new Map<string, string>();
  const out: LabCatalogCandidate[] = [];
  for (const row of snapshot.labCatalog) {
    const name = str(row, '檢查名稱');
    const err = (field: string, reason: string): void => {
      sink.add('error', DB_LAB, row, name, field, reason);
    };
    if (name === '') {
      err('檢查名稱', '檢查名稱空白');
      continue;
    }
    const key = normalizeName(name);
    const earlier = seen.get(key);
    if (earlier) err('檢查名稱', `與頁面 ${earlier} 重複`);
    else seen.set(key, rowId(row));
    const refLow = num(row, '參考下限');
    const refHigh = num(row, '參考上限');
    if (refLow !== null && refHigh !== null && refLow > refHigh) {
      err('參考下限', `參考下限 ${String(refLow)} 大於參考上限 ${String(refHigh)}`);
    }
    const unit = str(row, '單位');
    const noUnit = checkbox(row, '無單位');
    if (noUnit && unit !== '') err('無單位', `已勾選無單位，但單位欄填了「${unit}」`);
    if ((refLow !== null || refHigh !== null) && unit === '' && !noUnit) {
      err('單位', '有參考範圍但未填單位（INR、pH 等無單位項目請勾選「無單位」）');
    }
    const panelOf: string[] = [];
    for (const id of extractRelationIds(row['所屬組合'])) {
      const panelName = nameById.get(id);
      if (panelName === undefined) err('所屬組合', `連結的頁面 ${id} 不在 Lab 目錄內`);
      else panelOf.push(panelName);
    }
    out.push({
      pageId: rowId(row),
      name,
      category: str(row, '分類'),
      unit,
      noUnit,
      refLow,
      refHigh,
      panelOf,
      review: mapReview(str(row, '審核狀態')),
      activation: mapActivation(str(row, '遊戲啟用狀態')),
    });
  }
  return out;
}

function planRadios(snapshot: NotionSnapshotBundle, sink: IssueSink): RadioCatalogCandidate[] {
  const seen = new Map<string, string>();
  const out: RadioCatalogCandidate[] = [];
  for (const row of snapshot.radioCatalog) {
    const name = str(row, '檢查名稱');
    if (name === '') {
      sink.add('error', DB_RADIO, row, '', '檢查名稱', '檢查名稱空白');
      continue;
    }
    const key = normalizeName(name);
    const earlier = seen.get(key);
    if (earlier) sink.add('error', DB_RADIO, row, name, '檢查名稱', `與頁面 ${earlier} 重複`);
    else seen.set(key, rowId(row));
    out.push({
      pageId: rowId(row),
      name,
      category: str(row, '檢查分類'),
      bodyPart: str(row, '部位'),
      contrast: str(row, '造影劑'),
      review: mapReview(str(row, '審核狀態')),
      activation: mapActivation(str(row, '遊戲啟用狀態')),
    });
  }
  return out;
}

const ACTION_MODES: Readonly<Record<string, ActionMode>> = {
  一次性操作: 'ONE_OFF',
  持續狀態: 'STATE',
  持續監測: 'MONITOR',
  觀察讀數: 'READING',
  復甦流程: 'RESUS_STEP',
};

const ACTION_EXECUTORS: Readonly<Record<string, ActionExecutor>> = {
  護士: 'NURSE',
  下屬醫生: 'SUBORDINATE',
  玩家本人: 'PLAYER',
};

function planActions(snapshot: NotionSnapshotBundle, sink: IssueSink): ActionCatalogCandidate[] {
  const seen = new Map<string, string>();
  const out: ActionCatalogCandidate[] = [];
  for (const row of snapshot.actionCatalog) {
    const name = str(row, '處理名稱');
    if (name === '') {
      sink.add('error', DB_ACTION, row, '', '處理名稱', '處理名稱空白');
      continue;
    }
    const key = normalizeName(name);
    const earlier = seen.get(key);
    if (earlier) sink.add('error', DB_ACTION, row, name, '處理名稱', `與頁面 ${earlier} 重複`);
    else seen.set(key, rowId(row));
    const rawMode = str(row, '作用方式');
    const mode = ACTION_MODES[rawMode] ?? null;
    if (rawMode !== '' && mode === null) {
      sink.add('error', DB_ACTION, row, name, '作用方式', `未知作用方式「${rawMode}」`);
    }
    const executors: ActionExecutor[] = [];
    for (const label of multiSelect(row, '執行者')) {
      const executor = ACTION_EXECUTORS[label];
      if (executor) executors.push(executor);
      else sink.add('error', DB_ACTION, row, name, '執行者', `未知執行者「${label}」`);
    }
    const paramUnit = str(row, '參數單位');
    const paramMin = num(row, '參數下限');
    const paramMax = num(row, '參數上限');
    const duration = num(row, '預計耗時（分鐘）');
    const incomplete = [
      ...(mode === null ? ['作用方式'] : []),
      ...(executors.length === 0 ? ['執行者'] : []),
    ];
    if (incomplete.length > 0) {
      sink.add(
        'warning',
        DB_ACTION,
        row,
        name,
        incomplete.join('、'),
        '尚未填寫，程式無法決定此處理在遊戲內如何作用',
      );
    }
    if (duration !== null && duration < 0) {
      sink.add('error', DB_ACTION, row, name, '預計耗時（分鐘）', '耗時不可為負數');
    }
    if (paramMin !== null && paramMax !== null && paramMin > paramMax) {
      sink.add('error', DB_ACTION, row, name, '參數下限', '參數下限大於參數上限');
    }
    out.push({
      pageId: rowId(row),
      name,
      category: str(row, '處理類別'),
      mode,
      executors,
      mutexGroup: str(row, '互斥群組'),
      durationMinutes: duration,
      paramUnit,
      paramMin,
      paramMax,
      effect: str(row, '遊戲效果說明'),
      review: mapReview(str(row, '審核狀態')),
      activation: mapActivation(str(row, '遊戲啟用狀態')),
    });
  }
  return out;
}

function planDrugs(snapshot: NotionSnapshotBundle, sink: IssueSink): DrugCatalogCandidate[] {
  const noRoute: string[] = [];
  const seen = new Map<string, string>();
  const out: DrugCatalogCandidate[] = [];
  for (const row of snapshot.drugCatalog) {
    const name = str(row, '藥物／輸液名稱');
    const err = (field: string, reason: string): void => {
      sink.add('error', DB_DRUG, row, name, field, reason);
    };
    if (name === '') {
      err('藥物／輸液名稱', '藥物／輸液名稱空白');
      continue;
    }
    const aliases = splitAliases(str(row, '別名'));
    for (const key of [name, ...aliases].map(normalizeName)) {
      const earlier = seen.get(key);
      if (earlier && earlier !== rowId(row))
        err('藥物／輸液名稱', `名稱或別名「${key}」與頁面 ${earlier} 重複`);
      else seen.set(key, rowId(row));
    }
    const doseMin = num(row, '單次劑量下限');
    const doseMax = num(row, '單次劑量上限');
    const doseUnit = str(row, '劑量單位');
    if (doseMin !== null && doseMax !== null && doseMin > doseMax) {
      err('單次劑量下限', `劑量下限 ${String(doseMin)} 大於上限 ${String(doseMax)}`);
    }
    if ((doseMin !== null || doseMax !== null) && doseUnit === '')
      err('劑量單位', '有劑量範圍但未選劑量單位');
    if ((doseMin === null) !== (doseMax === null)) {
      sink.add('warning', DB_DRUG, row, name, '單次劑量下限', '劑量範圍只填咗下限或上限其中一個');
    }
    if (multiSelect(row, '途徑').length === 0) noRoute.push(name);
    out.push({
      pageId: rowId(row),
      name,
      aliases,
      classes: multiSelect(row, '藥物類別'),
      allergyClasses: multiSelect(row, '過敏類別'),
      routes: multiSelect(row, '途徑'),
      doseUnit,
      doseMin,
      doseMax,
      warnings: str(row, '警示／監察'),
      review: mapReview(str(row, '審核狀態')),
      activation: mapActivation(str(row, '遊戲啟用狀態')),
    });
  }
  if (noRoute.length > 0) {
    sink.issues.push({
      severity: 'warning',
      sourceDb: DB_DRUG,
      pageId: '(多筆)',
      field: '途徑',
      reason: `${String(noRoute.length)} 項藥物未選給藥途徑：${noRoute.slice(0, 5).join('、')}${noRoute.length > 5 ? '…' : ''}`,
    });
  }
  return out;
}

export function planNotionSync(
  snapshot: NotionSnapshotBundle,
  refs: GameReferenceData,
): NotionSyncPlan {
  const sink = new IssueSink();
  const index = buildCatalogIndex(snapshot);
  const labs = planLabs(snapshot, sink);
  const radios = planRadios(snapshot, sink);
  const drugs = planDrugs(snapshot, sink);
  const actions = planActions(snapshot, sink);
  const cases = planCases(snapshot, refs, index, sink);
  const rounds = planRounds(snapshot, sink);
  const errors = sink.issues.filter((i) => i.severity === 'error').length;
  const summary = [
    `病例：${String(cases.length)} / ${String(snapshot.cases.length)}；巡房題：${String(rounds.length)} / ${String(snapshot.rounds.length)}`,
    `目錄：Lab ${String(labs.length)}、Radio ${String(radios.length)}、Drug ${String(drugs.length)}、Action ${String(actions.length)}`,
    `錯誤 ${String(errors)}；警告 ${String(sink.issues.length - errors)}`,
  ];
  return { issues: sink.issues, cases, rounds, labs, radios, drugs, actions, summary };
}

export function formatNotionIssue(issue: NotionIssue): string {
  const tag = issue.severity === 'error' ? 'ERROR' : 'WARN ';
  const who = issue.label ? `${issue.label} (${issue.pageId})` : issue.pageId;
  return `[${tag}] ${issue.sourceDb} | ${who} | ${issue.field}: ${issue.reason}`;
}

function readRowsFile(path: string): NotionRow[] {
  if (!existsSync(path)) throw new Error(`找不到 Notion 快照檔案：${path}`);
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

export function loadSnapshotFromDir(dir: string): NotionSnapshotBundle {
  return {
    cases: readRowsFile(join(dir, '02_case_scenarios.json')),
    rounds: readRowsFile(join(dir, '03_round_questions.json')),
    drugCatalog: readRowsFile(join(dir, '09_drug_catalog.json')),
    labCatalog: readRowsFile(join(dir, '10_lab_catalog.json')),
    radioCatalog: readRowsFile(join(dir, '11_radio_catalog.json')),
    actionCatalog: readRowsFile(join(dir, '12_action_catalog.json')),
  };
}

export function loadGameReferenceData(dataDir: string): GameReferenceData {
  const readJson = (file: string): unknown => JSON.parse(readFileSync(join(dataDir, file), 'utf8'));
  return {
    rhythms: readJson('rhythms.json') as GameReferenceData['rhythms'],
    aclsTransitions: readJson('acls-transitions.json') as GameReferenceData['aclsTransitions'],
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

  const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
  writeAtomicWithBackup(join(options.outDir, 'case-scenarios.candidate.json'), json(plan.cases));
  writeAtomicWithBackup(join(options.outDir, 'round-questions.candidate.json'), json(plan.rounds));
  writeAtomicWithBackup(join(options.outDir, 'lab-catalog.candidate.json'), json(plan.labs));
  writeAtomicWithBackup(join(options.outDir, 'radio-catalog.candidate.json'), json(plan.radios));
  writeAtomicWithBackup(join(options.outDir, 'drug-catalog.candidate.json'), json(plan.drugs));
  writeAtomicWithBackup(join(options.outDir, 'action-catalog.candidate.json'), json(plan.actions));
  return true;
}
