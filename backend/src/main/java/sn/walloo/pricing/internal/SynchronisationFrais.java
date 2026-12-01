package sn.walloo.pricing.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Charge {@code docs/tarification/frais_compagnies.json} dans {@code pricing.frais_compagnie} au démarrage,
 * si son contenu a changé. Données de démonstration (T5) : quand les assureurs saisiront leurs
 * frais dans le back office, ce chargement sera retiré.
 */
@Component
@Order(3)
class SynchronisationFrais implements ApplicationRunner {

    static final String FICHIER = "referentiel/tarification/frais_compagnies.json";
    static final String NOM_REFERENTIEL = "frais";
    static final String ACTION_AUDIT = "PRICING.FRAIS_CHARGES";
    private static final long CLE_VERROU = 0x57414C4C4F4F0009L;
    private static final Logger LOG = LoggerFactory.getLogger(SynchronisationFrais.class);

    record Frais(String compagnie, int ordre, String code, String libelle, String type, BigDecimal tauxPourcent,
                 String base, Long montant) {}

    private final ChargeurJsonc chargeur;
    private final JdbcClient jdbc;
    private final Horloge horloge;
    private final JournalAudit journal;

    SynchronisationFrais(ChargeurJsonc chargeur, JdbcClient jdbc, Horloge horloge, JournalAudit journal) {
        this.chargeur = chargeur;
        this.jdbc = jdbc;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        var frais = lire();
        var contenu = new StringBuilder();
        frais.forEach(f -> contenu.append(f).append('\n'));
        var empreinte = SynchronisationBaremes.empreinte(contenu.toString());

        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:c)").param("c", CLE_VERROU).query(Integer.class).single();
        var actuelle = jdbc.sql("SELECT empreinte FROM pricing.referentiel WHERE nom = :n")
                .param("n", NOM_REFERENTIEL).query(String.class).optional();
        if (actuelle.isPresent()) {
            // BO-T5 : après le premier chargement, les frais se gèrent par versions dans le back office.
            if (!actuelle.get().equals(empreinte)) {
                LOG.warn("frais_compagnies.json diffère du premier chargement : ignoré, les versions du back office font foi.");
            }
            return;
        }
        jdbc.sql("DELETE FROM pricing.frais_compagnie").update();
        for (var f : frais) {
            jdbc.sql("""
                    INSERT INTO pricing.frais_compagnie (compagnie, ordre, code, libelle, type, taux_pourcent, base, montant)
                    VALUES (:c, :o, :code, :l, :t, :taux, :b, :m)
                    """).param("c", f.compagnie()).param("o", f.ordre()).param("code", f.code()).param("l", f.libelle())
                    .param("t", f.type()).param("taux", f.tauxPourcent()).param("b", f.base()).param("m", f.montant())
                    .update();
        }
        jdbc.sql("""
                INSERT INTO pricing.referentiel (nom, empreinte, charge_le) VALUES (:n, :e, :m)
                ON CONFLICT (nom) DO UPDATE SET empreinte = EXCLUDED.empreinte, charge_le = EXCLUDED.charge_le
                """).param("n", NOM_REFERENTIEL).param("e", empreinte)
                .param("m", horloge.maintenant().atOffset(ZoneOffset.UTC)).update();
        LOG.info("Frais des compagnies chargés : {} lignes", frais.size());
        journal.enregistrer(EvenementAudit.succes(ACTION_AUDIT).avecDetails(Map.of("lignes", frais.size())));
    }

    /** Lecture stricte ; lève une exception listant toutes les anomalies. */
    List<Frais> lire() {
        JsonNode tableau;
        try (var flux = new ClassPathResource(FICHIER).getInputStream()) {
            tableau = chargeur.lire("frais_compagnies.json", new String(flux.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException("Référentiel introuvable : classpath:" + FICHIER, e);
        }
        var frais = new ArrayList<Frais>();
        var anomalies = new ArrayList<String>();
        var cles = new HashSet<String>();
        int i = 0;
        for (var n : tableau) {
            var ou = "frais_compagnies.json[" + i++ + "]";
            var compagnie = texte(n, "compagnie");
            var code = texte(n, "code");
            var libelle = texte(n, "libelle");
            var type = texte(n, "type");
            var ordre = n.get("ordre");
            if (compagnie == null || code == null || libelle == null || ordre == null || !ordre.isIntegralNumber() || ordre.asInt() < 1) {
                anomalies.add(ou + " : compagnie, code, libelle et ordre (≥ 1) sont obligatoires");
                continue;
            }
            if (!cles.add(compagnie + "/" + code) || !cles.add(compagnie + "#" + ordre.asInt())) {
                anomalies.add(ou + " : code ou ordre en double pour " + compagnie);
            }
            if ("MONTANT".equals(type)) {
                var m = n.get("montant");
                if (m == null || !m.isIntegralNumber() || m.asLong() < 0) {
                    anomalies.add(ou + " : « montant » entier positif attendu");
                    continue;
                }
                frais.add(new Frais(compagnie, ordre.asInt(), code, libelle, type, null, null, m.asLong()));
            } else if ("TAUX".equals(type)) {
                BigDecimal taux = null;
                try {
                    var t = texte(n, "tauxPourcent");
                    taux = t == null ? null : new BigDecimal(t);
                } catch (NumberFormatException e) {
                    // signalé ci-dessous
                }
                var base = texte(n, "base");
                if (taux == null || taux.signum() < 0 || taux.compareTo(BigDecimal.valueOf(100)) > 0
                        || !List.of("RC", "GARANTIES", "CUMUL").contains(base)) {
                    anomalies.add(ou + " : « tauxPourcent » (0 à 100, en texte) et « base » (RC, GARANTIES, CUMUL) attendus");
                    continue;
                }
                frais.add(new Frais(compagnie, ordre.asInt(), code, libelle, type, taux, base, null));
            } else {
                anomalies.add(ou + " : type « " + type + " » au lieu de MONTANT ou TAUX");
            }
        }
        if (!anomalies.isEmpty()) {
            throw new IllegalStateException("Frais des compagnies invalides :\n - " + String.join("\n - ", anomalies));
        }
        return List.copyOf(frais);
    }

    private static String texte(JsonNode n, String champ) {
        var v = n.get(champ);
        return v == null || v.getNodeType() != JsonNodeType.STRING || v.asString().isBlank() ? null : v.asString().strip();
    }
}
