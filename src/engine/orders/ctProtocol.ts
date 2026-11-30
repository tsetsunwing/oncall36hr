/**
 * 電腦掃描的部位與造影劑組合。搶救選單與一般檢查選單共用同一組目錄項目，
 * 所以兩邊的落單、等候、離房、取消與報告機制完全一樣。
 * 不支援的組合不會借用其他部位的報告，而是明確拒絕。
 */
import type { EngineTables, OrderCatalogRow } from '../case/tables';

export type CtBodyPart = NonNullable<OrderCatalogRow['ctProtocol']>['bodyPart'];
export type CtContrast = NonNullable<OrderCatalogRow['ctProtocol']>['contrast'];

export const CT_BODY_PART_LABELS: Readonly<Record<CtBodyPart, string>> = {
  HEAD: '腦部',
  CHEST: '胸部',
  ABDOMEN_PELVIS: '腹部及盆腔',
  URINARY_TRACT: '泌尿道',
};

export const CT_CONTRAST_LABELS: Readonly<Record<CtContrast, string>> = {
  NONE: '不用造影劑',
  CONTRAST: '用造影劑',
};

export interface CtProtocolEntry {
  catalogId: string;
  bodyPart: CtBodyPart;
  contrast: CtContrast;
}

export function listCtProtocols(tables: EngineTables): CtProtocolEntry[] {
  return tables['order-catalog'].flatMap((row) =>
    row.type === 'CT' && row.ctProtocol
      ? [
          {
            catalogId: row.id,
            bodyPart: row.ctProtocol.bodyPart,
            contrast: row.ctProtocol.contrast,
          },
        ]
      : [],
  );
}

/** 某造影劑選項下可用的部位（有目錄項目、並且有結果表）。 */
export function supportedCtProtocols(
  tables: EngineTables,
  contrast: CtContrast,
): CtProtocolEntry[] {
  const withResult = new Set(
    tables['order-catalog'].flatMap((row) => (row.resultId ? [row.id] : [])),
  );
  return listCtProtocols(tables).filter(
    (entry) => entry.contrast === contrast && withResult.has(entry.catalogId),
  );
}

export type CtResolution =
  | { ok: true; catalogId: string }
  | { ok: false; reason: 'CT_PROTOCOL_UNSUPPORTED'; message: string };

export function resolveCtOrder(
  tables: EngineTables,
  bodyPart: CtBodyPart,
  contrast: CtContrast,
): CtResolution {
  const hit = supportedCtProtocols(tables, contrast).find((entry) => entry.bodyPart === bodyPart);
  if (hit) return { ok: true, catalogId: hit.catalogId };
  const options = supportedCtProtocols(tables, contrast)
    .map((entry) => CT_BODY_PART_LABELS[entry.bodyPart])
    .join('、');
  return {
    ok: false,
    reason: 'CT_PROTOCOL_UNSUPPORTED',
    message: `暫不支援「${CT_BODY_PART_LABELS[bodyPart]}、${CT_CONTRAST_LABELS[contrast]}」的電腦掃描。${CT_CONTRAST_LABELS[contrast]}目前可選：${options || '（沒有）'}。`,
  };
}
