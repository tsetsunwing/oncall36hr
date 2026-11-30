/**
 * 氧氣治療的裝置與數值範圍。
 * 鼻導管與非再呼吸面罩沿用現有 order-effects。其餘裝置不新增生命表徵曲線，只記下醫囑並標 PENDING_CLINICAL_REVIEW。
 * 超出範圍時拒絕落單，不把數字收進界限。
 */
export const OXYGEN_DEVICES = [
  {
    id: 'nc',
    catalogId: 'oxygen.nasal',
    shortLabel: 'Nasal cannula',
    kind: 'flow',
    flowMin: 1,
    flowMax: 6,
    engineEffect: true,
  },
  {
    id: 'simple',
    catalogId: 'oxygen.simple',
    shortLabel: 'Simple face mask',
    kind: 'flow',
    flowMin: 5,
    flowMax: 10,
    engineEffect: false,
  },
  {
    id: 'venturi',
    catalogId: 'oxygen.venturi',
    shortLabel: 'Venturi mask',
    kind: 'venturi',
    engineEffect: false,
  },
  {
    id: 'nrbm',
    catalogId: 'oxygen.nrb',
    shortLabel: 'Non-rebreather mask',
    kind: 'flow',
    flowMin: 10,
    flowMax: 15,
    engineEffect: true,
  },
  {
    id: 'hfnc',
    catalogId: 'oxygen.hfnc',
    shortLabel: 'High-flow nasal cannula',
    kind: 'hfnc',
    engineEffect: false,
  },
  {
    id: 'niv',
    catalogId: 'oxygen.niv',
    shortLabel: 'Non-invasive ventilation',
    kind: 'peep',
    engineEffect: false,
  },
  {
    id: 'bvm',
    catalogId: 'oxygen.bvm',
    shortLabel: 'Bag-valve-mask',
    kind: 'flow',
    flowMin: 10,
    flowMax: 15,
    engineEffect: false,
  },
  {
    id: 'invasive',
    catalogId: 'oxygen.invasive',
    shortLabel: 'Invasive ventilation',
    kind: 'peep',
    engineEffect: false,
  },
] as const;

export type OxygenDevice = (typeof OXYGEN_DEVICES)[number];
export type OxygenDeviceId = OxygenDevice['id'];

export const VENTURI_FIO2 = [24, 28, 31, 35, 40, 60] as const;

export const OXYGEN_SPO2_TARGET_IDS = [
  'standard_94_98',
  'copd_88_92',
  'high_gt_95',
  'full_100',
] as const;
export type OxygenSpo2TargetId = (typeof OXYGEN_SPO2_TARGET_IDS)[number];

export const OXYGEN_HUMIDIFICATION_IDS = ['none', 'bubble', 'active'] as const;
export type OxygenHumidificationId = (typeof OXYGEN_HUMIDIFICATION_IDS)[number];

export interface Spo2TargetRange {
  readonly low: number;
  readonly high: number;
  readonly exclusiveMin?: boolean | undefined;
}

export const OXYGEN_SPO2_TARGET_RANGES: Readonly<Record<OxygenSpo2TargetId, Spo2TargetRange>> = {
  standard_94_98: { low: 94, high: 98 },
  copd_88_92: { low: 88, high: 92 },
  high_gt_95: { low: 95, high: 100, exclusiveMin: true },
  full_100: { low: 100, high: 100 },
};

const LEGACY_SPO2_TARGET_MAP: Readonly<Record<string, OxygenSpo2TargetId>> = {
  standard: 'standard_94_98',
  standard_94_98: 'standard_94_98',
  copd: 'copd_88_92',
  copd_88_92: 'copd_88_92',
  high: 'high_gt_95',
  high_gt_95: 'high_gt_95',
  full: 'full_100',
  full_100: 'full_100',
};

const LEGACY_HUMIDIFICATION_MAP: Readonly<Record<string, OxygenHumidificationId>> = {
  none: 'none',
  cold: 'bubble',
  bubble: 'bubble',
  heated: 'active',
  active: 'active',
};

export function normalizeOxygenTargetId(raw: string): OxygenSpo2TargetId | null {
  return LEGACY_SPO2_TARGET_MAP[raw.trim()] ?? null;
}

export function normalizeOxygenHumidificationId(raw: string): OxygenHumidificationId | null {
  return LEGACY_HUMIDIFICATION_MAP[raw.trim()] ?? null;
}

export function spo2TargetRangeFor(targetId: OxygenSpo2TargetId): Spo2TargetRange {
  return OXYGEN_SPO2_TARGET_RANGES[targetId];
}

export interface OrderedOxygenMeta {
  readonly deviceId: string;
  readonly spo2TargetId: OxygenSpo2TargetId;
  readonly spo2TargetRange: Spo2TargetRange;
  readonly humidificationId: OxygenHumidificationId;
  readonly venturiFio2Pct?: number | undefined;
}

export interface OxygenOrderLike {
  readonly catalogId: string;
  readonly status?: string;
  readonly params: {
    readonly oxygen?: OrderedOxygenMeta | undefined;
  };
}

/** 讀取氧氣醫囑內「設定嘅 SpO2 目標」，絕唔會混用病人實測 SpO2。舊存檔冇結構化欄時回傳 null。 */
export function getOrderedSpo2Target(order: OxygenOrderLike): OrderedOxygenMeta | null {
  if (!oxygenDeviceByCatalog(order.catalogId)) return null;
  return order.params.oxygen ?? null;
}

export type OxygenTargetEvalStatus =
  | 'MET'
  | 'BELOW_TARGET'
  | 'ABOVE_TARGET'
  | 'NO_TARGET_SET';

export interface OxygenTargetEvaluation {
  readonly status: OxygenTargetEvalStatus;
  readonly met: boolean;
  readonly setTargetId: OxygenSpo2TargetId | null;
  readonly setRange: Spo2TargetRange | null;
  readonly measuredSpo2: number | null;
  readonly targetMatchesExpected: boolean;
}

/** 分別比較「醫囑設定目標」與「實測 SpO2」：判定係咪達標同係咪符合案例期望目標。 */
export function evaluateOxygenTargetMet(
  order: OxygenOrderLike | null | undefined,
  measuredSpo2: number | null,
  expectedTargetId?: OxygenSpo2TargetId,
): OxygenTargetEvaluation {
  const ordered = order ? getOrderedSpo2Target(order) : null;
  if (!ordered) {
    return {
      status: 'NO_TARGET_SET',
      met: false,
      setTargetId: null,
      setRange: null,
      measuredSpo2,
      targetMatchesExpected: false,
    };
  }
  const targetMatchesExpected =
    expectedTargetId === undefined ? true : ordered.spo2TargetId === expectedTargetId;
  if (measuredSpo2 === null || !Number.isFinite(measuredSpo2)) {
    return {
      status: 'BELOW_TARGET',
      met: false,
      setTargetId: ordered.spo2TargetId,
      setRange: ordered.spo2TargetRange,
      measuredSpo2: null,
      targetMatchesExpected,
    };
  }
  const { low, high, exclusiveMin } = ordered.spo2TargetRange;
  const aboveMin = exclusiveMin ? measuredSpo2 > low : measuredSpo2 >= low;
  if (!aboveMin) {
    return {
      status: 'BELOW_TARGET',
      met: false,
      setTargetId: ordered.spo2TargetId,
      setRange: ordered.spo2TargetRange,
      measuredSpo2,
      targetMatchesExpected,
    };
  }
  if (measuredSpo2 > high) {
    return {
      status: 'ABOVE_TARGET',
      met: false,
      setTargetId: ordered.spo2TargetId,
      setRange: ordered.spo2TargetRange,
      measuredSpo2,
      targetMatchesExpected,
    };
  }
  return {
    status: 'MET',
    met: true,
    setTargetId: ordered.spo2TargetId,
    setRange: ordered.spo2TargetRange,
    measuredSpo2,
    targetMatchesExpected,
  };
}

const HFNC_FLOW = { min: 10, max: 60 };
const FIO2 = { min: 21, max: 100 };
const PEEP = { min: 5, max: 20 };

export function oxygenDeviceById(id: string): OxygenDevice | undefined {
  return OXYGEN_DEVICES.find((device) => device.id === id);
}

export function oxygenDeviceByCatalog(catalogId: string): OxygenDevice | undefined {
  return OXYGEN_DEVICES.find((device) => device.catalogId === catalogId);
}

function within(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

function flowDose(dose: { value: number; unit: string } | null, min: number, max: number): boolean {
  return dose !== null && dose.unit === 'L/min' && within(dose.value, min, max);
}

function percentOk(
  dose: { value: number; unit: string } | null,
  ok: (value: number) => boolean,
): boolean {
  return dose !== null && dose.unit === '%' && ok(dose.value);
}

function rateOk(
  rate: { value: number; unit: string } | undefined,
  unit: string,
  min: number,
  max: number,
): boolean {
  if (rate === undefined) return false;
  if (rate.unit !== unit) return false;
  return within(rate.value, min, max);
}

/**
 * 這個 catalog 是氧氣治療，而且流量、FiO2 或 PEEP 不在範圍內時返回 true。
 * 不是氧氣治療的醫囑返回 false。
 */
export function oxygenOrderRejected(
  catalogId: string,
  dose: { value: number; unit: string } | null,
  rate: { value: number; unit: string } | undefined,
): boolean {
  const device = oxygenDeviceByCatalog(catalogId);
  if (!device) return false;
  if (device.kind === 'flow') {
    if (rate) return true;
    return !flowDose(dose, device.flowMin, device.flowMax);
  }
  if (device.kind === 'venturi') {
    if (rate) return true;
    return !percentOk(dose, (value) => VENTURI_FIO2.some((item) => item === value));
  }
  if (device.kind === 'hfnc') {
    return !flowDose(dose, HFNC_FLOW.min, HFNC_FLOW.max) || !rateOk(rate, '%', FIO2.min, FIO2.max);
  }
  return (
    !percentOk(dose, (value) => within(value, FIO2.min, FIO2.max)) ||
    !rateOk(rate, 'cmH2O', PEEP.min, PEEP.max)
  );
}
