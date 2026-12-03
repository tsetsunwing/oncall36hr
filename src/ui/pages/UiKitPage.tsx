import { useCallback, useMemo, useState } from 'react';
import { Filter, RefreshCw } from 'lucide-react';
import {
  Badge,
  Banner,
  Button,
  Card,
  CascadeMenu,
  Chip,
  ChipGroup,
  ChipOverflowSelect,
  EmptyState,
  IconButton,
  ListRow,
  Modal,
  Popover,
  PreviewStrip,
  ProgressMeter,
  SegmentedControl,
  Select,
  Stepper,
  Tabs,
  TextArea,
  TextInput,
} from '@/ui/primitives';

const PRIMITIVE_SECTIONS = [
  'button',
  'icon-button',
  'chip',
  'badge',
  'card',
  'text-input',
  'select',
  'stepper',
  'list-row',
  'popover',
  'modal',
  'banner',
  'tabs',
  'progress',
  'empty-preview',
  'bedzoom-gallery',
] as const;

const BEDZOOM_FILES = Array.from({ length: 8 }, (_, i) => `bedzoom-${i + 1}.jpg`);

export function UiKitPage() {
  const base = import.meta.env.BASE_URL;
  const [status, setStatus] = useState('就緒 — 所有控制項可互動');
  const setFeedback = useCallback((msg: string) => setStatus(msg), []);

  const [tab, setTab] = useState('zone-a');
  const [shift, setShift] = useState('day');
  const [chipRoute, setChipRoute] = useState('IV');
  const [stepperVal, setStepperVal] = useState(6);
  const [multiChip, setMultiChip] = useState<string[]>(['labs']);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('CBC');
  const [composer, setComposer] = useState('');
  const [defaultInput, setDefaultInput] = useState('');
  const [roundText, setRoundText] = useState('');
  const [cycleD, setCycleD] = useState('2');
  const [cycleS, setCycleS] = useState('1');
  const [freq, setFreq] = useState('stat');
  const [cascade, setCascade] = useState<Record<string, string | undefined>>({
    l1: 'treat',
    l2: 'oxygen',
    l3: 'flow',
  });

  const [buttonClicks, setButtonClicks] = useState(0);
  const [iconClicks, setIconClicks] = useState(0);
  const [quickReplyOn, setQuickReplyOn] = useState(false);
  const [listRowSelected, setListRowSelected] = useState(false);
  const [overtimeAck, setOvertimeAck] = useState(false);
  const [codeBlueVisible, setCodeBlueVisible] = useState(true);
  const [fio2, setFio2] = useState(40);
  const [drugRoute, setDrugRoute] = useState('IV');

  const overflowRoute = useMemo(
    () => [
      { value: 'NEB', label: 'NEB' },
      { value: 'SL', label: 'SL' },
    ],
    [],
  );

  const o2Preview = `O₂ · FiO₂ ${String(fio2)}% · NRBM`;
  const drugPreview =
    drugRoute === 'PO'
      ? 'Metoclopramide 10 mg PO q8h PRN'
      : `Metoclopramide 10 mg ${drugRoute} q8h PRN`;

  return (
    <div className="ui-kit-host ui-kit-page ui-prim-scope" data-testid="ui-kit-page">
      <header className="ui-kit-page__header">
        <h1 className="ui-kit-page__title">Layout G UI 元件庫 · UI Kit</h1>
        <p className="ui-kit-page__intro">
          共 15 組標準 primitives（繁體中文 + 標準英文醫學縮寫）。供 Eric 視覺確認同 Playwright／axe
          回歸。
        </p>
        <p className="ui-kit-status" data-testid="ui-kit-status" aria-live="polite">
          {status}
          {buttonClicks > 0 ? ` · 按鈕點擊 ${String(buttonClicks)}` : ''}
          {iconClicks > 0 ? ` · 圖示按鈕 ${String(iconClicks)}` : ''}
        </p>
      </header>

      <Section id="button" title="1. Button">
        <div className="ui-kit-section__grid">
          <Button
            variant="primary"
            onClick={() => {
              setButtonClicks((n) => n + 1);
              setFeedback('已確認醫囑（primary）');
            }}
          >
            確認醫囑
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setButtonClicks((n) => n + 1);
              setFeedback('次要按鈕已點擊');
            }}
          >
            次要
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setButtonClicks((n) => n + 1);
              setFeedback('Ghost 按鈕已點擊');
            }}
          >
            Ghost
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setButtonClicks((n) => n + 1);
              setFeedback('停用醫囑預覽');
            }}
          >
            停用醫囑
          </Button>
          <Button
            variant="hud"
            onClick={() => {
              setButtonClicks((n) => n + 1);
              setFeedback('HUD 按鈕已點擊');
            }}
          >
            HUD
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setButtonClicks((n) => n + 1);
              setFeedback('小型按鈕已點擊');
            }}
          >
            小型
          </Button>
          <Button size="lg" variant="primary" loading>
            載入中…
          </Button>
          <Button variant="primary" disabled>
            已停用
          </Button>
        </div>
      </Section>

      <Section id="icon-button" title="2. IconButton">
        <div className="ui-kit-section__grid" data-testid="ui-kit-icon-buttons">
          <IconButton
            icon={RefreshCw}
            aria-label="重新整理神經評估"
            onClick={() => {
              setIconClicks((n) => n + 1);
              setFeedback('已重新整理神經評估');
            }}
          />
          <IconButton
            icon={Filter}
            aria-label="篩選化驗結果"
            compact
            variant="ghost"
            onClick={() => {
              setIconClicks((n) => n + 1);
              setFeedback('已切換化驗篩選');
            }}
          />
          <IconButton
            icon={RefreshCw}
            aria-label="危險動作"
            variant="danger"
            size="md"
            onClick={() => {
              setIconClicks((n) => n + 1);
              setFeedback('危險圖示掣已點擊');
            }}
          />
        </div>
      </Section>

      <Section id="chip" title="3. Chip / ChipGroup / ChipOverflowSelect">
        <ChipGroup
          aria-label="檢驗篩選"
          multi
          value={multiChip}
          onChange={(v) => {
            setMultiChip(Array.isArray(v) ? v : [v]);
            setFeedback('檢驗篩選已更新');
          }}
          options={[
            { value: 'all', label: '全部' },
            { value: 'labs', label: '化驗 Labs' },
            { value: 'radiology', label: '放射' },
          ]}
        />
        <div className="ui-kit-section__grid" data-testid="ui-kit-chip-overflow-demo">
          <ChipOverflowSelect
            aria-label="給藥途徑 Route"
            value={chipRoute}
            onChange={(v) => {
              setChipRoute(v);
              setFeedback(`途徑：${v}`);
            }}
            visible={[
              { value: 'IV', label: 'IV' },
              { value: 'PO', label: 'PO' },
              { value: 'IM', label: 'IM' },
            ]}
            overflowOptions={overflowRoute}
            overflowLabel="其他途徑"
          />
          <Chip
            kind="quick-reply"
            selected={quickReplyOn}
            onClick={() => {
              setQuickReplyOn((on) => !on);
              setFeedback(quickReplyOn ? '已取消 q15min' : '已選 q15min 觀察');
            }}
          >
            q15min
          </Chip>
        </div>
      </Section>

      <Section id="badge" title="4. Badge">
        <div className="ui-kit-section__grid">
          <Badge variant={{ kind: 'tone', tone: 'info' }}>資訊</Badge>
          <Badge variant={{ kind: 'tone', tone: 'mews-mid' }}>MEWS 中</Badge>
          <Badge variant={{ kind: 'route', route: 'IVF' }}>IVF</Badge>
          <Badge variant={{ kind: 'result-flag', flag: 'H', latest: true }}>H</Badge>
          <Badge variant={{ kind: 'result-flag', flag: 'L' }}>L</Badge>
          <Badge variant={{ kind: 'result-flag', flag: 'N' }}>N</Badge>
        </div>
      </Section>

      <Section id="card" title="5. Card">
        <div className="ui-kit-section__grid">
          <Card variant="floating" title="Bed Zoom 浮動卡" collapsible>
            半透明床邊卡內容示例。
          </Card>
          <Card variant="paper" title="End Report  parchment">
            班次結束報告紙質感卡片。
          </Card>
          <Card variant="solid" title="設定卡">
            實底對話／設定面板。
          </Card>
        </div>
      </Section>

      <Section id="text-input" title="6. TextInput & TextArea">
        <div className="ui-kit-section--fields">
          <TextInput
            label="預設輸入"
            placeholder="病房備註"
            value={defaultInput}
            onValueChange={(v) => {
              setDefaultInput(v);
              setFeedback(`備註長度：${String(v.length)} 字`);
            }}
          />
          <TextInput variant="search" aria-label="搜尋" value={search} onValueChange={setSearch} />
          <TextInput
            variant="composer"
            aria-label="Dock 訊息"
            value={composer}
            onValueChange={setComposer}
            onSubmit={() => {
              setFeedback(`已傳送：${composer || '（空）'}`);
              setComposer('');
            }}
            submitLabel="傳送"
          />
          <TextArea
            label="查房自由文字"
            value={roundText}
            onValueChange={(v) => {
              setRoundText(v);
              setFeedback(`查房備註：${String(v.length)} 字`);
            }}
            rows={3}
          />
        </div>
      </Section>

      <Section id="select" title="7. Select">
        <div className="ui-kit-section__grid" data-testid="ui-kit-select-row">
          <Select
            aria-label="Cycle D 袋"
            compact
            value={cycleD}
            onChange={(v) => {
              setCycleD(v);
              setFeedback(`Cycle D：${v}`);
            }}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3' },
            ]}
          />
          <span>:</span>
          <Select
            aria-label="Cycle S 袋"
            compact
            value={cycleS}
            onChange={(v) => {
              setCycleS(v);
              setFeedback(`Cycle S：${v}`);
            }}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
            ]}
          />
          <Select
            aria-label="頻次"
            value={freq}
            onChange={(v) => {
              setFreq(v);
              setFeedback(`頻次：${v}`);
            }}
            maskParenthetical
            options={[
              { value: 'stat', label: 'STAT（立即）' },
              { value: 'q6h', label: 'q6h（每 6 小時）' },
            ]}
          />
        </div>
      </Section>

      <Section id="stepper" title="8. Stepper（O₂ L/min 示例）">
        <Stepper
          data-testid="ui-kit-stepper-demo"
          aria-label="氧氣流速"
          value={stepperVal}
          onChange={(v) => {
            setStepperVal(v);
            setFeedback(`O₂ 流速：${String(v)} L/min`);
          }}
          min={1}
          max={15}
          unit="L/min"
          presets={[
            { value: 2, label: '2' },
            { value: 6, label: '6' },
            { value: 10, label: '10' },
          ]}
        />
      </Section>

      <Section id="list-row" title="9. ListRow">
        <ListRow
          primary="Paracetamol 1 g PO q6h"
          secondary={listRowSelected ? '已選取 · 下次 22:00' : '下次 22:00 · MAR'}
          leading={<Badge variant={{ kind: 'route', route: 'PO' }}>PO</Badge>}
          trailing={
            <Badge variant={{ kind: 'tone', tone: listRowSelected ? 'success' : 'warn' }}>
              {listRowSelected ? 'Selected' : 'Due'}
            </Badge>
          }
          interactive
          density="compact"
          data-testid="ui-kit-list-row"
          onActivate={() => {
            setListRowSelected((s) => !s);
            setFeedback(listRowSelected ? '已取消選取 MAR 列' : '已選取 MAR 列');
          }}
        />
      </Section>

      <Section id="popover" title="10. Popover & CascadeMenu">
        <Popover placement="above" trigger={<Button variant="secondary">開啟 Dock 選單</Button>}>
          <CascadeMenu
            levels={[
              {
                id: 'l1',
                title: 'L1',
                options: [
                  { id: 'observe', label: '觀察 Observe' },
                  { id: 'treat', label: '治療 Treat' },
                ],
              },
              {
                id: 'l2',
                title: 'L2',
                options: [
                  { id: 'oxygen', label: '氧氣 O₂' },
                  { id: 'ivf', label: '輸液 IVF' },
                ],
              },
              {
                id: 'l3',
                title: 'L3',
                options: [
                  { id: 'flow', label: 'Flow 參數' },
                  { id: 'fio2', label: 'FiO₂ 參數' },
                ],
              },
            ]}
            active={cascade}
            onSelect={(level, option) => {
              setCascade((prev) => ({ ...prev, [level]: option }));
              setFeedback(`Dock ${level} → ${option}`);
            }}
          />
        </Popover>
      </Section>

      <Section id="modal" title="11. Modal">
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          開啟 Modal
        </Button>
        <Modal
          open={modalOpen}
          title="儲存進度"
          onClose={() => setModalOpen(false)}
          footerActions={[
            { label: '取消', variant: 'ghost', onClick: () => setModalOpen(false) },
            {
              label: '儲存',
              variant: 'primary',
              onClick: () => {
                setModalOpen(false);
                setFeedback('存檔已儲存');
              },
            },
          ]}
        >
          <p data-testid="ui-kit-modal-body">確定要覆寫存檔槽 1 嗎？</p>
        </Modal>
      </Section>

      <Section id="banner" title="12. Banner">
        <div className="ui-kit-section__grid" data-testid="ui-kit-banners">
          <Banner tone="info">系統提示：下一位病人 15 分鐘後入院。</Banner>
          <Banner
            tone="warn"
            actions={[
              {
                label: '延長加班',
                onClick: () => {
                  setOvertimeAck(true);
                  setFeedback('已確認延長加班');
                },
              },
            ]}
          >
            {overtimeAck ? '加班已確認 — 時段已延長。' : '已進入加班時段。'}
          </Banner>
          {codeBlueVisible ? (
            <Banner
              tone="critical"
              data-testid="ui-kit-banner-critical"
              onDismiss={() => {
                setCodeBlueVisible(false);
                setFeedback('Code Blue 橫幅已關閉');
              }}
            >
              Code Blue · 請立即前往復甦室
            </Banner>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              data-testid="ui-kit-restore-code-blue"
              onClick={() => {
                setCodeBlueVisible(true);
                setFeedback('Code Blue 橫幅已還原');
              }}
            >
              還原 Code Blue 橫幅
            </Button>
          )}
        </div>
      </Section>

      <Section id="tabs" title="13. Tabs / SegmentedControl">
        <div className="ui-kit-section__grid" data-testid="ui-kit-tabs-row">
          <Tabs
            aria-label="病房分區"
            value={tab}
            onChange={(id) => {
              setTab(id);
              setFeedback(`分區：${id}`);
            }}
            options={[
              { id: 'zone-a', label: 'A 區 Zone A' },
              { id: 'zone-b', label: 'B 區 Zone B' },
            ]}
          />
          <SegmentedControl
            aria-label="班次"
            value={shift}
            onChange={(id) => {
              setShift(id);
              setFeedback(`班次：${id}`);
            }}
            options={[
              { id: 'day', label: 'DAY' },
              { id: 'night', label: 'NIGHT' },
              { id: 'oncall', label: 'ONCALL 36h' },
            ]}
          />
        </div>
      </Section>

      <Section id="progress" title="14. ProgressMeter（bar + MAR multi-bag）">
        <ProgressMeter label="NeedMeter 能量" value={62} />
        <ProgressMeter variant="bag-track" schedule="2D1S" label="2D1S 三點" />
        <ProgressMeter variant="bag-track" schedule="3D2S" label="3D2S 五點 D>S>D>S>D" />
      </Section>

      <Section id="empty-preview" title="15. EmptyState & PreviewStrip + 臨床 P2 迷你示例">
        <EmptyState title="暫無 MAR 紀錄" description="完成落單後會在此顯示。" />
        <PreviewStrip route="IVF" doseLine="NS 500 mL · q8h · Cycle 2D:1S" />
        <Card variant="solid" title="O₂ P2 迷你示例">
          <Stepper
            aria-label="FiO₂"
            value={fio2}
            onChange={(v) => {
              setFio2(v);
              setFeedback(`FiO₂ → ${String(v)}%`);
            }}
            min={21}
            max={100}
            unit="%"
          />
          <PreviewStrip route="IV" doseLine={o2Preview} />
        </Card>
        <Card variant="solid" title="Drug P2 迷你示例">
          <ChipOverflowSelect
            aria-label="Drug route demo"
            value={drugRoute}
            onChange={(v) => {
              setDrugRoute(v);
              setFeedback(`Drug route → ${v}`);
            }}
            visible={[
              { value: 'IV', label: 'IV' },
              { value: 'PO', label: 'PO' },
            ]}
            overflowOptions={[{ value: 'SC', label: 'SC' }]}
          />
          <PreviewStrip route={drugRoute === 'PO' ? 'PO' : 'IV'} doseLine={drugPreview} />
        </Card>
      </Section>

      <Section id="bedzoom-gallery" title="Bed Zoom 8-Image Reference Gallery">
        <p className="ui-kit-page__intro">
          以下為 <code>public/demo/layout-g/bedzoom-1..8.jpg</code>；請 Eric 對照 sex × ageGroup
          對應。
        </p>
        <div className="ui-kit-gallery">
          {BEDZOOM_FILES.map((file) => (
            <figure key={file} className="ui-kit-gallery__item">
              <img
                className="ui-kit-gallery__img"
                src={`${base}demo/layout-g/${file}`}
                alt={file}
                loading="lazy"
              />
              <figcaption className="ui-kit-gallery__caption">{file}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <nav className="ui-prim-visually-hidden" aria-hidden="true">
        {PRIMITIVE_SECTIONS.join(',')}
      </nav>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: (typeof PRIMITIVE_SECTIONS)[number];
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ui-kit-section" data-testid={`ui-kit-section-${id}`} id={id}>
      <h2 className="ui-kit-section__title">{title}</h2>
      {children}
    </section>
  );
}
