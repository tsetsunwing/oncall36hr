#!/usr/bin/env tsx
/**
 * CLI：驗證與轉換 Notion 工作區匯出快照至遊戲內容候選檔。
 *
 * 用法：
 *   npx tsx scripts/notion-sync.ts validate --snapshot-dir <dir> [--allow-incomplete]
 *   npx tsx scripts/notion-sync.ts convert  --snapshot-dir <dir> [--out-dir <dir>] [--dry-run] [--write]
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatNotionIssue,
  loadGameReferenceData,
  loadSnapshotFromDir,
  writeConvertedNotionOutputs,
} from './notion-sync-lib';
import {
  loadExistingSignCodes,
  loadSignSnapshotExtras,
  planAllWithSigns,
  writeSignOutputs,
} from './notion-sync-signs';

function argValue(argv: readonly string[], flag: string): string | undefined {
  const index = argv.indexOf(flag);
  if (index === -1 || index + 1 >= argv.length) return undefined;
  return argv[index + 1];
}

function main(): void {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (cmd !== 'validate' && cmd !== 'convert') {
    console.error(
      '用法：tsx scripts/notion-sync.ts <validate|convert> --snapshot-dir <dir> [--out-dir <dir>] [--dry-run] [--write] [--write-signs-table] [--allow-incomplete]',
    );
    process.exit(1);
  }

  const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const snapshotDir = argValue(argv, '--snapshot-dir');
  if (!snapshotDir) {
    console.error('❌ 必須指定 --snapshot-dir <Notion 快照目錄>');
    process.exit(1);
  }

  const dataDir = argValue(argv, '--data-dir') ?? join(rootDir, 'src', 'content', 'data');
  const outDir = argValue(argv, '--out-dir') ?? join(rootDir, '.notion-sync-out');
  const backupDir = argValue(argv, '--backup-dir') ?? join(outDir, '.backup');
  const allowIncomplete = argv.includes('--allow-incomplete');
  const writeMode = argv.includes('--write') && !argv.includes('--dry-run');

  const snapshot = {
    ...loadSnapshotFromDir(resolve(snapshotDir)),
    ...loadSignSnapshotExtras(resolve(snapshotDir)),
  };
  const refs = loadGameReferenceData(resolve(dataDir));
  const plan = planAllWithSigns(snapshot, refs, loadExistingSignCodes(resolve(dataDir)));

  for (const line of plan.summary) {
    console.log(line);
  }
  for (const issue of plan.issues) {
    console.log(formatNotionIssue(issue));
  }

  const errorCount = plan.issues.filter((i) => i.severity === 'error').length;

  if (cmd === 'validate') {
    if (errorCount > 0 && !allowIncomplete) {
      process.exit(1);
    }
    return;
  }

  const ok = writeConvertedNotionOutputs(
    plan,
    { outDir: resolve(outDir), backupDir: resolve(backupDir), dryRun: !writeMode },
    console.log,
  );
  const signsOk =
    (snapshot.signCatalog === undefined && snapshot.caseSignSettings === undefined) ||
    writeSignOutputs(
      plan.signs,
      {
        outDir: resolve(outDir),
        backupDir: resolve(backupDir),
        dryRun: !writeMode,
        gameTablePath: argv.includes('--write-signs-table')
          ? join(resolve(dataDir), 'signs-symptoms.json')
          : undefined,
      },
      console.log,
    );
  if ((!ok || !signsOk) && !allowIncomplete) {
    process.exit(1);
  }
}

main();
