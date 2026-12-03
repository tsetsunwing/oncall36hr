import { useState } from 'react';
import { Modal, TextInput } from '@/ui/primitives';

export interface SaveModalProps {
  open: boolean;
  slotLabel: string;
  onClose: () => void;
  onConfirm: (name: string) => void;
}

export function SaveModal({ open, slotLabel, onClose, onConfirm }: SaveModalProps) {
  const [name, setName] = useState('');

  return (
    <Modal
      open={open}
      title={`儲存至 ${slotLabel}`}
      onClose={onClose}
      footerActions={[
        { label: '取消', variant: 'ghost', onClick: onClose },
        {
          label: '確認儲存',
          variant: 'primary',
          onClick: () => {
            onConfirm(name.trim() || slotLabel);
            setName('');
            onClose();
          },
        },
      ]}
    >
      <TextInput
        label="存檔備註（選填）"
        value={name}
        onValueChange={setName}
        placeholder="例如：交更前 30 分鐘"
      />
    </Modal>
  );
}
