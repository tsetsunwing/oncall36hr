import { useCallback, useState } from 'react';
import { Banner, SegmentedControl } from '@/ui/primitives';
import { DEFAULT_SETUP, type SetupDraft } from '@/ui/mock/outerMock';
import { SetupScreen } from '@/ui/screens/outer/SetupScreen';
import { DoctorRoundScreen } from '@/ui/screens/outer/DoctorRoundScreen';
import { EndReviewScreen } from '@/ui/screens/outer/EndReviewScreen';
import { SettingsScreen } from '@/ui/screens/outer/SettingsScreen';
import { SaveLibraryScreen } from '@/ui/screens/outer/SaveLibraryScreen';
import { ResusPanel } from '@/ui/overlays/ResusPanel';
import { DeathFlowPanel } from '@/ui/overlays/DeathFlowPanel';
import { SafetyGateModal } from '@/ui/overlays/SafetyGateModal';
import { HandoverPanel } from '@/ui/overlays/HandoverPanel';
import { DelegationDialog } from '@/ui/overlays/DelegationDialog';

export type OuterPreviewScreen =
  | 'setup'
  | 'round'
  | 'end'
  | 'settings'
  | 'saves'
  | 'resus'
  | 'death'
  | 'safety'
  | 'handover'
  | 'delegation';

const SCREEN_OPTIONS: { id: OuterPreviewScreen; label: string }[] = [
  { id: 'setup', label: '00b Setup' },
  { id: 'round', label: '05 Round' },
  { id: 'end', label: '99 End' },
  { id: 'settings', label: 'Settings' },
  { id: 'saves', label: 'Saves' },
  { id: 'resus', label: 'Resus' },
  { id: 'death', label: 'Death' },
  { id: 'safety', label: 'Safety' },
  { id: 'handover', label: 'Handover' },
  { id: 'delegation', label: 'Delegate' },
];

export function UiPreviewOuterPage() {
  const [screen, setScreen] = useState<OuterPreviewScreen>('setup');
  const [setup, setSetup] = useState<SetupDraft>({ ...DEFAULT_SETUP });
  const [status, setStatus] = useState('就緒 — 選擇畫面或覆蓋層以互動');
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [safetyJustification, setSafetyJustification] = useState('');
  const [delegationOpen, setDelegationOpen] = useState(false);

  const feedback = useCallback((msg: string) => setStatus(msg), []);

  const go = (next: OuterPreviewScreen) => {
    setScreen(next);
    if (next === 'safety') setSafetyOpen(true);
    if (next === 'delegation') setDelegationOpen(true);
    if (next !== 'safety') setSafetyOpen(false);
    if (next !== 'delegation') setDelegationOpen(false);
  };

  return (
    <div
      className="ui-outer-host ui-outer-preview ui-prim-scope"
      data-testid="ui-preview-outer-page"
    >
      <Banner tone="warn" className="ui-outer-rotate-hint">
        請旋轉裝置至橫向或使用桌面瀏覽器以預覽 Layout G 外殼（16:9）
      </Banner>
      <div className="ui-outer-preview-main">
        <header className="ui-outer-preview__toolbar">
          <div className="ui-outer-preview__title-row">
            <h1 className="ui-outer-preview__title">Outer Player · Clinical Overlays Preview</h1>
            <p
              className="ui-outer-preview__status"
              data-testid="ui-preview-outer-status"
              aria-live="polite"
            >
              {status}
            </p>
          </div>
          <SegmentedControl
            aria-label="預覽畫面切換"
            value={screen}
            onChange={(v) => go(v as OuterPreviewScreen)}
            options={SCREEN_OPTIONS}
          />
        </header>
        <main className="ui-outer-preview__stage">
          <div className="ui-outer-preview__frame" data-testid={`ui-preview-screen-${screen}`}>
            {screen === 'setup' ? (
              <SetupScreen
                draft={setup}
                onDraftChange={setSetup}
                onOpenSaves={() => go('saves')}
                onOpenSettings={() => go('settings')}
                onStart={() => feedback('開始值班（mock）')}
              />
            ) : null}
            {screen === 'round' ? <DoctorRoundScreen onFeedback={feedback} /> : null}
            {screen === 'end' ? (
              <EndReviewScreen
                onRestart={() => feedback('重新值班')}
                onBackSetup={() => go('setup')}
                onFeedback={feedback}
              />
            ) : null}
            {screen === 'settings' ? (
              <SettingsScreen onBack={() => go('setup')} onFeedback={feedback} />
            ) : null}
            {screen === 'saves' ? (
              <SaveLibraryScreen onBack={() => go('setup')} onFeedback={feedback} />
            ) : null}
            {screen === 'resus' ? <ResusPanel onFeedback={feedback} /> : null}
            {screen === 'death' ? <DeathFlowPanel onFeedback={feedback} /> : null}
            {screen === 'safety' ? (
              <p className="outer-round__host">
                Safety Gate 以 Modal 開啟；可在上方分段再次點選 Safety。
              </p>
            ) : null}
            {screen === 'handover' ? <HandoverPanel onFeedback={feedback} /> : null}
            {screen === 'delegation' ? (
              <p className="outer-round__host">Delegation 以 Modal 開啟。</p>
            ) : null}
          </div>
        </main>
      </div>
      <SafetyGateModal
        open={safetyOpen}
        onClose={() => {
          setSafetyOpen(false);
          setSafetyJustification('');
          if (screen === 'safety') go('setup');
        }}
        justification={safetyJustification}
        onJustificationChange={setSafetyJustification}
        onProceed={(text) => {
          feedback(`堅持下單：${text}`);
          setSafetyOpen(false);
          setSafetyJustification('');
        }}
      />
      <DelegationDialog
        open={delegationOpen}
        onClose={() => {
          setDelegationOpen(false);
          if (screen === 'delegation') go('setup');
        }}
        onConfirm={(summary) => feedback(summary)}
      />
    </div>
  );
}
