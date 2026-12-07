import createClient from 'openapi-fetch';
/**
 * Le refresh token est gardé le temps de l'onglet (sessionStorage) pour survivre à un
 * rechargement ; l'access token (15 min) ne vit qu'en mémoire.
 */
const CLE_REFRESH = 'walloo24.refresh';
export class Session {
    baseUrl;
    fetchFn;
    accessToken = null;
    enCours = null;
    auditeurs = new Set();
    constructor(baseUrl, fetchFn) {
        this.baseUrl = baseUrl;
        this.fetchFn = fetchFn;
    }
    enregistrer(jetons) {
        this.accessToken = jetons?.accessToken ?? null;
        if (jetons)
            sessionStorage.setItem(CLE_REFRESH, jetons.refreshToken);
        else
            sessionStorage.removeItem(CLE_REFRESH);
    }
    refreshToken() {
        return sessionStorage.getItem(CLE_REFRESH);
    }
    /** Prévenu quand la session ne peut plus être prolongée (refresh refusé). */
    surPerte(rappel) {
        this.auditeurs.add(rappel);
        return () => this.auditeurs.delete(rappel);
    }
    /** Une seule rotation à la fois, même si plusieurs requêtes reçoivent 401 ensemble. */
    rafraichir() {
        if (!this.enCours) {
            this.enCours = this.rotation().finally(() => {
                this.enCours = null;
            });
        }
        return this.enCours;
    }
    async rotation() {
        const refreshToken = this.refreshToken();
        if (!refreshToken)
            return false;
        const rep = await this.fetchFn(new Request(`${this.baseUrl}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
        }));
        if (!rep.ok) {
            this.enregistrer(null);
            this.auditeurs.forEach((a) => a());
            return false;
        }
        this.enregistrer((await rep.json()));
        return true;
    }
    /** fetch passé à openapi-fetch : ajoute le jeton, et retente une fois après rotation sur 401. */
    fetch = async (requete) => {
        const envoyer = () => {
            const r = requete.clone();
            if (this.accessToken)
                r.headers.set('Authorization', `Bearer ${this.accessToken}`);
            return this.fetchFn(r);
        };
        const rep = await envoyer();
        const chemin = new URL(requete.url, 'https://local').pathname;
        if (rep.status !== 401 || chemin.includes('/auth/') || !this.refreshToken())
            return rep;
        return (await this.rafraichir()) ? envoyer() : rep;
    };
}
export function creerApi(baseUrl = '/api', fetchFn = (r) => fetch(r)) {
    const session = new Session(baseUrl, fetchFn);
    const client = createClient({ baseUrl, fetch: session.fetch });
    return { session, client };
}
