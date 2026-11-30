/**
 * 症狀及體徵（Signs & Symptoms）標準目錄。
 *
 * 這張表只放「共用目錄」：名稱、類型、身體系統、程度量表，以及遊戲是否有對應的數值機制。
 * 病例專屬的有／沒有、程度、性質、部位不放在這裡，放在病例設定（見 scripts/notion-sync-signs.ts）。
 * 目錄有項目不代表遊戲懂得處理：只有 `link` 不是 NONE 的項目，才有對應的現有數值機制。
 */
import { z } from 'zod';
import { REVIEW_STATUSES } from './m2Tables';

export const SS_TYPES = ['SYMPTOM', 'SIGN'] as const;

export const SS_SYSTEMS = [
  'GENERAL',
  'CARDIOVASCULAR',
  'RESPIRATORY',
  'GASTROINTESTINAL',
  'RENAL_URINARY',
  'NEUROLOGICAL',
  'PSYCHIATRIC',
  'MUSCULOSKELETAL',
  'SKIN',
  'ENDOCRINE_METABOLIC',
  'HAEMATOLOGY_ONCOLOGY',
  'EYE_ENT',
  'OBSTETRICS_GYNAECOLOGY',
  'OTHER',
] as const;

/** 程度量表：NONE 只記錄有或沒有；其餘各有自己的數值範圍。 */
export const SS_SCALES = ['NONE', 'PAIN_0_10', 'GRADE_0_3', 'COUNT_PER_24H'] as const;
export type SsScale = (typeof SS_SCALES)[number];

/** 對應遊戲現有的數值機制（case-fsm 狀態的 pain、agitation、nausea）。 */
export const SS_LINKS = ['NONE', 'PAIN', 'AGITATION', 'NAUSEA'] as const;
export type SsLink = (typeof SS_LINKS)[number];

export const SS_WIRING = ['STORED_ONLY', 'NUMERIC_MECHANISM'] as const;

export const SS_CODE_PATTERN = /^ss\.[a-z0-9]+(?:_[a-z0-9]+)*$/u;

export const SS_LINK_SCALE: Readonly<Record<SsLink, SsScale | null>> = {
  NONE: null,
  PAIN: 'PAIN_0_10',
  AGITATION: 'GRADE_0_3',
  NAUSEA: 'GRADE_0_3',
};

export const signSymptomSchema = z
  .object({
    id: z.string().regex(SS_CODE_PATTERN, '代碼必須是 ss. 開頭的小寫英數字及底線'),
    notionPageId: z.string().min(1),
    nameZh: z.string().min(1),
    nameEn: z.string().min(1),
    aliases: z.array(z.string().min(1)),
    type: z.enum(SS_TYPES),
    system: z.enum(SS_SYSTEMS),
    scale: z.enum(SS_SCALES),
    link: z.enum(SS_LINKS),
    wiring: z.enum(SS_WIRING),
    reviewStatus: z.enum(REVIEW_STATUSES),
    technicalStatus: z.string().min(1),
    activation: z.enum(['INACTIVE', 'ACTIVE']),
    source: z.string(),
    note: z.string(),
    legacyPhrases: z.array(z.string().min(1)),
  })
  .strict()
  .superRefine((row, ctx) => {
    const required = SS_LINK_SCALE[row.link];
    if (required !== null && row.scale !== required) {
      ctx.addIssue({
        code: 'custom',
        path: ['scale'],
        message: `連動 ${row.link} 必須使用量表 ${required}`,
      });
    }
    const expectedWiring = row.link === 'NONE' ? 'STORED_ONLY' : 'NUMERIC_MECHANISM';
    if (row.wiring !== expectedWiring) {
      ctx.addIssue({
        code: 'custom',
        path: ['wiring'],
        message: `連動 ${row.link} 的接通狀態必須是 ${expectedWiring}`,
      });
    }
    if (row.activation === 'ACTIVE' && row.reviewStatus !== 'REVIEWED') {
      ctx.addIssue({
        code: 'custom',
        path: ['activation'],
        message: '未經臨床審核的項目不可啟用',
      });
    }
  });

export type SignSymptom = z.infer<typeof signSymptomSchema>;
