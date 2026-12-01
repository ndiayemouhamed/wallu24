package sn.walloo.pricing.internal;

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

/** Au démarrage : lit et contrôle les barèmes RC, recharge la base si leur contenu a changé. */
@Component
@Order(2)
class SynchronisationBaremes implements ApplicationRunner {

    static final String ACTION_AUDIT = "PRICING.BAREMES_RC_CHARGES";

    private static final Logger LOG = LoggerFactory.getLogger(SynchronisationBaremes.class);

    private final LecteurBaremesRc lecteur;
    private final BaremesRcJdbc jdbc;
    private final Horloge horloge;
    private final JournalAudit journal;

    SynchronisationBaremes(ChargeurJsonc chargeur, BaremesRcJdbc jdbc, Horloge horloge, JournalAudit journal) {
        this.lecteur = new LecteurBaremesRc(chargeur);
        this.jdbc = jdbc;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Override
    public void run(ApplicationArguments args) {
        var lignes = lecteur.lire();
        var contenu = new StringBuilder();
        lignes.forEach(l -> contenu.append(l).append('\n'));
        var empreinte = empreinte(contenu.toString());
        // BO-T3 : après le premier chargement, les barèmes se gèrent par versions dans le back office.
        if (jdbc.empreinteChargee().isPresent()) {
            if (!jdbc.empreinteChargee().get().equals(empreinte)) {
                LOG.warn("docs/tarification (barèmes RC) diffère du premier chargement : ignoré, les versions du back office font foi.");
            }
            return;
        }
        if (jdbc.charger(lignes, empreinte, horloge.maintenant())) {
            LOG.info("Barèmes RC chargés : {} lignes", lignes.size());
            journal.enregistrer(EvenementAudit.succes(ACTION_AUDIT)
                    .avecDetails(Map.of("lignes", lignes.size(), "empreinte", empreinte)));
        }
    }

    static String empreinte(String contenu) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(contenu.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
