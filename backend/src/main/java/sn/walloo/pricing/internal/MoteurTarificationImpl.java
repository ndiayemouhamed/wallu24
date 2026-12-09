package sn.walloo.pricing.internal;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Duree;
import sn.walloo.pricing.api.MoteurTarification;
import sn.walloo.pricing.internal.CalculPrime.BaseFrais;
import sn.walloo.pricing.internal.CalculPrime.ParametreFrais;
import sn.walloo.pricing.internal.CalculPrime.Regle;
import sn.walloo.pricing.internal.CalculPrime.TypeFrais;

/**
 * RC par barème (T8), autres garanties par règle de catégorie (T9), durée au prorata (T1),
 * puis frais de la compagnie (T5). Les règles sont lues et contrôlées au démarrage :
 * une règle invalide empêche l'application de démarrer.
 */
@Component
class MoteurTarificationImpl implements MoteurTarification {

    private final BaremesRc baremes;
    private final JdbcClient jdbc;
    private final VersionsTarifsJdbc versions;
    private final Map<String, Regle> reglesParDefaut;
    /** Règles des versions publiées, par identifiant de version (une version publiée ne change plus). */
    private final Map<java.util.UUID, Map<String, Regle>> reglesPubliees = new java.util.concurrent.ConcurrentHashMap<>();

    MoteurTarificationImpl(BaremesRc baremes, JdbcClient jdbc, ChargeurJsonc chargeur, VersionsTarifsJdbc versions) {
        this.baremes = baremes;
        this.jdbc = jdbc;
        this.versions = versions;
        this.reglesParDefaut = new LecteurReglesGaranties(chargeur).lire().stream()
                .collect(Collectors.toUnmodifiableMap(r -> r.categorie() + "/" + r.garantie(), Function.identity()));
    }

    /**
     * Règles de la version publiée de la compagnie (BO-T4) ; sans version publiée, celles du fichier,
     * communes à toutes les compagnies (T12).
     */
    Map<String, Regle> regles(String compagnie) {
        return versions.reglesPubliees(compagnie).map(p -> reglesPubliees.computeIfAbsent(p.versionId(), id -> {
            var m = new java.util.HashMap<String, Regle>();
            for (var n : versions.lireRegles(p.regles())) {
                var r = LecteurReglesGaranties.regle(n);
                m.put(r.categorie() + "/" + r.garantie(), r);
            }
            return Map.copyOf(m);
        })).orElse(reglesParDefaut);
    }

    @Override
    public Resultat calculer(String compagnie, Vehicule v, List<String> garanties, Duree duree) {
        var regles = regles(compagnie);
        var lignes = new ArrayList<Ligne>();
        long total = 0;
        long primeRc = 0;
        for (var garantie : garanties) {
            Long montant = null;
            if (garantie.equals("RC")) {
                var annuelle = primeRcAnnuelle(compagnie, v);
                if (annuelle.isPresent()) {
                    montant = CalculPrime.prorata(java.math.BigDecimal.valueOf(annuelle.getAsInt()), duree);
                    primeRc = montant;
                }
            } else {
                var regle = regles.get(v.categorie() + "/" + garantie);
                if (regle != null) {
                    montant = CalculPrime.primeAnnuelle(regle, v).map(a -> CalculPrime.prorata(a, duree)).orElse(null);
                }
            }
            if (montant == null) {
                lignes.add(new Ligne(garantie, Statut.NON_DISPONIBLE, null));
            } else {
                lignes.add(new Ligne(garantie, Statut.CALCULEE, montant));
                total += montant;
            }
        }
        var frais = CalculPrime.frais(parametresFrais(compagnie), primeRc, total);
        var totalFrais = frais.stream().mapToLong(Frais::montant).sum();
        return new Resultat(List.copyOf(lignes), total, frais, totalFrais, total + totalFrais);
    }

    /**
     * Catégorie 5 : barème moto par engin et tranche de cylindrée (sans cylindrée, pas de prix) ;
     * autres catégories : barème par énergie, puissance fiscale et remorque.
     */
    private java.util.OptionalInt primeRcAnnuelle(String compagnie, Vehicule v) {
        if (CATEGORIE_MOTO.equals(v.categorie())) {
            if (v.cylindreeCm3() == null || v.cylindreeCm3() < 1) {
                return java.util.OptionalInt.empty();
            }
            var engin = v.engin() == null ? sn.walloo.pricing.api.Engin.MOTO : v.engin();
            return baremes.primeAnnuelleMoto(compagnie, engin, v.cylindreeCm3());
        }
        return baremes.primeAnnuelle(compagnie, v.categorie(), v.energie(), v.puissanceCv(), v.remorque());
    }

    List<ParametreFrais> parametresFrais(String compagnie) {
        return jdbc.sql("""
                SELECT code, libelle, type, taux_pourcent, base, montant FROM pricing.frais_compagnie
                WHERE compagnie = :c AND actif ORDER BY ordre
                """).param("c", compagnie).query((rs, n) -> new ParametreFrais(
                        rs.getString("code"), rs.getString("libelle"), TypeFrais.valueOf(rs.getString("type")),
                        rs.getBigDecimal("taux_pourcent"),
                        rs.getString("base") == null ? null : BaseFrais.valueOf(rs.getString("base")),
                        rs.getObject("montant") == null ? null : rs.getLong("montant"))).list();
    }
}
