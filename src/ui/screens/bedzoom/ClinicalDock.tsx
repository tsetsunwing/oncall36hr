import { useState, type ReactNode } from 'react';
import { Button, CascadeMenu, Popover, TextInput } from '@/ui/primitives';
import type { CascadeLevel } from '@/ui/primitives';
import {
  DRUG_MODES,
  FLUID_MODES,
  OXYGEN_DEVICES,
  TEST_BUCKETS,
  TEST_ITEMS,
  type OrderDraft,
} from '@/ui/mock/clinicalMock';
import {
  ConfirmSheet,
  DefibForm,
  DrugForm,
  FluidForm,
  GcsForm,
  IntervalForm,
  OxygenForm,
  ResusDrugForm,
} from './orderForms';

type DockMenu = 'observe' | 'test' | 'treat' | 'resus';

const OBSERVE_L1 = [
  { id: 'gcs', label: 'GCS' },
  { id: 'vitals', label: '生命表徵' },
  { id: 'interval', label: '監察間距' },
  { id: 'nibp', label: '量 NIBP' },
];

const TREAT_L1 = [
  { id: 'oxygen', label: '氧氣' },
  { id: 'fluid', label: '輸液' },
  { id: 'drug', label: '藥物' },
];

const RESUS_L1 = [
  { id: 'defib', label: 'Defibrillation' },
  { id: 'cpr', label: 'CPR' },
  { id: 'airway', label: 'Airway' },
  { id: 'drugs', label: '搶救藥物' },
];

export function ClinicalDock({
  onSubmit,
  onChat,
}: {
  onSubmit: (draft: OrderDraft) => void;
  onChat: (text: string) => void;
}) {
  const [menu, setMenu] = useState<DockMenu | null>(null);
  const [l1, setL1] = useState<string | null>(null);
  const [l2, setL2] = useState<string | null>(null);
  const [chat, setChat] = useState('');

  const openMenu = (id: DockMenu, next: boolean) => {
    if (next) {
      setMenu(id);
      setL1(null);
      setL2(null);
      return;
    }
    setMenu((current) => (current === id ? null : current));
  };

  const choose = (levelId: string, optionId: string) => {
    if (levelId === 'l1') {
      setL1(optionId);
      setL2(null);
      return;
    }
    setL2(optionId);
  };

  const submit = (draft: OrderDraft) => {
    onSubmit(draft);
    setMenu(null);
    setL1(null);
    setL2(null);
  };

  const sendChat = () => {
    const text = chat.trim();
    if (!text) return;
    onChat(text);
    setChat('');
  };

  return (
    <div className="bz-dock" data-testid="clinical-dock">
      <div className="bz-dock-bar">
        <TextInput
          variant="composer"
          value={chat}
          onValueChange={setChat}
          onSubmit={sendChat}
          submitLabel="傳送"
          aria-label="病床訊息"
          placeholder="輸入訊息給護士 Enter message / order..."
          data-testid="dock-chat"
        />
        <DockButton
          label="觀察 Observe"
          testId="dock-observe"
          tone="bz-dock-btn bz-dock-btn--observe"
          open={menu === 'observe'}
          onOpenChange={(next) => openMenu('observe', next)}
        >
          <Sheet
            levels={observeLevels(l1)}
            active={{ l1: l1 ?? undefined, l2: l2 ?? undefined }}
            onSelect={choose}
            form={observeForm(l1, l2, submit)}
          />
        </DockButton>
        <DockButton
          label="檢查 Tests"
          testId="dock-test"
          tone="bz-dock-btn bz-dock-btn--test"
          open={menu === 'test'}
          onOpenChange={(next) => openMenu('test', next)}
        >
          <Sheet
            levels={testLevels(l1)}
            active={{ l1: l1 ?? undefined, l2: l2 ?? undefined }}
            onSelect={choose}
            form={testForm(l1, l2, submit)}
          />
        </DockButton>
        <DockButton
          label="治療 Treat"
          testId="dock-treat"
          tone="bz-dock-btn bz-dock-btn--treat"
          open={menu === 'treat'}
          onOpenChange={(next) => openMenu('treat', next)}
          end
        >
          <Sheet
            levels={treatLevels(l1)}
            active={{ l1: l1 ?? undefined, l2: l2 ?? undefined }}
            onSelect={choose}
            form={treatForm(l1, l2, submit)}
          />
        </DockButton>
        <DockButton
          label="搶救 Resus"
          testId="dock-resus"
          tone="bz-dock-btn bz-dock-btn--resus"
          open={menu === 'resus'}
          onOpenChange={(next) => openMenu('resus', next)}
          end
        >
          <Sheet
            levels={resusLevels(l1)}
            active={{ l1: l1 ?? undefined, l2: l2 ?? undefined }}
            onSelect={choose}
            form={resusForm(l1, l2, submit)}
          />
        </DockButton>
      </div>
    </div>
  );
}

function DockButton({
  label,
  testId,
  tone,
  open,
  onOpenChange,
  end,
  children,
}: {
  label: string;
  testId: string;
  tone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <Popover
      className={end ? 'bz-dock-pop bz-dock-pop--end' : 'bz-dock-pop'}
      open={open}
      onOpenChange={onOpenChange}
      placement="above"
      clamp
      trigger={
        <Button variant="primary" size="lg" className={tone} data-testid={testId}>
          {label}
        </Button>
      }
    >
      {children}
    </Popover>
  );
}

function Sheet({
  levels,
  active,
  onSelect,
  form,
}: {
  levels: CascadeLevel[];
  active: Record<string, string | undefined>;
  onSelect: (levelId: string, optionId: string) => void;
  form: ReactNode;
}) {
  return (
    <div className="bz-sheet">
      <CascadeMenu levels={levels} active={active} onSelect={onSelect} />
      {form}
    </div>
  );
}

function observeLevels(l1: string | null): CascadeLevel[] {
  const levels: CascadeLevel[] = [{ id: 'l1', title: '觀察', options: OBSERVE_L1 }];
  if (!l1) return levels;
  const options =
    l1 === 'gcs'
      ? [{ id: 'assess', label: '評估 GCS' }]
      : l1 === 'vitals'
        ? [{ id: 'full', label: '全套生命表徵' }]
        : l1 === 'interval'
          ? [{ id: 'set', label: '設定間距' }]
          : [{ id: 'now', label: '即時量度' }];
  levels.push({ id: 'l2', title: '選項', options });
  return levels;
}

function observeForm(
  l1: string | null,
  l2: string | null,
  submit: (draft: OrderDraft) => void,
): ReactNode {
  if (!l2) return null;
  if (l1 === 'gcs') return <GcsForm onConfirm={submit} />;
  if (l1 === 'interval') return <IntervalForm onConfirm={submit} />;
  if (l1 === 'nibp') {
    return (
      <ConfirmSheet
        detail="即時量 NIBP"
        onConfirm={() =>
          submit({
            category: 'nibp',
            summary: '量 NIBP',
            drug: 'NIBP',
            doseLine: 'cuff',
            route: 'NOTE',
            section: 'given',
          })
        }
      />
    );
  }
  return (
    <ConfirmSheet
      detail="全套生命表徵"
      onConfirm={() =>
        submit({
          category: 'observe',
          summary: '全套生命表徵',
          drug: '生命表徵',
          doseLine: 'full set',
          route: 'NOTE',
          section: 'due',
        })
      }
    />
  );
}

function testLevels(l1: string | null): CascadeLevel[] {
  const levels: CascadeLevel[] = [{ id: 'l1', title: '檢查', options: TEST_BUCKETS }];
  if (!l1) return levels;
  levels.push({ id: 'l2', title: '項目', options: TEST_ITEMS[l1] ?? [] });
  return levels;
}

function testForm(
  l1: string | null,
  l2: string | null,
  submit: (draft: OrderDraft) => void,
): ReactNode {
  if (!l1 || !l2) return null;
  const label = TEST_ITEMS[l1]?.find((item) => item.id === l2)?.label ?? l2;
  return (
    <ConfirmSheet
      detail={label}
      onConfirm={() =>
        submit({
          category: 'test',
          summary: label,
          drug: label,
          doseLine: label,
          route: 'NOTE',
          section: 'due',
        })
      }
    />
  );
}

function treatLevels(l1: string | null): CascadeLevel[] {
  const levels: CascadeLevel[] = [{ id: 'l1', title: '治療', options: TREAT_L1 }];
  if (!l1) return levels;
  const options = l1 === 'oxygen' ? OXYGEN_DEVICES : l1 === 'fluid' ? FLUID_MODES : DRUG_MODES;
  levels.push({ id: 'l2', title: '選項', options });
  return levels;
}

function treatForm(
  l1: string | null,
  l2: string | null,
  submit: (draft: OrderDraft) => void,
): ReactNode {
  if (!l1 || !l2) return null;
  if (l1 === 'oxygen') {
    const device = OXYGEN_DEVICES.find((item) => item.id === l2)?.label ?? l2;
    return <OxygenForm device={device} onConfirm={submit} />;
  }
  if (l1 === 'fluid') return <FluidForm mode={l2} onConfirm={submit} />;
  const mode = l2 === 'prn' || l2 === 'inf' ? l2 : 'reg';
  return <DrugForm mode={mode} onConfirm={submit} />;
}

function resusLevels(l1: string | null): CascadeLevel[] {
  const levels: CascadeLevel[] = [{ id: 'l1', title: '搶救', options: RESUS_L1 }];
  if (!l1) return levels;
  const options =
    l1 === 'defib'
      ? [
          { id: 'biphasic', label: '雙相除顫' },
          { id: 'sync', label: '同步復律' },
        ]
      : l1 === 'cpr'
        ? [{ id: 'start', label: '開始按壓' }]
        : l1 === 'airway'
          ? [
              { id: 'bvm', label: 'BVM' },
              { id: 'igel', label: 'i-gel' },
              { id: 'ett', label: '氣管插管' },
            ]
          : [
              { id: 'adrenaline', label: 'Adrenaline' },
              { id: 'amiodarone', label: 'Amiodarone' },
            ];
  levels.push({ id: 'l2', title: '選項', options });
  return levels;
}

function resusForm(
  l1: string | null,
  l2: string | null,
  submit: (draft: OrderDraft) => void,
): ReactNode {
  if (!l1 || !l2) return null;
  if (l1 === 'defib') {
    const mode = l2 === 'sync' ? '同步復律' : '雙相除顫';
    return <DefibForm mode={mode} onConfirm={submit} />;
  }
  if (l1 === 'drugs') {
    return (
      <ResusDrugForm drug={l2 === 'amiodarone' ? 'Amiodarone' : 'Adrenaline'} onConfirm={submit} />
    );
  }
  const detail =
    l1 === 'cpr'
      ? '開始 CPR 按壓'
      : l2 === 'bvm'
        ? 'Airway BVM'
        : l2 === 'igel'
          ? 'Airway i-gel'
          : 'Airway 氣管插管';
  return (
    <ConfirmSheet
      detail={detail}
      onConfirm={() =>
        submit({
          category: 'resus',
          summary: detail,
          drug: detail,
          doseLine: detail,
          route: 'NOTE',
          section: 'due',
        })
      }
    />
  );
}
