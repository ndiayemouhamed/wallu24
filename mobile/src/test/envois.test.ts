import { Platform } from 'react-native';
import { creerApi, type Contrat } from '../api/client';
import { coffreMemoire } from '../session/coffre';
import { lireCarteGrise } from '../simulation/carteGrise';
import { envoyerPhoto } from '../sinistres/outils';
import { envoyerPiece, ouvrirAttestation } from '../souscription/outils';

type Reponse = Response | (() => Response | Promise<Response>);
/** API branchée sur une réponse unique (ou une panne réseau si la fonction lève) ; garde les requêtes. */
function api(reponse: Reponse) {
  const requetes: Request[] = [];
  const a = creerApi('http://api.test', async (r) => {
    requetes.push(r);
    return typeof reponse === 'function' ? reponse() : reponse.clone();
  }, coffreMemoire());
  return { api: a, requetes };
}
const probleme = (status: number, corps: object) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/problem+json' } });
const panneReseau = () => { throw new TypeError('Network request failed'); };
const PHOTO = { uri: 'file:///photo.jpg', file: new Blob(['jpeg'], { type: 'image/jpeg' }) };

describe('Lecture de la carte grise', () => {
  it('envoie recto et verso et renvoie ce qui a été lu', async () => {
    const { api: a, requetes } = api(new Response(JSON.stringify({ immatriculation: 'DK-1234-AB' }), { headers: { 'Content-Type': 'application/json' } }));
    expect(await lireCarteGrise(a, PHOTO, { uri: 'file:///verso.jpg', typeMime: 'image/png' })).toEqual({ ok: true, lue: { immatriculation: 'DK-1234-AB' } });
    expect(requetes[0].url).toBe('http://api.test/simulations/carte-grise/lecture');
    expect(requetes[0].method).toBe('POST');
  });

  it.each([
    ['lourde', probleme(413, {})],
    ['lourde', probleme(400, { code: 'FICHIER_TROP_VOLUMINEUX' })],
    ['illisible', probleme(422, {})],
    ['illisible', probleme(400, { code: 'CARTE_GRISE_ILLISIBLE' })],
    ['indisponible', probleme(503, {})],
    ['indisponible', new Response('pas du json', { status: 200 })],
  ])('classe l’échec : %s', async (echec, reponse) => {
    expect(await lireCarteGrise(api(reponse).api, PHOTO, PHOTO)).toEqual({ ok: false, echec });
  });

  it('signale une panne réseau', async () => {
    expect(await lireCarteGrise(api(panneReseau).api, PHOTO, PHOTO)).toEqual({ ok: false, echec: 'reseau' });
  });

  describe('sur le web, réduit les grandes photos avant l’envoi', () => {
    const g = globalThis as Record<string, unknown>;
    const dessin = jest.fn();
    let largeur = 4000;
    beforeEach(() => {
      g.createImageBitmap = async () => (largeur < 0 ? Promise.reject(new Error('format')) : { width: largeur, height: largeur / 2 });
      g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: dessin }), toBlob: (ok: (b: Blob) => void) => ok(new Blob(['petit'], { type: 'image/jpeg' })) }) };
    });
    afterEach(() => { delete g.createImageBitmap; delete g.document; });

    async function envoyee(photo: typeof PHOTO) {
      const { api: a, requetes } = api(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
      await lireCarteGrise(a, photo, photo);
      const corps = (await requetes[0].formData()) as unknown as { get(nom: string): unknown };
      return corps.get('recto') as Blob;
    }

    it('réduit une photo de 4 000 px à 1 600 px en JPEG', async () => {
      largeur = 4000;
      const recto = await envoyee(PHOTO);
      expect(dessin).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800);
      expect(await recto.text()).toBe('petit');
    });

    it('garde une petite photo telle quelle, et l’originale si elle ne se décode pas', async () => {
      dessin.mockClear();
      largeur = 800;
      expect(await (await envoyee(PHOTO)).text()).toBe('jpeg');
      largeur = -1;
      expect(await (await envoyee(PHOTO)).text()).toBe('jpeg');
      expect(dessin).not.toHaveBeenCalled();
    });
  });
});

describe('Envoi des pièces et photos', () => {
  const fichier = new Blob(['pdf'], { type: 'application/pdf' });

  it('envoie une pièce en PUT avec son type, et range les refus', async () => {
    const ok = api(new Response(null, { status: 204 }));
    expect(await envoyerPiece(ok.api, 'D1', 'PIECE_IDENTITE_RECTO', fichier, undefined)).toBeNull();
    expect(ok.requetes[0].method).toBe('PUT');
    expect(ok.requetes[0].url).toBe('http://api.test/souscriptions/devis/D1/pieces/PIECE_IDENTITE_RECTO');
    expect(ok.requetes[0].headers.get('Content-Type')).toBe('application/pdf');

    const refus = await envoyerPiece(api(probleme(413, { code: 'FICHIER_TROP_VOLUMINEUX' })).api, 'D1', 'PIECE_IDENTITE_RECTO', fichier, 'image/jpeg');
    expect(refus).toEqual({ type: 'saisie', probleme: { code: 'FICHIER_TROP_VOLUMINEUX' } });
    expect(await envoyerPiece(api(probleme(500, { instance: 'urn:trace:0123456789abcdef' })).api, 'D1', 'PIECE_IDENTITE_RECTO', fichier, undefined))
      .toEqual({ type: 'serveur', reference: '89AB-CDEF' });
    expect(await envoyerPiece(api(panneReseau).api, 'D1', 'PIECE_IDENTITE_RECTO', fichier, undefined)).toEqual({ type: 'reseau' });
  });

  it('relit une photo prise sur le téléphone avant de l’envoyer, ou signale qu’elle est illisible', async () => {
    const relecture = jest.spyOn(globalThis, 'fetch');
    relecture.mockResolvedValueOnce(new Response(new Blob(['jpeg'], { type: 'image/jpeg' })));
    const ok = api(new Response(null, { status: 204 }));
    expect(await envoyerPiece(ok.api, 'D1', 'CARTE_GRISE_RECTO', 'file:///recto.jpg', undefined)).toBeNull();
    expect(relecture).toHaveBeenCalledWith('file:///recto.jpg');

    relecture.mockRejectedValueOnce(new Error('introuvable'));
    expect(await envoyerPiece(ok.api, 'D1', 'CARTE_GRISE_RECTO', 'file:///perdue.jpg', undefined)).toMatchObject({ type: 'saisie', probleme: { title: 'Photo illisible' } });
    relecture.mockRejectedValueOnce(new Error('introuvable'));
    expect(await envoyerPhoto(ok.api, 'S1', { uri: 'file:///perdue.jpg' })).toMatchObject({ type: 'saisie', probleme: { title: 'Photo illisible' } });
    relecture.mockRestore();
  });

  it('envoie une photo de sinistre et range les refus', async () => {
    const photo = { uri: 'file:///choc.jpg', fichier: new Blob(['jpeg'], { type: 'image/jpeg' }) };
    const ok = api(new Response(null, { status: 201 }));
    expect(await envoyerPhoto(ok.api, 'S1', photo)).toBeNull();
    expect(ok.requetes[0].url).toBe('http://api.test/sinistres/S1/photos');
    expect(ok.requetes[0].headers.get('Content-Type')).toBe('image/jpeg');
    expect(await envoyerPhoto(api(probleme(415, { code: 'TYPE_NON_ACCEPTE' })).api, 'S1', photo)).toEqual({ type: 'saisie', probleme: { code: 'TYPE_NON_ACCEPTE' } });
    expect(await envoyerPhoto(api(probleme(502, {})).api, 'S1', photo)).toMatchObject({ type: 'serveur' });
    expect(await envoyerPhoto(api(panneReseau).api, 'S1', photo)).toEqual({ type: 'reseau' });
  });
});

describe('Attestation PDF (web)', () => {
  const CONTRAT = { id: 'C1', numero: 'W24-AUTO-2026-000007' } as Contrat;
  describe('sur le web', () => {
    const g = globalThis as Record<string, unknown>;
    const lien = { href: '', download: '', target: '', click: jest.fn() };
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'web');
      g.document = { createElement: () => lien };
      URL.createObjectURL = jest.fn(() => 'blob:attestation');
      URL.revokeObjectURL = jest.fn();
      jest.useFakeTimers();
    });
    afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); delete g.document; });

    it('ouvre le PDF dans un onglet, ou le télécharge pour le partager', async () => {
      const pdf = () => api(new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } })).api;
      expect(await ouvrirAttestation(pdf(), CONTRAT, false)).toBe(true);
      expect(lien).toMatchObject({ href: 'blob:attestation', target: '_blank' });
      expect(lien.click).toHaveBeenCalled();
      expect(await ouvrirAttestation(pdf(), CONTRAT, true)).toBe(true);
      expect(lien.download).toBe('attestation-W24-AUTO-2026-000007.pdf');
      jest.advanceTimersByTime(60_000);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:attestation');
    });

    it('renvoie false si le serveur refuse ou ne répond pas', async () => {
      expect(await ouvrirAttestation(api(probleme(404, {})).api, CONTRAT, false)).toBe(false);
      expect(await ouvrirAttestation(api(panneReseau).api, CONTRAT, false)).toBe(false);
    });
  });
});
