package sn.walloo.catalogue.internal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import tools.jackson.databind.json.JsonMapper;

/**
 * Au démarrage : lit {@code docs/catalogue/}, applique les corrections (C6, C7), contrôle
 * l'intégrité et charge la base <strong>la première fois seulement</strong>. Ensuite, la base est
 * la source du catalogue (back office, BO-T2) : un fichier modifié n'écrase plus les saisies,
 * il est seulement signalé. Toute anomalie fait échouer le démarrage.
 */
@Component
@Order(1)
class SynchronisationCatalogue implements ApplicationRunner {

    static final String ACTION_AUDIT = "CATALOGUE.REFERENTIEL_CHARGE";

    private static final Logger LOG = LoggerFactory.getLogger(SynchronisationCatalogue.class);

    private final LecteurCatalogue lecteur;
    private final CatalogueJdbc jdbc;
    private final JsonMapper json;
    private final Horloge horloge;
    private final JournalAudit journal;

    SynchronisationCatalogue(ChargeurJsonc chargeur, CatalogueJdbc jdbc, JsonMapper json, Horloge horloge,
                             JournalAudit journal) {
        this.lecteur = new LecteurCatalogue(chargeur);
        this.jdbc = jdbc;
        this.json = json;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Override
    public void run(ApplicationArguments args) {
        var ref = referentielCorrige(lecteur);
        var empreinte = empreinte(json.writeValueAsString(ref));
        var dejaCharge = jdbc.empreinteChargee();
        if (dejaCharge.isPresent()) {
            if (!dejaCharge.get().equals(empreinte)) {
                LOG.warn("docs/catalogue/ diffère du catalogue chargé : ignoré, la base (back office) fait foi.");
            }
            return;
        }
        if (jdbc.charger(ref, empreinte, horloge.maintenant())) {
            LOG.info("Catalogue chargé : {} branches, {} garanties, {} compagnies", ref.branches().size(),
                    ref.garanties().size(), ref.compagnies().size());
            journal.enregistrer(EvenementAudit.succes(ACTION_AUDIT).avecDetails(Map.of(
                    "empreinte", empreinte, "garanties", ref.garanties().size(), "compagnies", ref.compagnies().size())));
        }
    }

    static ReferentielCatalogue referentielCorrige(LecteurCatalogue lecteur) {
        var ref = ControleCatalogue.corriger(lecteur.lire());
        var anomalies = ControleCatalogue.anomalies(ref);
        if (!anomalies.isEmpty()) {
            throw new IllegalStateException("Catalogue incohérent après corrections (" + anomalies.size()
                    + " anomalie(s)) :\n - " + String.join("\n - ", anomalies));
        }
        return ref;
    }

    static String empreinte(String contenu) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(contenu.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
