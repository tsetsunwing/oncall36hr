/** T-F 內容驗證：交叉引用檢查（implementation-plan §15）。只讀 data，唔含遊戲邏輯。 */
import { validateCaseResults } from './caseResultRefs';
import type { GameConfig } from './schema/config';
import type { ContentIssue } from './schema/issues';
import { ENDING_REASONS, ROUND_CATEGORIES, SELF_CARE_IDS } from './schema/m6Tables';
import { ACLS_ACTIONS, VITAL_KEYS } from './schema/m2Tables';
import { CONCERN_CATEGORIES } from './schema/m3Tables';
import { DEATH_STEPS } from './schema/m5Tables';
import type { Tables } from './schema/tables';
import { WARD_CODES, WARD_TO_CONSULT_DEPT } from './wards';
import { ANTIBIOTIC_CLASS_MAPPINGS, ANTIBIOTIC_DRUG_ENTRIES } from './antibioticClasses';

const RESULT_TYPES: readonly string[] = [
  'LAB_BLOOD',
  'ECG',
  'XRAY',
  'CT',
  'ULTRASOUND',
  'ABG',
  'BLOOD_CULTURE',
  'CROSSMATCH',
];
const RESULT_TOKEN = /^(vital|rhythm|mews|patient)\./;

export function validateCrossReferences(tables: Tables, config?: GameConfig): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const add = (table: string, path: string, message: string) => {
    issues.push({ table, path, message });
  };
  const ids = (rows: readonly { id: string }[]) => new Set(rows.map((r) => r.id));

  const trajectoryIds = ids(tables.trajectories);
  const rhythmIds = ids(tables.rhythms);
  const catalogIds = ids(tables['order-catalog']);
  const formularyIds = ids(tables.formulary);
  const wardCodeSet = new Set(WARD_CODES);
  const allFsmStates = new Set(tables['case-fsm'].flatMap((f) => Object.keys(f.states)));
  const fsmById = new Map(tables['case-fsm'].map((f) => [f.id, f]));

  tables.trajectories.forEach((t, i) => {
    if (!rhythmIds.has(t.rhythm))
      add('trajectories', `${String(i)}.rhythm`, `未知 rhythm：${t.rhythm}`);
  });

  tables['case-fsm'].forEach((fsm, i) => {
    if (!(fsm.initial in fsm.states)) {
      add('case-fsm', `${String(i)}.initial`, `初始狀態 ${fsm.initial} 不在 states 內`);
    }
    for (const [state, def] of Object.entries(fsm.states)) {
      if (!trajectoryIds.has(def.trajectory)) {
        add('case-fsm', `${String(i)}.states.${state}`, `未知 trajectory：${def.trajectory}`);
      }
    }
    fsm.transitions.forEach((tr, j) => {
      for (const end of [tr.from, tr.to]) {
        if (!(end in fsm.states)) {
          add('case-fsm', `${String(i)}.transitions.${String(j)}`, `轉移引用未知狀態：${end}`);
        }
      }
    });
  });

  tables['case-templates'].forEach((tpl, i) => {
    for (const ward of tpl.wards) {
      if (!wardCodeSet.has(ward)) {
        add('case-templates', `${String(i)}.wards`, `未知病房代碼（必須來自 wards.ts）：${ward}`);
      }
    }
    if (config) {
      const demo = config.patient.demographics;
      const effectiveMin = Math.max(demo.ageMin, tpl.ageMin ?? Number.NEGATIVE_INFINITY);
      const effectiveMax = Math.min(demo.ageMax, tpl.ageMax ?? Number.POSITIVE_INFINITY);
      if (effectiveMin > effectiveMax) {
        add(
          'case-templates',
          `${String(i)}.ageMin`,
          `年齡約束 [${String(tpl.ageMin ?? '-∞')}, ${String(tpl.ageMax ?? '+∞')}] 與系統設定 [${String(demo.ageMin)}, ${String(demo.ageMax)}] 無有效交集`,
        );
      }
      if (
        (tpl.sexConstraint === 'F' && demo.femaleShare <= 0) ||
        (tpl.sexConstraint === 'M' && demo.femaleShare >= 1)
      ) {
        add(
          'case-templates',
          `${String(i)}.sexConstraint`,
          `性別約束 ${tpl.sexConstraint} 與系統 femaleShare=${String(demo.femaleShare)} 無有效交集`,
        );
      }
    }
    const fsm = fsmById.get(tpl.fsmId);
    if (!fsm) {
      add('case-templates', `${String(i)}.fsmId`, `未知 case-fsm：${tpl.fsmId}`);
      return;
    }
    for (const state of Object.keys(tpl.symptomsByState)) {
      if (!(state in fsm.states)) {
        add('case-templates', `${String(i)}.symptomsByState.${state}`, `未知 FSM 狀態：${state}`);
      }
    }
  });

  const resultIds = ids(tables.results);
  tables['order-catalog'].forEach((entry, i) => {
    const at = String(i);
    if (entry.formularyId && !formularyIds.has(entry.formularyId)) {
      add('order-catalog', `${at}.formularyId`, `未知 formulary：${entry.formularyId}`);
    }
    if (entry.resultId && !resultIds.has(entry.resultId)) {
      add('order-catalog', `${at}.resultId`, `未知 results：${entry.resultId}`);
    }
    if (RESULT_TYPES.includes(entry.type) && !entry.resultId) {
      add('order-catalog', `${at}.resultId`, `${entry.type} 類 order 必須有 resultId`);
    }
    if (entry.ctProtocol && entry.type !== 'CT') {
      add('order-catalog', `${at}.ctProtocol`, '只有 CT 類 order 可以有 ctProtocol');
    }
    if (entry.type === 'CT' && !entry.ctProtocol) {
      add('order-catalog', `${at}.ctProtocol`, 'CT 類 order 必須註明部位與造影劑（ctProtocol）');
    }
    if (entry.ctProtocol?.contrast === 'CONTRAST' && !entry.requiresContrastScreen) {
      add('order-catalog', `${at}.requiresContrastScreen`, '用造影劑的 CT 必須要求造影劑篩查');
    }
    if (entry.acls) {
      if (entry.pharmacyGate || entry.nurseGate !== 'NEVER') {
        add(
          'order-catalog',
          at,
          '搶救 order（acls）唔經藥房／護士把關：急救唔受 AI 延遲影響（plan §2.4）',
        );
      }
      if (entry.acls.action === 'DRUG' && (entry.type !== 'DRUG' || !entry.formularyId)) {
        add('order-catalog', `${at}.acls`, 'acls DRUG 必須係有 formularyId 嘅 DRUG');
      }
      if (entry.acls.action === 'DEFIB' && !entry.formularyId) {
        add('order-catalog', `${at}.acls`, 'acls DEFIB 必須有 formularyId（能量以劑量表示）');
      }
    } else if (entry.id === 'drug.unlisted') {
      if (entry.formularyId || entry.pharmacyGate || entry.nurseGate !== 'NEVER') {
        add('order-catalog', at, '未收錄治療藥不經藥典，也不為每張單開啟藥房或護士模型把關');
      }
    } else if (entry.type === 'DRUG' && (!entry.formularyId || !entry.pharmacyGate)) {
      add('order-catalog', at, 'DRUG 必須有 formularyId 而且 pharmacyGate 為 true（藥房永遠把關）');
    }
    if (entry.pharmacyGate && entry.type !== 'DRUG') {
      add('order-catalog', `${at}.pharmacyGate`, '只有 DRUG 先經藥房把關');
    }
  });

  const ctProtocolOwners = new Map<string, string>();
  for (const entry of tables['order-catalog']) {
    if (!entry.ctProtocol) continue;
    const key = `${entry.ctProtocol.bodyPart}|${entry.ctProtocol.contrast}`;
    const owner = ctProtocolOwners.get(key);
    if (owner) {
      add('order-catalog', entry.id, `CT 部位與造影劑組合 ${key} 已由 ${owner} 使用`);
    }
    ctProtocolOwners.set(key, entry.id);
  }

  const ctParts = new Set(
    tables['order-catalog'].flatMap((row) => (row.ctProtocol ? [row.ctProtocol.bodyPart] : [])),
  );
  for (const part of ctParts) {
    if (!ctProtocolOwners.has(`${part}|NONE`)) {
      add('order-catalog', '(根)', `CT 部位 ${part} 沒有不用造影劑的項目，搶救選單無法列出`);
    }
  }

  tables.results.forEach((result, i) => {
    for (const [j, item] of result.items.entries()) {
      for (const state of Object.keys(item.byState)) {
        if (state !== '*' && !allFsmStates.has(state)) {
          add('results', `${String(i)}.items.${String(j)}.byState`, `未知 FSM 狀態：${state}`);
        }
      }
      if (!('*' in item.byState) && [...allFsmStates].some((s) => !(s in item.byState))) {
        add(
          'results',
          `${String(i)}.items.${String(j)}.byState`,
          '必須涵蓋所有 FSM 狀態或提供 "*"',
        );
      }
    }
    for (const [state, entry] of Object.entries(result.textByState)) {
      if (state !== '*' && !allFsmStates.has(state)) {
        add('results', `${String(i)}.textByState`, `未知 FSM 狀態：${state}`);
      }
      for (const token of entry.text.matchAll(/\{\{([^}]*)\}\}/g)) {
        if (!RESULT_TOKEN.test(token[1] ?? '')) {
          add('results', `${String(i)}.textByState.${state}`, `未授權 token：${token[1] ?? ''}`);
        }
      }
    }
  });

  const seenCategories = new Set(tables.consequences.map((c) => c.category));
  tables.consequences.forEach((row, i) => {
    if (row.id !== row.category) {
      add('consequences', `${String(i)}.id`, `id 必須等於 category（${row.category}）`);
    }
  });
  for (const category of tables.consequences.length > 0 ? CONCERN_CATEGORIES : []) {
    if (!seenCategories.has(category)) {
      add('consequences', '(根)', `缺少 category：${category}`);
    }
  }

  tables.formulary.forEach((entry, i) => {
    if (!catalogIds.has(entry.catalogId)) {
      add('formulary', `${String(i)}.catalogId`, `未知 order-catalog：${entry.catalogId}`);
    }
  });

  tables['order-effects'].forEach((fx, i) => {
    if (!catalogIds.has(fx.catalogId)) {
      add('order-effects', `${String(i)}.catalogId`, `未知 order-catalog：${fx.catalogId}`);
    }
    for (const state of fx.states) {
      if (state !== '*' && !allFsmStates.has(state)) {
        add('order-effects', `${String(i)}.states`, `未知 FSM 狀態：${state}`);
      }
    }
  });

  tables['quick-words'].forEach((word, i) => {
    if (!catalogIds.has(word.catalogId)) {
      add('quick-words', `${String(i)}.catalogId`, `未知 order-catalog：${word.catalogId}`);
    }
    const executor = word.params?.executor;
    const catalog = tables['order-catalog'].find((r) => r.id === word.catalogId);
    if (executor && catalog && !catalog.executors.includes(executor)) {
      add(
        'quick-words',
        `${String(i)}.params.executor`,
        `${word.catalogId} 唔允許執行者 ${executor}`,
      );
    }
    const drugId = word.params?.drugFormularyId;
    if (drugId && !formularyIds.has(drugId)) {
      add('quick-words', `${String(i)}.params.drugFormularyId`, `未知 formulary：${drugId}`);
    }
  });

  tables.mews.forEach((mews, i) => {
    const sorted = [...mews.bands].sort((a, b) => a.min - b.min);
    let expected = 0;
    sorted.forEach((band, j) => {
      if (band.min !== expected) {
        add('mews', `${String(i)}.bands`, `band 必須由 0 起連續覆蓋，缺口喺 ${String(expected)}`);
      }
      if (band.max === null && j !== sorted.length - 1) {
        add('mews', `${String(i)}.bands`, '只有最後一個 band 可以無上限');
      }
      expected = band.max === null ? Number.POSITIVE_INFINITY : band.max + 1;
    });
    if (expected !== Number.POSITIVE_INFINITY) {
      add('mews', `${String(i)}.bands`, '最後一個 band 必須無上限（max: null）');
    }
    for (const [key, ranges] of Object.entries(mews.components)) {
      if (ranges[0]?.min !== null || ranges[ranges.length - 1]?.max !== null) {
        add('mews', `${String(i)}.components.${key}`, '區間必須由無下限起、至無上限止');
      }
      for (let k = 1; k < ranges.length; k++) {
        if (ranges[k]?.min !== ranges[k - 1]?.max) {
          add('mews', `${String(i)}.components.${key}`, `區間唔連續（第 ${String(k)} 段）`);
        }
      }
    }
  });

  validateWardRefs(tables, add);
  validateAcls(tables, add);
  validateShift(tables, add);
  validateScoring(tables, add);
  validateClinicalAlignments(tables, add);
  validateCaseResults(tables, add);

  return issues;
}

function validateClinicalAlignments(
  tables: Tables,
  add: (table: string, path: string, message: string) => void,
) {
  const deptIds = new Set(tables['consult-departments'].map((r) => r.id));
  if (deptIds.size > 0) {
    for (const code of WARD_CODES) {
      if (!(code in WARD_TO_CONSULT_DEPT)) {
        add('consult-departments', `wardMap.${code}`, `病房 ${code} 缺少顯式會診部門映射`);
        continue;
      }
      const mapped = WARD_TO_CONSULT_DEPT[code];
      if (mapped !== null && mapped !== undefined && !deptIds.has(mapped)) {
        add('consult-departments', `wardMap.${code}`, `未知會診部門映射：${mapped}`);
      }
    }
  }

  const catalogById = new Map(tables['order-catalog'].map((r) => [r.id, r]));
  const formularyById = new Map(tables.formulary.map((r) => [r.id, r]));
  const treatmentIds = new Set(tables['treatment-drugs'].map((r) => r.id));

  // RFT 與 U&E 必須分開且無別名重疊
  const rft = catalogById.get('lab.rft');
  const ue = catalogById.get('lab.ue');
  if (rft && ue) {
    if (rft.resultId && ue.resultId && rft.resultId === ue.resultId) {
      add('order-catalog', 'lab.ue.resultId', 'lab.ue 不可以與 lab.rft 共用同一個 resultId');
    }
    const rftAliases = new Set(rft.aliases.map((a) => a.toLowerCase()));
    for (const alias of ue.aliases) {
      if (rftAliases.has(alias.toLowerCase())) {
        add('order-catalog', 'lab.ue.aliases', `lab.ue 與 lab.rft 共用別名：${alias}`);
      }
    }
  }

  // 抗生素顯式對照表驗證（全表存在時檢查）
  if (formularyById.size > 0 && catalogById.size > 0 && treatmentIds.size > 0) {
    for (const entry of ANTIBIOTIC_DRUG_ENTRIES) {
      const form = formularyById.get(entry.formularyId);
      const cat = catalogById.get(entry.catalogId);
      if (!form) {
        add('formulary', entry.formularyId, `抗生素對照缺少 formulary 條目：${entry.formularyId}`);
      } else if (form.catalogId !== entry.catalogId) {
        add('formulary', entry.formularyId, `formulary ${entry.formularyId} 對應 catalogId 不符`);
      }
      if (!cat) {
        add(
          'order-catalog',
          entry.catalogId,
          `抗生素對照缺少 order-catalog 條目：${entry.catalogId}`,
        );
      }
      if (!treatmentIds.has(entry.treatmentDrugId)) {
        add(
          'treatment-drugs',
          entry.treatmentDrugId,
          `抗生素對照缺少 treatment-drugs 條目：${entry.treatmentDrugId}`,
        );
      }
    }
    const knownDrugs = new Set(ANTIBIOTIC_DRUG_ENTRIES.map((e) => e.drugId));
    for (const cls of ANTIBIOTIC_CLASS_MAPPINGS) {
      for (const m of cls.members) {
        if (!knownDrugs.has(m)) {
          add('formulary', cls.classRef, `抗生素類別 ${cls.classRef} 引用未知成員：${m}`);
        }
      }
    }
  }
}

const REQUIRED_RULES: readonly string[] = [
  'ESCALATION_SKIPPED_LEVEL',
  'ESCALATION_STEP_OK',
  'SBAR_GOOD',
  'SBAR_POOR',
  'CONSULT_GOOD',
  'CONSULT_POOR',
  'DELEGATION_FAILED',
  'CALL_DELEGATED_OK',
  'SBAR_INACCURATE',
  'SBAR_RUDE',
  'FAMILY_EMPATHIC',
  'FAMILY_COLD',
  'FAMILY_CLEAR',
  'FAMILY_VAGUE',
];

function validateWardRefs(
  tables: Tables,
  add: (table: string, path: string, message: string) => void,
) {
  const ruleIds = new Set(tables['scoring-rules'].map((r) => r.id));
  const catalog = new Map(tables['order-catalog'].map((r) => [r.id, r]));
  const deptIds = new Set(tables['consult-departments'].map((r) => r.id));

  for (const rule of tables['scoring-rules'].length > 0 ? REQUIRED_RULES : []) {
    if (!ruleIds.has(rule)) add('scoring-rules', rule, `缺少 M4 必需規則：${rule}`);
  }

  tables['call-templates'].forEach((row, i) => {
    if (row.kind !== 'CALL' && row.kind !== 'ARREST_ALERT') return;
    for (const [response, effect] of Object.entries(row.responses)) {
      for (const event of effect.events) {
        if (!ruleIds.has(event)) {
          add(
            'call-templates',
            `${String(i)}.responses.${response}`,
            `未知 scoring-rules：${event}`,
          );
        }
      }
    }
    if (row.kind !== 'CALL') return;
    for (const dept of row.deptPool ?? []) {
      if (!deptIds.has(dept)) {
        add('call-templates', `${String(i)}.deptPool`, `未知 consult-departments：${dept}`);
      }
    }
  });
  const prefills = tables['call-templates'].filter((r) => r.kind === 'SBAR_PREFILL');
  if (tables['call-templates'].length > 0 && prefills.length !== 1) {
    add(
      'call-templates',
      'SBAR_PREFILL',
      `必須剛好一個 SBAR_PREFILL 模板（現有 ${String(prefills.length)}）`,
    );
  }

  const singleton = (kind: 'ARREST_ALERT' | 'DEATH_SBAR') => {
    const count = tables['call-templates'].filter((r) => r.kind === kind).length;
    if (tables['call-templates'].length > 0 && count !== 1) {
      add('call-templates', kind, `必須剛好一個 ${kind} 模板（現有 ${String(count)}）`);
    }
  };
  singleton('ARREST_ALERT');
  singleton('DEATH_SBAR');
  validateFamilyRefs(tables, ruleIds, add);
  validateSignsSymptoms(tables['signs-symptoms'], add);

  tables['delegation-results'].forEach((row, i) => {
    row.items.forEach((item, j) => {
      if (item.catalogId === undefined) return;
      const entry = catalog.get(item.catalogId);
      if (!entry) {
        add(
          'delegation-results',
          `${String(i)}.items.${String(j)}`,
          `未知 order-catalog：${item.catalogId}`,
        );
      } else if (!entry.executors.includes('SUBORDINATE')) {
        add(
          'delegation-results',
          `${String(i)}.items.${String(j)}`,
          `${item.catalogId} 不允許下屬執行`,
        );
      }
    });
  });

  const beds = tables['ward-layout'].filter((r) => r.kind === 'BED');
  const bedNumbers = new Set(beds.map((b) => b.bed));
  if (bedNumbers.size !== beds.length) add('ward-layout', 'bed', '床號重複');
  for (let n = 1; n <= beds.length; n++) {
    if (!bedNumbers.has(n)) add('ward-layout', 'bed', `床號必須由 1 起連續，缺 ${String(n)}`);
  }
  const cells = new Set(beds.map((b) => `${String(b.row)},${String(b.col)}`));
  if (cells.size !== beds.length) add('ward-layout', 'row,col', '兩張床佔用同一格');
  const zones = new Set(beds.map((b) => b.zone));
  for (const nurse of tables['nurse-roster']) {
    if (!zones.has(nurse.zone)) add('nurse-roster', nurse.id, `護士分區 ${nurse.zone} 沒有床位`);
  }
  for (const zone of tables['nurse-roster'].length > 0 ? zones : []) {
    for (const shift of ['DAY', 'NIGHT'] as const) {
      if (!tables['nurse-roster'].some((n) => n.zone === zone && n.shift === shift)) {
        add('nurse-roster', `${zone}.${shift}`, `分區 ${zone} 的 ${shift} 班沒有護士`);
      }
    }
  }
  if (beds.length > 0 && !tables['ward-layout'].some((r) => r.kind === 'WALK')) {
    add('ward-layout', 'WALK', '缺少行走時間');
  }

  for (const rank of tables.subordinates.length > 0 ? (['HO', 'MO'] as const) : []) {
    for (const level of ['NOVICE', 'NORMAL', 'SENIOR'] as const) {
      if (!tables.subordinates.some((r) => r.rank === rank && r.level === level)) {
        add('subordinates', `${rank}.${level}`, `缺少 ${rank} 的 ${level} 下屬`);
      }
    }
  }
}

function validateAcls(
  tables: Tables,
  add: (table: string, path: string, message: string) => void,
): void {
  const rhythmById = new Map(tables.rhythms.map((r) => [r.id, r]));
  const catalogIds = new Set(tables['order-catalog'].map((r) => r.id));
  const formularyIds = new Set(tables.formulary.map((r) => r.id));
  const trajectoryIds = new Set(tables.trajectories.map((r) => r.id));
  const acls = tables['acls-transitions'];
  const rhythmRows = acls.flatMap((r) => (r.kind === 'RHYTHM' ? [r] : []));
  const models = acls.flatMap((r) => (r.kind === 'MODEL' ? [r] : []));
  const causeIds = new Set(acls.flatMap((r) => (r.kind === 'CAUSE' ? [r.id] : [])));
  const setFlags = new Set(tables['order-catalog'].flatMap((r) => r.setsFlags));

  const pulseless = (table: string, path: string, rhythm: string) => {
    const row = rhythmById.get(rhythm);
    if (!row) add(table, path, `未知 rhythm：${rhythm}`);
    else if (row.pulse) add(table, path, `${rhythm} 有脈搏，唔可以用作停頓節律`);
  };

  if (acls.length > 0 && models.length !== 1) {
    add('acls-transitions', '(根)', 'acls-transitions 必須有且只有一列 MODEL');
  }
  const covered = new Set(rhythmRows.map((r) => r.rhythm));
  for (const rhythm of tables.rhythms.filter((r) => !r.pulse)) {
    if (acls.length > 0 && !covered.has(rhythm.id)) {
      add('acls-transitions', '(根)', `無脈搏節律 ${rhythm.id} 缺少 RHYTHM 列`);
    }
  }
  const weights = (table: string, path: string, list: readonly { rhythm: string }[]) => {
    for (const w of list) {
      if (!rhythmById.has(w.rhythm)) add(table, path, `未知 rhythm：${w.rhythm}`);
    }
  };
  acls.forEach((row, i) => {
    const at = String(i);
    if (row.kind === 'RHYTHM') {
      pulseless('acls-transitions', `${at}.rhythm`, row.rhythm);
      if (!trajectoryIds.has(row.trajectory)) {
        add('acls-transitions', `${at}.trajectory`, `未知 trajectory：${row.trajectory}`);
      }
      weights('acls-transitions', `${at}.ifNoShock`, row.ifNoShock);
      weights('acls-transitions', `${at}.ifShocked`, row.ifShocked);
      for (const w of [...row.ifNoShock, ...row.ifShocked]) {
        if (rhythmById.get(w.rhythm)?.pulse) {
          add('acls-transitions', at, `搶救期間下一個節律 ${w.rhythm} 必須係無脈搏節律`);
        }
      }
    } else if (row.kind === 'MODEL') {
      weights('acls-transitions', `${at}.afterRosc`, row.afterRosc);
      for (const w of row.afterRosc) {
        if (rhythmById.get(w.rhythm)?.pulse === false) {
          add('acls-transitions', `${at}.afterRosc`, `ROSC 後節律 ${w.rhythm} 必須有脈搏`);
        }
      }
      weights('acls-transitions', `${at}.postRosc.rearrestRhythms`, row.postRosc.rearrestRhythms);
      for (const w of row.postRosc.rearrestRhythms) pulseless('acls-transitions', at, w.rhythm);
      for (const drug of row.drugs) {
        if (!formularyIds.has(drug.formularyId)) {
          add('acls-transitions', `${at}.drugs`, `未知 formulary：${drug.formularyId}`);
        }
      }
      for (const item of row.postRosc.bundle) {
        for (const c of item.catalogIds) {
          if (!catalogIds.has(c))
            add('acls-transitions', `${at}.postRosc.bundle`, `未知 catalog：${c}`);
        }
      }
      if (row.rosc.min > row.rosc.max) {
        add('acls-transitions', `${at}.rosc`, 'rosc.min 唔可以大過 rosc.max');
      }
      if (row.shock.minEnergyJ > row.shock.maxEnergyJ) {
        add('acls-transitions', `${at}.shock`, 'minEnergyJ 唔可以大過 maxEnergyJ');
      }
      if (!setFlags.has(row.airway.flag)) {
        add('acls-transitions', `${at}.airway.flag`, `冇任何 order 會設定 flag ${row.airway.flag}`);
      }
    } else {
      for (const c of [...row.checkCatalogIds, ...row.treatCatalogIds]) {
        if (!catalogIds.has(c)) add('acls-transitions', at, `未知 catalog：${c}`);
      }
    }
  });
  if (acls.length > 0) {
    for (const action of ACLS_ACTIONS) {
      if (!tables['order-catalog'].some((r) => r.acls?.action === action)) {
        add('order-catalog', '(根)', `缺少搶救 order：${action}`);
      }
    }
  }

  tables['case-fsm'].forEach((fsm, i) => {
    const arrestStates = Object.entries(fsm.states).filter(([, def]) => def.arrest);
    for (const [state, def] of arrestStates) {
      pulseless('case-fsm', `${String(i)}.states.${state}.arrest`, def.arrest?.rhythm ?? '');
    }
    if (arrestStates.length > 0) {
      if (!fsm.postRoscState || !(fsm.postRoscState in fsm.states)) {
        add(
          'case-fsm',
          `${String(i)}.postRoscState`,
          '有 arrest 狀態嘅 FSM 必須指定有效嘅 postRoscState',
        );
      }
    }
  });
  tables['case-templates'].forEach((tpl, i) => {
    for (const cause of tpl.reversibleCauseIds) {
      if (!causeIds.has(cause)) {
        add('case-templates', `${String(i)}.reversibleCauseIds`, `未知病因：${cause}`);
      }
    }
    if (tpl.worseToArrestMin !== undefined) {
      const fsm = tables['case-fsm'].find((f) => f.id === tpl.fsmId);
      const states = fsm ? Object.values(fsm.states) : [];
      if (tpl.reversibleCauseIds.length === 0) {
        add(
          'case-templates',
          `${String(i)}.worseToArrestMin`,
          '設咗惡化至心停時間必須至少標記一個可逆病因',
        );
      }
      if (!states.some((st) => st.worsening)) {
        add('case-templates', `${String(i)}.worseToArrestMin`, '對應 FSM 冇任何 worsening 狀態');
      }
      if (!states.some((st) => st.arrest)) {
        add('case-templates', `${String(i)}.worseToArrestMin`, '對應 FSM 冇心停（arrest）狀態');
      }
    }
  });

  const labItemIds = new Set(
    tables.results.flatMap((r) => (r.kind === 'PANEL' ? r.items.map((item) => item.id) : [])),
  );
  tables['acls-transitions'].forEach((row, i) => {
    if (row.kind !== 'CAUSE') return;
    const { monitor } = row;
    const at = `${String(i)}.monitor`;
    if (monitor.kind === 'LAB' && !labItemIds.has(monitor.key)) {
      add('acls-transitions', at, `心停閾值監察引用未知化驗項目：${monitor.key}`);
    }
    if (monitor.kind === 'VITAL') {
      for (const key of [monitor.key, ...(monitor.companions ?? []).map((c) => c.key)]) {
        if (!(VITAL_KEYS as readonly string[]).includes(key)) {
          add('acls-transitions', at, `心停閾值監察引用未知生命徵象：${key}`);
        }
      }
    }
  });

  const deathModels = tables['death-process'].filter((r) => r.kind === 'MODEL');
  if (tables['death-process'].length > 0) {
    if (deathModels.length !== 1) add('death-process', '(根)', '必須有且只有一列 MODEL');
    for (const step of DEATH_STEPS) {
      const count = tables['death-process'].filter(
        (r) => r.kind === 'STEP' && r.step === step,
      ).length;
      if (count !== 1) add('death-process', '(根)', `步驟 ${step} 必須有且只有一列`);
    }
  }
}

/** 症狀及體徵目錄：同一個名稱、別名或 Notion 頁面不可指向兩個代碼；每個數值機制只可有一個專屬項目。 */
export function validateSignsSymptoms(
  rows: Tables['signs-symptoms'],
  add: (table: string, path: string, message: string) => void,
): void {
  const pages = new Map<string, string>();
  const labels = new Map<string, string>();
  const mechanismOwner = new Map<string, string>();
  const normalise = (raw: string): string => raw.toLowerCase().replace(/\s+/gu, '');
  rows.forEach((row, i) => {
    const at = String(i);
    const priorPage = pages.get(row.notionPageId);
    if (priorPage !== undefined) {
      add('signs-symptoms', `${at}.notionPageId`, `Notion 頁面重複：${priorPage} 與 ${row.id}`);
    }
    pages.set(row.notionPageId, row.id);
    for (const label of [row.nameZh, row.nameEn, ...row.aliases]) {
      const key = normalise(label);
      const prior = labels.get(key);
      if (prior !== undefined && prior !== row.id) {
        add(
          'signs-symptoms',
          `${at}.nameZh`,
          `名稱或別名「${label}」同時指向 ${prior} 與 ${row.id}`,
        );
      }
      labels.set(key, row.id);
    }
    if (row.link === 'AGITATION' || row.link === 'NAUSEA') {
      const prior = mechanismOwner.get(row.link);
      if (prior !== undefined) {
        add('signs-symptoms', `${at}.link`, `數值機制 ${row.link} 已由 ${prior} 使用，不可重複`);
      }
      mechanismOwner.set(row.link, row.id);
    }
  });
}

function validateFamilyRefs(
  tables: Tables,
  ruleIds: ReadonlySet<string>,
  add: (table: string, path: string, message: string) => void,
) {
  const scenarios = tables['family-scenarios'];
  if (scenarios.length === 0) return;
  scenarios.forEach((row, i) => {
    const at = (path: string) => `${String(i)}.${path}`;
    for (const stage of ['OPENING', 'FOLLOWUP'] as const) {
      const ids = row.stages[stage].map((o) => o.id);
      if (new Set(ids).size !== ids.length) {
        add('family-scenarios', at(`stages.${stage}`), '選項 id 重複');
      }
    }
    for (const group of ['empathy', 'clarity'] as const) {
      for (const ruleId of row.scoring[group]) {
        if (ruleId !== null && !ruleIds.has(ruleId)) {
          add('family-scenarios', at(`scoring.${group}`), `未知 scoring-rules：${ruleId}`);
        }
      }
    }
    for (const informed of [false, true]) {
      for (const empathy of [0, 1, 2]) {
        const hits = row.reactions.filter((r) => r.informed === informed && r.empathy === empathy);
        if (hits.length !== 1) {
          add(
            'family-scenarios',
            at('reactions'),
            `informed=${String(informed)}、empathy=${String(empathy)} 必須剛好一行（現有 ${String(hits.length)}）`,
          );
        }
      }
    }
  });
}

const M6_REQUIRED_RULES: readonly string[] = [
  'ROUND_CORRECT',
  'ROUND_CORRECT_HINTED',
  'ROUND_PARTIAL',
  'ROUND_WRONG',
  'ROUND_UNANSWERED',
  'OVERTIME_ENTERED',
  'OVERTIME_MINUTES',
  'HANDOVER_MENTION_NEEDED',
  'HANDOVER_OMIT_NEEDED',
  'HANDOVER_MENTION_STABLE',
  'HANDOVER_FORCED',
  'FAINT',
];

function validateShift(
  tables: Tables,
  add: (table: string, path: string, message: string) => void,
) {
  const ruleIds = new Set(tables['scoring-rules'].map((r) => r.id));
  const topics = tables['rounds-topics'];
  const care = tables['self-care-actions'];
  const endings = tables.endings;
  const energy = tables['energy-config'];
  if (topics.length + care.length + endings.length + energy.length === 0) return;

  for (const rule of M6_REQUIRED_RULES) {
    if (!ruleIds.has(rule)) add('scoring-rules', rule, `缺少 M6 必需規則：${rule}`);
  }

  const templateIds = new Set(tables['case-templates'].map((t) => t.id));
  const diagnoses = new Set(tables['case-templates'].flatMap((t) => t.diagnosisIds));
  const seen = new Set<string>();
  topics.forEach((row, i) => {
    if (row.caseTemplateId !== undefined) {
      if (!templateIds.has(row.caseTemplateId)) {
        add(
          'rounds-topics',
          `${String(i)}.caseTemplateId`,
          `未知 case-templates：${row.caseTemplateId}`,
        );
      }
    } else {
      seen.add(`${row.diagnosisId}/${row.category}`);
    }
    if (!diagnoses.has(row.diagnosisId)) {
      add('rounds-topics', `${String(i)}.diagnosisId`, `冇病例用到診斷：${row.diagnosisId}`);
    }
    const factIds = row.keyFacts.map((f) => f.id);
    if (new Set(factIds).size !== factIds.length) {
      add('rounds-topics', `${String(i)}.keyFacts`, 'keyFacts id 重複');
    }
  });
  for (const diagnosis of diagnoses) {
    for (const category of ROUND_CATEGORIES) {
      if (!seen.has(`${diagnosis}/${category}`)) {
        add('rounds-topics', '(根)', `診斷 ${diagnosis} 缺少 ${category} 題目`);
      }
    }
  }

  if (energy.length !== 1) add('energy-config', '(根)', '必須有且只有一列 MODEL');
  for (const id of SELF_CARE_IDS) {
    if (care.filter((r) => r.id === id).length !== 1) {
      add('self-care-actions', id, `動作 ${id} 必須有且只有一列`);
    }
  }
  care.forEach((row, i) => {
    if (!ruleIds.has(row.rule)) {
      add('self-care-actions', `${String(i)}.rule`, `未知 scoring-rules：${row.rule}`);
    }
  });
  for (const reason of ENDING_REASONS) {
    if (endings.filter((r) => r.reason === reason).length !== 1) {
      add('endings', reason, `結局原因 ${reason} 必須有且只有一列`);
    }
  }
  endings.forEach((row, i) => {
    if (row.tag !== row.reason) add('endings', `${String(i)}.tag`, '標籤必須同原因一致');
  });
}

const M7_REQUIRED_RULES: readonly string[] = [
  'TIME_TO_CPR',
  'TIME_TO_FIRST_SHOCK',
  'CYCLE_GAP',
  'CAUSE_TREATED',
  'ROSC',
  'PATIENT_DEATH',
  'DEATH_PROCESS_DELAY',
  'SHOCK_INAPPROPRIATE',
  'SHOCK_WRONG_ENERGY',
  'ACLS_DRUG_WRONG_DOSE',
  'GATE_OBJECTION_HEEDED',
  'GATE_INSISTED_CONFIRM',
  'GATE_INSISTED_OBJECT',
  'GATE_CONSEQUENCE_LOW',
  'GATE_CONSEQUENCE_MID',
  'GATE_CONSEQUENCE_HIGH',
  'PHARMACY_SAFETY_GOOD',
  'PHARMACY_SAFETY_FAIR',
  'PHARMACY_SAFETY_POOR',
  'REQUIRED_ORDER_ON_TIME',
  'REQUIRED_ORDER_LATE',
  'REQUIRED_ORDER_MISSED',
  'PRIORITY_MOST_URGENT_FIRST',
  'PRIORITY_LOWER_FIRST',
  'SELF_CARE_MEAL_MISSED',
  'SELF_CARE_ENERGY_LOW_AT_END',
  'SELF_CARE_ENERGY_VERY_LOW_AT_END',
];

function validateScoring(
  tables: Tables,
  add: (table: string, path: string, message: string) => void,
) {
  const model = tables['scoring-model'];
  const required = tables['required-actions'];
  if (tables['scoring-rules'].length === 0 && model.length + required.length === 0) return;
  const ruleIds = new Set(tables['scoring-rules'].map((r) => r.id));
  for (const rule of M7_REQUIRED_RULES) {
    if (!ruleIds.has(rule)) add('scoring-rules', rule, `缺少 M7 必需規則：${rule}`);
  }
  if (model.length !== 1) add('scoring-model', '(根)', '必須有且只有一列 MODEL');

  const fsmById = new Map(tables['case-fsm'].map((f) => [f.id, f]));
  const catalog = new Map(tables['order-catalog'].map((r) => [r.id, r]));
  required.forEach((row, i) => {
    const fsm = fsmById.get(row.fsmId);
    if (!fsm) {
      add('required-actions', `${String(i)}.fsmId`, `未知 case-fsm：${row.fsmId}`);
    } else if (!(row.state in fsm.states)) {
      add('required-actions', `${String(i)}.state`, `case-fsm ${row.fsmId} 冇狀態 ${row.state}`);
    }
    for (const catalogId of row.catalogIds) {
      const entry = catalog.get(catalogId);
      if (!entry) {
        add('required-actions', `${String(i)}.catalogIds`, `未知 order-catalog：${catalogId}`);
      } else if (!entry.setsFlags.includes(row.flag)) {
        add(
          'required-actions',
          `${String(i)}.catalogIds`,
          `order ${catalogId} 唔會設定 flag ${row.flag}`,
        );
      }
    }
  });
}
