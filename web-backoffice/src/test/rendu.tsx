import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { creerApi } from '../api/client';
import { App } from '../App';
import { FournisseurSession } from '../auth/SessionContexte';

export function rendreApp(fetchFn: (r: Request) => Promise<Response>, chemin = '/') {
  const api = creerApi('http://test/api', fetchFn);
  const rendu = render(
    <MemoryRouter initialEntries={[chemin]}>
      <FournisseurSession api={api}>
        <App />
      </FournisseurSession>
    </MemoryRouter>,
  );
  return { api, ...rendu };
}
