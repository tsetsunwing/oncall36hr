/**
 * 存檔 schema 遷移機制。
 * 遊戲尚未正式推出，不為舊存檔寫遷移：低於 MIN_SUPPORTED_SCHEMA 的存檔一律在載入時丟棄
 * （見 snapshot.ts 的 SCHEMA_TOO_OLD 與 app/saveService.ts）。
 * 此處只保留通用機制：日後若要支援某個版本之後的升級，可在 `migrations[n]` 登記
 * 「schema n → n + 1」的函數，並同步調高 CURRENT_SCHEMA。
 */
export type RawState = Record<string, unknown>;
export type Migration = (raw: RawState) => RawState;
export type MigrationRegistry = Readonly<Record<number, Migration>>;

export const migrations: MigrationRegistry = {};

export type MigrateResult =
  | { ok: true; raw: RawState; fromSchema: number }
  | {
      ok: false;
      code: 'SCHEMA_MISSING' | 'SCHEMA_TOO_NEW' | 'NO_MIGRATION' | 'MIGRATION_FAILED';
      message: string;
    };

export function migrateRawState(
  raw: RawState,
  targetSchema: number,
  registry: MigrationRegistry = migrations,
): MigrateResult {
  const fromSchema = raw.schema;
  if (typeof fromSchema !== 'number' || !Number.isInteger(fromSchema) || fromSchema < 1) {
    return { ok: false, code: 'SCHEMA_MISSING', message: '存檔缺少有效嘅 schema 版本' };
  }
  if (fromSchema > targetSchema) {
    return {
      ok: false,
      code: 'SCHEMA_TOO_NEW',
      message: `存檔 schema ${String(fromSchema)} 比目前支援嘅 ${String(targetSchema)} 新`,
    };
  }
  let current = raw;
  for (let version = fromSchema; version < targetSchema; version++) {
    const step = registry[version];
    if (!step) {
      return {
        ok: false,
        code: 'NO_MIGRATION',
        message: `缺少 schema ${String(version)} → ${String(version + 1)} 嘅 migration`,
      };
    }
    try {
      current = { ...step(current), schema: version + 1 };
    } catch (error) {
      return {
        ok: false,
        code: 'MIGRATION_FAILED',
        message: `schema ${String(version)} → ${String(version + 1)} migration 失敗：${
          error instanceof Error ? error.message : String(error)
        }`,
      };
    }
  }
  return { ok: true, raw: current, fromSchema };
}
