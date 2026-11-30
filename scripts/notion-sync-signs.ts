/**
 * Notion「Signs & Symptoms｜症狀及體徵」轉換與驗證。
 *
 * 兩個來源資料庫（快照檔案 14、15）：
 *   14_sign_symptom_catalog.json  症狀及體徵目錄（共用，不含病例專屬資料）
 *   15_case_sign_settings.json    病例症狀及體徵設定（病例 × 病程階段 × 項目）
 *
 * 輸出（候選檔，不直接覆寫遊戲資料）：
 *   signs-symptoms.candidate.json       目錄候選（與遊戲表 signs-symptoms 同結構）
 *   case-sign-settings.candidate.json   病例設定（結構化）
 *   case-phase-signs.candidate.json     每個病例階段的彙總：遊戲實際使用的數值、AI 提示文字、舊文字原文
 *
 * 安全不變量：
 * - 遊戲代碼由程式按固定規則產生（ss.<英文名稱 slug>），已入表的項目沿用原代碼，Notion 內沒有代碼欄。
 * - 沒有設定列＝未評估，不是「沒有」；欄位留空＝未知，程式不補值。
 * - 補充文字、舊文字不是對應依據，原文照舊保留，不會被改寫。
 * - 只有疼痛分數、煩躁程度、噁心程度有對應的遊戲數值機制；其餘項目只儲存。
 * - 結構化疼痛必須與階段「疼痛 0–10」欄一致，不產生第二個疼痛數字。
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
  IssueSink,
  PHASES,
  checkbox,
  extractRelationIds,
  mapActivation,
  mapReview,
  multiSelect,
  normalizePageId,
  num,
  painFieldName,
  parseSymptoms,
  rowId,
  splitAliases,
  str,
  planNotionSync,
  type GameReferenceData,
  type NotionIssue,
  type NotionIssueSeverity,
  type NotionRow,
  type NotionSnapshotBundle,
  type NotionSyncPlan,
  type PhaseId,
} from './notion-sync-lib';
import {
  SS_LINK_SCALE,
  SS_SYSTEMS,
  signSymptomSchema,
  type SignSymptom,
  type SsLink,
  type SsScale,
} from '../src/content/schema/signSymptomTables';

const DB_CATALOG = '症狀及體徵目錄 Signs & Symptoms';
const DB_SETTINGS = '病例症狀及體徵設定';
const DEPRECATED_PRIMARY_PAIN_FIELD = '（已停用）作為主要疼痛';

export interface SignSnapshotExtras {
  readonly signCatalog?: readonly NotionRow[] | undefined;
  readonly caseSignSettings?: readonly NotionRow[] | undefined;
}

export type SignState = 'PRESENT' | 'ABSENT' | 'UNKNOWN';
export type SignQuality = 'INTERMITTENT' | 'CONTINUOUS';
export type SignLaterality = 'LEFT' | 'RIGHT' | 'BOTH' | 'NOT_APPLICABLE';
/**
 * 遊戲現有單一疼痛分數的來源。多部位疼痛的彙總規則尚未由 Eric 決定，
 * 所以兩個或以上疼痛項目時，只會讀階段疼痛欄，不會自行取最高分或平均。
 */
export type PainSource = 'PHASE_PAIN_FIELD' | 'SINGLE_PAIN_ITEM' | 'ABSENT_ROW' | 'NONE';
export type MechanismLink = 'PAIN' | 'AGITATION' | 'NAUSEA';

/** 疼痛項目＝部位＋0–10 分數。 */
export interface PainItem {
  readonly settingPageId: string;
  readonly signId: string;
  readonly area: string;
  readonly score: number;
  readonly quality: SignQuality | null;
  readonly laterality: SignLaterality | null;
  readonly durationHours: number | null;
}

export interface CaseSignSetting {
  readonly pageId: string;
  readonly caseId: string;
  readonly caseNumber: number | null;
  readonly phase: PhaseId;
  readonly signId: string;
  readonly state: SignState;
  readonly severity: number | null;
  readonly quality: SignQuality | null;
  readonly sites: readonly string[];
  readonly laterality: SignLaterality | null;
  readonly durationHours: number | null;
  readonly reviewStatus: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
  /** 補充文字：只供人閱讀，不作對應依據。 */
  readonly note: string;
  readonly source: string;
}

export interface CasePhaseSigns {
  readonly caseId: string;
  readonly caseNumber: number | null;
  readonly phase: PhaseId;
  /** 遊戲現有數值機制實際會讀到的值；null＝沒有結構化資料，遊戲沿用預設（不是「已確認沒有」）。 */
  readonly gameValues: {
    readonly pain: number | null;
    readonly agitation: number | null;
    readonly nausea: number | null;
  };
  readonly painSource: PainSource;
  /** 這個階段所有「有」的疼痛項目，每項獨立記錄部位及分數；只儲存，尚未接入遊戲彙總。 */
  readonly painItems: readonly PainItem[];
  /** 明確標示「沒有疼痛」（已評估、確定沒有）。 */
  readonly painAbsent: boolean;
  /** 明確標示「未知／未評估」而沒有數值的機制；遊戲現時會把這些讀成預設 0，這是已知差異。 */
  readonly explicitUnknown: readonly MechanismLink[];
  /** 兩個或以上疼痛項目時為 UNDECIDED（等 Eric 決定）；否則 NOT_NEEDED。 */
  readonly painAggregation: 'NOT_NEEDED' | 'UNDECIDED';
  /** 給 AI 描述用的文字提示：不含任何數字。 */
  readonly hintText: readonly string[];
  /** 舊「症狀及徵象」文字，逐項原文保留。 */
  readonly legacySymptoms: readonly string[];
  /** 舊文字中沒有被任何結構化項目涵蓋的短語，供人工配對；程式不自行猜測。 */
  readonly legacyOnly: readonly string[];
}

export interface SignsPlan {
  readonly issues: readonly NotionIssue[];
  readonly catalog: readonly SignSymptom[];
  readonly settings: readonly CaseSignSetting[];
  readonly phases: readonly CasePhaseSigns[];
  readonly summary: readonly string[];
}

export interface ExistingSignCode {
  readonly id: string;
  readonly notionPageId: string;
}

const SYSTEM_BY_LABEL: Readonly<Record<string, (typeof SS_SYSTEMS)[number]>> = {
  全身: 'GENERAL',
  心血管: 'CARDIOVASCULAR',
  呼吸: 'RESPIRATORY',
  消化: 'GASTROINTESTINAL',
  泌尿及腎: 'RENAL_URINARY',
  神經: 'NEUROLOGICAL',
  精神: 'PSYCHIATRIC',
  肌肉骨骼: 'MUSCULOSKELETAL',
  皮膚: 'SKIN',
  內分泌及代謝: 'ENDOCRINE_METABOLIC',
  血液及腫瘤: 'HAEMATOLOGY_ONCOLOGY',
  眼耳鼻喉: 'EYE_ENT',
  婦產科: 'OBSTETRICS_GYNAECOLOGY',
  其他: 'OTHER',
};

const SCALE_BY_LABEL: Readonly<Record<string, SsScale>> = {
  '不適用（只記錄有或沒有）': 'NONE',
  '疼痛分數 0–10': 'PAIN_0_10',
  '分級 0–3（無、輕、中、重）': 'GRADE_0_3',
  '次數（每 24 小時）': 'COUNT_PER_24H',
};

const LINK_BY_LABEL: Readonly<Record<string, SsLink>> = {
  無: 'NONE',
  疼痛分數: 'PAIN',
  煩躁程度: 'AGITATION',
  噁心程度: 'NAUSEA',
};

const WIRING_BY_LABEL: Readonly<Record<string, 'STORED_ONLY' | 'NUMERIC_MECHANISM'>> = {
  '未接通（只儲存）': 'STORED_ONLY',
  '已接通（數值機制）': 'NUMERIC_MECHANISM',
};

const PHASE_BY_LABEL: Readonly<Record<string, PhaseId>> = Object.fromEntries(
  PHASES.map((phase) => [phase.prefix, phase.id]),
);

const STATE_BY_LABEL: Readonly<Record<string, SignState>> = {
  有: 'PRESENT',
  沒有: 'ABSENT',
  '未知／未評估': 'UNKNOWN',
};

const QUALITY_BY_LABEL: Readonly<Record<string, SignQuality>> = {
  間歇性: 'INTERMITTENT',
  持續性: 'CONTINUOUS',
};

const LATERALITY_BY_LABEL: Readonly<Record<string, SignLaterality>> = {
  左: 'LEFT',
  右: 'RIGHT',
  雙側: 'BOTH',
  不適用: 'NOT_APPLICABLE',
};

const SITE_BY_LABEL: Readonly<Record<string, string>> = {
  全身: 'WHOLE_BODY',
  頭部: 'HEAD',
  頸部: 'NECK',
  胸部: 'CHEST',
  胸骨後: 'RETROSTERNAL',
  上腹: 'EPIGASTRIC',
  腹部中央: 'CENTRAL_ABDOMEN',
  下腹: 'LOWER_ABDOMEN',
  右上腹: 'RIGHT_UPPER_QUADRANT',
  左上腹: 'LEFT_UPPER_QUADRANT',
  右下腹: 'RIGHT_LOWER_QUADRANT',
  左下腹: 'LEFT_LOWER_QUADRANT',
  全腹: 'WHOLE_ABDOMEN',
  腰背: 'LUMBAR_BACK',
  上肢: 'UPPER_LIMB',
  下肢: 'LOWER_LIMB',
  會陰及泌尿道: 'PERINEUM_URINARY',
  其他: 'OTHER',
};

const SITE_LABEL_BY_CODE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(SITE_BY_LABEL).map(([label, code]) => [code, label]),
);

const QUALITY_LABEL: Readonly<Record<SignQuality, string>> = {
  INTERMITTENT: '間歇性',
  CONTINUOUS: '持續性',
};

const SCALE_RANGE: Readonly<Record<SsScale, { min: number; max: number; label: string } | null>> = {
  NONE: null,
  PAIN_0_10: { min: 0, max: 10, label: '疼痛分數 0–10' },
  GRADE_0_3: { min: 0, max: 3, label: '分級 0–3' },
  COUNT_PER_24H: { min: 0, max: 99, label: '每 24 小時次數 0–99' },
};

/** Notion 結構用 en dash，匯出列有時變成 hyphen；選項比對時兩者視為相同。 */
function normaliseOption(raw: string): string {
  return raw.trim().replace(/-/gu, '–');
}

function lookup<T>(table: Readonly<Record<string, T>>, raw: string): T | undefined {
  const key = normaliseOption(raw);
  for (const [label, value] of Object.entries(table)) {
    if (normaliseOption(label) === key) return value;
  }
  return undefined;
}

/** 代碼只由英文名稱按固定規則產生：ss.<小寫英數字，其餘符號變成底線>。 */
export function slugifySignCode(nameEn: string): string | null {
  const slug = nameEn
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '');
  return slug === '' ? null : `ss.${slug}`;
}

function normaliseLabel(raw: string): string {
  return raw.toLowerCase().replace(/\s+/gu, '');
}

function splitLegacy(raw: string): string[] {
  return raw
    .split(/[；;、\n]/u)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

interface CatalogContext {
  readonly byPageId: ReadonlyMap<string, SignSymptom>;
}

function planCatalog(
  rows: readonly NotionRow[],
  existing: readonly ExistingSignCode[],
  sink: IssueSink,
): { catalog: SignSymptom[]; context: CatalogContext } {
  const catalog: SignSymptom[] = [];
  const byPageId = new Map<string, SignSymptom>();
  const existingByPage = new Map(existing.map((e) => [normalizePageId(e.notionPageId), e.id]));
  const codeOwner = new Map<string, string>(
    existing.map((e) => [e.id, normalizePageId(e.notionPageId)]),
  );
  const labelOwner = new Map<string, string>();

  for (const row of rows) {
    const pageId = rowId(row);
    const nameZh = str(row, '名稱（中文）');
    const nameEn = str(row, '英文名稱');
    const err = (field: string, reason: string): void => {
      sink.add('error', DB_CATALOG, row, nameZh, field, reason);
    };
    const warn = (field: string, reason: string): void => {
      sink.add('warning', DB_CATALOG, row, nameZh, field, reason);
    };
    const status = { ok: true };
    const fail = (field: string, reason: string): void => {
      status.ok = false;
      err(field, reason);
    };

    if (nameZh === '') fail('名稱（中文）', '必須填寫中文名稱');

    const typeRaw = str(row, '類型');
    const type = typeRaw === '症狀' ? 'SYMPTOM' : typeRaw === '體徵' ? 'SIGN' : null;
    if (type === null)
      fail('類型', typeRaw === '' ? '必須選擇類型（症狀或體徵）' : `無效類型：${typeRaw}`);

    const systemRaw = str(row, '身體系統');
    const system = lookup(SYSTEM_BY_LABEL, systemRaw);
    if (system === undefined) {
      fail('身體系統', systemRaw === '' ? '必須選擇身體系統' : `無效的身體系統：${systemRaw}`);
    }

    const scaleRaw = str(row, '程度量表');
    const scale = lookup(SCALE_BY_LABEL, scaleRaw);
    if (scale === undefined) {
      fail('程度量表', scaleRaw === '' ? '必須選擇程度量表' : `無效的程度量表：${scaleRaw}`);
    }

    const linkRaw = str(row, '遊戲連動');
    const link = linkRaw === '' ? 'NONE' : lookup(LINK_BY_LABEL, linkRaw);
    if (link === undefined) fail('遊戲連動', `無效的遊戲連動：${linkRaw}`);

    const wiringRaw = str(row, '遊戲接通狀態');
    const wiringLabel = wiringRaw === '' ? undefined : lookup(WIRING_BY_LABEL, wiringRaw);
    if (wiringRaw !== '' && wiringLabel === undefined) {
      fail('遊戲接通狀態', `無效的遊戲接通狀態：${wiringRaw}`);
    }

    if (link !== undefined && link !== 'NONE' && scale !== undefined) {
      const required = SS_LINK_SCALE[link];
      if (required !== null && scale !== required) {
        fail('程度量表', `連動「${linkRaw}」必須使用量表 ${required}，現為 ${scale}`);
      }
    }
    const wiring = link === undefined || link === 'NONE' ? 'STORED_ONLY' : 'NUMERIC_MECHANISM';
    if (wiringLabel !== undefined && link !== undefined && wiringLabel !== wiring) {
      fail(
        '遊戲接通狀態',
        `接通狀態與「遊戲連動」不一致：連動「${linkRaw === '' ? '無' : linkRaw}」應為 ${wiring}`,
      );
    }

    const aliases = splitAliases(str(row, '已確認別名'));
    const legacyPhrases = splitLegacy(str(row, '原稿用語（待人工審核）'));
    const review = mapReview(str(row, '審核狀態'));
    const technical = str(row, '技術驗證狀態') || '未驗證';
    const activation = mapActivation(str(row, '遊戲啟用狀態'));
    if (activation === 'ACTIVE') {
      if (review !== 'REVIEWED') fail('遊戲啟用狀態', '未經臨床審核的項目不可設為 ACTIVE');
      if (technical !== '驗證通過') fail('遊戲啟用狀態', '技術驗證未通過的項目不可設為 ACTIVE');
    }

    let id: string | null = null;
    if (nameEn === '') {
      fail('英文名稱', '必須填寫英文名稱：遊戲代碼由英文名稱按固定規則產生');
    } else {
      const reused = existingByPage.get(pageId);
      id = reused ?? slugifySignCode(nameEn);
      if (id === null)
        fail('英文名稱', `英文名稱「${nameEn}」無法產生有效代碼（需含英文字母或數字）`);
    }
    if (id !== null) {
      const owner = codeOwner.get(id);
      if (owner !== undefined && owner !== pageId) {
        fail('英文名稱', `代碼 ${id} 已被另一個項目使用，請把英文名稱改得更具體`);
        id = null;
      } else {
        codeOwner.set(id, pageId);
      }
    }

    for (const label of [nameZh, nameEn, ...aliases]) {
      if (label === '') continue;
      const key = normaliseLabel(label);
      const prior = labelOwner.get(key);
      if (prior !== undefined && prior !== pageId) {
        fail('名稱', `名稱或別名「${label}」與另一個項目重複，無法唯一對應`);
      }
      labelOwner.set(key, pageId);
    }

    if (type !== null && link === 'NONE' && scale === 'NONE' && wiringRaw === '') {
      warn('遊戲接通狀態', '未填接通狀態；轉換結果為「只儲存」');
    }

    if (
      !status.ok ||
      id === null ||
      type === null ||
      system === undefined ||
      scale === undefined ||
      link === undefined
    ) {
      continue;
    }

    const entry: SignSymptom = {
      id,
      notionPageId: pageId,
      nameZh,
      nameEn,
      aliases,
      type,
      system,
      scale,
      link,
      wiring,
      reviewStatus: review,
      technicalStatus: technical,
      activation,
      source: str(row, '來源'),
      note: str(row, '備註'),
      legacyPhrases,
    };
    const parsed = signSymptomSchema.safeParse(entry);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) err(issue.path.join('.') || '(根)', issue.message);
      continue;
    }
    catalog.push(parsed.data);
    byPageId.set(pageId, parsed.data);
  }

  // 每個專屬數值機制（煩躁、噁心）只可由一個目錄項目擔任。
  const owners = new Map<string, SignSymptom>();
  for (const item of catalog) {
    if (item.link !== 'AGITATION' && item.link !== 'NAUSEA') continue;
    const prior = owners.get(item.link);
    if (prior !== undefined) {
      sink.add(
        'error',
        DB_CATALOG,
        { url: item.notionPageId },
        item.nameZh,
        '遊戲連動',
        `數值機制 ${item.link} 已由「${prior.nameZh}」使用，不可再有第二個項目`,
      );
    }
    owners.set(item.link, item);
  }
  return { catalog, context: { byPageId } };
}

interface CaseInfo {
  readonly caseId: string;
  readonly caseNumber: number | null;
  readonly name: string;
  readonly row: NotionRow;
}

function indexCases(rows: readonly NotionRow[]): Map<string, CaseInfo> {
  const out = new Map<string, CaseInfo>();
  for (const row of rows) {
    const caseId = rowId(row);
    out.set(caseId, {
      caseId,
      caseNumber: num(row, '病例編號'),
      name: str(row, '病例名稱'),
      row,
    });
  }
  return out;
}

function planSettings(
  rows: readonly NotionRow[],
  context: CatalogContext,
  cases: ReadonlyMap<string, CaseInfo>,
  sink: IssueSink,
): CaseSignSetting[] {
  const out: CaseSignSetting[] = [];
  const seen = new Map<string, string>();

  for (const row of rows) {
    const title = str(row, '設定名稱');
    const err = (field: string, reason: string): void => {
      sink.add('error', DB_SETTINGS, row, title, field, reason);
    };
    const warn = (field: string, reason: string): void => {
      sink.add('warning', DB_SETTINGS, row, title, field, reason);
    };
    const errorsBefore = sink.issues.length;

    const caseIds = extractRelationIds(row['病例']);
    const caseId = caseIds[0];
    if (caseIds.length !== 1 || caseId === undefined) {
      err('病例', caseIds.length === 0 ? '必須選擇一個病例' : '一列只可對應一個病例');
    } else if (!cases.has(caseId)) {
      err('病例', `找不到病例（頁面 ${caseId} 不在病例快照內）`);
    }

    const signIds = extractRelationIds(row['症狀／體徵']);
    const signId = signIds[0];
    const item = signId === undefined ? undefined : context.byPageId.get(signId);
    if (signIds.length !== 1 || signId === undefined) {
      err('症狀／體徵', signIds.length === 0 ? '必須選擇一個症狀或體徵' : '一列只可對應一個項目');
    } else if (item === undefined) {
      err('症狀／體徵', `目錄內找不到此項目（頁面 ${signId}），或該目錄項目本身有錯誤`);
    }

    const phaseRaw = str(row, '病程階段');
    const phase = lookup(PHASE_BY_LABEL, phaseRaw);
    if (phase === undefined) {
      err('病程階段', phaseRaw === '' ? '必須選擇病程階段' : `無效的病程階段：${phaseRaw}`);
    }

    const stateRaw = str(row, '狀態');
    const state = lookup(STATE_BY_LABEL, stateRaw);
    if (state === undefined) {
      err(
        '狀態',
        stateRaw === '' ? '必須選擇狀態（有、沒有或未知／未評估）' : `無效的狀態：${stateRaw}`,
      );
    }

    const qualityRaw = str(row, '性質');
    const quality = qualityRaw === '' ? null : (lookup(QUALITY_BY_LABEL, qualityRaw) ?? null);
    if (qualityRaw !== '' && quality === null) err('性質', `無效的性質：${qualityRaw}`);

    const lateralityRaw = str(row, '側別');
    const laterality =
      lateralityRaw === '' ? null : (lookup(LATERALITY_BY_LABEL, lateralityRaw) ?? null);
    if (lateralityRaw !== '' && laterality === null) err('側別', `無效的側別：${lateralityRaw}`);

    const sites: string[] = [];
    for (const label of multiSelect(row, '部位')) {
      const code = lookup(SITE_BY_LABEL, label);
      if (code === undefined) err('部位', `無效的部位：${label}`);
      else if (!sites.includes(code)) sites.push(code);
    }

    const severityRaw = row['程度'];
    const severity = num(row, '程度');
    if (
      severityRaw !== undefined &&
      severityRaw !== null &&
      severityRaw !== '' &&
      severity === null
    ) {
      err('程度', `程度必須是數字，現為 ${JSON.stringify(severityRaw)}`);
    }
    const durationHours = num(row, '持續時間（小時）');
    if (durationHours !== null && (durationHours < 0 || durationHours > 8760)) {
      err('持續時間（小時）', `持續時間 ${String(durationHours)} 必須介乎 0 至 8760 小時`);
    }

    if (checkbox(row, DEPRECATED_PRIMARY_PAIN_FIELD)) {
      warn(
        DEPRECATED_PRIMARY_PAIN_FIELD,
        '此欄已停用並被忽略；多部位疼痛每列各自記錄部位及分數，不再指定主要疼痛',
      );
    }

    if (item !== undefined && item.link === 'PAIN' && state !== undefined) {
      if (state === 'PRESENT') {
        if (sites.length !== 1) {
          err('部位', '疼痛項目必須選一個部位；多個部位請新增多列，每列各有部位及分數');
        }
        if (severity === null) {
          err(
            '程度',
            '疼痛項目必須填 0–10 分數（部位＋分數＝一個疼痛項目）；未評估請把狀態改為「未知／未評估」',
          );
        }
      }
    }

    if (item !== undefined && state !== undefined) {
      const range = SCALE_RANGE[item.scale];
      if (severity !== null) {
        if (range === null) {
          err('程度', `「${item.nameZh}」不使用程度量表，請留空；程式不會自行解讀`);
        } else if (!Number.isInteger(severity) || severity < range.min || severity > range.max) {
          err('程度', `程度 ${String(severity)} 必須是 ${range.label} 範圍內的整數`);
        }
        if (state === 'UNKNOWN') err('程度', '狀態為未知／未評估時不可填程度');
        if (state === 'ABSENT' && severity !== 0) err('程度', '狀態為「沒有」時程度必須留空或為 0');
      }
      if (state !== 'PRESENT') {
        const extras = [
          quality !== null ? '性質' : null,
          sites.length > 0 ? '部位' : null,
          laterality !== null ? '側別' : null,
          durationHours !== null ? '持續時間' : null,
        ].filter((x): x is string => x !== null);
        if (extras.length > 0)
          warn(extras.join('、'), '狀態不是「有」，此欄位不會被遊戲使用，建議清空');
      }
    }

    if (
      sink.issues.length !== errorsBefore &&
      sink.issues.slice(errorsBefore).some((i) => i.severity === 'error')
    ) {
      continue;
    }
    if (caseId === undefined || item === undefined || phase === undefined || state === undefined) {
      continue;
    }

    const isPainPresent = item.link === 'PAIN' && state === 'PRESENT';
    const dupKey = isPainPresent
      ? `${caseId}|${phase}|PAIN|${sites[0] ?? ''}`
      : `${caseId}|${phase}|${item.id}`;
    const prior = seen.get(dupKey);
    if (prior !== undefined) {
      err(
        isPainPresent ? '部位' : '症狀／體徵',
        isPainPresent
          ? `同一病例、同一階段的同一部位已有疼痛項目（${prior}）；每個部位只可有一個疼痛分數`
          : `同一病例、同一階段已有這個項目的設定（${prior}）；多處同類症狀請用「部位」多選，或另選目錄內的項目`,
      );
      continue;
    }
    seen.set(dupKey, rowId(row));

    out.push({
      pageId: rowId(row),
      caseId,
      caseNumber: cases.get(caseId)?.caseNumber ?? null,
      phase,
      signId: item.id,
      state,
      severity: state === 'ABSENT' ? 0 : severity,
      quality,
      sites,
      laterality,
      durationHours,
      reviewStatus: mapReview(str(row, '審核狀態')),
      note: str(row, '補充文字（不作對應依據）'),
      source: str(row, '來源'),
    });
  }
  return out;
}

function hintFor(setting: CaseSignSetting, item: SignSymptom): string | null {
  if (setting.state === 'ABSENT') return `沒有${item.nameZh}`;
  if (setting.state !== 'PRESENT') return null;
  const site = setting.sites.map((code) => SITE_LABEL_BY_CODE[code] ?? code).join('及');
  const quality = setting.quality === null ? '' : `（${QUALITY_LABEL[setting.quality]}）`;
  return `${site}${item.nameZh}${quality}`;
}

function planPhases(
  settings: readonly CaseSignSetting[],
  catalog: readonly SignSymptom[],
  cases: ReadonlyMap<string, CaseInfo>,
  sink: IssueSink,
): CasePhaseSigns[] {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const out: CasePhaseSigns[] = [];

  for (const info of cases.values()) {
    for (const phase of PHASES) {
      const here = settings.filter((s) => s.caseId === info.caseId && s.phase === phase.id);
      const legacySymptoms = parseSymptoms(str(info.row, `${phase.prefix}｜症狀及徵象`));
      if (here.length === 0 && legacySymptoms.length === 0) continue;

      const painField = painFieldName(info.row, phase.prefix);
      const phasePain = num(info.row, painField);
      const label = `${info.caseNumber === null ? info.name : String(info.caseNumber)} ${phase.prefix}`;
      const report = (severity: NotionIssueSeverity, field: string, reason: string): void => {
        sink.add(severity, DB_SETTINGS, info.row, label, field, reason);
      };

      const painRows = here.filter((s) => byId.get(s.signId)?.link === 'PAIN');
      const painItems: PainItem[] = painRows
        .filter((s) => s.state === 'PRESENT' && s.severity !== null && s.sites[0] !== undefined)
        .map((s) => ({
          settingPageId: s.pageId,
          signId: s.signId,
          area: s.sites[0] ?? '',
          score: s.severity ?? 0,
          quality: s.quality,
          laterality: s.laterality,
          durationHours: s.durationHours,
        }));
      const painAbsent = painRows.some((s) => s.state === 'ABSENT');
      if (painAbsent && painItems.length > 0) {
        report('error', '狀態', '同一階段同時有「沒有疼痛」及有分數的疼痛項目，請只保留其中一種');
      }

      let pain: number | null = null;
      let painSource: PainSource = 'NONE';
      if (painItems.length >= 2) {
        if (phasePain !== null) {
          pain = phasePain;
          painSource = 'PHASE_PAIN_FIELD';
        }
        report(
          'warning',
          '程度',
          `有 ${String(painItems.length)} 個疼痛項目；遊戲只有一個疼痛分數，彙總規則尚未決定（待 Eric 確認），目前只讀階段疼痛欄，各部位分數只儲存`,
        );
      } else if (painItems.length === 1 && painItems[0] !== undefined) {
        const only = painItems[0].score;
        if (phasePain !== null && phasePain !== only) {
          report(
            'error',
            painField,
            `階段疼痛欄 ${String(phasePain)} 與唯一疼痛項目 ${String(only)} 不一致；只有一個疼痛項目時兩者必須相同`,
          );
        } else {
          pain = only;
          painSource = phasePain === null ? 'SINGLE_PAIN_ITEM' : 'PHASE_PAIN_FIELD';
          if (phasePain === null) {
            report(
              'warning',
              painField,
              `階段疼痛欄空白；只有一個疼痛項目，轉換時採用其分數 ${String(only)}`,
            );
          }
        }
      } else if (painAbsent) {
        if (phasePain !== null && phasePain !== 0) {
          report('error', painField, `已標示「沒有疼痛」但階段疼痛欄為 ${String(phasePain)}`);
        } else {
          pain = 0;
          painSource = 'ABSENT_ROW';
        }
      } else if (phasePain !== null) {
        pain = phasePain;
        painSource = 'PHASE_PAIN_FIELD';
      }

      const explicitUnknown: MechanismLink[] = [];
      for (const link of ['PAIN', 'AGITATION', 'NAUSEA'] as const) {
        const linked = here.filter((s) => byId.get(s.signId)?.link === link);
        const hasValue = linked.some((s) => s.state !== 'UNKNOWN');
        if (!hasValue && linked.some((s) => s.state === 'UNKNOWN')) explicitUnknown.push(link);
      }

      const mechanism = (link: 'AGITATION' | 'NAUSEA'): number | null => {
        const row = here.find((s) => byId.get(s.signId)?.link === link);
        if (row === undefined) return null;
        if (row.state === 'ABSENT') return 0;
        if (row.state === 'PRESENT' && row.severity !== null) return row.severity;
        if (row.state === 'PRESENT') {
          report(
            'error',
            '程度',
            `「${byId.get(row.signId)?.nameZh ?? link}」狀態為「有」但沒有填分級`,
          );
        }
        return null;
      };

      const hintText = here
        .map((s) => {
          const item = byId.get(s.signId);
          return item === undefined ? null : hintFor(s, item);
        })
        .filter((x): x is string => x !== null);

      const covered = (phrase: string): boolean =>
        here.some((s) => {
          const item = byId.get(s.signId);
          if (item === undefined) return false;
          return [item.nameZh, ...item.aliases].some((name) => phrase.includes(name));
        });
      const legacyOnly = legacySymptoms.filter((phrase) => !covered(phrase));

      out.push({
        caseId: info.caseId,
        caseNumber: info.caseNumber,
        phase: phase.id,
        gameValues: { pain, agitation: mechanism('AGITATION'), nausea: mechanism('NAUSEA') },
        painSource,
        painItems,
        painAbsent,
        explicitUnknown,
        painAggregation: painItems.length >= 2 ? 'UNDECIDED' : 'NOT_NEEDED',
        hintText,
        legacySymptoms,
        legacyOnly,
      });
    }
  }
  return out;
}

export function planSignsSymptoms(
  snapshot: NotionSnapshotBundle & SignSnapshotExtras,
  existing: readonly ExistingSignCode[] = [],
): SignsPlan {
  const sink = new IssueSink();
  const catalogRows = snapshot.signCatalog ?? [];
  const settingRows = snapshot.caseSignSettings ?? [];
  const { catalog, context } = planCatalog(catalogRows, existing, sink);
  const cases = indexCases(snapshot.cases);
  const settings = planSettings(settingRows, context, cases, sink);
  const phases = planPhases(settings, catalog, cases, sink);

  const errors = sink.issues.filter((i) => i.severity === 'error').length;
  const legacyOnly = phases.reduce((sum, p) => sum + p.legacyOnly.length, 0);
  const summary = [
    `症狀及體徵目錄：${String(catalog.length)} / ${String(catalogRows.length)}；病例設定：${String(settings.length)} / ${String(settingRows.length)}`,
    `已接通數值機制的目錄項目：${String(catalog.filter((c) => c.wiring === 'NUMERIC_MECHANISM').length)}；只儲存：${String(catalog.filter((c) => c.wiring === 'STORED_ONLY').length)}`,
    `舊文字中尚未對應到結構化項目的短語：${String(legacyOnly)}（原文保留，待人工配對）`,
    `錯誤 ${String(errors)}；警告 ${String(sink.issues.length - errors)}`,
  ];
  return { issues: sink.issues, catalog, settings, phases, summary };
}

export interface CombinedPlan extends NotionSyncPlan {
  readonly signs: SignsPlan;
}

export function planAllWithSigns(
  snapshot: NotionSnapshotBundle & SignSnapshotExtras,
  refs: GameReferenceData,
  existing: readonly ExistingSignCode[] = [],
): CombinedPlan {
  const base = planNotionSync(snapshot, refs);
  const signs = planSignsSymptoms(snapshot, existing);
  return {
    ...base,
    issues: [...base.issues, ...signs.issues],
    summary: [...base.summary, ...signs.summary],
    signs,
  };
}

function readRows(path: string): NotionRow[] | undefined {
  if (!existsSync(path)) return undefined;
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

/** 快照內有 14、15 號檔案才處理症狀及體徵；沒有就完全略過（不影響其他轉換）。 */
export function loadSignSnapshotExtras(dir: string): SignSnapshotExtras {
  return {
    signCatalog: readRows(join(dir, '14_sign_symptom_catalog.json')),
    caseSignSettings: readRows(join(dir, '15_case_sign_settings.json')),
  };
}

/** 已入遊戲表的項目：沿用原有代碼，不因英文名稱改動而變更。 */
export function loadExistingSignCodes(dataDir: string): ExistingSignCode[] {
  const path = join(dataDir, 'signs-symptoms.json');
  if (!existsSync(path)) return [];
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((row: unknown) => {
    if (typeof row !== 'object' || row === null) return [];
    const { id, notionPageId } = row as { id?: unknown; notionPageId?: unknown };
    return typeof id === 'string' && typeof notionPageId === 'string' ? [{ id, notionPageId }] : [];
  });
}

export interface WriteSignOutputsOptions {
  readonly outDir: string;
  readonly backupDir: string;
  readonly dryRun: boolean;
  /** 同時把目錄寫入遊戲表 src/content/data/signs-symptoms.json（只含目錄，不含病例設定）。 */
  readonly gameTablePath?: string | undefined;
}

function writeAtomic(
  targetPath: string,
  content: string,
  options: WriteSignOutputsOptions,
  stamp: string,
  log: (line: string) => void,
): void {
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
}

export function writeSignOutputs(
  plan: SignsPlan,
  options: WriteSignOutputsOptions,
  log: (line: string) => void = console.log,
): boolean {
  const errors = plan.issues.filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    log(`❌ 症狀及體徵尚有 ${String(errors.length)} 筆錯誤，拒絕寫入。`);
    return false;
  }
  const stamp = new Date().toISOString().replace(/[:.]/gu, '-');
  const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
  writeAtomic(
    join(options.outDir, 'signs-symptoms.candidate.json'),
    json(plan.catalog),
    options,
    stamp,
    log,
  );
  writeAtomic(
    join(options.outDir, 'case-sign-settings.candidate.json'),
    json(plan.settings),
    options,
    stamp,
    log,
  );
  writeAtomic(
    join(options.outDir, 'case-phase-signs.candidate.json'),
    json(plan.phases),
    options,
    stamp,
    log,
  );
  if (options.gameTablePath !== undefined) {
    writeAtomic(options.gameTablePath, json(plan.catalog), options, stamp, log);
  }
  return true;
}
