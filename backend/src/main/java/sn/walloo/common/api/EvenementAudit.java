package sn.walloo.common.api;

import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Événement du journal d'audit (table {@code common.audit_event}, en ajout seul).
 *
 * <p>{@code action} suit la forme {@code MODULE.ACTION} en majuscules, ex. {@code IAM.CONNEXION}.
 * {@code details} ne doit contenir ni secret (PIN, mot de passe, jeton) ni donnée personnelle
 * inutile : le journal n'est jamais purgé ni modifié.
 *
 * @param survenuLe instant de l'événement ; {@code null} pour « maintenant » selon l'{@link Horloge}
 */
public record EvenementAudit(
        String action,
        Resultat resultat,
        UUID acteurCompteId,
        UUID operateurId,
        String cibleType,
        String cibleId,
        String adresseIp,
        String correlationId,
        Map<String, Object> details,
        Instant survenuLe) {

    public enum Resultat { SUCCES, ECHEC }

    /** Même règle que la contrainte CHECK de la table. */
    public static final Pattern FORMAT_ACTION = Pattern.compile("^[A-Z][A-Z0-9_]*(\\.[A-Z][A-Z0-9_]*)+$");

    public EvenementAudit {
        Objects.requireNonNull(action, "action");
        Objects.requireNonNull(resultat, "resultat");
        if (!FORMAT_ACTION.matcher(action).matches()) {
            throw new IllegalArgumentException("Action d'audit mal formée (attendu MODULE.ACTION) : " + action);
        }
        details = details == null ? Map.of() : Map.copyOf(details);
    }

    public static EvenementAudit succes(String action) {
        return new EvenementAudit(action, Resultat.SUCCES, null, null, null, null, null, null, Map.of(), null);
    }

    public static EvenementAudit echec(String action) {
        return new EvenementAudit(action, Resultat.ECHEC, null, null, null, null, null, null, Map.of(), null);
    }

    public EvenementAudit parActeur(UUID compteId, UUID operateur) {
        return new EvenementAudit(action, resultat, compteId, operateur, cibleType, cibleId, adresseIp, correlationId, details, survenuLe);
    }

    public EvenementAudit surCible(String type, String id) {
        return new EvenementAudit(action, resultat, acteurCompteId, operateurId, type, id, adresseIp, correlationId, details, survenuLe);
    }

    public EvenementAudit depuis(String ip, String correlation) {
        return new EvenementAudit(action, resultat, acteurCompteId, operateurId, cibleType, cibleId, ip, correlation, details, survenuLe);
    }

    public EvenementAudit avecDetails(Map<String, Object> d) {
        return new EvenementAudit(action, resultat, acteurCompteId, operateurId, cibleType, cibleId, adresseIp, correlationId, d, survenuLe);
    }

    public EvenementAudit survenuLe(Instant instant) {
        return new EvenementAudit(action, resultat, acteurCompteId, operateurId, cibleType, cibleId, adresseIp, correlationId, details, instant);
    }
}
