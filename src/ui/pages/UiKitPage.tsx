import { useMemo, useState } from 'react';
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
  const [tab, setTab] = useState('zone-a');
  const [shift, setShift] = useState('day');
  const [chipRoute, setChipRoute] = useState('IV');
  const [stepperVal, setStepperVal] = useState(6);
  const [multiChip, setMultiChip] = useState<string[]>(['labs']);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('CBC');
  const [composer, setComposer] = useState('');
  const [cycleD, setCycleD] = useState('2');
  const [cycleS, setCycleS] = useState('1');
  const [cascade, setCascade] = useState<Record<string, string | undefined>>({
    l1: 'treat',
    l2: 'oxygen',
  });

  const overflowRoute = useMemo(
    () => [
      { value: 'NEB', label: 'NEB' },
      { value: 'SL', label: 'SL' },
    ],
    [],
  );

  return (
    <div className="ui-kit-host ui-kit-page ui-prim-scope" data-testid="ui-kit-page">
      <header className="ui-kit-page__header">
        <h1 className="ui-kit-page__title">Layout G UI 元件庫 · UI Kit</h1>
        <p className="ui-kit-page__intro">
          共 15 組標準 primitives（繁體中文 + 標準英文醫學縮寫）。供 Eric 視覺確認同 Playwright／axe
          回歸。
        </p>
      </header>

      <Section id="button" title="1. Button">
        <div className="ui-kit-section__grid">
          <Button variant="primary">確認醫囑</Button>
          <Button variant="secondary">次要</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">停用醫囑</Button>
          <Button variant="hud">HUD</Button>
          <Button size="sm" variant="primary">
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
        <div className="ui-kit-section__grid">
          <IconButton icon={RefreshCw} aria-label="重新整理神經評估" />
          <IconButton icon={Filter} aria-label="篩選化驗結果" compact variant="ghost" />
          <IconButton icon={RefreshCw} aria-label="危險動作" variant="danger" size="md" />
        </div>
      </Section>

      <Section id="chip" title="3. Chip / ChipGroup / ChipOverflowSelect">
        <ChipGroup
          aria-label="檢驗篩選"
          multi
          value={multiChip}
          onChange={(v) => setMultiChip(Array.isArray(v) ? v : [v])}
          options={[
            { value: 'all', label: '全部' },
            { value: 'labs', label: '化驗 Labs' },
            { value: 'radiology', label: '放射' },
          ]}
        />
        <div className="ui-kit-section__grid">
          <ChipOverflowSelect
            aria-label="給藥途徑 Route"
            value={chipRoute}
            onChange={setChipRoute}
            visible={[
              { value: 'IV', label: 'IV' },
              { value: 'PO', label: 'PO' },
              { value: 'IM', label: 'IM' },
            ]}
            overflowOptions={overflowRoute}
            overflowLabel="其他途徑"
          />
          <Chip kind="quick-reply">q15min</Chip>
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
        <TextInput
          label="預設輸入"
          placeholder="病房備註"
          value=""
          onValueChange={() => undefined}
        />
        <TextInput variant="search" aria-label="搜尋" value={search} onValueChange={setSearch} />
        <TextInput
          variant="composer"
          aria-label="Dock 訊息"
          value={composer}
          onValueChange={setComposer}
          onSubmit={() => setComposer('')}
          submitLabel="傳送"
        />
        <TextArea label="查房自由文字" value="" onValueChange={() => undefined} rows={3} />
      </Section>

      <Section id="select" title="7. Select">
        <Select
          aria-label="Cycle D 袋"
          compact
          value={cycleD}
          onChange={setCycleD}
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
          onChange={setCycleS}
          options={[
            { value: '1', label: '1' },
            { value: '2', label: '2' },
          ]}
        />
        <Select
          aria-label="頻次"
          value="stat"
          onChange={() => undefined}
          maskParenthetical
          options={[
            { value: 'stat', label: 'STAT（立即）' },
            { value: 'q6h', label: 'q6h（每 6 小時）' },
          ]}
        />
      </Section>

      <Section id="stepper" title="8. Stepper（O₂ L/min 示例）">
        <Stepper
          aria-label="氧氣流速"
          value={stepperVal}
          onChange={setStepperVal}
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
          secondary="下次 22:00 · MAR"
          leading={<Badge variant={{ kind: 'route', route: 'PO' }}>PO</Badge>}
          trailing={<Badge variant={{ kind: 'tone', tone: 'warn' }}>Due</Badge>}
          interactive
          density="compact"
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
            ]}
            active={cascade}
            onSelect={(level, option) => setCascade((prev) => ({ ...prev, [level]: option }))}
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
            { label: '儲存', variant: 'primary', onClick: () => setModalOpen(false) },
          ]}
        >
          <p>確定要覆寫存檔槽 1 嗎？</p>
        </Modal>
      </Section>

      <Section id="banner" title="12. Banner">
        <Banner tone="info">系統提示：下一位病人 15 分鐘後入院。</Banner>
        <Banner tone="warn" actions={[{ label: '延長加班', onClick: () => undefined }]}>
          已進入加班時段。
        </Banner>
        <Banner tone="critical" onDismiss={() => undefined}>
          Code Blue · 請立即前往復甦室
        </Banner>
      </Section>

      <Section id="tabs" title="13. Tabs / SegmentedControl">
        <Tabs
          aria-label="病房分區"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'zone-a', label: 'A 區 Zone A' },
            { id: 'zone-b', label: 'B 區 Zone B' },
          ]}
        />
        <SegmentedControl
          aria-label="班次"
          value={shift}
          onChange={setShift}
          options={[
            { id: 'day', label: 'DAY' },
            { id: 'night', label: 'NIGHT' },
            { id: 'oncall', label: 'ONCALL 36h' },
          ]}
        />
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
            value={40}
            onChange={() => undefined}
            min={21}
            max={100}
            unit="%"
          />
          <PreviewStrip route="IV" doseLine="O₂ 6 L/min via NRBM" />
        </Card>
        <Card variant="solid" title="Drug P2 迷你示例">
          <ChipOverflowSelect
            aria-label="Drug route demo"
            value="IV"
            onChange={() => undefined}
            visible={[
              { value: 'IV', label: 'IV' },
              { value: 'PO', label: 'PO' },
            ]}
            overflowOptions={[{ value: 'SC', label: 'SC' }]}
          />
          <PreviewStrip route="PO" doseLine="Metoclopramide 10 mg PO q8h PRN" />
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
