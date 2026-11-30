/**
 * content-review 試算表 ↔ src/content/data 嘅匯出與匯入。
 *
 * 規則：
 * - 先驗證、後寫入：只要有任何一行出錯，所有檔案都唔寫（import:all 亦然）。
 * - 錯誤逐行列出檔案、行號同原因；行號係試算表嘅實際行號（欄名係第 1 行）。
 * - 寫入前一律先備份原檔到 .content-kit-backup/<時間>/。
 * - 只收 status=ACTIVE 嘅藥；空白欄唔會覆蓋原有值；未改動嘅覆寫列原樣保留。
 * - 匯出會覆蓋覆核表，所以要加 --force；覆蓋前同樣先備份。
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
import { normToken, parseDrugEffectTables } from '../src/content/drugEffectRows';
import { isWardCode } from '../src/content/wards';
import {
  caseFsmSchema,
  caseTemplateSchema,
  REVIEW_STATUSES,
  trajectorySchema,
} from '../src/content/schema/m2Tables';
import { roundTopicSchema } from '../src/content/schema/m6Tables';

export type Row = Record<string, string>;

export interface KitPaths {
  readonly reviewDir: string;
  readonly dataDir: string;
  readonly backupDir: string;
}

export interface KitFlags {
  readonly dryRun: boolean;
  readonly force: boolean;
}

export interface Issue {
  readonly file: string;
  readonly line: number | null;
  readonly reason: string;
}

export interface PlannedWrite {
  readonly path: string;
  readonly next: string;
  readonly changed: boolean;
  readonly bom: boolean;
}

export interface Plan {
  readonly name: string;
  readonly issues: readonly Issue[];
  readonly report: readonly string[];
  readonly writes: readonly PlannedWrite[];
}

export class KitError extends Error {
  readonly issues: readonly Issue[];

  constructor(issues: readonly Issue[]) {
    super(issues.map(formatIssue).join('\n'));
    this.name = 'KitError';
    this.issues = issues;
  }
}

export const DEFAULT_PATHS: KitPaths = {
  reviewDir: 'content-review',
  dataDir: 'src/content/data',
  backupDir: '.content-kit-backup',
};

export const DRUG_REVIEW_COLUMNS = [
  'drug_id',
  'name',
  'listed_name',
  'chapter',
  'class',
  'usual_dose_min',
  'usual_dose_max',
  'dose_unit',
  'ordinary_routes',
  'delta_sbp',
  'delta_hr',
  'delta_rr',
  'delta_temp_c',
  'sets_flags',
  'status',
  'note',
] as const;

/** 舊版覆核表用嘅欄名。匯入時照讀；同新欄名並存而值唔同就報錯。 */
export const LEGACY_DRUG_COLUMNS: Readonly<Record<string, string>> = {
  dose_min: 'usual_dose_min',
  dose_max: 'usual_dose_max',
  routes: 'ordinary_routes',
};

export const OVERRIDE_COLUMNS = [
  'drug',
  'usual_dose_min',
  'usual_dose_max',
  'dose_unit',
  'ordinary_routes',
  'delta_sbp',
  'delta_hr',
  'delta_rr',
  'delta_temp_c',
  'status',
  'sets_flags',
  'note',
] as const;

export const DOSE_UNITS = ['mg', 'g', 'microgram', 'mL', 'mmol', 'unit'] as const;
export const ROUTES = ['PO', 'IV', 'IV Infusion', 'IM', 'SC', 'SL', 'NEB', 'IO'] as const;
const DRUG_STATUSES = ['ACTIVE', 'PROVISIONAL', 'EXAMPLE'] as const;
const FLAG_PATTERN = /^[a-z][a-z0-9_.-]*$/u;
const DEFAULT_NOTE = 'PENDING_CLINICAL_REVIEW';

export const CASE_COLUMNS = [
  'case_id',
  'wards',
  'name',
  'code',
  'complaint',
  'diagnosis_id',
  'past_history',
  'known_diagnoses',
  'allergies',
  'reversible_cause_ids',
  'complexity',
  'initial_state',
  'deteriorate_after_min',
  'arrest_rhythm',
  'death_cause',
  'symptoms_initial',
  'symptoms_deteriorating',
  'age_min',
  'age_max',
  'sex_constraint',
  'difficulty',
] as const;

/** 已取消嘅欄（年齡、性別由遊戲隨機抽）。舊覆核表仍有就忽略並提示。 */
const RETIRED_CASE_COLUMNS = ['age', 'sex'] as const;

export const DIAGNOSIS_IDS = [
  'pneumonia',
  'sepsis',
  'cellulitis',
  'uti',
  'copd',
  'hypertension',
  'heart-failure',
  'gi-bleed',
  'pe',
  'acs',
  'end-stage-malignancy',
] as const;

export const ROUNDS_COLUMNS = [
  'id',
  'diagnosis_id',
  'category',
  'focus',
  'question',
  'hints',
  'fact1_text',
  'fact1_keywords',
  'fact2_text',
  'fact2_keywords',
  'fact3_text',
  'fact3_keywords',
  'review_status',
  'note',
] as const;

type Result<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

export interface ParsedRow {
  readonly line: number;
  readonly values: Row;
}

export interface ParsedTable {
  readonly header: readonly string[];
  readonly rows: readonly ParsedRow[];
}

export function parseFlags(argv: readonly string[]): KitFlags {
  return { dryRun: argv.includes('--dry-run'), force: argv.includes('--force') };
}

export function formatIssue(issue: Issue): string {
  const where = issue.line === null ? issue.file : `${issue.file}:${String(issue.line)}`;
  return `✗ ${where}  ${issue.reason}`;
}

export function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split('|')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function cellOf(values: Row, key: string): string {
  return (values[key] ?? '').trim();
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function listOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((item) => textOf(item)).filter((item) => item !== '')
    : [];
}

function objectsOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

/** 原樣讀 CSV，保留欄名同行號（行號 = 試算表內嘅實際行，欄名係第 1 行）。 */
export function parseTable(input: string): ParsedTable {
  const source = input.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n');
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;

  const endRow = (): void => {
    cells.push(field);
    if (cells.some((cell) => cell.trim() !== '')) records.push({ line: rowLine, cells });
    cells = [];
    field = '';
  };

  for (let index = 0; index < source.length; index += 1) {
    const ch = source[index] ?? '';
    if (quoted) {
      if (ch === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else quoted = false;
      } else {
        if (ch === '\n') line += 1;
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === ',') {
      cells.push(field);
      field = '';
      continue;
    }
    if (ch === '\n') {
      endRow();
      line += 1;
      rowLine = line;
      continue;
    }
    field += ch;
  }
  if (field !== '' || cells.length > 0) endRow();

  const [header, ...body] = records;
  if (!header) return { header: [], rows: [] };
  const keys = header.cells.map((key) => key.trim());
  const rows = body.map(({ line: rowNo, cells: values }) => {
    const row: Row = {};
    keys.forEach((key, cellIndex) => {
      if (key !== '') row[key] = (values[cellIndex] ?? '').trim();
    });
    return { line: rowNo, values: row };
  });
  return { header: keys, rows };
}

function quote(value: string): string {
  return /[",\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value;
}

export function toCsv(columns: readonly string[], rows: readonly Row[]): string {
  const body = rows.map((row) => columns.map((column) => quote(row[column] ?? '')).join(','));
  return `${[columns.join(','), ...body].join('\n')}\n`;
}

function withBom(text: string): string {
  return text.startsWith('\uFEFF') ? text : `\uFEFF${text}`;
}

export function backupStamp(now: Date = new Date()): string {
  return now.toISOString().replace(/[:.]/gu, '-');
}

function backupFile(path: string, paths: KitPaths, stamp: string): string | null {
  if (!existsSync(path)) return null;
  const dest = join(paths.backupDir, stamp, basename(path));
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(path, dest);
  return dest;
}

function atomicWrite(path: string, body: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${String(process.pid)}`;
  writeFileSync(tmp, body, 'utf8');
  renameSync(tmp, path);
}

function readText(path: string): string {
  return readFileSync(path, 'utf8');
}

function readJsonArray(path: string): Record<string, unknown>[] {
  return objectsOf(JSON.parse(readText(path)) as unknown);
}

function jsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function requireFile(path: string, hint: string): string {
  if (!existsSync(path))
    throw new KitError([{ file: path, line: null, reason: `找唔到檔案，${hint}` }]);
  return readText(path);
}

function numberOf(
  raw: string,
  label: string,
  options: { readonly nonNegative: boolean },
): Result<number> {
  if (raw === '') return { ok: false, reason: `${label} 空白` };
  const value = Number(raw);
  if (!Number.isFinite(value)) return { ok: false, reason: `${label} 不是數字：${raw}` };
  if (options.nonNegative && value < 0) return { ok: false, reason: `${label} 不能是負數：${raw}` };
  return { ok: true, value };
}

function canonicalFrom(options: readonly string[], raw: string): string | undefined {
  const key = normToken(raw);
  return options.find((option) => normToken(option) === key);
}

// —— Drugs ——

interface TreatmentDrugRow {
  readonly id: string;
  readonly name: string;
  readonly listedName: string;
  readonly chapter: string;
  readonly classes: readonly string[];
}

export function drugReviewRows(drugs: readonly TreatmentDrugRow[], classesText: string): Row[] {
  const byClass = new Map<string, Row>();
  for (const { values } of parseTable(classesText).rows)
    byClass.set(cellOf(values, 'class'), values);
  return drugs.map((drug) => {
    const cls = drug.classes.map((name) => byClass.get(name)).find((row) => row !== undefined);
    const pick = (key: string): string => (cls ? cellOf(cls, key) : '');
    return {
      drug_id: drug.id,
      name: drug.name,
      listed_name: drug.listedName,
      chapter: drug.chapter,
      class: pick('class'),
      usual_dose_min: pick('usual_dose_min'),
      usual_dose_max: pick('usual_dose_max'),
      dose_unit: pick('dose_unit'),
      ordinary_routes: pick('ordinary_routes'),
      delta_sbp: pick('delta_sbp'),
      delta_hr: pick('delta_hr'),
      delta_rr: pick('delta_rr'),
      delta_temp_c: pick('delta_temp_c'),
      sets_flags: '',
      status: '',
      note: cls ? DEFAULT_NOTE : 'NO_CLASS_MATCH',
    };
  });
}

export interface DrugsImportInput {
  readonly reviewFile: string;
  readonly reviewText: string;
  readonly overridesFile: string;
  readonly overridesText: string;
  readonly classesText: string;
  readonly categoriesText: string;
  readonly drugNames: readonly string[];
}

/** 同一個值嘅新舊欄名如果唔一樣，就報錯；只有一邊有值就用嗰邊。 */
function drugCell(
  header: ReadonlySet<string>,
  values: Row,
  canonical: string,
): { readonly value: string; readonly conflict: string | null } {
  const legacy = Object.keys(LEGACY_DRUG_COLUMNS).filter(
    (key) => LEGACY_DRUG_COLUMNS[key] === canonical && header.has(key),
  );
  const candidates = [canonical, ...legacy]
    .filter((key) => header.has(key))
    .map((key) => ({ key, value: cellOf(values, key) }))
    .filter((candidate) => candidate.value !== '');
  const [first] = candidates;
  if (!first) return { value: '', conflict: null };
  const clash = candidates.find((candidate) => candidate.value !== first.value);
  if (clash) {
    return {
      value: first.value,
      conflict: `${first.key} 同 ${clash.key} 兩欄都有值但唔同（${first.value} ≠ ${clash.value}），請只留一欄`,
    };
  }
  return { value: first.value, conflict: null };
}

const REQUIRED_DRUG_COLUMNS = [
  'name',
  'status',
  'usual_dose_min',
  'usual_dose_max',
  'dose_unit',
  'ordinary_routes',
  'delta_sbp',
  'delta_hr',
  'delta_rr',
  'delta_temp_c',
] as const;

interface DrugOverrideValues {
  readonly drug: string;
  readonly usual_dose_min: string;
  readonly usual_dose_max: string;
  readonly dose_unit: string;
  readonly ordinary_routes: string;
  readonly delta_sbp: string;
  readonly delta_hr: string;
  readonly delta_rr: string;
  readonly delta_temp_c: string;
  readonly status: 'ACTIVE';
  readonly sets_flags: string;
  readonly note: string;
}

function validateActiveDrug(
  values: Row,
  header: ReadonlySet<string>,
  drugNames: ReadonlySet<string>,
): { readonly row: DrugOverrideValues | null; readonly reasons: string[] } {
  const reasons: string[] = [];
  const cell = (canonical: string): { value: string; conflict: string | null } =>
    drugCell(header, values, canonical);
  const name = cellOf(values, 'name');
  if (name === '') reasons.push('缺 name');
  else if (!drugNames.has(normToken(name)))
    reasons.push(`藥名「${name}」唔喺 treatment-drugs.json（要完全一致，唔分大小寫）`);

  const minCell = cell('usual_dose_min');
  const maxCell = cell('usual_dose_max');
  const unitCell = cellOf(values, 'dose_unit');
  const routeCell = cell('ordinary_routes');
  const deltaCells = (['delta_sbp', 'delta_hr', 'delta_rr', 'delta_temp_c'] as const).map(
    (key) => ({
      key,
      cell: cellOf(values, key),
    }),
  );
  for (const conflict of [minCell.conflict, maxCell.conflict, routeCell.conflict]) {
    if (conflict) reasons.push(conflict);
  }

  const min = numberOf(minCell.value, 'usual_dose_min', { nonNegative: true });
  const max = numberOf(maxCell.value, 'usual_dose_max', { nonNegative: true });
  if (!min.ok) reasons.push(min.reason);
  if (!max.ok) reasons.push(max.reason);
  if (min.ok && max.ok && min.value > max.value) {
    reasons.push(`usual_dose_min（${minCell.value}）大過 usual_dose_max（${maxCell.value}）`);
  }

  const unit = canonicalFrom(DOSE_UNITS, unitCell);
  if (unitCell === '') reasons.push('dose_unit 空白');
  else if (!unit) reasons.push(`dose_unit「${unitCell}」唔認得（可用：${DOSE_UNITS.join('、')}）`);

  const routes = splitList(routeCell.value).map((raw) => ({
    raw,
    canonical: canonicalFrom(ROUTES, raw),
  }));
  if (routes.length === 0) reasons.push('ordinary_routes 空白');
  for (const route of routes) {
    if (!route.canonical) reasons.push(`途徑「${route.raw}」唔認得（可用：${ROUTES.join('、')}）`);
  }

  const deltaValues = deltaCells.map(({ key, cell: raw }) => {
    const parsed = numberOf(raw, key, { nonNegative: false });
    if (parsed.ok) return parsed.value;
    reasons.push(`${parsed.reason}${raw === '' ? '（無變化請填 0）' : ''}`);
    return null;
  });
  const [sbp, hr, rr, tempC] = deltaValues;

  const flags = splitList(cellOf(values, 'sets_flags'));
  for (const flag of flags) {
    if (!FLAG_PATTERN.test(flag)) {
      reasons.push(
        `sets_flags「${flag}」格式錯（只可用小寫英文、數字、點、底線、減號，例如 ppi.iv）`,
      );
    }
  }

  if (
    reasons.length > 0 ||
    !min.ok ||
    !max.ok ||
    !unit ||
    sbp === null ||
    sbp === undefined ||
    hr === null ||
    hr === undefined ||
    rr === null ||
    rr === undefined ||
    tempC === null ||
    tempC === undefined
  ) {
    return { row: null, reasons };
  }
  return {
    reasons,
    row: {
      drug: name,
      usual_dose_min: String(min.value),
      usual_dose_max: String(max.value),
      dose_unit: unit,
      ordinary_routes: routes.map((route) => route.canonical ?? route.raw).join('|'),
      delta_sbp: String(sbp),
      delta_hr: String(hr),
      delta_rr: String(rr),
      delta_temp_c: String(tempC),
      status: 'ACTIVE',
      sets_flags: flags.join('|'),
      note: cellOf(values, 'note') || DEFAULT_NOTE,
    },
  };
}

export function planDrugsImport(input: DrugsImportInput): Plan {
  const issues: Issue[] = [];
  const report: string[] = [];
  const review = parseTable(input.reviewText);
  const header = new Set(review.header);
  const drugNames = new Set(input.drugNames.map((name) => normToken(name)));

  for (const column of REQUIRED_DRUG_COLUMNS) {
    const legacy = Object.keys(LEGACY_DRUG_COLUMNS).filter(
      (key) => LEGACY_DRUG_COLUMNS[key] === column,
    );
    if (!header.has(column) && !legacy.some((key) => header.has(key))) {
      issues.push({ file: input.reviewFile, line: 1, reason: `缺欄 ${column}` });
    }
  }

  const activeByName = new Map<string, { line: number; row: DrugOverrideValues }>();
  const skipped: string[] = [];
  let activeRows = 0;
  for (const { line, values } of review.rows) {
    const status = cellOf(values, 'status').toUpperCase();
    const label = cellOf(values, 'name') || `第 ${String(line)} 行`;
    if (status === '') {
      skipped.push(`${label}（第 ${String(line)} 行）status 空白`);
      continue;
    }
    if (status !== 'ACTIVE') {
      if (!(DRUG_STATUSES as readonly string[]).includes(status)) {
        issues.push({
          file: input.reviewFile,
          line,
          reason: `status「${cellOf(values, 'status')}」只可以係 ACTIVE、PROVISIONAL、EXAMPLE 或留空`,
        });
      } else {
        skipped.push(`${label}（第 ${String(line)} 行）status=${status}，唔導入`);
      }
      continue;
    }
    activeRows += 1;
    const checked = validateActiveDrug(values, header, drugNames);
    for (const reason of checked.reasons) issues.push({ file: input.reviewFile, line, reason });
    if (!checked.row) continue;
    const key = normToken(checked.row.drug);
    const earlier = activeByName.get(key);
    if (earlier) {
      issues.push({
        file: input.reviewFile,
        line,
        reason: `藥名「${checked.row.drug}」已在第 ${String(earlier.line)} 行以 ACTIVE 出現，同一隻藥只可一行`,
      });
      continue;
    }
    activeByName.set(key, { line, row: checked.row });
  }

  const existing = parseTable(input.overridesText);
  const keptOf = (values: Row): Row => {
    const kept: Row = {};
    for (const column of OVERRIDE_COLUMNS) kept[column] = cellOf(values, column);
    return kept;
  };
  const currentCsv = toCsv(
    OVERRIDE_COLUMNS,
    existing.rows.map(({ values }) => keptOf(values)),
  );
  const incoming = new Map([...activeByName].map(([key, value]) => [key, value.row]));
  const replaced = new Set<string>();
  const nextRows: Row[] = [];
  const diffs: string[] = [];
  let unchanged = 0;
  for (const { values } of existing.rows) {
    const key = normToken(cellOf(values, 'drug'));
    const update = incoming.get(key);
    const kept = keptOf(values);
    if (!update) {
      nextRows.push(kept);
      continue;
    }
    replaced.add(key);
    const changedFields = OVERRIDE_COLUMNS.filter((column) => kept[column] !== update[column]);
    if (changedFields.length === 0) unchanged += 1;
    else {
      diffs.push(
        `  ~ ${update.drug}：${changedFields.map((column) => `${column} ${kept[column] ?? ''}→${update[column]}`).join('；')}`,
      );
    }
    nextRows.push({ ...update });
  }
  const added: string[] = [];
  for (const [key, row] of incoming) {
    if (replaced.has(key)) continue;
    added.push(
      `  + ${row.drug}：${row.usual_dose_min}–${row.usual_dose_max} ${row.dose_unit} [${row.ordinary_routes}]`,
    );
    nextRows.push({ ...row });
  }

  const nextCsv = toCsv(OVERRIDE_COLUMNS, nextRows);
  if (issues.length === 0) {
    try {
      parseDrugEffectTables(input.classesText, nextCsv, input.categoriesText);
    } catch (error) {
      issues.push({
        file: input.overridesFile,
        line: null,
        reason: `寫入後嘅覆寫表驗證失敗：${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  report.push(
    `藥物：ACTIVE ${String(activeRows)} 行 → 新增 ${String(added.length)} · 更新 ${String(diffs.length)} · 不變 ${String(unchanged)}`,
  );
  if (skipped.length > 0)
    report.push(`跳過 ${String(skipped.length)} 行（未填或非 ACTIVE，唔會寫入）`);
  report.push(...added, ...diffs);

  const changed = currentCsv !== nextCsv;
  return {
    name: 'drugs',
    issues,
    report,
    writes: [
      {
        path: input.overridesFile,
        next: nextCsv,
        changed,
        bom: input.overridesText.startsWith('\uFEFF'),
      },
    ],
  };
}

// —— Cases ——

interface CaseTemplateJson {
  readonly id: string;
  readonly fsmId?: string;
  readonly symptomsByState?: Record<string, string[]>;
  readonly [key: string]: unknown;
}

interface CaseFsmJson {
  readonly id: string;
  readonly initial: string;
  readonly states: Record<string, { trajectory?: string; arrest?: { rhythm?: string } }>;
  readonly transitions?: { from: string; to: string; when?: { timeInStateSec?: number } }[];
}

function firstTimeInStateMinutes(fsm: CaseFsmJson | undefined): string {
  const sec = fsm?.transitions?.find((item) => typeof item.when?.timeInStateSec === 'number')?.when
    ?.timeInStateSec;
  return sec === undefined ? '' : String(Math.round(sec / 60));
}

function arrestRhythmOf(fsm: CaseFsmJson | undefined): string {
  const states = fsm ? Object.values(fsm.states) : [];
  return states.find((state) => state.arrest?.rhythm !== undefined)?.arrest?.rhythm ?? '';
}

function symptomsOf(template: CaseTemplateJson, stateId: string | undefined): string {
  if (stateId === undefined) return '';
  return (template.symptomsByState?.[stateId] ?? []).join('|');
}

export function caseReviewRows(
  templates: readonly CaseTemplateJson[],
  fsms: readonly CaseFsmJson[],
): Row[] {
  return templates.map((template) => {
    const fsm = fsms.find((row) => row.id === template.fsmId);
    const demographics = template.demographics as { name?: unknown; code?: unknown } | undefined;
    const worse = fsm?.transitions?.find((tr) => tr.from === fsm.initial)?.to;
    return {
      case_id: template.id,
      wards: listOf(template.wards).join('|'),
      name: textOf(demographics?.name),
      code: textOf(demographics?.code),
      complaint: textOf(template.presentingComplaint),
      diagnosis_id: listOf(template.diagnosisIds).join('|'),
      past_history: listOf(template.pastMedicalHistory).join('|'),
      known_diagnoses: listOf(template.knownDiagnoses).join('|'),
      allergies: listOf(template.allergies).join('|'),
      reversible_cause_ids: listOf(template.reversibleCauseIds).join('|'),
      complexity: textOf(template.complexity),
      initial_state: fsm?.initial ?? '',
      deteriorate_after_min: firstTimeInStateMinutes(fsm),
      arrest_rhythm: arrestRhythmOf(fsm),
      death_cause: textOf(template.deathCause),
      symptoms_initial: symptomsOf(template, fsm?.initial),
      symptoms_deteriorating: symptomsOf(template, worse),
      age_min: typeof template.ageMin === 'number' ? String(template.ageMin) : '',
      age_max: typeof template.ageMax === 'number' ? String(template.ageMax) : '',
      sex_constraint: textOf(template.sexConstraint),
      difficulty: textOf(template.difficulty),
    };
  });
}

export interface CasesImportInput {
  readonly reviewFile: string;
  readonly reviewText: string;
  readonly templatesFile: string;
  readonly fsmFile: string;
  readonly trajectoriesFile: string;
  readonly templates: Record<string, unknown>[];
  readonly fsms: Record<string, unknown>[];
  readonly trajectories: Record<string, unknown>[];
}

const TRAJECTORY_FIELDS = ['target', 'slopePerMin', 'noise', 'rhythm', 'consciousness'] as const;

function zodReasons(error: {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}): string[] {
  return error.issues.map((item) => {
    const where = item.path.map((part) => String(part)).join('.');
    return where === '' ? item.message : `${where}：${item.message}`;
  });
}

export function planCasesImport(input: CasesImportInput): Plan {
  const issues: Issue[] = [];
  const report: string[] = [];
  const table = parseTable(input.reviewText);
  const header = new Set(table.header);
  const templates = [...input.templates];
  const fsms = [...input.fsms];
  const trajectories = [...input.trajectories];
  const knownTemplates = new Set(templates.map((row) => String(row.id)));
  const knownFsms = new Set(fsms.map((row) => String(row.id)));
  const knownTrajectories = new Set(trajectories.map((row) => String(row.id)));
  const seen = new Map<string, number>();
  const added: string[] = [];
  const skippedExisting: string[] = [];
  const ignored = RETIRED_CASE_COLUMNS.filter((column) => header.has(column));
  if (ignored.length > 0) {
    report.push(`忽略已取消嘅欄：${ignored.join('、')}（年齡、性別由遊戲隨機抽）`);
  }

  for (const { line, values } of table.rows) {
    const id = cellOf(values, 'case_id');
    const fail = (reason: string): void => {
      issues.push({ file: input.reviewFile, line, reason: `${id || '（無 case_id）'}：${reason}` });
    };
    if (id === '') {
      fail('case_id 空白');
      continue;
    }
    const first = seen.get(id);
    if (first !== undefined) {
      fail(`case_id 重複（同第 ${String(first)} 行）`);
      continue;
    }
    seen.set(id, line);
    if (knownTemplates.has(id)) {
      skippedExisting.push(`${id}（已存在，cases:import 只新增、唔更新）`);
      continue;
    }

    const diagnosis = splitList(cellOf(values, 'diagnosis_id'))[0] ?? '';
    if (!(DIAGNOSIS_IDS as readonly string[]).includes(diagnosis)) {
      fail(`diagnosis_id「${diagnosis || '空白'}」唔在名單（${DIAGNOSIS_IDS.join('、')}）`);
      continue;
    }
    const wards = splitList(cellOf(values, 'wards'));
    if (wards.length === 0) {
      fail('wards 空白（需至少一個有效病房代碼）');
      continue;
    }
    const badWards = wards.filter((w) => !isWardCode(w));
    if (badWards.length > 0) {
      fail(`wards「${badWards.join('、')}」不在病房標準代碼表（例如已轉用 SRG、AED）`);
      continue;
    }
    const complaint = cellOf(values, 'complaint');
    if (complaint === '') {
      fail('complaint 空白');
      continue;
    }
    const code = cellOf(values, 'code');
    if (code !== 'FULL' && code !== 'DNR') {
      fail(`code「${code || '空白'}」只可以係 FULL 或 DNR（已移除 LIMITED 及預設補全）`);
      continue;
    }
    const complexity = cellOf(values, 'complexity') || 'COMPLEX';
    if (!['SIMPLE', 'COMPLEX', 'SCENARIO'].includes(complexity)) {
      fail(`complexity「${complexity}」只可以係 SIMPLE、COMPLEX 或 SCENARIO`);
      continue;
    }
    const ageMinRaw = cellOf(values, 'age_min');
    const ageMaxRaw = cellOf(values, 'age_max');
    const sexRaw = cellOf(values, 'sex_constraint');
    const difficultyRaw = cellOf(values, 'difficulty');

    let ageMin: number | undefined;
    if (ageMinRaw !== '') {
      const parsed = Number(ageMinRaw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 120) {
        fail(`age_min「${ageMinRaw}」必須係 0–120 整數`);
        continue;
      }
      ageMin = parsed;
    }
    let ageMax: number | undefined;
    if (ageMaxRaw !== '') {
      const parsed = Number(ageMaxRaw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 120) {
        fail(`age_max「${ageMaxRaw}」必須係 0–120 整數`);
        continue;
      }
      ageMax = parsed;
    }
    if (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax) {
      fail(`age_min（${String(ageMin)}）不能大於 age_max（${String(ageMax)}）`);
      continue;
    }
    if (Math.max(18, ageMin ?? 18) > Math.min(90, ageMax ?? 90)) {
      fail('年齡限制與成人隨機範圍 [18, 90] 交集為空');
      continue;
    }
    if (sexRaw !== '' && sexRaw !== 'M' && sexRaw !== 'F') {
      fail(`sex_constraint「${sexRaw}」只可以係 M、F 或留空`);
      continue;
    }
    if (
      difficultyRaw !== '' &&
      difficultyRaw !== 'BASIC' &&
      difficultyRaw !== 'INTERMEDIATE' &&
      difficultyRaw !== 'ADVANCED'
    ) {
      fail(`difficulty「${difficultyRaw}」只可以係 BASIC、INTERMEDIATE、ADVANCED 或留空`);
      continue;
    }
    const minutesRaw = cellOf(values, 'deteriorate_after_min') || '20';
    const minutes = Number(minutesRaw);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      fail(`deteriorate_after_min 必須係正數：${minutesRaw}`);
      continue;
    }

    const trajInitial = `${id}-initial`;
    const trajWorse = `${id}-worse`;
    if (!knownTrajectories.has(trajInitial)) {
      const borrowed =
        trajectories.find((item) => String(item.id).startsWith(`${diagnosis}-`)) ?? trajectories[0];
      if (!borrowed) {
        fail('資料內冇可借用嘅軌跡骨架');
        continue;
      }
      const shape = Object.fromEntries(TRAJECTORY_FIELDS.map((key) => [key, borrowed[key]]));
      trajectories.push({ id: trajInitial, ...shape }, { id: trajWorse, ...shape });
      knownTrajectories.add(trajInitial);
      knownTrajectories.add(trajWorse);
    }

    const rhythm = cellOf(values, 'arrest_rhythm');
    const worseState: Record<string, unknown> = { trajectory: trajWorse };
    if (rhythm !== '') worseState.arrest = { rhythm };
    const fsm = {
      id,
      initial: 'INITIAL',
      salvageable: true,
      states: { INITIAL: { trajectory: trajInitial }, DETERIORATING: worseState },
      transitions: [
        {
          from: 'INITIAL',
          to: 'DETERIORATING',
          when: { timeInStateSec: Math.max(60, Math.round(minutes * 60)) },
          p: 1,
        },
      ],
    };
    const template = {
      id,
      fsmId: id,
      bed: 1,
      demographics: { name: cellOf(values, 'name') || '未命名', code },
      presentingComplaint: complaint.replace(/\|/gu, '、'),
      pastMedicalHistory: splitList(cellOf(values, 'past_history')),
      knownDiagnoses: splitList(cellOf(values, 'known_diagnoses')),
      complexity,
      wards,
      allergies: splitList(cellOf(values, 'allergies')),
      diagnosisIds: [diagnosis],
      diagnosisTerms: splitList(complaint).length > 0 ? splitList(complaint) : [complaint],
      symptomsByState: {
        INITIAL: splitList(cellOf(values, 'symptoms_initial')),
        DETERIORATING: splitList(cellOf(values, 'symptoms_deteriorating')),
      },
      reversibleCauseIds: splitList(cellOf(values, 'reversible_cause_ids')),
      deathCause: cellOf(values, 'death_cause') || '心臟停頓（死因待確認）',
      ...(ageMin !== undefined ? { ageMin } : {}),
      ...(ageMax !== undefined ? { ageMax } : {}),
      ...(sexRaw === 'M' || sexRaw === 'F' ? { sexConstraint: sexRaw } : {}),
      ...(difficultyRaw !== '' ? { difficulty: difficultyRaw } : {}),
    };

    const checkedTemplate = caseTemplateSchema.safeParse(template);
    const checkedFsm = caseFsmSchema.safeParse(fsm);
    if (!checkedTemplate.success)
      for (const reason of zodReasons(checkedTemplate.error)) fail(`病例 ${reason}`);
    if (!checkedFsm.success)
      for (const reason of zodReasons(checkedFsm.error)) fail(`狀態機 ${reason}`);
    const trajectoryChecks = [trajInitial, trajWorse].map((trajId) => {
      const found = trajectories.find((item) => String(item.id) === trajId);
      return trajectorySchema.safeParse(found ?? {});
    });
    for (const check of trajectoryChecks) {
      if (!check.success) for (const reason of zodReasons(check.error)) fail(`軌跡 ${reason}`);
    }
    if (!checkedTemplate.success || !checkedFsm.success) continue;

    if (!knownFsms.has(id)) {
      fsms.push(fsm);
      knownFsms.add(id);
    }
    templates.push(template);
    knownTemplates.add(id);
    added.push(id);
  }

  report.push(
    `病例：新增 ${String(added.length)} 個${added.length > 0 ? `（${added.join('、')}）` : ''}`,
  );
  if (skippedExisting.length > 0) report.push(...skippedExisting.map((item) => `  跳過 ${item}`));

  const templatesNext = jsonText(templates);
  const fsmNext = jsonText(fsms);
  const trajectoriesNext = jsonText(trajectories);
  const changed = added.length > 0;
  return {
    name: 'cases',
    issues,
    report,
    writes: [
      { path: input.templatesFile, next: templatesNext, changed, bom: false },
      { path: input.fsmFile, next: fsmNext, changed, bom: false },
      { path: input.trajectoriesFile, next: trajectoriesNext, changed, bom: false },
    ],
  };
}

// —— Rounds ——

export function roundsReviewRows(topics: readonly Record<string, unknown>[]): Row[] {
  return topics.map((topic) => {
    const facts = objectsOf(topic.keyFacts);
    const factCells = (index: number): { text: string; keywords: string } => ({
      text: textOf(facts[index]?.text),
      keywords: listOf(facts[index]?.keywords).join('|'),
    });
    const [f1, f2, f3] = [factCells(0), factCells(1), factCells(2)];
    return {
      id: textOf(topic.id),
      diagnosis_id: textOf(topic.diagnosisId),
      category: textOf(topic.category),
      focus: textOf(topic.focus),
      question: textOf(topic.question),
      hints: listOf(topic.hints).join('|'),
      fact1_text: f1.text,
      fact1_keywords: f1.keywords,
      fact2_text: f2.text,
      fact2_keywords: f2.keywords,
      fact3_text: f3.text,
      fact3_keywords: f3.keywords,
      review_status: textOf(topic.reviewStatus),
      note: textOf(topic.note),
    };
  });
}

export interface RoundsImportInput {
  readonly reviewFile: string;
  readonly reviewText: string;
  readonly topicsFile: string;
  readonly topics: Record<string, unknown>[];
}

const READ_ONLY_ROUND_COLUMNS: readonly [string, string][] = [
  ['diagnosis_id', 'diagnosisId'],
  ['category', 'category'],
  ['focus', 'focus'],
];

export function planRoundsImport(input: RoundsImportInput): Plan {
  const issues: Issue[] = [];
  const report: string[] = [];
  const table = parseTable(input.reviewText);
  const byId = new Map<string, ParsedRow>();
  for (const parsed of table.rows) {
    const id = cellOf(parsed.values, 'id');
    const fail = (reason: string): void => {
      issues.push({ file: input.reviewFile, line: parsed.line, reason });
    };
    if (id === '') {
      fail('id 空白');
      continue;
    }
    if (byId.has(id)) {
      fail(`題目 id「${id}」重複`);
      continue;
    }
    byId.set(id, parsed);
  }

  const topicIds = new Set(input.topics.map((topic) => textOf(topic.id)));
  for (const [id, parsed] of byId) {
    if (!topicIds.has(id)) {
      issues.push({
        file: input.reviewFile,
        line: parsed.line,
        reason: `未知題目 id「${id}」（唔支援喺 CSV 新增題目）`,
      });
    }
  }

  let updated = 0;
  let readOnlyWarnings = 0;
  const nextTopics = input.topics.map((topic) => {
    const id = textOf(topic.id);
    const parsed = byId.get(id);
    if (!parsed) return topic;
    const values = parsed.values;
    const fail = (reason: string): void => {
      issues.push({ file: input.reviewFile, line: parsed.line, reason: `${id}：${reason}` });
    };

    for (const [column, field] of READ_ONLY_ROUND_COLUMNS) {
      const cell = cellOf(values, column);
      if (cell !== '' && cell !== textOf(topic[field])) {
        readOnlyWarnings += 1;
        report.push(`  ⚠ ${id}（第 ${String(parsed.line)} 行）${column} 係唯讀欄，改動唔會寫入`);
      }
    }

    const facts = objectsOf(topic.keyFacts);
    const keyFacts = facts.map((fact, index) => {
      const n = String(index + 1);
      const textCell = cellOf(values, `fact${n}_text`);
      const keywordsCell = splitList(cellOf(values, `fact${n}_keywords`));
      const next: Record<string, unknown> = {
        id: textOf(fact.id),
        text: textCell !== '' ? textCell : textOf(fact.text),
      };
      if (keywordsCell.length > 0) next.keywords = keywordsCell;
      else if (Array.isArray(fact.keywords)) next.keywords = fact.keywords;
      return next;
    });
    for (let index = facts.length + 1; index <= 3; index += 1) {
      const n = String(index);
      if (cellOf(values, `fact${n}_text`) !== '' || cellOf(values, `fact${n}_keywords`) !== '') {
        fail(`題目只有 ${String(facts.length)} 個要點，唔可以喺 CSV 新增 fact${n}`);
      }
    }

    const next: Record<string, unknown> = { ...topic, keyFacts };
    const question = cellOf(values, 'question');
    if (question !== '') next.question = question;
    const hints = splitList(cellOf(values, 'hints'));
    if (hints.length > 0) next.hints = hints;
    const reviewStatus = cellOf(values, 'review_status');
    if (reviewStatus !== '') {
      if ((REVIEW_STATUSES as readonly string[]).includes(reviewStatus))
        next.reviewStatus = reviewStatus;
      else fail(`review_status「${reviewStatus}」只可以係 ${REVIEW_STATUSES.join('、')}`);
    }
    const note = cellOf(values, 'note');
    if (note !== '') next.note = note;

    const checked = roundTopicSchema.safeParse(next);
    if (!checked.success) {
      for (const reason of zodReasons(checked.error)) fail(reason);
    }
    if (JSON.stringify(next) !== JSON.stringify(topic)) updated += 1;
    return next;
  });

  report.push(
    `巡房題：更新 ${String(updated)} 題（空白欄保留原值；唯讀欄 ${String(readOnlyWarnings)} 處提示）`,
  );
  const changed = JSON.stringify(nextTopics) !== JSON.stringify(input.topics);
  return {
    name: 'rounds',
    issues,
    report,
    writes: [{ path: input.topicsFile, next: jsonText(nextTopics), changed, bom: false }],
  };
}

// —— Commands ——

function reviewPath(paths: KitPaths, name: string): string {
  return join(paths.reviewDir, name);
}

function dataPath(paths: KitPaths, name: string): string {
  return join(paths.dataDir, name);
}

function drugsInput(paths: KitPaths): DrugsImportInput {
  const overridesFile = dataPath(paths, 'drug-effect-overrides.csv');
  const drugs = JSON.parse(readText(dataPath(paths, 'treatment-drugs.json'))) as {
    rows: TreatmentDrugRow[];
  };
  return {
    reviewFile: reviewPath(paths, 'drug-review.csv'),
    reviewText: requireFile(reviewPath(paths, 'drug-review.csv'), '先跑 npm run content:drugs'),
    overridesFile,
    overridesText: readText(overridesFile),
    classesText: readText(dataPath(paths, 'drug-class-effects.csv')),
    categoriesText: readText(dataPath(paths, 'effect-categories.csv')),
    drugNames: drugs.rows.map((row) => row.name),
  };
}

function casesInput(paths: KitPaths): CasesImportInput {
  return {
    reviewFile: reviewPath(paths, 'case-review.csv'),
    reviewText: requireFile(reviewPath(paths, 'case-review.csv'), '先跑 npm run content:cases'),
    templatesFile: dataPath(paths, 'case-templates.json'),
    fsmFile: dataPath(paths, 'case-fsm.json'),
    trajectoriesFile: dataPath(paths, 'trajectories.json'),
    templates: readJsonArray(dataPath(paths, 'case-templates.json')),
    fsms: readJsonArray(dataPath(paths, 'case-fsm.json')),
    trajectories: readJsonArray(dataPath(paths, 'trajectories.json')),
  };
}

function roundsInput(paths: KitPaths): RoundsImportInput {
  return {
    reviewFile: reviewPath(paths, 'rounds-topics.csv'),
    reviewText: requireFile(reviewPath(paths, 'rounds-topics.csv'), '先跑 npm run content:rounds'),
    topicsFile: dataPath(paths, 'rounds-topics.json'),
    topics: readJsonArray(dataPath(paths, 'rounds-topics.json')),
  };
}

function exportCsv(
  path: string,
  columns: readonly string[],
  rows: readonly Row[],
  paths: KitPaths,
  flags: KitFlags,
  log: (line: string) => void,
): void {
  if (existsSync(path) && !flags.force) {
    throw new KitError([
      {
        file: path,
        line: null,
        reason: '已存在，拒絕覆蓋。如要用最新資料重新產生，請加 --force（會先備份舊檔）',
      },
    ]);
  }
  if (flags.dryRun) {
    log(`🔍 dry-run：將寫 ${path}（${String(rows.length)} 行），不寫檔`);
    return;
  }
  const backup = backupFile(path, paths, backupStamp());
  atomicWrite(path, withBom(toCsv(columns, rows)));
  if (backup) log(`🗄️ 已備份舊檔 → ${backup}`);
  log(`✅ ${path}：${String(rows.length)} 行`);
}

function exportDrugs(paths: KitPaths, flags: KitFlags, log: (line: string) => void): void {
  const drugs = (
    JSON.parse(readText(dataPath(paths, 'treatment-drugs.json'))) as { rows: TreatmentDrugRow[] }
  ).rows;
  const rows = drugReviewRows(drugs, readText(dataPath(paths, 'drug-class-effects.csv')));
  const unmatched = rows.filter((row) => row.class === '').length;
  exportCsv(reviewPath(paths, 'drug-review.csv'), DRUG_REVIEW_COLUMNS, rows, paths, flags, log);
  log(`   ${String(unmatched)} 隻藥對不到分類`);
}

function exportCases(paths: KitPaths, flags: KitFlags, log: (line: string) => void): void {
  const rows = caseReviewRows(
    readJsonArray(dataPath(paths, 'case-templates.json')) as CaseTemplateJson[],
    readJsonArray(dataPath(paths, 'case-fsm.json')) as unknown as CaseFsmJson[],
  );
  exportCsv(reviewPath(paths, 'case-review.csv'), CASE_COLUMNS, rows, paths, flags, log);
}

function exportRounds(paths: KitPaths, flags: KitFlags, log: (line: string) => void): void {
  const rows = roundsReviewRows(readJsonArray(dataPath(paths, 'rounds-topics.json')));
  exportCsv(reviewPath(paths, 'rounds-topics.csv'), ROUNDS_COLUMNS, rows, paths, flags, log);
}

function printPlan(plan: Plan, log: (line: string) => void): void {
  log(`── ${plan.name} ──`);
  for (const line of plan.report) log(line);
}

/** 全部計劃先算好；有任何錯誤就一個檔都唔寫。 */
export function commitPlans(
  plans: readonly Plan[],
  paths: KitPaths,
  flags: KitFlags,
  log: (line: string) => void,
): void {
  for (const plan of plans) printPlan(plan, log);
  const issues = plans.flatMap((plan) => plan.issues);
  if (issues.length > 0) {
    throw new KitError(issues);
  }
  const pending = plans.flatMap((plan) => plan.writes.filter((write) => write.changed));
  if (pending.length === 0) {
    log('ℹ️ 冇需要改動嘅檔案，沒有寫入。');
    return;
  }
  if (flags.dryRun) {
    for (const write of pending) log(`🔍 dry-run：會更新 ${write.path}（不寫檔）`);
    return;
  }
  const stamp = backupStamp();
  for (const write of pending) {
    const backup = backupFile(write.path, paths, stamp);
    atomicWrite(write.path, write.bom ? withBom(write.next) : write.next);
    if (backup) log(`🗄️ 已備份 ${write.path} → ${backup}`);
    log(`✅ 已寫入 ${write.path}`);
  }
  log(
    '👉 下一步：npx prettier --write src/content/data，再跑 npm run content:validate；如失敗，用備份還原。',
  );
}

export function runCommand(
  command: string,
  paths: KitPaths,
  flags: KitFlags,
  log: (line: string) => void = console.log,
): void {
  switch (command) {
    case 'drugs:export':
      exportDrugs(paths, flags, log);
      return;
    case 'cases:export':
      exportCases(paths, flags, log);
      return;
    case 'rounds:export':
      exportRounds(paths, flags, log);
      return;
    case 'drugs:import':
      commitPlans([planDrugsImport(drugsInput(paths))], paths, flags, log);
      return;
    case 'cases:import':
      commitPlans([planCasesImport(casesInput(paths))], paths, flags, log);
      return;
    case 'rounds:import':
      commitPlans([planRoundsImport(roundsInput(paths))], paths, flags, log);
      return;
    case 'import:all':
      commitPlans(
        [
          planDrugsImport(drugsInput(paths)),
          planCasesImport(casesInput(paths)),
          planRoundsImport(roundsInput(paths)),
        ],
        paths,
        flags,
        log,
      );
      return;
    default:
      throw new Error(
        `未知指令：${command}。可用：drugs:export|drugs:import|cases:export|cases:import|rounds:export|rounds:import|import:all`,
      );
  }
}
