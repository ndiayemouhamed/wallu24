package sn.walloo.common.internal;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Comparator;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.common.api.ErreurMetier;

/**
 * Traduit toute erreur des contrôleurs en Problem Details (RFC 9457) avec un {@code code} stable.
 *
 * <ul>
 *   <li>{@link ErreurMetier} : code, statut et détail fournis par le module ;</li>
 *   <li>validation {@code @Valid} : {@code VALIDATION_ECHOUEE} avec la liste des champs ;</li>
 *   <li>corps illisible : {@code REQUETE_INVALIDE}, sans recopier le message du parseur ;</li>
 *   <li>autres exceptions du framework : code déduit du statut ;</li>
 *   <li>toute autre exception : {@code ERREUR_INTERNE}, journalisée, sans détail renvoyé.</li>
 * </ul>
 */
@RestControllerAdvice
class GestionnaireErreurs extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(GestionnaireErreurs.class);

    static final String PROPRIETE_CODE = "code";
    static final String PROPRIETE_ERREURS = "erreurs";

    @ExceptionHandler(ErreurMetier.class)
    ResponseEntity<ProblemDetail> erreurMetier(ErreurMetier ex, HttpServletRequest requete) {
        var probleme = probleme(ex.code(), ex.getMessage(), requete.getRequestURI());
        if (!ex.erreurs().isEmpty()) {
            probleme.setProperty(PROPRIETE_ERREURS, ex.erreurs());
        }
        var reponse = reponse(probleme);
        if (ex.reessayerDans() > 0) {
            return ResponseEntity.status(reponse.getStatusCode()).headers(reponse.getHeaders())
                    .header(HttpHeaders.RETRY_AFTER, Long.toString(ex.reessayerDans())).body(reponse.getBody());
        }
        return reponse;
    }

    /** Unicité violée malgré la vérification préalable (requêtes simultanées). */
    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<ProblemDetail> doublon(DuplicateKeyException ex, HttpServletRequest requete) {
        LOG.warn("Unicité violée sur {} {} : {}", requete.getMethod(), requete.getRequestURI(), ex.getMostSpecificCause().getMessage());
        return reponse(probleme(CodeErreur.VALEUR_DEJA_UTILISEE,
                "Une valeur unique est déjà utilisée. Rechargez les données et réessayez.", requete.getRequestURI()));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> erreurInattendue(Exception ex, HttpServletRequest requete) {
        LOG.error("Erreur inattendue sur {} {}", requete.getMethod(), requete.getRequestURI(), ex);
        return reponse(probleme(CodeErreur.ERREUR_INTERNE,
                "Une erreur inattendue est survenue. Réessayez plus tard.", requete.getRequestURI()));
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<ErreurChamp> erreurs = ex.getBindingResult().getFieldErrors().stream()
                .map(e -> new ErreurChamp(e.getField(), e.getDefaultMessage() == null ? "valeur invalide" : e.getDefaultMessage()))
                .sorted(Comparator.comparing(ErreurChamp::champ))
                .toList();
        var probleme = probleme(CodeErreur.VALIDATION_ECHOUEE,
                erreurs.size() == 1 ? "1 champ est invalide." : erreurs.size() + " champs sont invalides.",
                chemin(request));
        probleme.setProperty(PROPRIETE_ERREURS, erreurs);
        return new ResponseEntity<>(probleme, headers, probleme.getStatus());
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        // Le message du parseur peut exposer des noms de classes internes : on ne le renvoie pas.
        var probleme = probleme(CodeErreur.REQUETE_INVALIDE,
                "Le corps de la requête n'est pas un JSON valide pour cette opération.", chemin(request));
        return new ResponseEntity<>(probleme, headers, probleme.getStatus());
    }

    /**
     * Complète les Problem Details produits par Spring (405, 415, paramètres manquants…) avec un code.
     *
     * <p>Point d'accroche : {@code createResponseEntity}, et non {@code handleExceptionInternal}, car
     * Spring y appelle ce dernier avec un corps {@code null} et ne construit le {@code ProblemDetail}
     * qu'ensuite.
     */
    @Override
    protected ResponseEntity<Object> createResponseEntity(
            @Nullable Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        if (body instanceof ProblemDetail probleme
                && (probleme.getProperties() == null || !probleme.getProperties().containsKey(PROPRIETE_CODE))) {
            var code = CodeErreur.pourStatut(statusCode.value());
            probleme.setType(URI.create(code.typeUri()));
            probleme.setTitle(code.titre());
            probleme.setProperty(PROPRIETE_CODE, code.name());
            if (probleme.getInstance() == null) {
                probleme.setInstance(URI.create(chemin(request)));
            }
        }
        return super.createResponseEntity(body, headers, statusCode, request);
    }

    static ProblemDetail probleme(CodeErreur code, String detail, String chemin) {
        var probleme = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(code.statutHttp()), detail);
        probleme.setType(URI.create(code.typeUri()));
        probleme.setTitle(code.titre());
        probleme.setInstance(URI.create(chemin));
        probleme.setProperty(PROPRIETE_CODE, code.name());
        return probleme;
    }

    private static ResponseEntity<ProblemDetail> reponse(ProblemDetail probleme) {
        return ResponseEntity.status(probleme.getStatus()).body(probleme);
    }

    private static String chemin(WebRequest request) {
        // Format de getDescription(false) : "uri=/chemin".
        var description = request.getDescription(false);
        return description.startsWith("uri=") ? description.substring(4) : description;
    }
}
