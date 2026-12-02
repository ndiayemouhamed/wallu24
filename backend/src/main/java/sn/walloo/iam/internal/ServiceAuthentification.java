package sn.walloo.iam.internal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.internal.CompteJdbc.Compte;
import sn.walloo.iam.internal.MessagesAuthentification.Jetons;
import sn.walloo.iam.internal.MessagesAuthentification.LoginBackOffice;
import sn.walloo.iam.internal.MessagesAuthentification.LoginRequete;
import sn.walloo.iam.internal.MessagesAuthentification.LoginTelephone;
import sn.walloo.iam.internal.MessagesAuthentification.Moi;

/**
 * Connexion, rotation des refresh tokens, déconnexion.
 *
 * <ul>
 *   <li>Tout échec de connexion répond pareil ({@code IDENTIFIANTS_INVALIDES}) et coûte le même
 *       temps : un secret est vérifié même quand le compte n'existe pas (A2).</li>
 *   <li>{@code echecsAvantBlocage} échecs consécutifs bloquent le compte {@code dureeBlocage} (A2).</li>
 *   <li>Refresh token : 256 bits aléatoires, seule l'empreinte SHA-256 est stockée. Chaque échange
 *       le révoque et en émet un nouveau de la même famille ; présenter un token déjà échangé
 *       révoque toute la famille (vol probable).</li>
 * </ul>
 *
 * <p>Les échecs lèvent {@link ErreurMetier} sans annuler la transaction : le compteur d'échecs,
 * le blocage, les révocations et l'audit doivent être conservés.
 */
@Service
class ServiceAuthentification {

    static final String ACTION_CONNEXION = "IAM.CONNEXION";
    static final String ACTION_BLOCAGE = "IAM.COMPTE_BLOQUE";
    static final String ACTION_REUTILISATION = "IAM.REFRESH_TOKEN_REUTILISE";
    static final String ACTION_DECONNEXION = "IAM.DECONNEXION";
    static final String CLAIM_SESSION = "ses";

    private static final String MESSAGE_IDENTIFIANTS = "Identifiants incorrects, ou compte temporairement bloqué "
            + "après plusieurs tentatives. Réessayez plus tard.";
    private static final String MESSAGE_SESSION = "Session expirée : reconnectez-vous.";

    private final CompteJdbc comptes;
    private final SessionJdbc sessions;
    private final PasswordEncoder encodeur;
    private final JwtEncoder jwt;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final ProprietesSecurite proprietes;
    private final SecureRandom aleatoire = new SecureRandom();
    /** Haché d'un secret quelconque : vérifié quand le compte est inconnu, pour un temps de réponse égal. */
    private final String leurre;

    ServiceAuthentification(CompteJdbc comptes, SessionJdbc sessions, PasswordEncoder encodeur, JwtEncoder jwt,
                            Horloge horloge, JournalAudit journal, ProprietesSecurite proprietes) {
        this.comptes = comptes;
        this.sessions = sessions;
        this.encodeur = encodeur;
        this.jwt = jwt;
        this.horloge = horloge;
        this.journal = journal;
        this.proprietes = proprietes;
        this.leurre = encodeur.encode(UUID.randomUUID().toString());
    }

    @Transactional(noRollbackFor = ErreurMetier.class)
    Jetons connecter(LoginRequete requete, String ip, String navigateur) {
        var maintenant = horloge.maintenant();
        var canal = requete instanceof LoginTelephone ? "TELEPHONE_PIN" : "LOGIN_MOT_DE_PASSE";
        var origine = origine(canal, requete.appareil(), navigateur);
        var trouve = switch (requete) {
            case LoginTelephone t -> comptes.parTelephonePourMiseAJour(t.telephone());
            case LoginBackOffice b -> comptes.parLoginPourMiseAJour(b.login());
        };
        var secret = switch (requete) {
            case LoginTelephone t -> t.pin();
            case LoginBackOffice b -> b.motDePasse();
        };

        if (trouve.isEmpty()) {
            encodeur.matches(secret, leurre);
            echec(null, origine, "COMPTE_INCONNU", ip);
        }
        var compte = trouve.get();
        var hache = requete instanceof LoginTelephone ? compte.pinHash() : compte.passwordHash();
        var secretCorrect = encodeur.matches(secret, hache);

        if (compte.bloqueA(maintenant)) {
            echec(compte, origine, "COMPTE_BLOQUE", ip);
        }
        if (!secretCorrect) {
            var echecs = compte.echecsConsecutifs() + 1;
            if (echecs >= proprietes.echecsAvantBlocage()) {
                var jusqua = maintenant.plus(proprietes.dureeBlocage());
                comptes.enregistrerEchec(compte.id(), 0, jusqua, maintenant);
                journal.enregistrer(EvenementAudit.echec(ACTION_BLOCAGE).parActeur(compte.id(), compte.operateurId())
                        .depuis(ip, null).avecDetails(Map.of("jusqua", jusqua.toString(), "echecs", echecs)));
            } else {
                comptes.enregistrerEchec(compte.id(), echecs, null, maintenant);
            }
            echec(compte, origine, "SECRET_INCORRECT", ip);
        }
        if (compte.statut() != CompteJdbc.Statut.ACTIF) {
            echec(compte, origine, "COMPTE_INACTIF", ip);
        }

        comptes.reinitialiserEchecs(compte.id(), maintenant);
        journal.enregistrer(EvenementAudit.succes(ACTION_CONNEXION).parActeur(compte.id(), compte.operateurId())
                .depuis(ip, null).avecDetails(origine));
        return emettre(compte, UUID.randomUUID(), requete.appareil());
    }

    @Transactional(noRollbackFor = ErreurMetier.class)
    Jetons rafraichir(String refreshToken) {
        var maintenant = horloge.maintenant();
        var session = sessions.parEmpreintePourMiseAJour(empreinte(refreshToken))
                .orElseThrow(ServiceAuthentification::sessionInvalide);

        if (session.revoqueLe() != null) {
            if (session.remplacePar() != null) {
                var revoques = sessions.revoquerFamille(session.famille(), maintenant);
                journal.enregistrer(EvenementAudit.echec(ACTION_REUTILISATION).parActeur(session.compteId(), null)
                        .surCible("refresh_token_famille", session.famille().toString())
                        .avecDetails(Map.of("tokensRevoques", revoques)));
            }
            throw sessionInvalide();
        }
        if (!session.expireLe().isAfter(maintenant)) {
            sessions.revoquer(session.id(), maintenant, null);
            throw sessionInvalide();
        }
        var compte = comptes.parId(session.compteId()).orElseThrow(ServiceAuthentification::sessionInvalide);
        if (compte.statut() != CompteJdbc.Statut.ACTIF || compte.bloqueA(maintenant)) {
            sessions.revoquerFamille(session.famille(), maintenant);
            throw sessionInvalide();
        }

        var nouvelle = UUID.randomUUID();
        var jetons = emettre(compte, session.famille(), session.appareil(), nouvelle);
        sessions.revoquer(session.id(), maintenant, nouvelle);
        return jetons;
    }

    /** Idempotent : un token inconnu ou déjà révoqué ne change rien. */
    @Transactional
    void deconnecter(String refreshToken) {
        sessions.parEmpreintePourMiseAJour(empreinte(refreshToken))
                .filter(s -> s.revoqueLe() == null)
                .ifPresent(s -> {
                    sessions.revoquer(s.id(), horloge.maintenant(), null);
                    journal.enregistrer(EvenementAudit.succes(ACTION_DECONNEXION).parActeur(s.compteId(), null));
                });
    }

    @Transactional(readOnly = true)
    Moi moi(UUID compteId) {
        var compte = comptes.parId(compteId)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.NON_AUTHENTIFIE, "Compte introuvable."));
        var identite = comptes.identiteClient(compte.id()).orElse(new String[] {null, null});
        return new Moi(compte.id(), compte.operateurId(), compte.telephone(), compte.login(), identite[0], identite[1],
                comptes.profils(compte.id()), comptes.permissions(compte.id()));
    }

    /** Nouvelle session pour un compte qui vient d'être créé (inscription d'un client). */
    Jetons ouvrirSession(UUID compteId, String appareil) {
        var compte = comptes.parId(compteId).orElseThrow(() -> new IllegalStateException("Compte introuvable : " + compteId));
        journal.enregistrer(EvenementAudit.succes(ACTION_CONNEXION).parActeur(compte.id(), null)
                .avecDetails(origine("INSCRIPTION", appareil, null)));
        return emettre(compte, UUID.randomUUID(), appareil);
    }

    private Jetons emettre(Compte compte, UUID famille, String appareil) {
        return emettre(compte, famille, appareil, UUID.randomUUID());
    }

    private Jetons emettre(Compte compte, UUID famille, String appareil, UUID idSession) {
        var maintenant = horloge.maintenant();
        var claims = JwtClaimsSet.builder()
                .issuer(proprietes.jwt().emetteur())
                .subject(compte.id().toString())
                .issuedAt(maintenant)
                .expiresAt(maintenant.plus(proprietes.dureeAccessToken()))
                .id(UUID.randomUUID().toString())
                .claim("profils", comptes.profils(compte.id()))
                // Connexion (famille de refresh tokens) : « cet appareil » dans la liste des appareils connectés.
                .claim(CLAIM_SESSION, famille.toString());
        if (compte.operateurId() != null) {
            claims.claim("operateur", compte.operateurId().toString());
        }
        var accessToken = jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims.build()))
                .getTokenValue();

        var octets = new byte[32];
        aleatoire.nextBytes(octets);
        var refreshToken = Base64.getUrlEncoder().withoutPadding().encodeToString(octets);
        sessions.inserer(idSession, compte.id(), famille, empreinte(refreshToken), appareil,
                maintenant, maintenant.plus(proprietes.dureeRefreshToken()));

        return new Jetons(accessToken, "Bearer", proprietes.dureeAccessToken().toSeconds(),
                refreshToken, proprietes.dureeRefreshToken().toSeconds());
    }

    /** Journalise l'échec et lève l'erreur neutre ; ne revient jamais. */
    private void echec(Compte compte, Map<String, Object> origine, String raison, String ip) {
        var details = new java.util.HashMap<String, Object>(origine);
        details.put("raison", raison);
        var evenement = EvenementAudit.echec(ACTION_CONNEXION).depuis(ip, null).avecDetails(details);
        journal.enregistrer(compte == null ? evenement : evenement.parActeur(compte.id(), compte.operateurId()));
        throw new ErreurMetier(CodeErreur.IDENTIFIANTS_INVALIDES, MESSAGE_IDENTIFIANTS);
    }

    /** Canal, appareil déclaré et navigateur (User-Agent) de la connexion, pour le journal des connexions. */
    static Map<String, Object> origine(String canal, String appareil, String navigateur) {
        var origine = new java.util.HashMap<String, Object>();
        origine.put("canal", canal);
        if (appareil != null && !appareil.isBlank()) {
            origine.put("appareil", appareil.strip());
        }
        if (navigateur != null && !navigateur.isBlank()) {
            var n = navigateur.strip();
            origine.put("navigateur", n.length() > 200 ? n.substring(0, 200) : n);
        }
        return Map.copyOf(origine);
    }

    private static ErreurMetier sessionInvalide() {
        return new ErreurMetier(CodeErreur.REFRESH_TOKEN_INVALIDE, MESSAGE_SESSION);
    }

    static String empreinte(String token) {
        try {
            var hache = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hache);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 indisponible", e);
        }
    }
}
