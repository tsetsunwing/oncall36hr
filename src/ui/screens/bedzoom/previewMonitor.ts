import rhythms from '@/content/data/rhythms.json';
import type { MockPatient, NibpReading } from '@/ui/mock/clinicalMock';
import type { MonitorView, PatientView, VitalReadout } from '@/view';
import { parseWave } from '@/view/waveform';

const sinus = rhythms.find((row) => row.id === 'SINUS_RHYTHM');
const SINUS_WAVE = parseWave(sinus?.wave);

function quiet(text: string): VitalReadout {
  return { text, level: 'NORMAL', direction: null, band: 'normal' };
}

export function previewPatient(patient: MockPatient): PatientView {
  const bed = Number(patient.bedId.replace(/\D/g, '')) || 0;
  const complaint =
    patient.bedId === 'A5' ? `${patient.complaint} SOB / sputum` : patient.complaint;
  return {
    id: patient.bedId,
    bed,
    name: patient.name,
    age: patient.age,
    sex: patient.sex === '女' ? 'F' : 'M',
    code: 'FULL',
    complaint,
    allergies:
      patient.allergies === 'NKDA' || patient.allergies.startsWith('未記錄')
        ? []
        : [patient.allergies],
    pain: null,
    agitation: null,
    nausea: null,
    neuro: {
      gcs: { e: 4, v: 5, m: 6, total: 15 },
      pupils: {
        left: { sizeMm: 3, reaction: 'BRISK' },
        right: { sizeMm: 3, reaction: 'BRISK' },
      },
    },
    away: null,
  };
}

export function previewMonitor(nibp: NibpReading): MonitorView {
  return {
    hr: quiet('91'),
    bp: { ...quiet(`${String(nibp.sys)}/${String(nibp.dia)}`), sbp: nibp.sys, dbp: nibp.dia },
    abp: { ...quiet('120/73'), sbp: 120, dbp: 73 },
    lineSlot: { kind: 'ALINE', reviewPending: false },
    lines: { abp: true, cvp: false, etco2: false },
    spo2: quiet('92'),
    rr: quiet('20'),
    temp: quiet('36.8'),
    rhythmId: 'SINUS_RHYTHM',
    rhythmLabel: 'Sinus',
    rhythmAlarm: 'NORMAL',
    pulseless: false,
    waveRate: 91,
    hrValue: 91,
    pulseAmplitude: 1,
    wave: SINUS_WAVE,
    mews: { score: 2, bandId: 'LOW', level: 'NORMAL', components: [], reviewPending: false },
    consciousness: 'A',
    sweepSeconds: 6,
    targetFps: 30,
    asOfLabel: '',
  };
}
