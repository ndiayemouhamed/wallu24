package sn.walloo.common.internal;

import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import tools.jackson.databind.json.JsonMapper;

/** Insertion seule dans {@code common.audit_event} ; aucune requête UPDATE ou DELETE dans ce module. */
@Component
class JournalAuditJdbc implements JournalAudit {

    private static final String INSERTION = """
            INSERT INTO common.audit_event
                (survenu_le, action, resultat, acteur_compte_id, operateur_id,
                 cible_type, cible_id, adresse_ip, correlation_id, details)
            VALUES (:survenuLe, :action, :resultat, :acteur, :operateur,
                    :cibleType, :cibleId, :ip, :correlation, CAST(:details AS jsonb))
            RETURNING id
            """;

    private final JdbcClient jdbc;
    private final Horloge horloge;
    private final JsonMapper json;

    JournalAuditJdbc(JdbcClient jdbc, Horloge horloge, JsonMapper json) {
        this.jdbc = jdbc;
        this.horloge = horloge;
        this.json = json;
    }

    @Override
    public UUID enregistrer(EvenementAudit e) {
        var instant = e.survenuLe() != null ? e.survenuLe() : horloge.maintenant();
        return jdbc.sql(INSERTION)
                .param("survenuLe", instant.atOffset(ZoneOffset.UTC))
                .param("action", e.action())
                .param("resultat", e.resultat().name())
                .param("acteur", e.acteurCompteId())
                .param("operateur", e.operateurId())
                .param("cibleType", e.cibleType())
                .param("cibleId", e.cibleId())
                .param("ip", e.adresseIp())
                .param("correlation", e.correlationId())
                .param("details", json.writeValueAsString(e.details()))
                .query(UUID.class)
                .single();
    }
}
