import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ModernTooltipLayer } from './components/ModernTooltipLayer';
import './index.css';
import './styles/modern-tooltips.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <ModernTooltipLayer />
  </React.StrictMode>
);
