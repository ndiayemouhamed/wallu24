/**
 * Module {@code pricing}. Moteur de tarification (calcul pur) et, pour le back office, versions des tarifs
 * des compagnies : brouillon, simulation de contrôle, publication (BO-T3 à BO-T5, {@code /tarifs}).
 *
 * <p>Seul le sous-package {@code api} est visible des autres modules ;
 * le code d'implémentation va dans {@code internal}. Ne rien placer de public ici.
 */
@org.springframework.modulith.ApplicationModule(displayName = "pricing")
package sn.walloo.pricing;
