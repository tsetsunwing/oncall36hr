/**
 * Layout G 病房／床邊預覽用假數據。
 * 座標係 1920×1080 幀嘅百分比，畫面只用呢啲百分比定位。
 * 唔連接遊戲引擎，亦唔可以 import src/demo。
 */

export type ZoneId = 'A' | 'B';
export type ShiftId = 'day' | 'night';
export type LandmarkId = 'pantry' | 'rest' | 'wc';
export type MarFilter = 'all' | 'due' | 'inf' | 'reg' | 'prn' | 'given';
export type MarSection = 'due' | 'inf' | 'reg' | 'prn' | 'given';
export type ResultFilter = 'all' | 'labs' | 'radiology' | 'poct';
export type MarRoute = 'PO' | 'IV' | 'IVF' | 'IM' | 'SC' | 'NEB' | 'SL' | 'O2' | 'NOTE';
export type BagState = 'done' | 'infusing' | 'pending';
export type SpeedId = '00' | '1x' | '2x' | '4x';
export type OrderCategory =
  'observe' | 'test' | 'oxygen' | 'fluid' | 'drug' | 'resus' | 'chat' | 'nibp';

export interface Needs {
  energy: number;
  hunger: number;
  bladder: number;
}

export interface BedHotspot {
  id: string;
  x: number;
  y: number;
  mews: number;
  alert?: boolean;
}

export interface LandmarkPin {
  id: LandmarkId;
  label: string;
  x: number;
  y: number;
}

export interface MockPatient {
  bedId: string;
  name: string;
  age: number;
  sex: '男' | '女';
  complaint: string;
  pmh: string;
  allergies: string;
  diagnosis: string;
  art: string;
}

export interface MarTick {
  label: string;
  state: 'given' | 'next' | 'up' | 'cancelled';
}

export type MarRight =
  | { kind: 'due'; time: string }
  | { kind: 'inf'; progress: number }
  | { kind: 'bags'; schedule: string; states: BagState[] }
  | { kind: 'reg'; ticks: MarTick[] }
  | { kind: 'prn'; last: string; next: string; note?: string }
  | { kind: 'given'; time: string };

export interface MarRow {
  id: string;
  section: MarSection;
  startDate: string;
  route: MarRoute;
  drug: string;
  doseLine: string;
  vetted?: boolean;
  aside?: string;
  right: MarRight;
}

export interface ResultChip {
  label: string;
  value: string;
  flag: 'H' | 'L' | 'N';
  latest?: boolean;
}

export interface ResultItem {
  id: string;
  label: string;
  ref: string;
  chips: ResultChip[];
}

export type ResultRow =
  | {
      id: string;
      kind: 'group';
      filter: Exclude<ResultFilter, 'all'>;
      badge: string;
      title: string;
      items: ResultItem[];
    }
  | {
      id: string;
      kind: 'single';
      filter: Exclude<ResultFilter, 'all'>;
      badge: string;
      title: string;
      time?: string;
      report?: string;
      ref?: string;
      chips?: ResultChip[];
    };

export interface LogEntry {
  id: string;
  time: string;
  summary: string;
  status: string;
  detail?: string;
}

export interface ChatLine {
  id: string;
  who: 'you' | 'nurse';
  text: string;
}

export interface NibpReading {
  sys: number;
  dia: number;
}

export interface OrderDraft {
  category: OrderCategory;
  summary: string;
  drug: string;
  doseLine: string;
  route: MarRoute;
  section: MarSection;
  right?: MarRight;
}

export interface PhoneContact {
  id: string;
  name: string;
  subtitle: string;
  initial: string;
  tone: '1' | '2' | '3' | '4' | '5' | '6';
  tab: 'ward' | 'specialty';
}

export interface PhoneMessage {
  id: string;
  dir: 'in' | 'out';
  text: string;
  time: string;
}

export const INITIAL_NEEDS: Needs = { energy: 62, hunger: 41, bladder: 28 };

export const INITIAL_NIBP: NibpReading = { sys: 132, dia: 81 };

export function clockFor(shift: ShiftId): string {
  return shift === 'day' ? '08:42' : '01:52';
}

export function previewAsset(file: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}demo/layout-g/${file}`;
}

export function floorArt(zone: ZoneId, shift: ShiftId): string {
  return `zone-${zone.toLowerCase()}-${shift}.jpg`;
}

export function landmarkArt(id: LandmarkId, shift: ShiftId): string {
  if (id === 'wc') return 'landmark-wc.jpg';
  return `landmark-${id}-${shift}.jpg`;
}

export function mewsTone(mews: number): 'mews-low' | 'mews-mid' | 'mews-high' {
  if (mews >= 5) return 'mews-high';
  if (mews >= 3) return 'mews-mid';
  return 'mews-low';
}

export const ZONE_A_BEDS: BedHotspot[] = [
  { id: 'A1', x: 19.8, y: 21.3, mews: 1 },
  { id: 'A2', x: 29, y: 21.3, mews: 2 },
  { id: 'A3', x: 38.6, y: 21.3, mews: 0 },
  { id: 'A4', x: 47.5, y: 21.3, mews: 3 },
  { id: 'A5', x: 56.9, y: 21.3, mews: 6, alert: true },
  { id: 'A6', x: 65.6, y: 21.3, mews: 1 },
  { id: 'A7', x: 17.9, y: 38.1, mews: 2 },
  { id: 'A8', x: 16.2, y: 48.3, mews: 4 },
  { id: 'A9', x: 14.8, y: 59, mews: 1 },
  { id: 'A10', x: 64.6, y: 38.1, mews: 0 },
  { id: 'A11', x: 65.2, y: 48.3, mews: 5, alert: true },
  { id: 'A12', x: 65.7, y: 58.5, mews: 2 },
  { id: 'A13', x: 30.8, y: 69, mews: 1 },
  { id: 'A14', x: 51.7, y: 69, mews: 3 },
];

export const ZONE_B_BEDS: BedHotspot[] = [
  { id: 'B1', x: 30.5, y: 32.3, mews: 1 },
  { id: 'B2', x: 42.6, y: 28, mews: 2 },
  { id: 'B3', x: 55.2, y: 22.9, mews: 7, alert: true },
  { id: 'B4', x: 21.7, y: 57, mews: 0 },
  { id: 'B5', x: 62.1, y: 48.3, mews: 3 },
];

export const ZONE_A_LANDMARKS: LandmarkPin[] = [
  { id: 'pantry', label: '茶水間 Pantry', x: 79.8, y: 21.7 },
  { id: 'rest', label: '休息室 Rest', x: 82.9, y: 42.9 },
  { id: 'wc', label: '洗手間 WC', x: 85, y: 64.8 },
];

export const ZONE_B_LANDMARKS: LandmarkPin[] = [
  { id: 'pantry', label: '茶水間 Pantry', x: 75.1, y: 30 },
  { id: 'rest', label: '休息室 Rest', x: 79.2, y: 50.5 },
  { id: 'wc', label: '洗手間 WC', x: 73.2, y: 68.7 },
];

export function bedsFor(zone: ZoneId): BedHotspot[] {
  return zone === 'A' ? ZONE_A_BEDS : ZONE_B_BEDS;
}

export function mewsFor(bedId: string): number {
  const bed = [...ZONE_A_BEDS, ...ZONE_B_BEDS].find((row) => row.id === bedId);
  return bed?.mews ?? 0;
}

export function landmarksFor(zone: ZoneId): LandmarkPin[] {
  return zone === 'A' ? ZONE_A_LANDMARKS : ZONE_B_LANDMARKS;
}

const ROSTER: { id: string; name: string; age: number; sex: '男' | '女'; complaint: string }[] = [
  { id: 'A1', name: '陳大文', age: 71, sex: '男', complaint: '發燒、咳嗽' },
  { id: 'A2', name: '李小美', age: 64, sex: '女', complaint: '下肢腫脹' },
  { id: 'A3', name: '黃志明', age: 58, sex: '男', complaint: '血糖偏高' },
  { id: 'A4', name: '張秀蘭', age: 80, sex: '女', complaint: '食慾不振' },
  { id: 'A5', name: '鄧嘉豪', age: 85, sex: '男', complaint: '氣喘、痰多' },
  { id: 'A6', name: '林美珍', age: 46, sex: '女', complaint: '腹痛' },
  { id: 'A7', name: '吳家輝', age: 73, sex: '男', complaint: '暈眩' },
  { id: 'A8', name: '何詠詩', age: 69, sex: '女', complaint: '氣促' },
  { id: 'A9', name: '鄭志強', age: 55, sex: '男', complaint: '傷口滲液' },
  { id: 'A10', name: '周麗華', age: 77, sex: '女', complaint: '便秘' },
  { id: 'A11', name: '馬俊傑', age: 82, sex: '男', complaint: '低血壓' },
  { id: 'A12', name: '蔡嘉欣', age: 61, sex: '女', complaint: '胸悶' },
  { id: 'A13', name: '梁國榮', age: 74, sex: '男', complaint: '排尿困難' },
  { id: 'A14', name: '許佩雯', age: 68, sex: '女', complaint: '跌倒後痛楚' },
  { id: 'B1', name: '葉家樂', age: 59, sex: '男', complaint: '氣促' },
  { id: 'B2', name: '方婉儀', age: 84, sex: '女', complaint: '意識模糊' },
  { id: 'B3', name: '羅志偉', age: 70, sex: '男', complaint: '胸痛' },
  { id: 'B4', name: '謝美玲', age: 66, sex: '女', complaint: '發燒' },
  { id: 'B5', name: '尹子軒', age: 79, sex: '男', complaint: '水腫' },
];

export function patientFor(bedId: string): MockPatient {
  const index = ROSTER.findIndex((row) => row.id === bedId);
  const row = ROSTER[index] ?? ROSTER[4];
  if (!row) {
    return {
      bedId,
      name: '病人',
      age: 70,
      sex: '男',
      complaint: '未記錄',
      pmh: '未記錄',
      allergies: '未記錄',
      diagnosis: '未確立',
      art: 'bedzoom-5.jpg',
    };
  }
  return {
    bedId: row.id,
    name: row.name,
    age: row.age,
    sex: row.sex,
    complaint: row.complaint,
    pmh: row.id === 'A5' ? '未記錄 Not recorded' : '高血壓',
    allergies: row.id === 'A5' ? '未記錄 Not recorded' : row.id === 'B3' ? '青黴素' : 'NKDA',
    diagnosis: row.id === 'A5' ? '未記錄 Not recorded' : '未確立',
    art: `bedzoom-${String((Math.max(index, 0) % 8) + 1)}.jpg`,
  };
}

export const INITIAL_MAR: MarRow[] = [
  {
    id: 'mar-para',
    section: 'due',
    startDate: '14/Nov',
    route: 'PO',
    drug: 'Paracetamol tablet',
    doseLine: '1 g STAT',
    vetted: true,
    right: { kind: 'due', time: '01:45' },
  },
  {
    id: 'mar-ns',
    section: 'inf',
    startDate: '14/Nov',
    route: 'IVF',
    drug: 'Normal Saline',
    doseLine: '500 mL Full Rate',
    vetted: true,
    right: { kind: 'inf', progress: 42 },
  },
  {
    id: 'mar-2d1s',
    section: 'inf',
    startDate: '14/Nov',
    route: 'IVF',
    drug: '2D1S (D→S→D)',
    doseLine: '500 mL · 62.5 mL/hr',
    vetted: true,
    right: { kind: 'bags', schedule: '2D1S', states: ['infusing', 'pending', 'pending'] },
  },
  {
    id: 'mar-3d2s',
    section: 'inf',
    startDate: '14/Nov',
    route: 'IVF',
    drug: '3D2S (D→S→D→S→D)',
    doseLine: '500 mL · 62.5 mL/hr',
    vetted: true,
    right: {
      kind: 'bags',
      schedule: '3D2S',
      states: ['done', 'infusing', 'pending', 'pending', 'pending'],
    },
  },
  {
    id: 'mar-cef',
    section: 'reg',
    startDate: '10/Nov',
    route: 'PO',
    drug: 'Metformin HCl tablet',
    doseLine: '250 mg BD',
    vetted: true,
    right: {
      kind: 'reg',
      ticks: [
        { label: '20:00', state: 'given' },
        { label: '08:00', state: 'next' },
        { label: '20:00', state: 'up' },
        { label: '明 08:00', state: 'up' },
        { label: '明 20:00', state: 'up' },
      ],
    },
  },
  {
    id: 'mar-im',
    section: 'reg',
    startDate: '10/Nov',
    route: 'PO',
    drug: 'Theophylline SR',
    doseLine: '200 mg TDS',
    vetted: true,
    right: {
      kind: 'reg',
      ticks: [
        { label: '00:00', state: 'given' },
        { label: '08:00', state: 'next' },
        { label: '16:00', state: 'up' },
        { label: '明 00:00', state: 'up' },
        { label: '× 明 08:00', state: 'cancelled' },
        { label: '明 16:00', state: 'up' },
      ],
    },
  },
  {
    id: 'mar-sc',
    section: 'reg',
    startDate: '10/Nov',
    route: 'PO',
    drug: 'Amlodipine',
    doseLine: '5 mg Daily',
    vetted: true,
    right: {
      kind: 'reg',
      ticks: [
        { label: '昨 08:00', state: 'given' },
        { label: '08:00', state: 'next' },
        { label: '明 08:00', state: 'up' },
      ],
    },
  },
  {
    id: 'mar-morph',
    section: 'prn',
    startDate: '14/Nov',
    route: 'IV',
    drug: 'Morphine',
    doseLine: '2–4 mg q4h',
    aside: '疼痛 6/10',
    vetted: true,
    right: { kind: 'prn', last: '22:40', next: '02:40', note: '可以給 Can give' },
  },
  {
    id: 'mar-amlod',
    section: 'given',
    startDate: '14/Nov',
    route: 'IV',
    drug: 'Ceftriaxone',
    doseLine: '2 g STAT',
    vetted: true,
    right: { kind: 'given', time: '01:30' },
  },
];

export const INITIAL_RESULTS: ResultRow[] = [
  {
    id: 'cbc',
    kind: 'group',
    filter: 'labs',
    badge: '血液 Haem',
    title: 'CBC 全血圖',
    items: [
      {
        id: 'hb',
        label: 'Hb 血紅蛋白',
        ref: '13.0–17.0 g/dL',
        chips: [
          { label: '', value: '13.8', flag: 'N' },
          { label: '', value: '13.1', flag: 'N' },
          { label: '', value: '12.5', flag: 'N' },
          { label: '', value: '11.9', flag: 'L' },
          { label: '', value: '10.8', flag: 'L', latest: true },
        ],
      },
      {
        id: 'wbc',
        label: 'WBC 白血球',
        ref: '4.0–11.0 10⁹/L',
        chips: [
          { label: '', value: '12.1', flag: 'H' },
          { label: '', value: '13.8', flag: 'H' },
          { label: '', value: '15.2', flag: 'H', latest: true },
        ],
      },
    ],
  },
  {
    id: 'abg',
    kind: 'group',
    filter: 'labs',
    badge: '生化 Biochem',
    title: 'ABG 動脈血氣',
    items: [
      {
        id: 'ph',
        label: 'pH',
        ref: '7.35–7.45',
        chips: [{ label: '', value: '7.43', flag: 'N', latest: true }],
      },
      {
        id: 'pco2',
        label: 'pCO₂',
        ref: '4.7–6.0 kPa',
        chips: [{ label: '', value: '4.4', flag: 'L', latest: true }],
      },
      {
        id: 'po2',
        label: 'pO₂',
        ref: '10–13 kPa',
        chips: [{ label: '', value: '8.6', flag: 'L', latest: true }],
      },
      {
        id: 'hco3',
        label: 'HCO₃⁻',
        ref: '22–26 mmol/L',
        chips: [{ label: '', value: '22.5', flag: 'N', latest: true }],
      },
      {
        id: 'lac',
        label: 'Lactate',
        ref: '0.5–2.0 mmol/L',
        chips: [{ label: '', value: '2.4', flag: 'H', latest: true }],
      },
    ],
  },
  {
    id: 'cxr',
    kind: 'single',
    filter: 'radiology',
    badge: 'X光 X-Ray',
    title: 'CXR 胸片',
    time: '01:40',
    report: 'Right lower zone consolidation. No pleural effusion or pneumothorax.',
  },
  {
    id: 'glucose',
    kind: 'single',
    filter: 'poct',
    badge: '床邊 POCT',
    title: 'Glucose 血糖',
    ref: '4.0–7.8 mmol/L',
    chips: [
      { label: '', value: '7.9', flag: 'H' },
      { label: '', value: '8.2', flag: 'H', latest: true },
    ],
  },
];

export const INITIAL_LOG: LogEntry[] = [
  {
    id: 'al1',
    time: '01:48',
    summary: '治療 Treat · IV Normal Saline 500 mL Full Rate STAT',
    detail: '5 號床 · 執行：護士 Nurse',
    status: '已開立 ORDERED',
  },
];

export const INITIAL_CHAT: ChatLine[] = [
  { id: 'c1', who: 'you', text: 'A5 床而家點？' },
  { id: 'c2', who: 'nurse', text: '仲有啲喘，SpO2 大約 94，我已經加大氧氣。' },
];

export const MAR_FILTERS: { value: MarFilter; label: string }[] = [
  { value: 'all', label: '全部 All' },
  { value: 'due', label: '待給 Due' },
  { value: 'inf', label: '輸注中 Inf' },
  { value: 'reg', label: '常規 Reg' },
  { value: 'prn', label: 'PRN' },
  { value: 'given', label: '已給 Given' },
];

export const MAR_SECTION_TITLE: Record<MarSection, string> = {
  due: '待給 Due',
  inf: '輸注中 Infusing',
  reg: '常規 Regular',
  prn: '按需要 PRN',
  given: '已給 Given',
};

export function marVisible(rows: MarRow[], filter: MarFilter): MarRow[] {
  if (filter === 'all') return rows;
  return rows.filter((row) => row.section === filter);
}

export function resultVisible(rows: ResultRow[], filter: ResultFilter): ResultRow[] {
  if (filter === 'all') return rows;
  return rows.filter((row) => row.filter === filter);
}

export function clampNeed(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function applySelfCare(needs: Needs, actionId: string): Needs {
  switch (actionId) {
    case 'water':
      return { ...needs, hunger: clampNeed(needs.hunger - 12) };
    case 'snack':
      return { ...needs, hunger: clampNeed(needs.hunger - 24) };
    case 'coffee':
      return {
        ...needs,
        energy: clampNeed(needs.energy + 10),
        bladder: clampNeed(needs.bladder + 8),
      };
    case 'sit':
      return { ...needs, energy: clampNeed(needs.energy + 8) };
    case 'nap':
      return { ...needs, energy: clampNeed(needs.energy + 20) };
    case 'stretch':
      return { ...needs, energy: clampNeed(needs.energy + 6) };
    case 'toilet':
      return { ...needs, bladder: 0 };
    case 'wash':
      return { ...needs, energy: clampNeed(needs.energy + 2) };
    case 'change':
      return { ...needs, energy: clampNeed(needs.energy + 4) };
    default:
      return needs;
  }
}

export const LANDMARK_COPY: Record<
  LandmarkId,
  { title: string; actions: { id: string; label: string }[] }
> = {
  pantry: {
    title: '茶水間',
    actions: [
      { id: 'water', label: '喝水' },
      { id: 'snack', label: '小食' },
      { id: 'coffee', label: '咖啡' },
    ],
  },
  rest: {
    title: '休息室',
    actions: [
      { id: 'sit', label: '坐下休息' },
      { id: 'nap', label: '小睡' },
      { id: 'stretch', label: '伸展' },
    ],
  },
  wc: {
    title: '洗手間',
    actions: [
      { id: 'toilet', label: '如廁' },
      { id: 'wash', label: '洗手' },
      { id: 'change', label: '更衣' },
    ],
  },
};

export function nurseReply(category: OrderCategory): string {
  switch (category) {
    case 'observe':
      return '收到，我而家幫你睇住。';
    case 'test':
      return '好，我而家抽血同安排檢查。';
    case 'oxygen':
      return '氧氣調好喇，我會睇實 SpO2。';
    case 'fluid':
      return '輸液掛好，速率我會對一對。';
    case 'drug':
      return '藥單落咗，藥劑部核完先至派。';
    case 'resus':
      return '收到，我而家推搶救車過嚟。';
    case 'nibp':
      return '血壓量完喇，數值我記低咗。';
    case 'chat':
      return '我聽到，你講。';
  }
}

export function categoryLabel(category: OrderCategory): string {
  switch (category) {
    case 'observe':
    case 'nibp':
      return '觀察';
    case 'test':
      return '檢查';
    case 'oxygen':
    case 'fluid':
    case 'drug':
      return '治療';
    case 'resus':
      return '搶救';
    case 'chat':
      return '對話';
  }
}

export function nextNibp(current: NibpReading): NibpReading {
  if (current.sys >= 134) return { sys: 118, dia: 70 };
  return { sys: current.sys + 6, dia: current.dia + 4 };
}

export function orderToMar(order: OrderDraft, id: string, time: string): MarRow {
  return {
    id,
    section: order.section,
    startDate: '03/Dec',
    route: order.route,
    drug: order.drug,
    doseLine: order.doseLine,
    vetted: true,
    right: order.right ?? { kind: 'due', time },
  };
}

export interface MenuOption {
  id: string;
  label: string;
}

export const TEST_BUCKETS: MenuOption[] = [
  { id: 'biochem', label: '生化' },
  { id: 'haem', label: '血液' },
  { id: 'micro', label: '微生物' },
  { id: 'rad', label: '放射' },
  { id: 'poct', label: 'POCT' },
];

export const TEST_ITEMS: Record<string, MenuOption[]> = {
  biochem: [
    { id: 'rft', label: '腎功能 RFT' },
    { id: 'lft', label: '肝功能 LFT' },
    { id: 'electrolytes', label: '電解質' },
  ],
  haem: [
    { id: 'cbc', label: '全血圖 CBC' },
    { id: 'coag', label: '凝血' },
    { id: 'gs', label: '血型 Group & Save' },
  ],
  micro: [
    { id: 'blood-culture', label: '血培養' },
    { id: 'sputum', label: '痰培養' },
  ],
  rad: [
    { id: 'cxr', label: '胸片 CXR' },
    { id: 'axr', label: '腹片 AXR' },
    { id: 'ct-brain', label: '腦部 CT' },
  ],
  poct: [
    { id: 'glucose', label: '血糖 Glucose' },
    { id: 'abg', label: '血氣 ABG' },
    { id: 'urine', label: '尿試紙' },
  ],
};

export const OXYGEN_DEVICES: MenuOption[] = [
  { id: 'nc', label: 'NC' },
  { id: 'nrbm', label: 'NRBM' },
  { id: 'hfnc', label: 'HFNC' },
  { id: 'niv', label: 'NIV' },
  { id: 'ett', label: 'Intubation' },
];

export const FLUID_MODES: MenuOption[] = [
  { id: 'maintain', label: '維持輸液' },
  { id: 'bolus', label: '補液挑戰' },
];

export const DRUG_MODES: MenuOption[] = [
  { id: 'reg', label: '常規' },
  { id: 'prn', label: 'PRN' },
  { id: 'inf', label: '輸注' },
];

export const DRUG_CHOICES = [
  { value: 'paracetamol', label: 'Paracetamol' },
  { value: 'ceftriaxone', label: 'Ceftriaxone' },
  { value: 'furosemide', label: 'Furosemide' },
  { value: 'morphine', label: 'Morphine' },
  { value: 'amiodarone', label: 'Amiodarone' },
  { value: 'adrenaline', label: 'Adrenaline' },
];

export const PHONE_CONTACTS: PhoneContact[] = [
  { id: 'chan', name: 'Dr Chan', subtitle: 'SMO', initial: 'C', tone: '1', tab: 'ward' },
  { id: 'lam', name: 'Dr Lam', subtitle: '副顧問', initial: 'L', tone: '2', tab: 'ward' },
  { id: 'wong', name: 'HO Wong', subtitle: '住院醫生', initial: 'W', tone: '3', tab: 'ward' },
  { id: 'lee', name: 'Intern Lee', subtitle: '實習醫生', initial: 'I', tone: '4', tab: 'ward' },
  {
    id: 'med',
    name: '內科 Medicine',
    subtitle: '專科當值',
    initial: '內',
    tone: '5',
    tab: 'specialty',
  },
  {
    id: 'surg',
    name: '外科 Surgery',
    subtitle: '專科當值',
    initial: '外',
    tone: '6',
    tab: 'specialty',
  },
  { id: 'icu', name: 'ICU', subtitle: '危重護理', initial: 'I', tone: '1', tab: 'specialty' },
  {
    id: 'cardio',
    name: '心臟科 Cardiology',
    subtitle: '專科當值',
    initial: '心',
    tone: '2',
    tab: 'specialty',
  },
];

export const INITIAL_PHONE: Record<string, PhoneMessage[]> = {
  chan: [
    {
      id: 's1',
      dir: 'out',
      text: '陳醫生，A5 氣促，SpO2 92%，想請示要唔要升 NIV？',
      time: '01:50',
    },
    { id: 's2', dir: 'in', text: '先 NRBM，重做 ABG，半個鐘後再報我。', time: '01:51' },
  ],
  med: [
    { id: 'p1', dir: 'out', text: 'A5 喘咳，想問要唔要床邊 Echo？', time: '01:52' },
    { id: 'p2', dir: 'in', text: '可以，我 10 分鐘到。先做 ECG。', time: '01:53' },
  ],
};

export function phoneReply(name: string): string {
  return `收到，${name} 睇緊。你講嘅我記住咗。`;
}

/**
 * 標記中心係身體輪廓嘅百分比，對齊 `src/view/bodyDiagram.ts` 嘅 SPOT。
 * Drain 冇固定 SPOT；中心取 Figma 03e body card（42:497）左腹位置。
 * 玩家的左＝圖的右。
 */
export const BODY_MARKERS: {
  id: string;
  label: string;
  x: number;
  y: number;
  tone: 'iv' | 'oxygen' | 'line' | 'tube' | 'art';
}[] = [
  { id: 'nrbm', label: 'NRBM', x: 46.8, y: 3.9, tone: 'oxygen' },
  { id: 'ng', label: 'NG', x: 68.2, y: 12.9, tone: 'line' },
  { id: 'cvc', label: 'CVC', x: 47.1, y: 16.8, tone: 'iv' },
  { id: 'chest', label: 'Chest tube', x: 31.1, y: 28.9, tone: 'tube' },
  { id: 'iv', label: 'IV', x: 17.1, y: 40, tone: 'iv' },
  { id: 'drain', label: 'Drain', x: 62.1, y: 38.9, tone: 'tube' },
  { id: 'art', label: 'Arterial line', x: 77.1, y: 42.9, tone: 'art' },
  { id: 'foley', label: 'Foley', x: 46.8, y: 51.1, tone: 'line' },
  { id: 'io', label: 'IO', x: 38.2, y: 71.1, tone: 'iv' },
];

export const SPEEDS: SpeedId[] = ['00', '1x', '2x', '4x'];
