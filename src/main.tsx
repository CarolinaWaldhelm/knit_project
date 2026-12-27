import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App.tsx';
import './ui/estilos.css';

// Versão nova do app: ativa sem recarregar a página (passa a valer na próxima abertura),
// para a tela nunca pular no meio do que a pessoa está fazendo.
const atualizar = registerSW({ immediate: true, onNeedRefresh: () => void atualizar(false) });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
