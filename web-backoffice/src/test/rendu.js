import { jsx as _jsx } from "react/jsx-runtime";
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { creerApi } from '../api/client';
import { App } from '../App';
import { FournisseurSession } from '../auth/SessionContexte';
export function rendreApp(fetchFn, chemin = '/') {
    const api = creerApi('http://test/api', fetchFn);
    const rendu = render(_jsx(MemoryRouter, { initialEntries: [chemin], children: _jsx(FournisseurSession, { api: api, children: _jsx(App, {}) }) }));
    return { api, ...rendu };
}
