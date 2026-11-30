import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { creerApi } from './api/client';
import { App } from './App';
import { FournisseurSession } from './auth/SessionContexte';

const api = creerApi('/api');

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <BrowserRouter>
      <FournisseurSession api={api}>
        <App />
      </FournisseurSession>
    </BrowserRouter>
  </StrictMode>,
);
