package sn.walloo.statistique.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.Horloge;
import sn.walloo.iam.api.UtilisateurCourant;
import tools.jackson.databind.json.JsonMapper;

/**
 * Journal des parcours : l'application envoie ses événements par lots ({@code POST /evenements}),
 * connectée ou non. Le compte est rattaché si un jeton valide accompagne l'envoi.
 *
 * <p>Pas de données personnelles : propriétés limitées à {@value #PROPRIETES_MAX} valeurs simples
 * (texte court, nombre, booléen). Un horodatage trop ancien ou dans le futur est remplacé par
 * l'heure de réception.
 */
@RestController
class ControleurEvenements {

    static final int LOT_MAX = 50;
    static final int PROPRIETES_MAX = 10;
    static final int TEXTE_MAX = 100;
    private static final Duration RETARD_MAX = Duration.ofDays(7);
    private static final Duration AVANCE_MAX = Duration.ofMinutes(5);

    record Evenement(@NotNull @Pattern(regexp = "^[a-z][a-z0-9_]{1,59}$") String nom,
                     @Size(max = 120) String ecran,
                     @NotNull Instant survenuLe,
                     Map<String, Object> proprietes) {}

    record Lot(@NotNull UUID appareil, @NotNull UUID session,
               @NotNull @Pattern(regexp = "^(ios|android|web)$") String plateforme,
               @Size(max = 20) String versionApp,
               @NotNull @Size(min = 1, max = LOT_MAX) List<@Valid @NotNull Evenement> evenements) {}

    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;
    private final JsonMapper json;

    ControleurEvenements(JdbcClient jdbc, UtilisateurCourant utilisateurs, Horloge horloge, JsonMapper json) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
        this.json = json;
    }

    @PostMapping("/evenements")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Transactional
    void recevoir(@Valid @RequestBody Lot lot) {
        var maintenant = horloge.maintenant();
        var compte = compteConnecte();
        for (var e : lot.evenements()) {
            var proprietes = e.proprietes() == null ? Map.<String, Object>of() : e.proprietes();
            verifier(proprietes);
            var le = e.survenuLe().isBefore(maintenant.minus(RETARD_MAX)) || e.survenuLe().isAfter(maintenant.plus(AVANCE_MAX))
                    ? maintenant : e.survenuLe();
            jdbc.sql("""
                    INSERT INTO statistique.evenement (survenu_le, recu_le, nom, appareil_id, session_id, compte_id, plateforme,
                                                       version_app, ecran, proprietes)
                    VALUES (:le, :recu, :nom, :appareil, :session, :compte, :plateforme, :version, :ecran, CAST(:proprietes AS jsonb))
                    """)
                    .param("le", OffsetDateTime.ofInstant(le, ZoneOffset.UTC))
                    .param("recu", OffsetDateTime.ofInstant(maintenant, ZoneOffset.UTC))
                    .param("nom", e.nom())
                    .param("appareil", lot.appareil())
                    .param("session", lot.session())
                    .param("compte", compte)
                    .param("plateforme", lot.plateforme())
                    .param("version", lot.versionApp())
                    .param("ecran", e.ecran())
                    .param("proprietes", json.writeValueAsString(proprietes))
                    .update();
        }
    }

    /** Compte de l'utilisateur si un jeton valide accompagne l'envoi ; sinon anonyme. */
    private UUID compteConnecte() {
        try {
            return utilisateurs.exiger().compteId();
        } catch (ErreurMetier anonyme) {
            return null;
        }
    }

    private static void verifier(Map<String, Object> proprietes) {
        if (proprietes.size() > PROPRIETES_MAX) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Événement invalide.", "proprietes",
                    PROPRIETES_MAX + " propriétés au plus");
        }
        for (var p : proprietes.entrySet()) {
            var v = p.getValue();
            var simple = v == null || v instanceof Number || v instanceof Boolean
                    || (v instanceof String s && s.length() <= TEXTE_MAX);
            if (p.getKey().length() > 40 || !simple) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Événement invalide.", "proprietes",
                        "valeurs simples seulement (texte de " + TEXTE_MAX + " caractères au plus, nombre, booléen)");
            }
        }
    }
}
