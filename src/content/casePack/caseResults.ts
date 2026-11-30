import type { Tables } from '../schema/tables';
import { resolveResultIdForInvestigation } from './creatorLibrary';
import type { CasePack } from './types';

export type CaseResultDraft = Tables['case-results'][number];

export interface CompiledCaseResults {
  readonly rows: readonly CaseResultDraft[];
  readonly issues: readonly string[];
}

const ANY_STATE = '*';

/**
 * 將個案包內的化驗數值與放射報告轉成個案專屬結果列。
 * 產生的列一律為 INACTIVE、待臨床審核；啟用必須由審核後的流程另行處理。
 * 沒有數值、找不到對應報告或單位不符的項目不會輸出，並列入 issues。
 */
export function compileCasePackResults(
  pack: CasePack,
  tables: Pick<Tables, 'results'>,
): CompiledCaseResults {
  const rows: CaseResultDraft[] = [];
  const issues: string[] = [];
  const results = new Map(tables.results.map((row) => [row.id, row]));
  const seen = new Set<string>();

  const push = (row: Omit<CaseResultDraft, 'id'>, key: string) => {
    if (seen.has(key)) {
      issues.push(`重複的個案結果：${key}`);
      return;
    }
    seen.add(key);
    rows.push({ ...row, id: `cr.${pack.caseId}.${String(rows.length + 1).padStart(3, '0')}` });
  };

  pack.labs.forEach((lab, i) => {
    const where = `labs[${String(i)}] ${lab.testRef}/${lab.analyte}`;
    const resultId = lab.resultId ?? resolveResultIdForInvestigation(lab.testRef);
    if (lab.value === undefined || lab.value === null) {
      issues.push(`${where}：沒有填寫數值，不會輸出（該項目沿用共用規則或顯示資料不足）`);
      return;
    }
    if (!resultId) {
      issues.push(`${where}：找不到對應的檢查報告`);
      return;
    }
    const item = results.get(resultId)?.items.find((candidate) => candidate.id === lab.analyte);
    if (!item) {
      issues.push(`${where}：報告 ${resultId} 沒有項目 ${lab.analyte}`);
      return;
    }
    if (lab.unit !== undefined && lab.unit !== item.unit) {
      issues.push(`${where}：單位 ${lab.unit} 與標準單位 ${item.unit} 不符`);
      return;
    }
    const state = lab.stateKey.trim() === '' ? ANY_STATE : lab.stateKey.trim();
    push(
      {
        caseTemplateId: pack.caseId,
        resultId,
        kind: 'ANALYTE',
        analyte: lab.analyte,
        value: lab.value,
        unit: item.unit,
        text: null,
        abnormal: null,
        state,
        activation: 'INACTIVE',
        reviewStatus: 'PENDING_CLINICAL_REVIEW',
        note: '',
      },
      `${resultId}/${lab.analyte}/${state}`,
    );
  });

  pack.radiology.forEach((rad, i) => {
    const where = `radiology[${String(i)}] ${rad.studyRef}`;
    const resultId = rad.resultId ?? resolveResultIdForInvestigation(rad.studyRef);
    if (rad.textReport.trim() === '') {
      issues.push(
        `${where}：沒有報告文字，不會輸出（報告時間已到時會顯示「報告內容尚未設定（遊戲資料待補充）」）`,
      );
      return;
    }
    if (!resultId || !results.has(resultId)) {
      issues.push(`${where}：找不到對應的檢查報告`);
      return;
    }
    const state = rad.stateKey.trim() === '' ? ANY_STATE : rad.stateKey.trim();
    push(
      {
        caseTemplateId: pack.caseId,
        resultId,
        kind: 'TEXT',
        analyte: null,
        value: null,
        unit: null,
        text: rad.textReport.trim(),
        abnormal: null,
        state,
        activation: 'INACTIVE',
        reviewStatus: 'PENDING_CLINICAL_REVIEW',
        note: '',
      },
      `${resultId}/-/${state}`,
    );
  });

  return { rows, issues };
}
