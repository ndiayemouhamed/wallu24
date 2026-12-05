package sn.walloo.simulation.internal;

import java.time.LocalDate;
import java.util.List;

/**
 * Champs lus sur la carte grise (schéma {@code CarteGriseLue} du contrat). Un champ absent ou
 * illisible vaut null ; {@code aVerifier} liste ceux lus avec un doute.
 *
 * @param energie ESSENCE, DIESEL, ELECTRIQUE ou HYBRIDE
 * @param engin   MOTO ou TRIPORTEUR quand le genre est celui d'un deux ou trois-roues
 */
record CarteGriseLue(
        String immatriculation,
        String titulaire,
        LocalDate datePremiereMiseEnCirculation,
        String genre,
        String carrosserie,
        String categorie,
        String marque,
        String modele,
        String energie,
        Integer puissanceCv,
        Integer cylindreeCm3,
        Integer places,
        String engin,
        List<String> aVerifier) {}
