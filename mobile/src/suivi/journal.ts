import type { components } from '../api/schema';
import type { ClientApi } from '../api/client';

type Evenement = components['schemas']['EvenementApp'];
type Plateforme = components['schemas']['LotEvenements']['plateforme'];
export type Proprietes = Record<string, string | number | boolean | null>;

/**
 * Noms des événements suivis. Écrans vus, puis étapes du parcours de souscription (entonnoir du
 * back office) et quelques actions utiles. Jamais de donnée personnelle dans les propriétés.
 */
export type NomEvenement =
  | 'ecran_vu' | 'simulation_commencee' | 'vehicule_renseigne' | 'simulation_lancee' | 'offre_choisie' | 'devis_cree' | 'pieces_deposees'
  | 'paiement_lance' | 'paiement_reussi' | 'paiement_echoue' | 'attestation_telechargee'
  | 'inscription_terminee' | 'connexion_reussie';

const LOT = 50;
const FILE_MAX = 200;
const DELAI_MS = 10_000;

/** UUID v4 aléatoire (identifiants anonymes : appareil, session). */
export function uuid(): string {
  const h = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(Math.random() * 4)]}${h(3)}-${h(12)}`;
}

/** « /contrats/0f2c…/attestation » → « /contrats/:id/attestation » : pas d'identifiant dans les statistiques. */
export function ecranGenerique(chemin: string): string {
  return chemin
    .split('/')
    .map((p) => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p) || /^\d+$/.test(p) ? ':id' : p))
    .join('/')
    .slice(0, 120) || '/';
}

export interface StockageAppareil {
  lire(): Promise<string | null>;
  ecrire(valeur: string): Promise<void>;
}

/**
 * Journal des parcours : les événements sont mis en file et envoyés par lots ({@code POST /evenements})
 * toutes les 10 secondes, dès 20 en attente, ou quand l'application passe en arrière-plan. Sans
 * réseau, ils restent en file (200 au plus). Une panne du journal ne gêne jamais l'utilisateur.
 */
export class JournalParcours {
  private file: Evenement[] = [];
  private minuteur: ReturnType<typeof setTimeout> | null = null;
  private envoi: Promise<void> | null = null;
  /** Identifiant aléatoire de l'installation (aussi utilisé pour le déploiement progressif des fonctionnalités). */
  readonly appareil: Promise<string>;
  private ecran: string | undefined;
  readonly session = uuid();

  constructor(
    private readonly client: ClientApi,
    private readonly plateforme: Plateforme,
    private readonly versionApp: string | undefined,
    stockage: StockageAppareil,
  ) {
    this.appareil = stockage.lire().then(async (id) => {
      if (id) return id;
      const nouveau = uuid();
      await stockage.ecrire(nouveau).catch(() => undefined);
      return nouveau;
    }).catch(() => uuid());
  }

  /** Écran courant, rattaché aux événements suivants. */
  ecranVu(chemin: string) {
    const ecran = ecranGenerique(chemin);
    if (ecran === this.ecran) return;
    this.ecran = ecran;
    this.noter('ecran_vu');
  }

  noter(nom: NomEvenement, proprietes?: Proprietes) {
    this.file.push({ nom, ecran: this.ecran, survenuLe: new Date().toISOString(), proprietes });
    if (this.file.length > FILE_MAX) this.file.splice(0, this.file.length - FILE_MAX);
    if (this.file.length >= 20) void this.vider();
    else if (!this.minuteur) this.minuteur = setTimeout(() => { this.minuteur = null; void this.vider(); }, DELAI_MS);
  }

  /** Envoie la file ; un seul envoi à la fois. */
  vider(): Promise<void> {
    if (this.minuteur) { clearTimeout(this.minuteur); this.minuteur = null; }
    if (!this.envoi && this.file.length) this.envoi = this.envoyer().finally(() => { this.envoi = null; });
    return this.envoi ?? Promise.resolve();
  }

  private async envoyer() {
    while (this.file.length) {
      const lot = this.file.splice(0, LOT);
      let ok = false;
      try {
        const { response } = await this.client.POST('/evenements', {
          body: { appareil: await this.appareil, session: this.session, plateforme: this.plateforme, versionApp: this.versionApp, evenements: lot },
        });
        // 400 : lot refusé (ne pas le renvoyer sans fin) ; 5xx : on réessaiera plus tard.
        ok = response.ok || (response.status >= 400 && response.status < 500);
      } catch {
        ok = false;
      }
      if (!ok) {
        this.file.unshift(...lot);
        return;
      }
    }
  }
}
