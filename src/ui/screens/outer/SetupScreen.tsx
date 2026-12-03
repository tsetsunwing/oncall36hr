import { useMemo } from 'react';
import { Button, Card, Select } from '@/ui/primitives';
import { DEFAULT_SETUP, SETUP_FIELD_META, type SetupDraft } from '@/ui/mock/outerMock';

export interface SetupScreenProps {
  draft: SetupDraft;
  onDraftChange: (next: SetupDraft) => void;
  onOpenSaves: () => void;
  onOpenSettings: () => void;
  onStart: () => void;
}

export function SetupScreen({
  draft,
  onDraftChange,
  onOpenSaves,
  onOpenSettings,
  onStart,
}: SetupScreenProps) {
  const summary = useMemo(() => {
    const ward = draft.ward === 'MED' ? '內科病房 MED' : '外科病房 SRG';
    const diff =
      draft.difficulty === 'EASY' ? '簡單' : draft.difficulty === 'HARD' ? '困難' : '中等';
    const shift =
      draft.shift === 'NIGHT' ? '夜班 NIGHT' : draft.shift === 'ONCALL' ? 'ONCALL 36h' : '日班 DAY';
    return `你的選擇：${ward} · ${draft.rank} · ${diff} · ${shift}`;
  }, [draft]);

  return (
    <section
      className="outer-setup"
      data-testid="outer-setup-screen"
      aria-labelledby="outer-setup-title"
    >
      <p id="outer-setup-title" className="outer-setup__kicker">
        ONCALL 36h · 新遊戲設定
      </p>
      <div className="outer-setup__header-actions">
        <Button variant="secondary" size="sm" onClick={onOpenSaves}>
          繼續／讀取存檔
        </Button>
        <Button variant="ghost" size="sm" onClick={onOpenSettings}>
          AI 設定
        </Button>
      </div>
      <div className="outer-setup__main">
        <Card variant="solid" className="outer-setup__form-card">
          {SETUP_FIELD_META.map((field) => (
            <div key={field.key} className="outer-setup__field">
              <div className="outer-setup__field-label">
                <span className="outer-setup__field-title">{field.label}</span>
                <span className="outer-setup__field-hint">{field.hint}</span>
              </div>
              <Select
                aria-label={field.label}
                value={draft[field.key]}
                options={field.options}
                onChange={(value) => onDraftChange({ ...draft, [field.key]: value })}
              />
            </div>
          ))}
        </Card>
        <img
          className="outer-setup__hero"
          src={`${import.meta.env.BASE_URL}demo/layout-g/isometric-hospital.png`}
          alt="Isometric hospital illustration"
          data-testid="outer-setup-hero"
        />
      </div>
      <p className="outer-setup__summary">{summary}</p>
      <div className="outer-setup__footer">
        <Button variant="primary" size="lg" onClick={onStart} data-testid="outer-setup-start">
          開始值班
        </Button>
      </div>
      <p className="outer-setup__disclaimer">
        免責聲明：本遊戲為教學用途，病例全部虛構，並非臨床指引。
      </p>
    </section>
  );
}

export function defaultSetupDraft(): SetupDraft {
  return { ...DEFAULT_SETUP };
}
