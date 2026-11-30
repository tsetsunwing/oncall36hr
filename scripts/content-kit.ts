/**
 * 內容工具：把「要覆核的內容」匯出成試算表，改完再匯入。
 * 生成器只會產生骨架同預設值，唔會自己發明臨床數字；未覆核嘅一律 PENDING_CLINICAL_REVIEW。
 *
 *   tsx scripts/content-kit.ts drugs:export    [--force] [--dry-run]
 *   tsx scripts/content-kit.ts drugs:import    [--dry-run]   → 只收 status=ACTIVE
 *   tsx scripts/content-kit.ts cases:export    [--force] [--dry-run]
 *   tsx scripts/content-kit.ts cases:import    [--dry-run]   → 只新增病例
 *   tsx scripts/content-kit.ts rounds:export   [--force] [--dry-run]
 *   tsx scripts/content-kit.ts rounds:import   [--dry-run]   → 只更新空白欄以外嘅值
 *   tsx scripts/content-kit.ts import:all      [--dry-run]   → 三者一齊計劃，任何錯誤就全部唔寫
 *
 * 規則見 scripts/content-kit-lib.ts。
 */
import { DEFAULT_PATHS, KitError, parseFlags, runCommand } from './content-kit-lib';

const command = process.argv[2] ?? '';
const flags = parseFlags(process.argv.slice(3));

try {
  runCommand(command, DEFAULT_PATHS, flags);
} catch (error) {
  if (error instanceof KitError) {
    console.error(error.message);
    console.error(`❌ 已中止：${String(error.issues.length)} 個問題，冇寫入任何檔案。`);
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }
  process.exit(1);
}
