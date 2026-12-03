import { useState } from 'react';
import { Banner, Button, ChipGroup, ChipOverflowSelect, Modal, TextArea } from '@/ui/primitives';
import { DELEGATION_TASKS } from '@/ui/mock/outerMock';

const ASSIGNEES = [
  { value: 'ho', label: 'HO' },
  { value: 'mo', label: 'MO' },
  { value: 'nurse', label: '護士 Nurse' },
];

const URGENCY = [
  { value: 'stat', label: 'STAT' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'routine', label: 'Routine' },
];

export interface DelegationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm?: (summary: string) => void;
}

export function DelegationDialog({ open, onClose, onConfirm }: DelegationDialogProps) {
  const [assignee, setAssignee] = useState('nurse');
  const [task, setTask] = useState('vitals');
  const [urgency, setUrgency] = useState('urgent');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const visibleTasks = DELEGATION_TASKS.slice(0, 3);
  const overflowTasks = DELEGATION_TASKS.slice(3);

  const confirm = () => {
    const taskLabel = DELEGATION_TASKS.find((t) => t.value === task)?.label ?? task;
    const summary = `${ASSIGNEES.find((a) => a.value === assignee)?.label} · ${taskLabel} · ${urgency}`;
    setFeedback(`已委派：${summary}`);
    onConfirm?.(summary);
  };

  return (
    <Modal
      open={open}
      title="委派臨床任務 Delegation"
      onClose={onClose}
      footerActions={[
        { label: '取消', variant: 'ghost', onClick: onClose },
        { label: '確認委派', variant: 'primary', onClick: confirm },
      ]}
    >
      <div data-testid="outer-delegation-dialog">
        {feedback ? <Banner tone="info">{feedback}</Banner> : null}
        <p className="outer-round__section-label">指派對象 Assignee</p>
        <ChipGroup
          aria-label="指派對象"
          options={ASSIGNEES}
          value={assignee}
          onChange={(v) => setAssignee(String(v))}
        />
        <p className="outer-round__section-label">任務／檢查 Task</p>
        <ChipGroup
          aria-label="常見任務"
          options={visibleTasks}
          value={task}
          onChange={(v) => setTask(String(v))}
        />
        <ChipOverflowSelect
          aria-label="更多任務"
          visible={visibleTasks}
          overflowOptions={overflowTasks}
          value={task}
          onChange={setTask}
        />
        <p className="outer-round__section-label">緊急程度 Urgency</p>
        <ChipGroup
          aria-label="緊急程度"
          options={URGENCY}
          value={urgency}
          onChange={(v) => setUrgency(String(v))}
        />
        <TextArea
          aria-label="備註"
          rows={2}
          value={note}
          onValueChange={setNote}
          placeholder="額外指示…"
        />
        <Button variant="secondary" size="sm" onClick={confirm}>
          預覽委派
        </Button>
      </div>
    </Modal>
  );
}
