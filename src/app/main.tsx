import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installAiDevHandle } from '@/ai';
import { ContentValidationError, getContent } from '@/content';
import { ui } from '@/i18n';
import { App } from './App';
import { ensureLayoutGTokensInjected } from '@/demo/layout-g/applyTokens';
import '@/ui/tokens/tokens.css';
import './tokens.css';
import './styles.css';
import './v2.css';
import '@/demo/layout-g/layout-g.css';
import '@/ui/primitives/primitives.css';
import '@/ui/screens/outer/outer.css';

ensureLayoutGTokensInjected();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('找不到 #root');

try {
  getContent();
  installAiDevHandle();
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} catch (error) {
  const message = error instanceof ContentValidationError ? error.message : String(error);
  rootElement.textContent = `${ui.errors.contentInvalid}\n${message}`;
  rootElement.setAttribute('role', 'alert');
  throw error;
}
