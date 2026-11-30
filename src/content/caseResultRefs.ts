/** case-results 與共用化驗項目的交叉引用檢查。 */
import type { Tables } from './schema/tables';

type Add = (table: string, path: string, message: string) => void;

const RESULT_TOKEN = /^(vital|rhythm|mews|patient)\./;

/**
 * 同一個項目 id 出現在多張報告時，單位、小數、參考範圍與同診斷同狀態的數值必須一致。
 * 病人起始值只取診斷表（byDiagnosis），所以只檢查這部分；byState 只在報告自己的項目內作後備，不跨報告取用。
 */
function validateSharedItems(tables: Tables, add: Add): void {
  const seen = new Map<
    string,
    { resultId: string; item: Tables['results'][number]['items'][number] }
  >();
  for (const result of [...tables.results].sort((a, b) => a.id.localeCompare(b.id))) {
    for (const item of result.items) {
      const first = seen.get(item.id);
      if (!first) {
        seen.set(item.id, { resultId: result.id, item });
        continue;
      }
      const where = `${result.id} 與 ${first.resultId} 的項目 ${item.id}`;
      const other = first.item;
      if (
        item.unit !== other.unit ||
        item.decimals !== other.decimals ||
        item.ref.low !== other.ref.low ||
        item.ref.high !== other.ref.high
      ) {
        add('results', result.id, `${where} 的單位、小數位或參考範圍不一致`);
      }
      for (const [diagnosis, bucket] of Object.entries(item.byDiagnosis ?? {})) {
        for (const [state, value] of Object.entries(bucket)) {
          const otherValue = other.byDiagnosis?.[diagnosis]?.[state];
          if (otherValue !== undefined && otherValue !== value) {
            add(
              'results',
              result.id,
              `${where} 在診斷 ${diagnosis}、狀態 ${state} 有互相衝突的數值`,
            );
          }
        }
      }
    }
  }
}

export function validateCaseResults(tables: Tables, add: Add): void {
  validateSharedItems(tables, add);
  const templates = new Map(tables['case-templates'].map((row) => [row.id, row]));
  const fsms = new Map(tables['case-fsm'].map((row) => [row.id, row]));
  const results = new Map(tables.results.map((row) => [row.id, row]));
  const orderedResults = new Set(
    tables['order-catalog'].flatMap((row) => (row.resultId ? [row.resultId] : [])),
  );
  const seenKeys = new Map<string, number>();

  tables['case-results'].forEach((row, i) => {
    const at = String(i);
    const template = templates.get(row.caseTemplateId);
    if (!template) {
      add('case-results', `${at}.caseTemplateId`, `未知 case-templates：${row.caseTemplateId}`);
    } else if (row.state !== '*') {
      const fsm = fsms.get(template.fsmId);
      if (fsm && !(row.state in fsm.states)) {
        add(
          'case-results',
          `${at}.state`,
          `個案 ${row.caseTemplateId} 沒有狀態 ${row.state}（可用：${Object.keys(fsm.states).join('、')}，或 *）`,
        );
      }
    }

    const result = results.get(row.resultId);
    if (!result) {
      add('case-results', `${at}.resultId`, `未知 results：${row.resultId}`);
    } else if (row.kind === 'ANALYTE') {
      const item =
        result.kind === 'PANEL' ? result.items.find((x) => x.id === row.analyte) : undefined;
      if (result.kind !== 'PANEL') {
        add('case-results', `${at}.kind`, `${row.resultId} 不是化驗項目，不可寫入 ANALYTE 數值`);
      } else if (!item) {
        add('case-results', `${at}.analyte`, `${row.resultId} 沒有項目 ${String(row.analyte)}`);
      } else if (row.unit !== null && row.unit !== item.unit) {
        add(
          'case-results',
          `${at}.unit`,
          `單位 ${row.unit} 與 ${row.resultId}／${item.id} 的單位 ${item.unit} 不符`,
        );
      }
    } else {
      if (result.kind !== 'REPORT') {
        add('case-results', `${at}.kind`, `${row.resultId} 不是文字報告，不可寫入 TEXT`);
      }
      for (const token of (row.text ?? '').matchAll(/\{\{([^}]*)\}\}/g)) {
        if (!RESULT_TOKEN.test(token[1] ?? '')) {
          add('case-results', `${at}.text`, `未授權 token：${token[1] ?? ''}`);
        }
      }
    }

    const key = [row.caseTemplateId, row.resultId, row.kind, row.analyte ?? '', row.state].join(
      '|',
    );
    const previous = seenKeys.get(key);
    if (previous !== undefined) {
      add(
        'case-results',
        at,
        `與第 ${String(previous)} 列重複（同一個案、檢查、項目、狀態只可有一列）`,
      );
    }
    seenKeys.set(key, i);

    if (row.activation === 'ACTIVE') {
      if (row.reviewStatus !== 'REVIEWED') {
        add(
          'case-results',
          `${at}.activation`,
          '未經臨床審核（PENDING_CLINICAL_REVIEW）的內容不可設為 ACTIVE',
        );
      }
      if (!orderedResults.has(row.resultId)) {
        add(
          'case-results',
          `${at}.resultId`,
          `沒有任何 order-catalog 指向 ${row.resultId}，ACTIVE 內容永遠不會顯示`,
        );
      }
    }
  });
}
