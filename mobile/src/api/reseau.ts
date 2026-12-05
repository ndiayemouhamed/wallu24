/**
 * État du réseau, déduit des appels à l'API (sans module natif) : un appel qui n'aboutit pas
 * (pas de réponse du tout) passe l'application « hors ligne » ; la première réponse reçue, quelle
 * qu'elle soit, la remet « en ligne ». Une erreur du serveur (500…) n'est pas une coupure.
 */
export type EtatReseau = 'en_ligne' | 'hors_ligne';

export class SuiviReseau {
  private courant: EtatReseau = 'en_ligne';
  private readonly abonnes = new Set<() => void>();

  etat = (): EtatReseau => this.courant;

  abonner = (abonne: () => void): (() => void) => {
    this.abonnes.add(abonne);
    return () => { this.abonnes.delete(abonne); };
  };

  signaler(repondu: boolean) {
    const nouveau: EtatReseau = repondu ? 'en_ligne' : 'hors_ligne';
    if (nouveau === this.courant) return;
    this.courant = nouveau;
    for (const a of this.abonnes) a();
  }

  /** Enveloppe un fetch : chaque appel met l'état à jour, sans rien changer au résultat. */
  surveiller(fetchFn: (r: Request) => Promise<Response>): (r: Request) => Promise<Response> {
    return async (r) => {
      try {
        const rep = await fetchFn(r);
        this.signaler(true);
        return rep;
      } catch (e) {
        // Appel annulé par l'écran (il a été quitté) : ce n'est pas une coupure.
        if (!(e instanceof Error && e.name === 'AbortError')) this.signaler(false);
        throw e;
      }
    };
  }
}
