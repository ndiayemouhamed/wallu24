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
    private final Map<String, Regle> regles;

    MoteurTarificationImpl(BaremesRc baremes, JdbcClient jdbc, ChargeurJsonc chargeur) {
        this.baremes = baremes;
        this.jdbc = jdbc;
        this.regles = new LecteurReglesGaranties(chargeur).lire().stream()
                .collect(Collectors.toUnmodifiableMap(r -> r.categorie() + "/" + r.garantie(), Function.identity()));
    }

    @Override
    public Resultat calculer(String compagnie, Vehicule v, List<String> garanties, int dureeMois) {
        var lignes = new ArrayList<Ligne>();
        long total = 0;
        long primeRc = 0;
        for (var garantie : garanties) {
            Long montant = null;
            if (garantie.equals("RC")) {
                var annuelle = baremes.primeAnnuelle(compagnie, v.categorie(), v.energie(), v.puissanceCv(), v.remorque());
                if (annuelle.isPresent()) {
                    montant = CalculPrime.prorata(java.math.BigDecimal.valueOf(annuelle.getAsInt()), dureeMois);
                    primeRc = montant;
                }
            } else {
                var regle = regles.get(v.categorie() + "/" + garantie);
                if (regle != null) {
                    montant = CalculPrime.primeAnnuelle(regle, v).map(a -> CalculPrime.prorata(a, dureeMois)).orElse(null);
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
