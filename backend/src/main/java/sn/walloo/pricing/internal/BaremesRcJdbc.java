package sn.walloo.pricing.internal;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.OptionalInt;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.Engin;
import sn.walloo.pricing.api.MoteurTarification;

/** Barèmes RC en base : chargement (si l'empreinte change) et recherche du tarif. */
@Component
class BaremesRcJdbc implements BaremesRc {

    static final String NOM_REFERENTIEL = "tarif_rc";
    private static final long CLE_VERROU = 0x57414C4C4F4F0008L;

    private final JdbcClient jdbc;

    BaremesRcJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    boolean charger(List<LecteurBaremesRc.Ligne> lignes, String empreinte, Instant maintenant) {
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:c)").param("c", CLE_VERROU).query(Integer.class).single();
        var actuelle = jdbc.sql("SELECT empreinte FROM pricing.referentiel WHERE nom = :n")
                .param("n", NOM_REFERENTIEL).query(String.class).optional();
        if (actuelle.filter(empreinte::equals).isPresent()) {
            return false;
        }
        jdbc.sql("DELETE FROM pricing.tarif_rc").update();
        for (var l : lignes) {
            jdbc.sql("""
                    INSERT INTO pricing.tarif_rc (compagnie, categorie, energie, puissance_cv, remorque, montant_fcfa, source)
                    VALUES (:c, :cat, :e, :p, :r, :m, :s)
                    """).param("c", l.compagnie()).param("cat", l.categorie()).param("e", l.energie().name())
                    .param("p", l.puissanceCv()).param("r", l.remorque()).param("m", l.montant()).param("s", l.source())
                    .update();
        }
        jdbc.sql("""
                INSERT INTO pricing.referentiel (nom, empreinte, charge_le) VALUES (:n, :e, :m)
                ON CONFLICT (nom) DO UPDATE SET empreinte = EXCLUDED.empreinte, charge_le = EXCLUDED.charge_le
                """).param("n", NOM_REFERENTIEL).param("e", empreinte).param("m", maintenant.atOffset(ZoneOffset.UTC)).update();
        return true;
    }

    java.util.Optional<String> empreinteChargee() {
        return jdbc.sql("SELECT empreinte FROM pricing.referentiel WHERE nom = :n").param("n", NOM_REFERENTIEL)
                .query(String.class).optional();
    }

    @Override
    public OptionalInt primeAnnuelle(String compagnie, String categorie, Energie energie, int puissanceCv, boolean remorque) {
        if (puissanceCv < 1) {
            throw new IllegalArgumentException("Puissance fiscale inférieure à 1 CV : " + puissanceCv);
        }
        var puissance = Math.min(puissanceCv, PUISSANCE_MAX_BAREME);   // T4
        return jdbc.sql("""
                SELECT montant_fcfa FROM pricing.tarif_rc
                WHERE compagnie = :c AND categorie = :cat AND energie = :e AND puissance_cv = :p AND remorque = :r
                """).param("c", compagnie).param("cat", categorie).param("e", energie.name()).param("p", puissance)
                .param("r", remorque).query(Integer.class).optional()
                .map(OptionalInt::of).orElse(OptionalInt.empty());
    }

    @Override
    public OptionalInt primeAnnuelleMoto(String compagnie, Engin engin, int cylindreeCm3) {
        if (cylindreeCm3 < 1) {
            throw new IllegalArgumentException("Cylindrée inférieure à 1 cm³ : " + cylindreeCm3);
        }
        return jdbc.sql("""
                SELECT montant_fcfa FROM pricing.tarif_rc_moto
                WHERE compagnie = :c AND engin = :e AND cylindree_min <= :cc AND (cylindree_max IS NULL OR :cc <= cylindree_max)
                """).param("c", compagnie).param("e", engin.name()).param("cc", cylindreeCm3)
                .query(Integer.class).optional()
                .map(OptionalInt::of).orElse(OptionalInt.empty());
    }

    @Override
    public boolean categorieCouverte(String categorie) {
        if (MoteurTarification.CATEGORIE_MOTO.equals(categorie)) {
            return jdbc.sql("SELECT count(*) FROM pricing.tarif_rc_moto").query(Long.class).single() > 0;
        }
        return jdbc.sql("SELECT count(*) FROM pricing.tarif_rc WHERE categorie = :c").param("c", categorie)
                .query(Long.class).single() > 0;
    }

    @Override
    public boolean compagnieCouvre(String compagnie, String categorie) {
        if (MoteurTarification.CATEGORIE_MOTO.equals(categorie)) {
            return jdbc.sql("SELECT count(*) FROM pricing.tarif_rc_moto WHERE compagnie = :c")
                    .param("c", compagnie).query(Long.class).single() > 0;
        }
        return jdbc.sql("SELECT count(*) FROM pricing.tarif_rc WHERE compagnie = :c AND categorie = :cat")
                .param("c", compagnie).param("cat", categorie).query(Long.class).single() > 0;
    }
}
