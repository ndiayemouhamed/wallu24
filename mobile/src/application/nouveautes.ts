/**
 * Notes de version, montrées une fois dans « Quoi de neuf » après une mise à jour (silencieuse ou
 * nouvel APK). La première entrée est la version courante de l'application.
 *
 * À chaque changement visible par les clients : ajouter une entrée EN TÊTE avec une version plus
 * grande (1.2.0 → 1.3.0), 1 à 4 phrases courtes, sans jargon. Un correctif invisible n'en a pas
 * besoin. Ne pas toucher à `version` dans app.json : elle sert au build natif (mises à jour OTA).
 */
export type Nouveaute = { version: string; date: string; points: string[] };

export const NOUVEAUTES: Nouveaute[] = [
  {
    version: '1.5.0',
    date: '2026-12-06',
    points: [
      'Après la photo de la carte grise, vérifiez votre voiture d\'un coup d\'œil et validez.',
      'La valeur de la voiture n\'est demandée que si vous assurez le vol ou l\'incendie.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-06',
    points: [
      'Nouveau : assurez votre moto ou votre triporteur, avec un prix selon la cylindrée.',
      'Prenez en photo votre carte grise : le formulaire du véhicule se remplit tout seul.',
      "La pièce d'identité devient facultative.",
      "Voiture : indiquez si vous l'utilisez pour un usage personnel ou professionnel.",
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-05',
    points: [
      "Choisissez la puissance de votre véhicule dès l'accueil et voyez tout de suite le prix de départ.",
      'Plus de réseau ? Un bandeau vous prévient et vous dit quand la connexion revient.',
      "Le paiement tarde ? Renvoyez la demande en un geste, sans recommencer.",
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-05',
    points: [
      "Votre simulation est gardée sur le téléphone : si l'application se ferme, reprenez-la depuis l'accueil.",
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-03',
    points: [
      "L'application se met désormais à jour toute seule, sans nouvelle installation.",
      'À chaque nouvelle version, vous retrouvez ici ce qui a changé.',
    ],
  },
];

/** Version de l'application (code JavaScript), envoyée au serveur pour les feature flags. */
export const VERSION_APP = NOUVEAUTES[0].version;

export function comparerVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Notes des versions postérieures à la dernière vue ; rien au premier lancement (vue === null). */
export function nouveautesDepuis(vue: string | null, liste: Nouveaute[] = NOUVEAUTES): Nouveaute[] {
  if (vue === null) return [];
  return liste.filter((n) => comparerVersions(n.version, vue) > 0);
}
