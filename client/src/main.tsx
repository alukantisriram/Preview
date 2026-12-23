import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
// Self-hosted (bundled) Inter: no render-blocking third-party stylesheet, and same-origin
// fonts aren't affected by the COEP header WebContainers require.
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { WebContainerProvider } from './context/WebContainerContext.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WebContainerProvider>
      <App />
    </WebContainerProvider>
  </StrictMode>
);
