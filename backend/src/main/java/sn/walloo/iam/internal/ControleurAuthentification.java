package sn.walloo.iam.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.iam.internal.MessagesAuthentification.Jetons;
import sn.walloo.iam.internal.MessagesAuthentification.LoginRequete;
import sn.walloo.iam.internal.MessagesAuthentification.Moi;
import sn.walloo.iam.internal.MessagesAuthentification.RefreshRequete;

/** {@code /auth/login}, {@code /auth/refresh}, {@code /auth/logout}, {@code /me} (api/openapi.yaml). */
@RestController
class ControleurAuthentification {

    private final ServiceAuthentification service;

    ControleurAuthentification(ServiceAuthentification service) {
        this.service = service;
    }

    @PostMapping("/auth/login")
    Jetons login(@Valid @RequestBody LoginRequete requete, HttpServletRequest http) {
        return service.connecter(requete, http.getRemoteAddr(), http.getHeader("User-Agent"));
    }

    @PostMapping("/auth/refresh")
    Jetons refresh(@Valid @RequestBody RefreshRequete requete) {
        return service.rafraichir(requete.refreshToken());
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@Valid @RequestBody RefreshRequete requete) {
        service.deconnecter(requete.refreshToken());
    }

    @GetMapping("/me")
    Moi moi(@AuthenticationPrincipal Jwt jeton) {
        return service.moi(UUID.fromString(jeton.getSubject()));
    }
}
