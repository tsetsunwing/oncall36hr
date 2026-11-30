import { useMemo, useState, type ReactNode } from 'react';
import {
  CASE_PACK_CSV_FILES,
  casePackFromCsvBundle,
  casePackFromJson,
  casePackToCsvBundle,
  casePackToJson,
  createBlankCasePack,
  type CasePack,
  type CasePackCsvBundle,
} from '@/content/casePack';
import { EXAMPLE_CAP_WARD_PACK } from '@/content/casePack/exampleCapWard';
import {
  ABX_DRUG_OPTIONS,
  ABX_REGIMEN_PRESETS,
  ALLERGY_CHIPS,
  ATTAINMENT_KEYS,
  CODE_STATUS_OPTIONS,
  COMPLEXITY_OPTIONS,
  CONSCIOUSNESS_OPTIONS,
  CXR_REPORT_PRESETS,
  CXR_REPORT_TEXT,
  DIAGNOSIS_PRESETS,
  FLUID_PRESETS,
  HUMIDIFICATION_OPTIONS,
  LAB_TEST_OPTIONS,
  OXYGEN_DEVICES,
  OXYGEN_TARGETS,
  RADIOLOGY_OPTIONS,
  RHYTHM_OPTIONS,
  SCENARIO_DIFFICULTY_OPTIONS,
  SEX_CONSTRAINT_OPTIONS,
  STATE_PRESETS,
  SYMPTOM_CHIPS,
  VENTURI_OPTIONS,
  WARD_OPTIONS,
  analytesForInvestigation,
  bandsFor,
  resolveResultIdForInvestigation,
  targetHintFor,
} from '@/content/casePack/creatorLibrary';
import type {
  CasePackAbxRegimen,
  CasePackFluid,
  CasePackLabRow,
  CasePackRadiology,
  CasePackState,
  CasePackTransition,
} from '@/content/casePack/types';

function downloadText(filename: string, payload: string, mime: string) {
  const blob = new Blob([payload], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toggleInList(list: readonly string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function emptyVitals(): CasePackState['vitals'] {
  return {
    hr: { bandId: '' },
    sbp: { bandId: '' },
    dbp: { bandId: '' },
    spo2: { bandId: '' },
    rr: { bandId: '' },
    temp: { bandId: '' },
  };
}

function Field({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <label className="creator-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  allowEmpty = true,
  emptyLabel = '（請選擇）',
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly allowEmpty?: boolean;
  readonly emptyLabel?: string;
}) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {allowEmpty ? <option value="">{emptyLabel}</option> : null}
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

function ChipRow({
  label,
  options,
  selected,
  onToggle,
}: {
  readonly label: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly selected: readonly string[];
  readonly onToggle: (id: string) => void;
}) {
  return (
    <div className="creator-chips">
      <div className="creator-chips__label">{label}</div>
      <div className="creator-chips__row">
        {options.map((opt) => {
          const active = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              className={active ? 'creator-chip is-active' : 'creator-chip'}
              aria-pressed={active}
              onClick={() => onToggle(opt.id)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const STEPS = [
  '① 病／病人',
  '② 病程階段',
  '③ 化驗／影像',
  '④ 治療',
  '⑤ 巡房',
  '⑥ 匯出／檢查',
] as const;

export function CreatorPage() {
  const [pack, setPack] = useState<CasePack>(() => createBlankCasePack());
  const [message, setMessage] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [customSymptom, setCustomSymptom] = useState('');
  const [editingStateKey, setEditingStateKey] = useState('INITIAL');
  const [labPick, setLabPick] = useState(LAB_TEST_OPTIONS[0]?.id ?? '');
  const [radPick, setRadPick] = useState(RADIOLOGY_OPTIONS[0]?.id ?? 'img.cxr');
  const [reportPick, setReportPick] = useState(CXR_REPORT_PRESETS[0]?.id ?? '');

  const gaps = useMemo(() => {
    const list: string[] = [];
    if (!pack.diagnosis.id) list.push('未選／未填診斷');
    if (!pack.diagnosis.nameZh) list.push('未填中文病名');
    if (!pack.patient.complaint) list.push('未填主訴');
    if (
      pack.patient.ageMin != null &&
      pack.patient.ageMax != null &&
      pack.patient.ageMin > pack.patient.ageMax
    ) {
      list.push('年齡下限大於年齡上限');
    } else if (
      Math.max(18, pack.patient.ageMin ?? 18) > Math.min(90, pack.patient.ageMax ?? 90)
    ) {
      list.push('年齡限制與成人範圍（18–90）交集為空');
    }
    if (pack.course.states.some((s) => !s.vitals.spo2.bandId)) list.push('有階段未選 SpO2 band');
    if (!pack.radiology.some((r) => r.textReport.trim())) list.push('未填影像報告');
    if (!pack.treatment.oxygen.deviceId) list.push('未選給氧裝置');
    if (pack.treatment.antibiotics.regimens.length === 0) list.push('未設抗生素方案');
    return list;
  }, [pack]);

  const selectedWard = WARD_OPTIONS.find((w) => w.id === pack.wardCode);

  const activeState =
    pack.course.states.find((s) => s.key === editingStateKey) ?? pack.course.states[0];

  const oxygenDevice = OXYGEN_DEVICES.find((d) => d.id === pack.treatment.oxygen.deviceId);

  const summaryEffects = [
    '給氧 → SpO2／可 ABG po2（機制層）',
    '液體 bolus → BP／Hb／lactate（機制層）',
    '病房抗生素方案 → 達標先好轉（機制層）',
    '過敏仍給 penicillin 類 → 提醒→藥房→anaphylaxis（機制層）',
  ];

  function updatePack(next: CasePack, status?: string) {
    setPack(next);
    if (status) setMessage(status);
  }

  function updateState(key: string, patch: Partial<CasePackState>) {
    updatePack({
      ...pack,
      course: {
        ...pack.course,
        states: pack.course.states.map((s) => (s.key === key ? { ...s, ...patch } : s)),
      },
    });
  }

  function setVitalBand(key: string, vital: keyof CasePackState['vitals'], bandId: string) {
    const hint = targetHintFor(bandId);
    updatePack({
      ...pack,
      course: {
        ...pack.course,
        states: pack.course.states.map((s) =>
          s.key === key
            ? {
                ...s,
                vitals: {
                  ...s.vitals,
                  [vital]: hint == null ? { bandId } : { bandId, targetHint: hint },
                },
              }
            : s,
        ),
      },
    });
  }

  return (
    <div className="creator-page" data-testid="creator-page">
      <header className="creator-page__header">
        <h1>內容創建（病例包）</h1>
        <p>
          用下拉同按鈕組 scenario。匯出 JSON／CSV
          交系統合併。遊戲仍以匯出包為準（引擎合併稍後自動化）。
        </p>
        <p>
          <a href="#/">返回開始</a>
        </p>
      </header>

      <div className="creator-page__toolbar">
        <button type="button" onClick={() => updatePack(createBlankCasePack(), '已開新空白')}>
          新空白
        </button>
        <button
          type="button"
          onClick={() => {
            updatePack(EXAMPLE_CAP_WARD_PACK, '已載入社區型肺炎·普通病房示例');
            setEditingStateKey('INITIAL');
          }}
        >
          載入肺炎示例
        </button>
        <button
          type="button"
          onClick={() => {
            downloadText(`${pack.caseId}.case-pack.json`, casePackToJson(pack), 'application/json');
            setMessage('已下載 JSON');
          }}
        >
          匯出 JSON
        </button>
        <button
          type="button"
          onClick={() => {
            const bundle = casePackToCsvBundle(pack);
            for (const name of CASE_PACK_CSV_FILES) {
              downloadText(name, bundle[name], 'text/csv;charset=utf-8');
            }
            setMessage(`已下載 ${CASE_PACK_CSV_FILES.length} 個 CSV`);
          }}
        >
          匯出 CSV
        </button>
        <label className="creator-page__file">
          匯入 JSON
          <input
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void file.text().then((text) => {
                try {
                  const next = casePackFromJson(text);
                  updatePack(next, `已匯入 ${file.name}`);
                  setEditingStateKey(next.course.initialState);
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : '匯入失敗');
                }
              });
            }}
          />
        </label>
        <label className="creator-page__file">
          匯入 CSV
          <input
            type="file"
            accept=".csv,text/csv"
            multiple
            onChange={(event) => {
              const list = event.target.files;
              if (!list || list.length === 0) return;
              void (async () => {
                const bundle: Partial<CasePackCsvBundle> = {};
                for (const file of Array.from(list)) {
                  const key = file.name as keyof CasePackCsvBundle;
                  if ((CASE_PACK_CSV_FILES as readonly string[]).includes(file.name)) {
                    bundle[key] = await file.text();
                  }
                }
                try {
                  const next = casePackFromCsvBundle(bundle);
                  updatePack(next, `已由 ${Object.keys(bundle).length} 個 CSV 組裝`);
                  setEditingStateKey(next.course.initialState);
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : 'CSV 匯入失敗');
                }
              })();
            }}
          />
        </label>
      </div>

      {message ? (
        <p role="status" className="creator-page__status">
          {message}
        </p>
      ) : null}

      <div className="creator-page__layout">
        <nav className="creator-page__steps" aria-label="步驟">
          <ol>
            {STEPS.map((label, index) => (
              <li key={label}>
                <button
                  type="button"
                  className={index === step ? 'is-active' : undefined}
                  onClick={() => setStep(index)}
                >
                  {label}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <section className="creator-page__main" aria-live="polite">
          {step === 0 ? (
            <div className="creator-section">
              <h2>呢個病／病人（無姓名）</h2>
              <SelectField
                label="診斷模板（一鍵填）"
                value={pack.diagnosis.id}
                options={DIAGNOSIS_PRESETS.map((d) => ({ id: d.id, label: d.label }))}
                onChange={(id) => {
                  const preset = DIAGNOSIS_PRESETS.find((d) => d.id === id);
                  if (!preset) {
                    updatePack({
                      ...pack,
                      diagnosis: { ...pack.diagnosis, id },
                    });
                    return;
                  }
                  updatePack({
                    ...pack,
                    diagnosis: {
                      id: preset.id,
                      nameZh: preset.nameZh,
                      nameEn: preset.nameEn,
                      searchTerms: [...preset.searchTerms],
                    },
                  });
                }}
              />
              <div className="creator-grid">
                <Field label="病例 id">
                  <input
                    value={pack.caseId}
                    onChange={(e) => updatePack({ ...pack, caseId: e.target.value })}
                  />
                </Field>
                <SelectField
                  label="病房"
                  value={pack.wardCode}
                  options={WARD_OPTIONS}
                  allowEmpty={false}
                  onChange={(wardCode) => updatePack({ ...pack, wardCode })}
                />
                <Field label="中文病名">
                  <input
                    value={pack.diagnosis.nameZh}
                    onChange={(e) =>
                      updatePack({
                        ...pack,
                        diagnosis: { ...pack.diagnosis, nameZh: e.target.value },
                      })
                    }
                  />
                </Field>
                <Field label="英文病名">
                  <input
                    value={pack.diagnosis.nameEn}
                    onChange={(e) =>
                      updatePack({
                        ...pack,
                        diagnosis: { ...pack.diagnosis, nameEn: e.target.value },
                      })
                    }
                  />
                </Field>
                <SelectField
                  label="Code status"
                  value={pack.patient.codeStatus}
                  options={CODE_STATUS_OPTIONS}
                  allowEmpty={false}
                  onChange={(codeStatus) => {
                    if (codeStatus !== 'FULL' && codeStatus !== 'DNR') return;
                    updatePack({ ...pack, patient: { ...pack.patient, codeStatus } });
                  }}
                />
                <SelectField
                  label="複雜度（系統結構）"
                  value={pack.patient.complexity}
                  options={COMPLEXITY_OPTIONS}
                  allowEmpty={false}
                  onChange={(complexity) => {
                    if (
                      complexity !== 'SIMPLE' &&
                      complexity !== 'COMPLEX' &&
                      complexity !== 'SCENARIO'
                    ) {
                      return;
                    }
                    updatePack({ ...pack, patient: { ...pack.patient, complexity } });
                  }}
                />
                <SelectField
                  label="情境難度（可選）"
                  value={pack.patient.difficulty ?? ''}
                  options={SCENARIO_DIFFICULTY_OPTIONS}
                  emptyLabel="（未指定）"
                    onChange={(next) => {
                      const rest = { ...pack.patient };
                      delete rest.difficulty;
                      const difficulty =
                        next === 'BASIC' || next === 'INTERMEDIATE' || next === 'ADVANCED'
                          ? next
                          : undefined;
                      updatePack({
                        ...pack,
                        patient: difficulty ? { ...rest, difficulty } : rest,
                      });
                    }}
                  />
                <Field label="年齡下限（空白＝隨機）">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={pack.patient.ageMin ?? ''}
                    placeholder="隨機（預設 ≥18）"
                    onChange={(e) => {
                      const raw = e.target.value;
                      const rest = { ...pack.patient };
                      delete rest.ageMin;
                      updatePack({
                        ...pack,
                        patient: raw === '' ? rest : { ...rest, ageMin: Number(raw) },
                      });
                    }}
                  />
                </Field>
                <Field label="年齡上限（空白＝隨機）">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={pack.patient.ageMax ?? ''}
                    placeholder="隨機（預設 ≤90）"
                    onChange={(e) => {
                      const raw = e.target.value;
                      const rest = { ...pack.patient };
                      delete rest.ageMax;
                      updatePack({
                        ...pack,
                        patient: raw === '' ? rest : { ...rest, ageMax: Number(raw) },
                      });
                    }}
                  />
                </Field>
                <SelectField
                  label="性別限制（預設隨機）"
                  value={pack.patient.sexConstraint ?? ''}
                  options={SEX_CONSTRAINT_OPTIONS}
                  emptyLabel="隨機（男女皆可）"
                  onChange={(next) => {
                    const rest = { ...pack.patient };
                    delete rest.sexConstraint;
                    const sexConstraint = next === 'M' || next === 'F' ? next : undefined;
                    updatePack({
                      ...pack,
                      patient: sexConstraint ? { ...rest, sexConstraint } : rest,
                    });
                  }}
                />
              </div>
              {selectedWard && !selectedWard.isOpen ? (
                <p role="note" className="creator-hint">
                  注意：「{selectedWard.label}」屬於第二階段規劃，現時尚未開放遊玩，僅作預先建檔用途。
                </p>
              ) : null}
              <Field label="主訴">
                <input
                  value={pack.patient.complaint}
                  onChange={(e) =>
                    updatePack({
                      ...pack,
                      patient: { ...pack.patient, complaint: e.target.value },
                    })
                  }
                />
              </Field>

              <ChipRow
                label="過敏（可多選；NKDA 會清走其他）"
                options={ALLERGY_CHIPS}
                selected={pack.patient.allergies}
                onToggle={(id) => {
                  if (id === 'nkda') {
                    updatePack({
                      ...pack,
                      patient: { ...pack.patient, allergies: ['nkda'] },
                    });
                    return;
                  }
                  const withoutNkda = pack.patient.allergies.filter((a) => a !== 'nkda');
                  updatePack({
                    ...pack,
                    patient: {
                      ...pack.patient,
                      allergies: toggleInList(withoutNkda, id),
                    },
                  });
                }}
              />

              <ChipRow
                label="初始症狀（可多選）"
                options={SYMPTOM_CHIPS.map((s) => ({ id: s, label: s }))}
                selected={pack.patient.symptomsInitial}
                onToggle={(id) =>
                  updatePack({
                    ...pack,
                    patient: {
                      ...pack.patient,
                      symptomsInitial: toggleInList(pack.patient.symptomsInitial, id),
                    },
                  })
                }
              />
              <div className="creator-inline">
                <Field label="加自訂症狀">
                  <input
                    value={customSymptom}
                    onChange={(e) => setCustomSymptom(e.target.value)}
                    placeholder="例如：夜汗"
                  />
                </Field>
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    const text = customSymptom.trim();
                    if (!text) return;
                    updatePack({
                      ...pack,
                      patient: {
                        ...pack.patient,
                        symptomsInitial: pack.patient.symptomsInitial.includes(text)
                          ? pack.patient.symptomsInitial
                          : [...pack.patient.symptomsInitial, text],
                      },
                    });
                    setCustomSymptom('');
                  }}
                >
                  加入症狀
                </button>
              </div>
              <p className="creator-hint">
                姓名永不綁定病例；年齡與性別預設由遊戲隨機產生，僅在情境有明確臨床條件時才需設定限制。
              </p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="creator-section">
              <h2>病程階段（vital bands）</h2>
              <div className="creator-inline">
                <SelectField
                  label="編輯邊個階段"
                  value={activeState?.key ?? ''}
                  options={pack.course.states.map((s) => ({
                    id: s.key,
                    label: `${s.labelZh}（${s.key}）`,
                  }))}
                  allowEmpty={false}
                  onChange={setEditingStateKey}
                />
                <SelectField
                  label="設為起始階段"
                  value={pack.course.initialState}
                  options={pack.course.states.map((s) => ({ id: s.key, label: s.labelZh }))}
                  allowEmpty={false}
                  onChange={(initialState) =>
                    updatePack({
                      ...pack,
                      course: { ...pack.course, initialState },
                    })
                  }
                />
              </div>

              <div className="creator-btn-row">
                {STATE_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    className="creator-btn"
                    disabled={pack.course.states.some((s) => s.key === preset.key)}
                    onClick={() => {
                      const nextState: CasePackState = {
                        key: preset.key,
                        labelZh: preset.labelZh,
                        symptoms: [...pack.patient.symptomsInitial],
                        vitals: emptyVitals(),
                        consciousness: 'A',
                      };
                      updatePack({
                        ...pack,
                        course: {
                          ...pack.course,
                          states: [...pack.course.states, nextState],
                        },
                      });
                      setEditingStateKey(preset.key);
                      setMessage(`已加階段 ${preset.labelZh}`);
                    }}
                  >
                    ＋{preset.labelZh}
                  </button>
                ))}
                {activeState && pack.course.states.length > 1 ? (
                  <button
                    type="button"
                    className="creator-btn creator-btn--danger"
                    onClick={() => {
                      const states = pack.course.states.filter((s) => s.key !== activeState.key);
                      const initialState =
                        pack.course.initialState === activeState.key
                          ? (states[0]?.key ?? 'INITIAL')
                          : pack.course.initialState;
                      updatePack({
                        ...pack,
                        course: {
                          ...pack.course,
                          states,
                          initialState,
                          transitions: pack.course.transitions.filter(
                            (t) => t.from !== activeState.key && t.to !== activeState.key,
                          ),
                        },
                      });
                      setEditingStateKey(states[0]?.key ?? 'INITIAL');
                    }}
                  >
                    刪除此階段
                  </button>
                ) : null}
              </div>

              {activeState ? (
                <>
                  <div className="creator-grid">
                    <Field label="階段顯示名">
                      <input
                        value={activeState.labelZh}
                        onChange={(e) => updateState(activeState.key, { labelZh: e.target.value })}
                      />
                    </Field>
                    <SelectField
                      label="心律"
                      value={activeState.rhythm ?? ''}
                      options={RHYTHM_OPTIONS}
                      onChange={(rhythm) => {
                        updatePack({
                          ...pack,
                          course: {
                            ...pack.course,
                            states: pack.course.states.map((s) => {
                              if (s.key !== activeState.key) return s;
                              const next: CasePackState = {
                                key: s.key,
                                labelZh: s.labelZh,
                                symptoms: s.symptoms,
                                vitals: s.vitals,
                                ...(s.consciousness ? { consciousness: s.consciousness } : {}),
                                ...(s.pain0to10 != null ? { pain0to10: s.pain0to10 } : {}),
                                ...(rhythm ? { rhythm } : {}),
                              };
                              return next;
                            }),
                          },
                        });
                      }}
                    />
                    <SelectField
                      label="意識 AVPU"
                      value={activeState.consciousness ?? ''}
                      options={CONSCIOUSNESS_OPTIONS}
                      onChange={(consciousness) => {
                        updatePack({
                          ...pack,
                          course: {
                            ...pack.course,
                            states: pack.course.states.map((s) => {
                              if (s.key !== activeState.key) return s;
                              const next: CasePackState = {
                                key: s.key,
                                labelZh: s.labelZh,
                                symptoms: s.symptoms,
                                vitals: s.vitals,
                                ...(s.rhythm ? { rhythm: s.rhythm } : {}),
                                ...(s.pain0to10 != null ? { pain0to10: s.pain0to10 } : {}),
                                ...(consciousness ? { consciousness } : {}),
                              };
                              return next;
                            }),
                          },
                        });
                      }}
                    />
                    <Field label="疼痛 0–10">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={activeState.pain0to10 ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updatePack({
                            ...pack,
                            course: {
                              ...pack.course,
                              states: pack.course.states.map((s) => {
                                if (s.key !== activeState.key) return s;
                                const next: CasePackState = {
                                  key: s.key,
                                  labelZh: s.labelZh,
                                  symptoms: s.symptoms,
                                  vitals: s.vitals,
                                  ...(s.rhythm ? { rhythm: s.rhythm } : {}),
                                  ...(s.consciousness ? { consciousness: s.consciousness } : {}),
                                  ...(raw === '' ? {} : { pain0to10: Number(raw) }),
                                };
                                return next;
                              }),
                            },
                          });
                        }}
                      />
                    </Field>
                  </div>
                  <div className="creator-grid">
                    {(
                      [
                        ['hr', '心率 HR'],
                        ['sbp', '收縮壓 SBP'],
                        ['dbp', '舒張壓 DBP'],
                        ['spo2', '血氧 SpO2'],
                        ['rr', '呼吸 RR'],
                        ['temp', '體溫 Temp'],
                      ] as const
                    ).map(([vital, label]) => (
                      <SelectField
                        key={vital}
                        label={label}
                        value={activeState.vitals[vital].bandId}
                        options={bandsFor(vital)}
                        onChange={(bandId) => setVitalBand(activeState.key, vital, bandId)}
                      />
                    ))}
                  </div>
                  <ChipRow
                    label="此階段症狀"
                    options={Array.from(
                      new Set([...SYMPTOM_CHIPS, ...pack.patient.symptomsInitial]),
                    ).map((s) => ({ id: s, label: s }))}
                    selected={activeState.symptoms}
                    onToggle={(id) =>
                      updateState(activeState.key, {
                        symptoms: toggleInList(activeState.symptoms, id),
                      })
                    }
                  />
                </>
              ) : null}

              <h3>轉折規則</h3>
              <div className="creator-btn-row">
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    const from = pack.course.initialState;
                    const to = pack.course.states.find((s) => s.key !== from)?.key ?? from;
                    const next: CasePackTransition = {
                      from,
                      to,
                      plainRuleZh: '達標治療後好轉',
                      requireTreatmentAll: ['abx_ward_regimen', 'oxygen_complete'],
                      failIfMissingAny: [],
                      windowHours: 1,
                    };
                    updatePack({
                      ...pack,
                      course: {
                        ...pack.course,
                        transitions: [...pack.course.transitions, next],
                      },
                    });
                  }}
                >
                  ＋加轉折
                </button>
              </div>
              {pack.course.transitions.map((t, index) => (
                <div key={`${t.from}-${t.to}-${index}`} className="creator-card">
                  <div className="creator-grid">
                    <SelectField
                      label="由"
                      value={t.from}
                      options={pack.course.states.map((s) => ({ id: s.key, label: s.labelZh }))}
                      allowEmpty={false}
                      onChange={(from) => {
                        const transitions = pack.course.transitions.map((row, i) =>
                          i === index ? { ...row, from } : row,
                        );
                        updatePack({ ...pack, course: { ...pack.course, transitions } });
                      }}
                    />
                    <SelectField
                      label="到"
                      value={t.to}
                      options={pack.course.states.map((s) => ({ id: s.key, label: s.labelZh }))}
                      allowEmpty={false}
                      onChange={(to) => {
                        const transitions = pack.course.transitions.map((row, i) =>
                          i === index ? { ...row, to } : row,
                        );
                        updatePack({ ...pack, course: { ...pack.course, transitions } });
                      }}
                    />
                    <Field label="時限（小時）">
                      <input
                        type="number"
                        min={0}
                        value={t.windowHours ?? ''}
                        onChange={(e) => {
                          const windowHours = e.target.value === '' ? null : Number(e.target.value);
                          const transitions = pack.course.transitions.map((row, i) =>
                            i === index ? { ...row, windowHours } : row,
                          );
                          updatePack({ ...pack, course: { ...pack.course, transitions } });
                        }}
                      />
                    </Field>
                  </div>
                  <Field label="白話規則">
                    <input
                      value={t.plainRuleZh}
                      onChange={(e) => {
                        const transitions = pack.course.transitions.map((row, i) =>
                          i === index ? { ...row, plainRuleZh: e.target.value } : row,
                        );
                        updatePack({ ...pack, course: { ...pack.course, transitions } });
                      }}
                    />
                  </Field>
                  <ChipRow
                    label="需要全部達標"
                    options={ATTAINMENT_KEYS}
                    selected={t.requireTreatmentAll}
                    onToggle={(id) => {
                      const transitions = pack.course.transitions.map((row, i) =>
                        i === index
                          ? {
                              ...row,
                              requireTreatmentAll: toggleInList(row.requireTreatmentAll, id),
                            }
                          : row,
                      );
                      updatePack({ ...pack, course: { ...pack.course, transitions } });
                    }}
                  />
                  <ChipRow
                    label="缺咗就惡化"
                    options={ATTAINMENT_KEYS}
                    selected={t.failIfMissingAny}
                    onToggle={(id) => {
                      const transitions = pack.course.transitions.map((row, i) =>
                        i === index
                          ? {
                              ...row,
                              failIfMissingAny: toggleInList(row.failIfMissingAny, id),
                            }
                          : row,
                      );
                      updatePack({ ...pack, course: { ...pack.course, transitions } });
                    }}
                  />
                  <button
                    type="button"
                    className="creator-btn creator-btn--danger"
                    onClick={() => {
                      updatePack({
                        ...pack,
                        course: {
                          ...pack.course,
                          transitions: pack.course.transitions.filter((_, i) => i !== index),
                        },
                      });
                    }}
                  >
                    刪除轉折
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="creator-section">
              <h2>化驗／影像</h2>
              <p className="creator-hint">
                只需選擇檢查項目，系統會自動對應正式結果表；同一檢查可重複加入不同階段或不同結果。
              </p>
              <div className="creator-inline">
                <SelectField
                  label="加入化驗"
                  value={labPick}
                  options={LAB_TEST_OPTIONS.map((l) => ({ id: l.id, label: l.label }))}
                  allowEmpty={false}
                  onChange={setLabPick}
                />
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    const opt = LAB_TEST_OPTIONS.find((l) => l.id === labPick);
                    if (!opt) return;
                    const resultId = resolveResultIdForInvestigation(opt.id);
                    const wbcBand = opt.analyte === 'wbc' ? 'wbc_high' : undefined;
                    const row: CasePackLabRow = {
                      testRef: opt.id,
                      ...(resultId ? { resultId } : {}),
                      required: true,
                      stateKey: pack.course.initialState,
                      analyte: opt.analyte,
                      unit: opt.unit,
                      ...(wbcBand ? { bandId: wbcBand, value: targetHintFor(wbcBand) } : {}),
                    };
                    updatePack({ ...pack, labs: [...pack.labs, row] }, `已加 ${opt.label}`);
                  }}
                >
                  加入化驗
                </button>
              </div>
              <ul className="creator-list">
                {pack.labs.map((lab, index) => {
                  const analytes = analytesForInvestigation(lab.testRef);
                  return (
                    <li key={`${lab.testRef}-${index}`}>
                      <div className="creator-grid">
                        <SelectField
                          label="化驗項目"
                          value={lab.testRef}
                          options={LAB_TEST_OPTIONS.map((l) => ({ id: l.id, label: l.label }))}
                          allowEmpty={false}
                          onChange={(testRef) => {
                            const opt = LAB_TEST_OPTIONS.find((l) => l.id === testRef);
                            const nextResultId = resolveResultIdForInvestigation(testRef);
                            const nextAnalytes = analytesForInvestigation(testRef);
                            const nextAnalyte =
                              nextAnalytes.find((a) => a.id === lab.analyte) ??
                              nextAnalytes.find((a) => a.id === opt?.analyte) ??
                              nextAnalytes[0];
                            const labs = pack.labs.map((row, i) => {
                              if (i !== index) return row;
                              const unit = nextAnalyte?.unit ?? opt?.unit ?? row.unit;
                              const analyte = nextAnalyte?.id ?? opt?.analyte ?? row.analyte;
                              return {
                                testRef,
                                ...(nextResultId ? { resultId: nextResultId } : {}),
                                required: row.required,
                                stateKey: row.stateKey,
                                analyte,
                                ...(unit ? { unit } : {}),
                                ...(analyte === 'wbc' && row.bandId ? { bandId: row.bandId } : {}),
                                ...(row.value != null ? { value: row.value } : {}),
                              };
                            });
                            updatePack({ ...pack, labs });
                          }}
                        />
                        <SelectField
                          label="狀態"
                          value={lab.stateKey}
                          options={pack.course.states.map((s) => ({
                            id: s.key,
                            label: s.labelZh,
                          }))}
                          allowEmpty={false}
                          onChange={(stateKey) => {
                            const labs = pack.labs.map((row, i) =>
                              i === index ? { ...row, stateKey } : row,
                            );
                            updatePack({ ...pack, labs });
                          }}
                        />
                        {analytes.length > 0 ? (
                          <SelectField
                            label="指標"
                            value={lab.analyte}
                            options={analytes.map((a) => ({
                              id: a.id,
                              label: a.unit ? `${a.label} (${a.unit})` : a.label,
                            }))}
                            allowEmpty={false}
                            onChange={(analyteId) => {
                              const found = analytes.find((a) => a.id === analyteId);
                              const labs = pack.labs.map((row, i) => {
                                if (i !== index) return row;
                                const next: CasePackLabRow = {
                                  testRef: row.testRef,
                                  ...(row.resultId ? { resultId: row.resultId } : {}),
                                  required: row.required,
                                  stateKey: row.stateKey,
                                  analyte: analyteId,
                                  ...(found?.unit ? { unit: found.unit } : {}),
                                  ...(analyteId === 'wbc' && row.bandId
                                    ? { bandId: row.bandId }
                                    : {}),
                                  ...(row.value != null ? { value: row.value } : {}),
                                };
                                return next;
                              });
                              updatePack({ ...pack, labs });
                            }}
                          />
                        ) : null}
                        {lab.analyte === 'wbc' ? (
                          <SelectField
                            label="WBC band（可選）"
                            value={lab.bandId ?? ''}
                            options={bandsFor('wbc')}
                            onChange={(bandId) => {
                              const labs = pack.labs.map((row, i) => {
                                if (i !== index) return row;
                                return {
                                  testRef: row.testRef,
                                  ...(row.resultId ? { resultId: row.resultId } : {}),
                                  required: row.required,
                                  stateKey: row.stateKey,
                                  analyte: row.analyte,
                                  ...(row.unit ? { unit: row.unit } : {}),
                                  ...(bandId ? { bandId, value: targetHintFor(bandId) } : {}),
                                };
                              });
                              updatePack({ ...pack, labs });
                            }}
                          />
                        ) : (
                          <Field label={`數值（${lab.unit ?? '可選'}）`}>
                            <input
                              type="number"
                              step="any"
                              value={lab.value ?? ''}
                              placeholder="預設參考值"
                              onChange={(e) => {
                                const raw = e.target.value;
                                const labs = pack.labs.map((row, i) => {
                                  if (i !== index) return row;
                                  const rest = { ...row };
                                  delete rest.value;
                                  delete rest.bandId;
                                  return raw === '' ? rest : { ...rest, value: Number(raw) };
                                });
                                updatePack({ ...pack, labs });
                              }}
                            />
                          </Field>
                        )}
                      </div>
                      <button
                        type="button"
                        className="creator-btn creator-btn--danger"
                        onClick={() =>
                          updatePack({
                            ...pack,
                            labs: pack.labs.filter((_, i) => i !== index),
                          })
                        }
                      >
                        刪除
                      </button>
                    </li>
                  );
                })}
              </ul>

              <h3>影像</h3>
              <div className="creator-inline">
                <SelectField
                  label="影像種類"
                  value={radPick}
                  options={RADIOLOGY_OPTIONS}
                  allowEmpty={false}
                  onChange={setRadPick}
                />
                <SelectField
                  label="報告模板"
                  value={reportPick}
                  options={CXR_REPORT_PRESETS}
                  onChange={setReportPick}
                />
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    const text =
                      (reportPick ? CXR_REPORT_TEXT[reportPick] : undefined) ??
                      'Report pending clinical review.';
                    const resultId = resolveResultIdForInvestigation(radPick);
                    const row: CasePackRadiology = {
                      studyRef: radPick,
                      ...(resultId ? { resultId } : {}),
                      required: true,
                      stateKey: pack.course.initialState,
                      textReport: text,
                    };
                    updatePack({ ...pack, radiology: [...pack.radiology, row] }, '已加影像');
                  }}
                >
                  加入影像
                </button>
              </div>
              {pack.radiology.map((rad, index) => (
                <div key={`${rad.studyRef}-${index}`} className="creator-card">
                  <div className="creator-grid">
                    <SelectField
                      label="檢查"
                      value={rad.studyRef}
                      options={RADIOLOGY_OPTIONS}
                      allowEmpty={false}
                      onChange={(studyRef) => {
                        const resultId = resolveResultIdForInvestigation(studyRef);
                        const radiology = pack.radiology.map((row, i) =>
                          i === index
                            ? {
                                ...row,
                                studyRef,
                                ...(resultId ? { resultId } : {}),
                              }
                            : row,
                        );
                        updatePack({ ...pack, radiology });
                      }}
                    />
                    <SelectField
                      label="狀態"
                      value={rad.stateKey}
                      options={pack.course.states.map((s) => ({
                        id: s.key,
                        label: s.labelZh,
                      }))}
                      allowEmpty={false}
                      onChange={(stateKey) => {
                        const radiology = pack.radiology.map((row, i) =>
                          i === index ? { ...row, stateKey } : row,
                        );
                        updatePack({ ...pack, radiology });
                      }}
                    />
                  </div>
                  <Field label="報告文字">
                    <textarea
                      rows={3}
                      value={rad.textReport}
                      onChange={(e) => {
                        const radiology = pack.radiology.map((row, i) =>
                          i === index ? { ...row, textReport: e.target.value } : row,
                        );
                        updatePack({ ...pack, radiology });
                      }}
                    />
                  </Field>
                  <button
                    type="button"
                    className="creator-btn creator-btn--danger"
                    onClick={() =>
                      updatePack({
                        ...pack,
                        radiology: pack.radiology.filter((_, i) => i !== index),
                      })
                    }
                  >
                    刪除影像
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {step === 3 ? (
            <div className="creator-section">
              <h2>治療（O2／液體／病房抗生素）</h2>
              <h3>給氧</h3>
              <div className="creator-grid">
                <SelectField
                  label="裝置"
                  value={pack.treatment.oxygen.deviceId}
                  options={OXYGEN_DEVICES.map((d) => ({ id: d.id, label: d.label }))}
                  allowEmpty={false}
                  onChange={(deviceId) => {
                    const device = OXYGEN_DEVICES.find((d) => d.id === deviceId);
                    const midFlow =
                      device?.flowMin != null && device.flowMax != null
                        ? Math.round((device.flowMin + device.flowMax) / 2)
                        : null;
                    updatePack({
                      ...pack,
                      treatment: {
                        ...pack.treatment,
                        oxygen: {
                          deviceId,
                          spo2TargetId: pack.treatment.oxygen.spo2TargetId,
                          attainmentKey: pack.treatment.oxygen.attainmentKey,
                          humidificationId: pack.treatment.oxygen.humidificationId ?? 'none',
                          flowLmin: device?.fields.includes('flow') ? midFlow : null,
                          fio2Pct: device?.fields.includes('fio2') ? 40 : null,
                          peepCmh2o: device?.fields.includes('peep') ? 5 : null,
                          ...(device?.fields.includes('venturi') ? { venturiOptionId: 'v28' } : {}),
                        },
                      },
                    });
                  }}
                />
                <SelectField
                  label="SpO2 目標"
                  value={pack.treatment.oxygen.spo2TargetId}
                  options={OXYGEN_TARGETS}
                  allowEmpty={false}
                  onChange={(spo2TargetId) =>
                    updatePack({
                      ...pack,
                      treatment: {
                        ...pack.treatment,
                        oxygen: { ...pack.treatment.oxygen, spo2TargetId },
                      },
                    })
                  }
                />
                <SelectField
                  label="加濕"
                  value={pack.treatment.oxygen.humidificationId ?? 'none'}
                  options={HUMIDIFICATION_OPTIONS}
                  allowEmpty={false}
                  onChange={(humidificationId) =>
                    updatePack({
                      ...pack,
                      treatment: {
                        ...pack.treatment,
                        oxygen: { ...pack.treatment.oxygen, humidificationId },
                      },
                    })
                  }
                />
              </div>
              <div className="creator-grid">
                {oxygenDevice?.fields.includes('flow') ? (
                  <Field
                    label={`流量 L/min（${oxygenDevice.flowMin ?? '—'}–${oxygenDevice.flowMax ?? '—'}）`}
                  >
                    <input
                      type="number"
                      min={oxygenDevice.flowMin}
                      max={oxygenDevice.flowMax}
                      value={pack.treatment.oxygen.flowLmin ?? ''}
                      onChange={(e) =>
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            oxygen: {
                              ...pack.treatment.oxygen,
                              flowLmin: e.target.value === '' ? null : Number(e.target.value),
                            },
                          },
                        })
                      }
                    />
                  </Field>
                ) : null}
                {oxygenDevice?.fields.includes('fio2') ? (
                  <Field label="FiO2 %">
                    <input
                      type="number"
                      min={21}
                      max={100}
                      value={pack.treatment.oxygen.fio2Pct ?? ''}
                      onChange={(e) =>
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            oxygen: {
                              ...pack.treatment.oxygen,
                              fio2Pct: e.target.value === '' ? null : Number(e.target.value),
                            },
                          },
                        })
                      }
                    />
                  </Field>
                ) : null}
                {oxygenDevice?.fields.includes('peep') ? (
                  <Field label="PEEP cmH2O">
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={pack.treatment.oxygen.peepCmh2o ?? ''}
                      onChange={(e) =>
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            oxygen: {
                              ...pack.treatment.oxygen,
                              peepCmh2o: e.target.value === '' ? null : Number(e.target.value),
                            },
                          },
                        })
                      }
                    />
                  </Field>
                ) : null}
                {oxygenDevice?.fields.includes('venturi') ? (
                  <SelectField
                    label="Venturi %"
                    value={pack.treatment.oxygen.venturiOptionId ?? ''}
                    options={VENTURI_OPTIONS}
                    allowEmpty={false}
                    onChange={(venturiOptionId) =>
                      updatePack({
                        ...pack,
                        treatment: {
                          ...pack.treatment,
                          oxygen: { ...pack.treatment.oxygen, venturiOptionId },
                        },
                      })
                    }
                  />
                ) : null}
              </div>

              <h3>液體</h3>
              <div className="creator-btn-row">
                {FLUID_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="creator-btn"
                    onClick={() => {
                      const fluid: CasePackFluid = {
                        solutionRef: preset.solutionRef,
                        route: preset.route,
                        volumeMl: preset.volumeMl,
                        frequencyOrBolus: preset.frequencyOrBolus,
                        displayLine: preset.displayLine,
                        attainmentKey: 'fluid_complete',
                      };
                      updatePack(
                        {
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            fluids: [...pack.treatment.fluids, fluid],
                          },
                        },
                        `已加 ${preset.label}`,
                      );
                    }}
                  >
                    ＋{preset.label}
                  </button>
                ))}
              </div>
              <ul className="creator-list">
                {pack.treatment.fluids.map((f, index) => (
                  <li key={`${f.displayLine}-${index}`}>
                    {f.displayLine}{' '}
                    <button
                      type="button"
                      className="creator-btn creator-btn--danger"
                      onClick={() =>
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            fluids: pack.treatment.fluids.filter((_, i) => i !== index),
                          },
                        })
                      }
                    >
                      刪除
                    </button>
                  </li>
                ))}
              </ul>

              <h3>病房抗生素方案（ANY_REGIMEN）</h3>
              <div className="creator-btn-row">
                {ABX_REGIMEN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="creator-btn"
                    disabled={pack.treatment.antibiotics.regimens.some((r) => r.id === preset.id)}
                    onClick={() => {
                      const regimen: CasePackAbxRegimen = {
                        id: preset.id,
                        labelZh: preset.labelZh,
                        parts: preset.parts.map((p) => ({
                          partIndex: p.partIndex,
                          anyOfDrugOrClassRefs: [...p.anyOfDrugOrClassRefs],
                        })),
                      };
                      updatePack({
                        ...pack,
                        treatment: {
                          ...pack.treatment,
                          antibiotics: {
                            ...pack.treatment.antibiotics,
                            regimens: [...pack.treatment.antibiotics.regimens, regimen],
                          },
                        },
                      });
                    }}
                  >
                    ＋{preset.labelZh}
                  </button>
                ))}
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    const id = `custom_${pack.treatment.antibiotics.regimens.length + 1}`;
                    updatePack({
                      ...pack,
                      treatment: {
                        ...pack.treatment,
                        antibiotics: {
                          ...pack.treatment.antibiotics,
                          regimens: [
                            ...pack.treatment.antibiotics.regimens,
                            {
                              id,
                              labelZh: '自訂方案',
                              parts: [{ partIndex: 1, anyOfDrugOrClassRefs: [] }],
                            },
                          ],
                        },
                      },
                    });
                  }}
                >
                  ＋空白自訂方案
                </button>
              </div>
              <label className="creator-check">
                <input
                  type="checkbox"
                  checked={pack.treatment.antibiotics.allergyDoNotBlock}
                  onChange={(e) =>
                    updatePack({
                      ...pack,
                      treatment: {
                        ...pack.treatment,
                        antibiotics: {
                          ...pack.treatment.antibiotics,
                          allergyDoNotBlock: e.target.checked,
                        },
                      },
                    })
                  }
                />
                過敏唔擋單（提醒→藥房→可致 anaphylaxis）
              </label>
              <Field label="抗生素達標時限（小時）">
                <input
                  type="number"
                  min={0}
                  value={pack.treatment.antibiotics.windowHours ?? ''}
                  onChange={(e) =>
                    updatePack({
                      ...pack,
                      treatment: {
                        ...pack.treatment,
                        antibiotics: {
                          ...pack.treatment.antibiotics,
                          windowHours: e.target.value === '' ? null : Number(e.target.value),
                        },
                      },
                    })
                  }
                />
              </Field>

              {pack.treatment.antibiotics.regimens.map((regimen, rIndex) => (
                <div key={regimen.id} className="creator-card">
                  <Field label="方案名稱">
                    <input
                      value={regimen.labelZh}
                      onChange={(e) => {
                        const regimens = pack.treatment.antibiotics.regimens.map((row, i) =>
                          i === rIndex ? { ...row, labelZh: e.target.value } : row,
                        );
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            antibiotics: { ...pack.treatment.antibiotics, regimens },
                          },
                        });
                      }}
                    />
                  </Field>
                  {regimen.parts.map((part, pIndex) => (
                    <ChipRow
                      key={`${regimen.id}-${part.partIndex}`}
                      label={`第 ${part.partIndex} 組（任一即可）`}
                      options={ABX_DRUG_OPTIONS}
                      selected={part.anyOfDrugOrClassRefs}
                      onToggle={(id) => {
                        const regimens = pack.treatment.antibiotics.regimens.map((row, i) => {
                          if (i !== rIndex) return row;
                          const parts = row.parts.map((p, j) =>
                            j === pIndex
                              ? {
                                  ...p,
                                  anyOfDrugOrClassRefs: toggleInList(p.anyOfDrugOrClassRefs, id),
                                }
                              : p,
                          );
                          return { ...row, parts };
                        });
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            antibiotics: { ...pack.treatment.antibiotics, regimens },
                          },
                        });
                      }}
                    />
                  ))}
                  <div className="creator-btn-row">
                    <button
                      type="button"
                      className="creator-btn"
                      onClick={() => {
                        const regimens = pack.treatment.antibiotics.regimens.map((row, i) =>
                          i === rIndex
                            ? {
                                ...row,
                                parts: [
                                  ...row.parts,
                                  {
                                    partIndex: row.parts.length + 1,
                                    anyOfDrugOrClassRefs: [],
                                  },
                                ],
                              }
                            : row,
                        );
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            antibiotics: { ...pack.treatment.antibiotics, regimens },
                          },
                        });
                      }}
                    >
                      ＋加一組 ANY
                    </button>
                    <button
                      type="button"
                      className="creator-btn creator-btn--danger"
                      onClick={() =>
                        updatePack({
                          ...pack,
                          treatment: {
                            ...pack.treatment,
                            antibiotics: {
                              ...pack.treatment.antibiotics,
                              regimens: pack.treatment.antibiotics.regimens.filter(
                                (_, i) => i !== rIndex,
                              ),
                            },
                          },
                        })
                      }
                    >
                      刪除方案
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {step === 4 ? (
            <div className="creator-section">
              <h2>巡房題目</h2>
              {pack.rounds.map((round, index) => (
                <div key={round.category} className="creator-card">
                  <h3>{round.category}</h3>
                  <Field label="問題（中文）">
                    <textarea
                      rows={2}
                      value={round.questionZh}
                      onChange={(e) => {
                        const rounds = pack.rounds.map((row, i) =>
                          i === index ? { ...row, questionZh: e.target.value } : row,
                        );
                        updatePack({ ...pack, rounds });
                      }}
                    />
                  </Field>
                </div>
              ))}
            </div>
          ) : null}

          {step === 5 ? (
            <div className="creator-section">
              <h2>缺漏同匯出</h2>
              {gaps.length === 0 ? (
                <p className="creator-ok">基本欄位已齊，可以匯出 JSON／CSV 交系統合併。</p>
              ) : (
                <ul>
                  {gaps.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              )}
              <Field label="合併備註">
                <textarea
                  rows={2}
                  value={pack.notesForMerge ?? ''}
                  onChange={(e) => updatePack({ ...pack, notesForMerge: e.target.value })}
                />
              </Field>
              <div className="creator-btn-row">
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    downloadText(
                      `${pack.caseId}.case-pack.json`,
                      casePackToJson(pack),
                      'application/json',
                    );
                    setMessage('已下載 JSON');
                  }}
                >
                  匯出 JSON
                </button>
                <button
                  type="button"
                  className="creator-btn"
                  onClick={() => {
                    const bundle = casePackToCsvBundle(pack);
                    for (const name of CASE_PACK_CSV_FILES) {
                      downloadText(name, bundle[name], 'text/csv;charset=utf-8');
                    }
                    setMessage(`已下載 ${CASE_PACK_CSV_FILES.length} 個 CSV`);
                  }}
                >
                  匯出 CSV 套件
                </button>
              </div>
              <p className="creator-hint">
                提醒：匯出包仲未自動寫入遊戲 runtime；合併引擎係下一步。創作同匯出格式已可用。
              </p>
            </div>
          ) : null}
        </section>

        <aside className="creator-page__impact">
          <h2>會影響咩</h2>
          <ul>
            {summaryEffects.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="creator-hint">
            缺漏 {gaps.length} 項 · 階段 {pack.course.states.length} · 方案{' '}
            {pack.treatment.antibiotics.regimens.length}
          </p>
        </aside>
      </div>
    </div>
  );
}
