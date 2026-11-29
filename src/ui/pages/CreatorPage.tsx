import { useMemo, useState } from 'react';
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

function downloadText(filename: string, payload: string, mime: string) {
  const blob = new Blob([payload], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const STEPS = [
  '① 呢個病／病人（無姓名）',
  '② 病程階段（vital bands）',
  '③ 化驗／影像',
  '④ 治療（O2／液體／病房抗生素方案）',
  '⑤ 巡房',
  '⑥ 匯出 JSON／CSV · 缺漏摘要',
] as const;

export function CreatorPage() {
  const [pack, setPack] = useState<CasePack>(() => createBlankCasePack());
  const [message, setMessage] = useState<string | null>(null);
  const [step, setStep] = useState(0);

  const gaps = useMemo(() => {
    const list: string[] = [];
    if (!pack.diagnosis.id) list.push('未填診斷 id');
    if (!pack.diagnosis.nameZh) list.push('未填中文病名');
    if (!pack.patient.complaint) list.push('未填主訴');
    if (!pack.radiology.some((r) => r.textReport.trim())) list.push('未填影像報告句');
    if (!pack.treatment.oxygen.deviceId) list.push('未選給氧裝置');
    if (pack.treatment.antibiotics.regimens.length === 0) list.push('未設抗生素方案');
    return list;
  }, [pack]);

  const summaryEffects = [
    '給氧 → SpO2／可 ABG po2（機制層）',
    '液體 bolus → BP／Hb／lactate（機制層）',
    '病房抗生素方案 → 達標先好轉（機制層；唔用淨 abx.iv）',
    '過敏仍給 penicillin 類 → 提醒→藥房→anaphylaxis（機制層）',
  ];

  return (
    <div className="creator-page" data-testid="creator-page">
      <header className="creator-page__header">
        <h1>內容創建（病例包）</h1>
        <p>
          用護士語言組 scenario。可匯出 JSON 或 CSV（同 <code>content-review/case-pack/</code>{' '}
          相容）。遊戲合併／效果引擎稍後接。
        </p>
        <p>
          <a href="#/">返回開始</a>
        </p>
      </header>

      <div className="creator-page__toolbar">
        <button type="button" onClick={() => setPack(createBlankCasePack())}>
          新空白
        </button>
        <button
          type="button"
          onClick={() => {
            setPack(EXAMPLE_CAP_WARD_PACK);
            setMessage('已載入社區型肺炎·普通病房示例');
          }}
        >
          載入肺炎病房示例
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
            setMessage(`已下載 ${CASE_PACK_CSV_FILES.length} 個 CSV（請允許瀏覽器多次下載）`);
          }}
        >
          匯出 CSV 套件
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
                  setPack(casePackFromJson(text));
                  setMessage(`已匯入 ${file.name}`);
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : '匯入失敗');
                }
              });
            }}
          />
        </label>
        <label className="creator-page__file">
          匯入 CSV（可多選）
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
                  setPack(casePackFromCsvBundle(bundle));
                  setMessage(`已由 ${Object.keys(bundle).length} 個 CSV 組裝病例包`);
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : 'CSV 匯入失敗');
                }
              })();
            }}
          />
        </label>
      </div>

      {message ? <p role="status">{message}</p> : null}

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
            <div>
              <h2>基本</h2>
              <p>
                病例 id：<strong>{pack.caseId}</strong> · 病房 {pack.wardCode}
              </p>
              <p>
                診斷：{pack.diagnosis.nameZh || '（未填）'} / {pack.diagnosis.nameEn || '—'}（
                {pack.diagnosis.id || '無 id'}）
              </p>
              <p>
                主訴：{pack.patient.complaint || '（未填）'} · 年齡 {pack.patient.age} ·{' '}
                {pack.patient.sex || '—'}
              </p>
              <p>過敏：{pack.patient.allergies.join('、') || '無'} · 姓名唔綑綁（開局遊戲產生）</p>
              <label>
                病例 id
                <input
                  value={pack.caseId}
                  onChange={(e) => setPack({ ...pack, caseId: e.target.value })}
                />
              </label>
              <label>
                中文病名
                <input
                  value={pack.diagnosis.nameZh}
                  onChange={(e) =>
                    setPack({
                      ...pack,
                      diagnosis: { ...pack.diagnosis, nameZh: e.target.value },
                    })
                  }
                />
              </label>
              <label>
                主訴
                <input
                  value={pack.patient.complaint}
                  onChange={(e) =>
                    setPack({
                      ...pack,
                      patient: { ...pack.patient, complaint: e.target.value },
                    })
                  }
                />
              </label>
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <h2>病程階段</h2>
              <ul>
                {pack.course.states.map((s) => (
                  <li key={s.key}>
                    <strong>{s.labelZh}</strong>（{s.key}
                    {s.key === pack.course.initialState ? ' · 起始' : ''}）— SpO2 band{' '}
                    {s.vitals.spo2.bandId || '—'}
                  </li>
                ))}
              </ul>
              <p>轉折 {pack.course.transitions.length} 條。完整編輯可用 CSV／後續表單。</p>
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <h2>化驗／影像</h2>
              <p>Lab 列：{pack.labs.length}</p>
              <ul>
                {pack.radiology.map((r) => (
                  <li key={`${r.studyRef}-${r.stateKey}`}>
                    {r.studyRef} @ {r.stateKey}：{r.textReport.slice(0, 80)}
                    {r.textReport.length > 80 ? '…' : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === 3 ? (
            <div>
              <h2>治療</h2>
              <p>
                給氧：裝置 <code>{pack.treatment.oxygen.deviceId}</code>
                {pack.treatment.oxygen.flowLmin != null
                  ? ` · ${pack.treatment.oxygen.flowLmin} L/min`
                  : ''}{' '}
                · 目標 {pack.treatment.oxygen.spo2TargetId}
              </p>
              <p>液體：{pack.treatment.fluids.map((f) => f.displayLine).join('；') || '無'}</p>
              <p>
                抗生素 setting：{pack.treatment.antibiotics.setting} · 方案{' '}
                {pack.treatment.antibiotics.regimens.map((r) => r.id).join(', ') || '無'}
              </p>
              <p>過敏唔擋單：{pack.treatment.antibiotics.allergyDoNotBlock ? '是' : '否'}</p>
            </div>
          ) : null}

          {step === 4 ? (
            <div>
              <h2>巡房</h2>
              <ul>
                {pack.rounds.map((r) => (
                  <li key={r.category}>
                    {r.category}：{r.questionZh || '（未填）'}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === 5 ? (
            <div>
              <h2>缺漏同匯出</h2>
              {gaps.length === 0 ? <p>基本欄位已齊（示例級）。</p> : null}
              {gaps.length > 0 ? (
                <ul>
                  {gaps.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              ) : null}
              <p>CSV 檔名：{CASE_PACK_CSV_FILES.join(', ')}</p>
            </div>
          ) : null}
        </section>

        <aside className="creator-page__impact">
          <h2>會影響咩（摘要）</h2>
          <ul>
            {summaryEffects.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <details>
            <summary>展開：對齊遊戲設計</summary>
            <ul>
              <li>選項庫：O2 8 裝置見 content-review/library/oxygen-devices.csv</li>
              <li>Vital bands：library/vital-bands.csv</li>
              <li>動作效果模板：library/action-effects-template.csv（機制層）</li>
              <li>完整醫囑清單仍以 src/content/data/order-catalog.json 為準</li>
              <li>本頁未 merge 入引擎；匯出後先人工／後續工具合併</li>
            </ul>
          </details>
        </aside>
      </div>
    </div>
  );
}
