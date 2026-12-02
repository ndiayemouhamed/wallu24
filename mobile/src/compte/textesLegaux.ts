/**
 * Brouillons des conditions générales et de la politique de confidentialité (décision du 02/12/2026) :
 * à faire relire par un juriste avant la mise en production. Les crochets [ … ] sont à compléter.
 */
export type Section = { titre: string; paragraphes: string[] };
export type TexteLegal = { titre: string; miseAJour: string; sections: Section[] };

export const CONDITIONS: TexteLegal = {
  titre: "Conditions générales d'utilisation",
  miseAJour: '02/12/2026',
  sections: [
    { titre: '1. Qui sommes-nous', paragraphes: [
      "Walloo24 est un service de [RAISON SOCIALE], [FORME JURIDIQUE] au capital de [CAPITAL] F CFA, immatriculée au RCCM de Dakar sous le numéro [RCCM], dont le siège est [ADRESSE].",
      "Walloo24 agit comme intermédiaire d'assurance ([STATUT ET NUMÉRO D'AGRÉMENT]). Les contrats sont émis et garantis par les compagnies d'assurance partenaires, qui restent seules assureurs.",
    ] },
    { titre: '2. Le service', paragraphes: [
      "L'application permet de comparer les prix de plusieurs assureurs, de souscrire un contrat d'assurance automobile, de le payer par paiement mobile ou carte, d'obtenir l'attestation et de déclarer un sinistre.",
      "La simulation est gratuite et sans engagement. Un prix affiché est garanti pendant la durée indiquée sur l'offre ; au-delà, il est recalculé.",
    ] },
    { titre: '3. Votre compte', paragraphes: [
      "Le compte est personnel. Il est ouvert avec votre numéro de téléphone, vérifié par SMS, et un code secret de 6 chiffres que vous êtes seul à connaître. Après 3 codes faux, l'accès est bloqué 15 minutes.",
      "Vous pouvez activer Face ID ou l'empreinte : le code est alors gardé dans le trousseau sécurisé de votre téléphone.",
      "Vous pouvez supprimer votre compte à tout moment depuis Paramètres. Vos contrats en cours restent valables et sont archivés chez l'assureur.",
    ] },
    { titre: '4. Souscription et paiement', paragraphes: [
      "Les garanties, exclusions et franchises sont celles des conditions générales et particulières de la compagnie choisie, remises avec le contrat.",
      "Le prix payé comprend la prime de l'assureur, les taxes et frais de la compagnie, et les frais d'opération de Walloo24, détaillés avant le paiement. Un code promo réduit uniquement les frais d'opération de Walloo24.",
      "Le contrat prend effet à la date de début choisie, une fois le paiement confirmé.",
    ] },
    { titre: '5. Vos obligations', paragraphes: [
      "Vous vous engagez à donner des informations exactes (véhicule, conducteur, pièces justificatives). Une fausse déclaration peut entraîner la nullité du contrat ou la réduction de l'indemnité, selon le Code des assurances CIMA.",
    ] },
    { titre: '6. Parrainage et codes promo', paragraphes: [
      "Un code promo s'utilise une fois par client, dans sa période de validité, et ne se cumule pas avec un autre code.",
      "Un parrain reçoit un code promo quand la personne qu'il a parrainée paie sa première souscription.",
    ] },
    { titre: '7. Responsabilité', paragraphes: [
      "Walloo24 veille à la disponibilité et à l'exactitude du service, sans pouvoir garantir l'absence d'interruption. Les décisions de garantie et d'indemnisation relèvent de l'assureur.",
    ] },
    { titre: '8. Réclamations et litiges', paragraphes: [
      "Pour toute réclamation : Paramètres › Service client, ou [ADRESSE DE RÉCLAMATION]. Les présentes conditions sont soumises au droit sénégalais ; à défaut d'accord amiable, les tribunaux de Dakar sont compétents.",
    ] },
  ],
};

export const CONFIDENTIALITE: TexteLegal = {
  titre: 'Politique de confidentialité',
  miseAJour: '02/12/2026',
  sections: [
    { titre: '1. Responsable du traitement', paragraphes: [
      "[RAISON SOCIALE], [ADRESSE]. Déclaration auprès de la Commission de Protection des Données Personnelles (CDP) : [NUMÉRO]. Contact : [EMAIL DU RESPONSABLE DES DONNÉES].",
    ] },
    { titre: '2. Données collectées', paragraphes: [
      "Identité et contact : civilité, nom, prénom, numéro de téléphone, e-mail facultatif.",
      "Véhicule et contrat : immatriculation, caractéristiques du véhicule, garanties, dates, montants payés.",
      "Pièces justificatives : carte grise et pièce d'identité, photos de sinistre.",
      "Connexion : appareil utilisé, dates de connexion. Le code secret n'est jamais conservé en clair.",
      "Position : seulement si vous l'autorisez, pour remplir le lieu d'un sinistre.",
    ] },
    { titre: '3. Pourquoi', paragraphes: [
      "Établir les prix, souscrire et gérer vos contrats, transmettre les déclarations de sinistre, vous contacter au sujet de vos contrats, sécuriser votre compte, respecter nos obligations légales.",
    ] },
    { titre: '4. Qui les reçoit', paragraphes: [
      "La compagnie d'assurance qui émet votre contrat, les prestataires de paiement (Wave, Orange Money, Free Money, carte) pour le seul paiement, et nos hébergeurs. Vos données ne sont jamais vendues.",
    ] },
    { titre: '5. Combien de temps', paragraphes: [
      "Pendant la durée du contrat puis le délai de prescription applicable. Les devis non payés sont effacés de l'application après la durée d'affichage prévue. Si vous supprimez votre compte, vos véhicules enregistrés sont effacés ; les contrats sont archivés pour les obligations de l'assureur.",
    ] },
    { titre: '6. Vos droits', paragraphes: [
      "Conformément à la loi n° 2008-12 du 25 janvier 2008 sur la protection des données à caractère personnel, vous pouvez accéder à vos données, les faire rectifier ou supprimer, et vous opposer à leur traitement : écrivez à [EMAIL]. Vous pouvez aussi saisir la CDP.",
    ] },
    { titre: '7. Sécurité', paragraphes: [
      "Échanges chiffrés, code secret haché, sessions révocables depuis Paramètres › Appareils connectés.",
    ] },
  ],
};
