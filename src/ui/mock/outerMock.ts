/** Layout G outer preview mock data — no engine / demo imports. */

export interface SetupDraft {
  rank: string;
  difficulty: string;
  ward: string;
  shift: string;
  aiMode: string;
}

export const SETUP_FIELD_META = [
  {
    key: 'rank' as const,
    label: '職級',
    hint: 'AC、COS 不可選；影響個案複雜度與巡房難度',
    options: [
      { value: 'HO', label: 'HO House Officer' },
      { value: 'MO', label: 'MO Medical Officer' },
      { value: 'RES', label: 'RES Resident' },
    ],
  },
  {
    key: 'difficulty' as const,
    label: '難度',
    hint: '影響使用中床位數、個案複雜度、電話量及護士資歷',
    options: [
      { value: 'EASY', label: '簡單 EASY' },
      { value: 'MEDIUM', label: '中等 MEDIUM' },
      { value: 'HARD', label: '困難 HARD' },
    ],
  },
  {
    key: 'ward' as const,
    label: '病房',
    hint: '現階段只有內科及外科',
    options: [
      { value: 'MED', label: '內科病房 MED' },
      { value: 'SRG', label: '外科病房 SRG' },
    ],
  },
  {
    key: 'shift' as const,
    label: '班次',
    hint: '超時最多 2 小時，之後強制交更',
    options: [
      { value: 'DAY', label: '日班 DAY 08:00–18:00' },
      { value: 'NIGHT', label: '夜班 NIGHT 18:00–08:00' },
      { value: 'ONCALL', label: 'ONCALL 36h' },
    ],
  },
  {
    key: 'aiMode' as const,
    label: 'AI 模式',
    hint: 'API key 只存放在此瀏覽器',
    options: [
      { value: 'standard', label: '標準 Standard' },
      { value: 'strict', label: '嚴格 Strict' },
      { value: 'off', label: '關閉 Off' },
    ],
  },
];

export const DEFAULT_SETUP: SetupDraft = {
  rank: 'HO',
  difficulty: 'MEDIUM',
  ward: 'MED',
  shift: 'ONCALL',
  aiMode: 'standard',
};

export interface RoundCase {
  id: string;
  bedLabel: string;
  patient: string;
  mews: number;
  promptChi: string;
  choices: { id: string; text: string }[];
  correct: string;
  hit: string;
  miss: string;
  scoring: string;
  hints: string[];
}

export const ROUND_CASES: RoundCase[] = [
  {
    id: 'rc-1',
    bedLabel: '3 號床',
    patient: '王淑芬',
    mews: 3,
    promptChi: '呢位病人氣促惡化，你會先檢查乜？點樣分辨心源性同肺源性原因？',
    choices: [
      { id: 'A', text: '床邊 ECG＋BNP，再看下肢水腫與靜脈壓' },
      { id: 'B', text: '即刻照 Chest X-ray 就夠' },
      { id: 'C', text: '抽血驗 CBC，等報告再決定' },
      { id: 'D', text: '先試利尿劑，有效就是心源性' },
    ],
    correct: 'A',
    hit: '分辨心源／肺源要靠體征＋BNP＋CXR 三線證據',
    miss: '記得評估容量狀態與利尿反應',
    scoring: '計分：答對計入「臨床結果」；不作答或答錯會扣少許分。',
    hints: ['聽診肺部', 'BNP', '床邊 ECG', 'FiO₂ 趨勢'],
  },
  {
    id: 'rc-2',
    bedLabel: '5 號床',
    patient: '黃偉傑',
    mews: 6,
    promptChi: '病人血鉀 6.2 mmol/L 兼有喘促，下一步你會點做？',
    choices: [
      { id: 'A', text: 'IV Calcium gluconate + Insulin-dextrose + 監察 ECG' },
      { id: 'B', text: '口服 Kayexalate，等明日覆驗' },
      { id: 'C', text: '先排期血液透析' },
      { id: 'D', text: 'IV KCl 10 mmol 補鉀' },
    ],
    correct: 'A',
    hit: '高鉀合併 ECG 變化要先心肌保護再移鉀',
    miss: '持續追蹤血鉀與腎功能',
    scoring: '安全相關：錯選 D 會觸發 Safety Gate。',
    hints: ['ECG', 'CBC', '停止可能引起高鉀的藥物'],
  },
  {
    id: 'rc-3',
    bedLabel: '11 號床',
    patient: '林雅婷',
    mews: 5,
    promptChi: '術後 6 小時尿量偏低，你會點評估容量狀態？',
    choices: [
      { id: 'A', text: 'JVP + 黏膜濕潤度 + 最近輸液量／尿量趨勢' },
      { id: 'B', text: '只睇血壓夠唔夠就決定補液' },
      { id: 'C', text: '即刻開 IV furosemide 20 mg' },
      { id: 'D', text: '等晨早 ward round 先處理' },
    ],
    correct: 'A',
    hit: '尿量下降要先排除低灌注與梗阻',
    miss: '必要時考慮膀胱掃描或 Foley 狀態',
    scoring: '優先次序與時效皆會計分。',
    hints: ['膀胱掃描', '最近 BP 趨勢', '術前出入量表'],
  },
];

export type EndTone = 'teal' | 'warn' | 'ok' | 'bad';

export const END_SHIFT_GRADE = '良好 GOOD';

export const END_GRADE_ROWS: {
  id: string;
  title: string;
  detail: string;
  grade: string;
  filled: number;
  tone: EndTone;
}[] = [
  {
    id: 'clinical',
    title: '臨床結果 Clinical outcome',
    detail: '及時升氧並重做 ABG；早期敗血症處理 ×2',
    grade: '良好 GOOD',
    filled: 3,
    tone: 'teal',
  },
  {
    id: 'time',
    title: '時效 Timeliness',
    detail: '3 號床降鉀比理想遲 40 分鐘；即時處理來電 ×3',
    grade: '尚可 FAIR',
    filled: 2,
    tone: 'warn',
  },
  {
    id: 'safety',
    title: '安全 Safety',
    detail: '藥物安全把關全過 ×5；PRN 間隔全部守足',
    grade: '優秀 EXCELLENT',
    filled: 4,
    tone: 'ok',
  },
  {
    id: 'comms',
    title: '溝通 Communication',
    detail: '向 SMO 請示清晰 ×2；5 號床未向家屬交代',
    grade: '良好 GOOD',
    filled: 3,
    tone: 'teal',
  },
];

export const END_OUTCOME_TAGS = [
  { label: '穩定 STABLE', tone: 'success' as const },
  { label: '需留意 CAUTION', tone: 'warn' as const },
  { label: '1 宗死亡 DEATH', tone: 'danger' as const },
];

export const END_KEY_METRICS = [
  '巡房：答對 6 題，作答 7 / 8 題',
  '超時 0 分鐘 · 於正常時間內交更',
  '藥物安全（AI 評語）：良好',
  'MEWS 警報平均回應 4.2 分鐘',
];

export interface ReviewTimelineItem {
  id: string;
  time: string;
  bed?: string;
  summary: string;
  kind: 'order' | 'call' | 'score' | 'safety';
}

export const REVIEW_TIMELINE: ReviewTimelineItem[] = [
  {
    id: 'tl-1',
    time: '08:45',
    bed: 'A5',
    summary: '升氧 NRBM FiO₂ 60%，重做 ABG',
    kind: 'order',
  },
  {
    id: 'tl-2',
    time: '09:12',
    summary: '接聽護士站 — 11 床 MEWS 上升',
    kind: 'call',
  },
  {
    id: 'tl-3',
    time: '10:05',
    bed: 'B3',
    summary: 'Safety Gate：Penicillin 衝突 — 已修改醫囑',
    kind: 'safety',
  },
  {
    id: 'tl-4',
    time: '12:30',
    summary: '巡房 Q1 答對 — 臨床結果 +2',
    kind: 'score',
  },
  {
    id: 'tl-5',
    time: '18:00',
    summary: 'ISBAR 交更完成',
    kind: 'call',
  },
];

export const REVIEW_BED_OUTCOMES = [
  { bed: '3 號床', patient: '王淑芬', outcome: '穩定', safety: 92 },
  { bed: '5 號床', patient: '黃偉傑', outcome: '死亡', safety: 88 },
  { bed: '11 號床', patient: '林雅婷', outcome: '需留意', safety: 79 },
];

export const REVIEW_SAFETY_SCORES = [
  { id: 'med', label: '藥物安全 Medication', score: 95 },
  { id: 'fall', label: '跌倒風險 Fall', score: 90 },
  { id: 'id', label: '身份核對 ID', score: 100 },
];

export const REVIEW_TAKEAWAYS = [
  '高鉀處理應在 ECG 變化出現前啟動心肌保護。',
  '氣促惡化要先分辨心源／肺源，再決定檢查次序。',
  '家屬溝通應在病情轉差後 1 小時內記錄。',
];

export interface MockSaveSlot {
  id: string;
  label: string;
  shift: string;
  ward: string;
  rank: string;
  gameTime: string;
  alertCount: number;
  occupied: boolean;
}

export const MOCK_SAVE_SLOTS: MockSaveSlot[] = [
  {
    id: 'slot-1',
    label: '存檔槽 1',
    shift: 'ONCALL 36h',
    ward: '內科 MED',
    rank: 'HO',
    gameTime: '第 6 小時 · 08:42',
    alertCount: 2,
    occupied: true,
  },
  {
    id: 'slot-2',
    label: '存檔槽 2',
    shift: '夜班 NIGHT',
    ward: '外科 SRG',
    rank: 'MO',
    gameTime: '第 3 小時 · 21:15',
    alertCount: 0,
    occupied: true,
  },
  {
    id: 'slot-3',
    label: '存檔槽 3',
    shift: '—',
    ward: '—',
    rank: '—',
    gameTime: '空槽 Empty',
    alertCount: 0,
    occupied: false,
  },
];

export const HANDOVER_BEDS = [
  {
    bed: 'A3',
    patient: '陳志明',
    situation: '肺炎，SpO₂ 94% RA，抗生素 Day 2',
    criticalTasks: ['06:00 覆驗 CBC', 'PRN 氣促未用'],
  },
  {
    bed: 'A5',
    patient: '王淑芬',
    situation: '心衰竭急性惡化，NRBM，利尿中',
    criticalTasks: ['每 4h MEWS', '尿量 chart'],
  },
  {
    bed: 'B3',
    patient: '劉美玲',
    situation: '敗血症，IV Meropenem，乳酸回落',
    criticalTasks: ['48h 血培 follow-up'],
  },
];

export const DELEGATION_TASKS = [
  { value: 'vitals', label: 'q1h 生命體征' },
  { value: 'ecg', label: '床邊 ECG' },
  { value: 'labs', label: '抽血 CBC / U&E' },
  { value: 'cxr', label: 'Portable CXR' },
  { value: 'foley', label: 'Foley 插入' },
];

export const SAFETY_GATE_EXAMPLE = {
  title: '高風險醫囑攔截',
  order: 'Amoxicillin 500 mg PO stat',
  conflict: '病歷記錄 Penicillin 過敏 · 曾出現蕁麻疹',
  explanation:
    '此藥屬 β-lactam，與已記錄 Penicillin 過敏存在交叉過敏風險。建議改用 Azithromycin 或向 Micro 請教。',
};
