import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { initPwaUpdateListener } from './services/pwaUpdate';
import { initTheme } from './services/theme';

initTheme();
initPwaUpdateListener();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
