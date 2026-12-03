import { useCallback, useState } from 'react';
import { Badge, Banner, Button, Card, ListRow, Modal } from '@/ui/primitives';
import { MOCK_SAVE_SLOTS, type MockSaveSlot } from '@/ui/mock/outerMock';
import { SaveModal } from '@/ui/overlays/SaveModal';

export interface SaveLibraryScreenProps {
  onBack?: () => void;
  onFeedback?: (msg: string) => void;
}

function slotSecondary(slot: MockSaveSlot): string {
  if (!slot.occupied) return '空槽 — 可建立新存檔';
  return `${slot.shift} · ${slot.ward} · ${slot.rank} · ${slot.gameTime}`;
}

export function SaveLibraryScreen({ onBack, onFeedback }: SaveLibraryScreenProps) {
  const [slots, setSlots] = useState<MockSaveSlot[]>(() => MOCK_SAVE_SLOTS.map((s) => ({ ...s })));
  const [selectedId, setSelectedId] = useState<string | null>(slots[0]?.id ?? null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const selected = slots.find((s) => s.id === selectedId) ?? null;

  const updateSlot = useCallback((id: string, patch: Partial<MockSaveSlot>) => {
    setSlots((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const handleSave = (name: string) => {
    if (!selected) return;
    updateSlot(selected.id, {
      occupied: true,
      label: name,
      shift: 'ONCALL 36h',
      ward: '內科 MED',
      rank: 'HO',
      gameTime: '第 1 小時 · 剛儲存',
      alertCount: 1,
    });
    setNotice(`已儲存至 ${name}`);
    onFeedback?.(`已儲存：${name}`);
  };

  const handleLoad = () => {
    if (!selected?.occupied) {
      setNotice('請選擇有內容的存檔槽');
      return;
    }
    setNotice(`已載入 ${selected.label}`);
    onFeedback?.(`已載入 ${selected.label}`);
  };

  const handleDelete = () => {
    if (!selected) return;
    updateSlot(selected.id, {
      occupied: false,
      label: selected.id === 'slot-3' ? '存檔槽 3' : selected.label,
      shift: '—',
      ward: '—',
      rank: '—',
      gameTime: '空槽 Empty',
      alertCount: 0,
    });
    setDeleteOpen(false);
    setNotice(`已刪除 ${selected.label}`);
    onFeedback?.('已刪除存檔');
  };

  const handleExport = () => {
    if (!selected?.occupied) {
      setNotice('沒有可匯出的存檔');
      return;
    }
    const payload = JSON.stringify(selected, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selected.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice('已匯出 JSON');
    onFeedback?.('已匯出 JSON');
  };

  const handleImport = () => {
    const sample = MOCK_SAVE_SLOTS[0];
    if (!selected) return;
    updateSlot(selected.id, { ...sample, id: selected.id, label: `${selected.label}（匯入）` });
    setNotice('已從 mock JSON 匯入');
    onFeedback?.('已匯入 JSON');
  };

  return (
    <section className="outer-saves" data-testid="outer-saves-screen">
      <header className="outer-round__head">
        <p className="outer-round__title">存檔庫 Save Library</p>
        {onBack ? (
          <Button variant="ghost" size="sm" onClick={onBack}>
            返回設定
          </Button>
        ) : null}
      </header>
      {notice ? <Banner tone="info">{notice}</Banner> : null}
      <Card variant="solid">
        <div className="outer-saves__list">
          {slots.map((slot) => (
            <ListRow
              key={slot.id}
              interactive
              primary={slot.label}
              secondary={slotSecondary(slot)}
              leading={
                slot.occupied ? (
                  <Badge variant={{ kind: 'tone', tone: slot.alertCount > 0 ? 'warn' : 'success' }}>
                    {slot.alertCount > 0 ? `⚠ ${slot.alertCount}` : 'OK'}
                  </Badge>
                ) : (
                  <Badge variant={{ kind: 'tone', tone: 'neutral' }}>空</Badge>
                )
              }
              aria-current={selectedId === slot.id ? 'true' : undefined}
              data-selected={selectedId === slot.id ? 'true' : undefined}
              onActivate={() => {
                setSelectedId(slot.id);
                onFeedback?.(`已選 ${slot.label}`);
              }}
            />
          ))}
        </div>
      </Card>
      <div className="outer-saves__toolbar">
        <Button variant="primary" size="sm" onClick={() => setSaveModalOpen(true)}>
          儲存 Save
        </Button>
        <Button variant="secondary" size="sm" onClick={handleLoad} data-testid="outer-saves-load">
          載入 Load
        </Button>
        <Button
          variant="danger"
          size="sm"
          disabled={!selected?.occupied}
          onClick={() => setDeleteOpen(true)}
        >
          刪除 Delete
        </Button>
        <Button variant="ghost" size="sm" onClick={handleExport}>
          匯出 JSON
        </Button>
        <Button variant="ghost" size="sm" onClick={handleImport}>
          匯入 JSON
        </Button>
      </div>
      <SaveModal
        open={saveModalOpen}
        slotLabel={selected?.label ?? '存檔槽'}
        onClose={() => setSaveModalOpen(false)}
        onConfirm={handleSave}
      />
      <Modal
        open={deleteOpen}
        title="確認刪除存檔？"
        onClose={() => setDeleteOpen(false)}
        footerActions={[
          { label: '取消', variant: 'ghost', onClick: () => setDeleteOpen(false) },
          { label: '刪除', variant: 'danger', onClick: handleDelete },
        ]}
      >
        <p>此動作無法復原（mock）。</p>
      </Modal>
    </section>
  );
}
