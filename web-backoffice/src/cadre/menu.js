import { voitCatalogue, voitClients, voitOrganisation, voitParametres, voitUtilisateurs } from '../auth/SessionContexte';
import { voitContrats } from '../contrats/outils';
import { voitSinistres } from '../sinistres/outils';
import { voitPromotions } from '../contenus/Promotions';
import { voitApplication } from '../contenus/Application';
import { voitTableau } from '../tableau/TableauDeBord';
import { voitStatistiques } from '../statistiques/outils';
export const ARBORESCENCE = [
    { titre: 'Activité', groupes: [
            { id: 'tdb', libelle: 'Tableau de bord', icone: 'grille', entrees: [
                    { id: 'tableau', libelle: 'Tableau de bord', route: '/tableau-de-bord', visible: voitTableau }
                ] },
            { id: 'act', libelle: 'Souscriptions', icone: 'contrat', entrees: [
                    { id: 'contrats', libelle: 'Contrats', route: '/contrats', visible: voitContrats }, { id: 'sinistres', libelle: 'Sinistres', route: '/sinistres', visible: voitSinistres },
                    { id: 'commissions', libelle: 'Commissions des réseaux' }
                ] },
            { id: 'stats', libelle: 'Statistiques', icone: 'graphique', entrees: [
                    { id: 'statistiques', libelle: "Statistiques d'usage", route: '/statistiques', visible: voitStatistiques },
                    { id: 'connexions', libelle: 'Journal des connexions', route: '/connexions', visible: voitStatistiques }
                ] },
            { id: 'param', libelle: 'Paramètres', icone: 'calques', entrees: [
                    { id: 'parametres', libelle: 'Paramètres de la souscription', route: '/parametres', visible: voitParametres },
                    { id: 'promotions', libelle: "Promotions de l'accueil", route: '/promotions', visible: voitPromotions },
                    { id: 'codes-promo', libelle: 'Codes promo et parrainage', route: '/codes-promo', visible: voitPromotions },
                    { id: 'service-client', libelle: 'Service client', route: '/service-client', visible: voitPromotions },
                    { id: 'fonctionnalites', libelle: "Fonctionnalités de l'application", route: '/fonctionnalites', visible: voitApplication },
                    { id: 'mises-a-jour', libelle: "Mises à jour de l'application", route: '/mises-a-jour', visible: voitApplication }
                ] }
        ] },
    { titre: 'Organisation', groupes: [
            { id: 'pays', libelle: 'Pays', icone: 'globe', entrees: [{ id: 'pays', libelle: 'Pays', route: '/pays', visible: voitOrganisation }] }
        ] },
    { titre: 'Comptes', groupes: [
            { id: 'op', libelle: 'Opérateurs', icone: 'batiment', entrees: [
                    { id: 'operateurs', libelle: 'Les opérateurs', route: '/operateurs', visible: voitOrganisation },
                    { id: 'op-users', libelle: 'Les utilisateurs', route: '/utilisateurs', visible: voitUtilisateurs }
                ] },
            { id: 'res', libelle: 'Réseaux', icone: 'reseau', entrees: [
                    { id: 'reseaux', libelle: 'Les réseaux', route: '/reseaux', visible: voitOrganisation },
                    { id: 'res-users', libelle: 'Les utilisateurs' }
                ] },
            { id: 'cie', libelle: "Compagnies d'assurance", icone: 'bouclier', entrees: [
                    { id: 'cie', libelle: 'Les compagnies', route: '/compagnies', visible: voitCatalogue }, { id: 'cie-users', libelle: 'Les utilisateurs' }
                ] },
            { id: 'pre', libelle: 'Prestataires de service', icone: 'mallette', entrees: [
                    { id: 'pre', libelle: 'Les prestataires' }, { id: 'pre-users', libelle: 'Les utilisateurs' }
                ] },
            { id: 'cli', libelle: 'Clients', icone: 'personne', entrees: [{ id: 'cli-users', libelle: 'Les clients', route: '/clients', visible: voitClients }] }
        ] },
    { titre: 'Catalogues', groupes: [
            { id: 'gen', libelle: 'Génériques', icone: 'calques', entrees: [
                    { id: 'generique', libelle: 'Branches, catégories et garanties', route: '/catalogue', visible: voitCatalogue }
                ] },
            { id: 'prod', libelle: 'Produits', icone: 'boite', entrees: [
                    { id: 'produits', libelle: 'Offres des compagnies', route: '/produits', visible: voitCatalogue },
                    { id: 'tarifs', libelle: 'Tarifs et barèmes', route: '/tarifs', visible: voitCatalogue }
                ] }
        ] },
];
/**
 * Une entrée avec route s'affiche seulement si le compte y a accès ; une entrée sans route
 * (pas encore livrée) s'affiche « bientôt ». Les groupes vides sont retirés.
 */
export function menuPour(moi) {
    return ARBORESCENCE.map((s) => ({
        ...s,
        groupes: s.groupes
            .map((g) => ({ ...g, entrees: g.entrees.filter((e) => !e.route || !e.visible || e.visible(moi)) }))
            .filter((g) => g.entrees.length > 0),
    })).filter((s) => s.groupes.length > 0);
}
