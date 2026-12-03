import { useEffect, useMemo, useState } from 'react';
import { Button, Card, EmptyState, ListRow, Tabs, TextInput } from '@/ui/primitives';
import { useEscapeDismiss } from '@/ui/primitives/hooks';
import {
  INITIAL_PHONE,
  PHONE_CONTACTS,
  phoneReply,
  type PhoneContact,
  type PhoneMessage,
} from '@/ui/mock/clinicalMock';

export function PhoneOverlay({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'ward' | 'specialty'>('ward');
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [threads, setThreads] = useState<Record<string, PhoneMessage[]>>(INITIAL_PHONE);
  const [draft, setDraft] = useState('');

  useEscapeDismiss(true, onClose);

  useEffect(() => {
    const node = document.querySelector<HTMLInputElement>('[data-testid="phone-search"]');
    node?.focus();
  }, []);

  const contacts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return PHONE_CONTACTS.filter((contact) => contact.tab === tab).filter((contact) => {
      if (!needle) return true;
      return (
        contact.name.toLowerCase().includes(needle) ||
        contact.subtitle.toLowerCase().includes(needle)
      );
    });
  }, [query, tab]);

  const active = PHONE_CONTACTS.find((contact) => contact.id === activeId) ?? null;
  const messages = active ? (threads[active.id] ?? []) : [];

  const send = () => {
    const text = draft.trim();
    if (!active || text.length === 0) return;
    const stamp = '現在';
    const outgoing: PhoneMessage = {
      id: `out-${String(Date.now())}`,
      dir: 'out',
      text,
      time: stamp,
    };
    const incoming: PhoneMessage = {
      id: `in-${String(Date.now())}`,
      dir: 'in',
      text: phoneReply(active.name),
      time: stamp,
    };
    setThreads((current) => ({
      ...current,
      [active.id]: [...(current[active.id] ?? []), outgoing, incoming],
    }));
    setDraft('');
  };

  return (
    <div className="wp-phone-overlay" data-testid="phone-overlay">
      <Button className="wp-phone-backdrop" variant="ghost" aria-label="關閉電話" onClick={onClose}>
        {null}
      </Button>
      <div className="wp-phone" role="dialog" aria-label="電話">
        <Card variant="solid" title="電話">
          <Tabs
            aria-label="電話分頁"
            value={tab}
            onChange={(id) => {
              setTab(id === 'specialty' ? 'specialty' : 'ward');
              setActiveId(null);
              setQuery('');
            }}
            options={[
              { id: 'ward', label: '上級／下級' },
              { id: 'specialty', label: '專科會診' },
            ]}
          />
          {active ? (
            <Thread
              contact={active}
              messages={messages}
              draft={draft}
              onDraft={setDraft}
              onSend={send}
              onBack={() => setActiveId(null)}
            />
          ) : (
            <>
              <TextInput
                variant="search"
                value={query}
                onValueChange={setQuery}
                aria-label="搜尋聯絡人"
                placeholder="搜尋"
                data-testid="phone-search"
              />
              <div className="wp-phone-body">
                {contacts.length === 0 ? (
                  <EmptyState title="沒有符合的聯絡人" />
                ) : (
                  contacts.map((contact) => (
                    <ListRow
                      key={contact.id}
                      interactive
                      density="compact"
                      data-testid={`phone-contact-${contact.id}`}
                      leading={
                        <span className={`wp-avatar wp-avatar--${contact.tone}`}>
                          {contact.initial}
                        </span>
                      }
                      primary={contact.name}
                      secondary={contact.subtitle}
                      onActivate={() => setActiveId(contact.id)}
                    />
                  ))
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function Thread({
  contact,
  messages,
  draft,
  onDraft,
  onSend,
  onBack,
}: {
  contact: PhoneContact;
  messages: PhoneMessage[];
  draft: string;
  onDraft: (value: string) => void;
  onSend: () => void;
  onBack: () => void;
}) {
  return (
    <div className="wp-phone-body" data-testid="phone-thread">
      <Button variant="ghost" size="sm" onClick={onBack}>
        返回聯絡人 · {contact.name}
      </Button>
      <div className="wp-thread">
        {messages.map((message) => (
          <div
            key={message.id}
            className={message.dir === 'out' ? 'wp-bubble wp-bubble--out' : 'wp-bubble'}
            data-testid="phone-message"
          >
            {message.text}
            <time>{message.time}</time>
          </div>
        ))}
      </div>
      <TextInput
        variant="composer"
        value={draft}
        onValueChange={onDraft}
        onSubmit={onSend}
        submitLabel="傳送"
        aria-label="訊息"
        placeholder="輸入訊息"
        data-testid="phone-composer"
      />
    </div>
  );
}
