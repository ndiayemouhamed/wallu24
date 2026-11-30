package sn.walloo.iam.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.CodeErreur;
import tools.jackson.databind.json.JsonMapper;

/**
 * Refus de la chaîne de sécurité (401, 403) au même format que le gestionnaire MVC :
 * Problem Details (RFC 9457) avec {@code code} stable (api/codes-erreur.md).
 * Le motif technique (jeton expiré, signature invalide…) n'est pas renvoyé.
 */
@Component
class ReponsesErreurSecurite implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final JsonMapper json;

    ReponsesErreurSecurite(JsonMapper json) {
        this.json = json;
    }

    @Override
    public void commence(HttpServletRequest requete, HttpServletResponse reponse, AuthenticationException e)
            throws IOException {
        reponse.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
        ecrire(requete, reponse, CodeErreur.NON_AUTHENTIFIE, "Un jeton d'accès valide est requis.");
    }

    @Override
    public void handle(HttpServletRequest requete, HttpServletResponse reponse, AccessDeniedException e)
            throws IOException {
        ecrire(requete, reponse, CodeErreur.ACCES_REFUSE, "Votre compte n'a pas la permission requise.");
    }

    private void ecrire(HttpServletRequest requete, HttpServletResponse reponse, CodeErreur code, String detail)
            throws IOException {
        var corps = new LinkedHashMap<String, Object>();
        corps.put("type", code.typeUri());
        corps.put("title", code.titre());
        corps.put("status", code.statutHttp());
        corps.put("detail", detail);
        corps.put("instance", requete.getRequestURI());
        corps.put("code", code.name());
        reponse.setStatus(code.statutHttp());
        reponse.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        reponse.setCharacterEncoding("UTF-8");
        reponse.getWriter().write(json.writeValueAsString(corps));
    }
}
