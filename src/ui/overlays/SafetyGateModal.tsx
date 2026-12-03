import { Banner, Modal, TextArea } from '@/ui/primitives';
import { SAFETY_GATE_EXAMPLE } from '@/ui/mock/outerMock';

export interface SafetyGateModalProps {
  open: boolean;
  onClose: () => void;
  onProceed: (justification: string) => void;
  justification: string;
  onJustificationChange: (value: string) => void;
}

export function SafetyGateModal({
  open,
  onClose,
  onProceed,
  justification,
  onJustificationChange,
}: SafetyGateModalProps) {
  const canProceed = justification.trim().length > 0;

  return (
    <Modal
      open={open}
      title={SAFETY_GATE_EXAMPLE.title}
      onClose={onClose}
      footerActions={[
        { label: '返回修改醫囑', variant: 'primary', onClick: onClose },
        {
          label: '堅持下單',
          variant: 'danger',
          onClick: () => {
            if (!canProceed) return;
            onProceed(justification.trim());
          },
        },
      ]}
    >
      <div data-testid="outer-safety-gate">
        <Banner tone="critical">{SAFETY_GATE_EXAMPLE.order}</Banner>
        <Banner tone="warn">{SAFETY_GATE_EXAMPLE.conflict}</Banner>
        <p>{SAFETY_GATE_EXAMPLE.explanation}</p>
        <TextArea
          aria-label="臨床理據"
          placeholder="請填寫堅持下單的臨床理據…"
          rows={3}
          value={justification}
          onValueChange={onJustificationChange}
        />
        {!canProceed ? <p className="outer-round__host">填寫理據後才可「堅持下單」</p> : null}
      </div>
    </Modal>
  );
}
