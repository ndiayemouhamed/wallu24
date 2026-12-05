package sn.walloo.pricing.internal;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.pricing.internal.VersionsTarifsJdbc.Statut;

/**
 * Au démarrage, après le chargement des barèmes et des frais : chaque compagnie tarifée sans
 * version reçoit une version 1 publiée, faite de son barème RC (Auto et moto) et de ses frais
 * actuels et des règles communes du fichier (BO-T3). Les primes ne changent donc pas.
 *
 * <p>Reprise moto (05/12/2026) : une version publiée avant l'assurance moto n'a ni barème moto ni
 * règles de la catégorie 5. Si la compagnie a un barème moto chargé, sa version publiée le reçoit,
 * avec les règles CAT5 du fichier qui lui manquent ; ses règles Auto ne changent pas.
 */
@Component
@Order(10)
class InitialisationVersionsTarifs implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(InitialisationVersionsTarifs.class);
    private static final long CLE_VERROU = 0x57414C4C4F4F0010L;

    private final VersionsTarifsJdbc versions;
    private final JdbcClient jdbc;
    private final LecteurReglesGaranties regles;
    private final Horloge horloge;
    private final JournalAudit journal;

    InitialisationVersionsTarifs(VersionsTarifsJdbc versions, JdbcClient jdbc, ChargeurJsonc chargeur, Horloge horloge,
                                 JournalAudit journal) {
        this.versions = versions;
        this.jdbc = jdbc;
        this.regles = new LecteurReglesGaranties(chargeur);
        this.horloge = horloge;
        this.journal = journal;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:c)").param("c", CLE_VERROU).query(Integer.class).single();
        var reglesCommunes = regles.noeuds();
        for (var compagnie : versions.compagniesTarifees()) {
            if (!versions.versions(compagnie).isEmpty()) {
                reprendreMoto(compagnie, reglesCommunes);
                continue;
            }
            var contenu = new ContenuTarif(ContenuTarif.enPlages(versions.lignesRc(compagnie)), reglesCommunes, versions.frais(compagnie),
                    ContenuTarif.enTranches(versions.lignesMoto(compagnie)));
            var id = versions.inserer(compagnie, Statut.PUBLIEE, "Reprise des tarifs de démonstration", contenu, null, horloge.maintenant());
            LOG.info("Tarifs de {} : version 1 publiée ({} plages RC, {} frais)", compagnie, contenu.rc().size(), contenu.frais().size());
            journal.enregistrer(EvenementAudit.succes("PRICING.VERSION_PUBLIEE").surCible("version_tarif", id.toString())
                    .avecDetails(Map.of("compagnie", compagnie, "numero", 1, "origine", "reprise")));
        }
    }

    private void reprendreMoto(String compagnie, java.util.List<tools.jackson.databind.JsonNode> reglesCommunes) {
        var publiee = versions.publiee(compagnie).orElse(null);
        if (publiee == null || !publiee.contenu().rcMoto().isEmpty()) {
            return;
        }
        var tranches = ContenuTarif.enTranches(versions.lignesMoto(compagnie));
        if (tranches.isEmpty()) {
            return;
        }
        var regles = new java.util.ArrayList<>(publiee.contenu().regles());
        var cles = new java.util.HashSet<String>();
        regles.forEach(r -> cles.add(r.path("categorie").asString() + "/" + r.path("garantie").asString()));
        for (var r : reglesCommunes) {
            var categorie = r.path("categorie").asString();
            if (CATEGORIE_MOTO.equals(categorie) && cles.add(categorie + "/" + r.path("garantie").asString())) {
                regles.add(r);
            }
        }
        versions.completerPubliee(publiee.id(), tranches, regles);
        LOG.info("Tarifs de {} : barème moto repris dans la version {} ({} tranches)", compagnie, publiee.numero(), tranches.size());
        journal.enregistrer(EvenementAudit.succes("PRICING.VERSION_REPRISE_MOTO").surCible("version_tarif", publiee.id().toString())
                .avecDetails(Map.of("compagnie", compagnie, "numero", publiee.numero(), "tranches", tranches.size())));
    }

    private static final String CATEGORIE_MOTO = sn.walloo.pricing.api.MoteurTarification.CATEGORIE_MOTO;
}
