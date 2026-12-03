import { useState } from 'react';
import { Banner, Button, Card, Chip, Select, TextInput } from '@/ui/primitives';

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'xai', label: 'xAI' },
];

export interface SettingsScreenProps {
  onBack?: () => void;
  onFeedback?: (msg: string) => void;
}

export function SettingsScreen({ onBack, onFeedback }: SettingsScreenProps) {
  const [provider, setProvider] = useState('openai');
  const [model, setModel] = useState('gpt-4.1-mini');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [audioOn, setAudioOn] = useState(true);
  const [highContrast, setHighContrast] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [testBanner, setTestBanner] = useState<{
    tone: 'info' | 'warn' | 'danger';
    text: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  const runTest = () => {
    setTesting(true);
    setTestBanner(null);
    window.setTimeout(() => {
      const ok = apiKey.trim().length >= 8;
      setTestBanner({
        tone: ok ? 'info' : 'warn',
        text: ok
          ? '連線成功 · JSON mode 可用（mock）'
          : '請輸入至少 8 字元的 API key 以通過 mock 測試',
      });
      setTesting(false);
      onFeedback?.(ok ? 'AI 測試連線成功' : 'AI 測試連線失敗');
    }, 600);
  };

  return (
    <section className="outer-settings" data-testid="outer-settings-screen">
      <header className="outer-round__head">
        <p className="outer-round__title">AI 與顯示設定 Settings</p>
        {onBack ? (
          <Button variant="ghost" size="sm" onClick={onBack}>
            返回
          </Button>
        ) : null}
      </header>
      {testBanner ? <Banner tone={testBanner.tone}>{testBanner.text}</Banner> : null}
      <Card variant="solid" title="AI Provider">
        <div className="outer-settings__grid">
          <Select
            aria-label="AI Provider"
            value={provider}
            options={PROVIDERS}
            onChange={setProvider}
          />
          <TextInput label="Model" value={model} onValueChange={setModel} />
          <TextInput label="Base URL" value={baseUrl} onValueChange={setBaseUrl} />
          <TextInput label="API Key" value={apiKey} onValueChange={setApiKey} type="password" />
          <Button
            variant="secondary"
            onClick={runTest}
            disabled={testing}
            data-testid="outer-settings-test"
          >
            {testing ? '測試中…' : '測試連線'}
          </Button>
        </div>
      </Card>
      <Card variant="solid" title="顯示與無障礙 Accessibility">
        <div className="outer-settings__toggles">
          <Chip
            kind="toggle"
            selected={audioOn}
            onClick={() => setAudioOn((v) => !v)}
            aria-pressed={audioOn}
          >
            音效 Audio {audioOn ? '開' : '關'}
          </Chip>
          <Chip
            kind="toggle"
            selected={highContrast}
            onClick={() => setHighContrast((v) => !v)}
            aria-pressed={highContrast}
          >
            高對比 High contrast
          </Chip>
          <Chip
            kind="toggle"
            selected={reduceMotion}
            onClick={() => setReduceMotion((v) => !v)}
            aria-pressed={reduceMotion}
          >
            減少動畫 Reduce motion
          </Chip>
        </div>
      </Card>
    </section>
  );
}
