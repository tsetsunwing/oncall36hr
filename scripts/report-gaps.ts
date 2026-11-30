/**
 * 產生遊戲報告內容缺口清單。
 *
 *   tsx scripts/report-gaps.ts               列出文字摘要
 *   tsx scripts/report-gaps.ts --json        輸出完整 JSON（結果排序固定）
 *   tsx scripts/report-gaps.ts --out <檔案>  同時把 JSON 寫入檔案
 *   tsx scripts/report-gaps.ts --check       只檢查清單本身是否完整（沒有項目被略過），有問題則 exit 1
 *   tsx scripts/report-gaps.ts --fail-on-gaps  存在任何缺少內容的項目時 exit 1（供審核門檻使用）
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildReportGapList,
  checkReportGapList,
  formatReportGapList,
} from '../src/engine/results/gaps';
import { nodeContent } from './node-content';

const args = process.argv.slice(2);
const tables = nodeContent().tables;
const list = buildReportGapList(tables);
const issues = checkReportGapList(tables, list);

if (issues.length > 0) {
  console.error(issues.join('\n'));
  console.error(`缺口清單不完整：${String(issues.length)} 個問題。`);
  process.exit(1);
}

const json = `${JSON.stringify(list, null, 2)}\n`;
const outIndex = args.indexOf('--out');
const outFile = outIndex >= 0 ? args[outIndex + 1] : undefined;
if (outIndex >= 0 && !outFile) {
  console.error('--out 需要檔案路徑');
  process.exit(1);
}
if (outFile) writeFileSync(resolve(outFile), json);

if (args.includes('--json')) process.stdout.write(json);
else if (!args.includes('--check')) console.log(formatReportGapList(list));
else
  console.log(
    `缺口清單完整：${String(list.summary.orderableResults)} 項結果、${String(list.summary.cases)} 個個案，沒有被略過的項目。`,
  );

const open = list.summary.sharedMissing + list.summary.caseLabMissing;
if (args.includes('--fail-on-gaps') && open > 0) {
  console.error(`仍有 ${String(open)} 項缺口（共用報告缺少內容或化驗資料不足）。`);
  process.exit(1);
}
