package sn.walloo.simulation.internal;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.Horloge;
import tools.jackson.databind.json.JsonMapper;

/**
 * Limite {@code POST /simulations/auto} à N requêtes par minute et par adresse IP (S1, 10 par défaut),
 * et {@code POST /simulations/carte-grise/lecture} (lecture payante à l'appel) à M lectures par minute
 * (5 par défaut), sur une fenêtre glissante. Au-delà : {@code 429 TROP_DE_REQUETES} avec {@code Retry-After}.
 *
 * <p>En mémoire, par instance : suffisant pour ce lot (une instance). L'adresse est celle de la
 * connexion ; derrière un proxy, configurer {@code server.forward-headers-strategy} pour qu'elle
 * soit la vraie adresse du client.
 */
@Component
class LimiteurSimulations extends OncePerRequestFilter {

    static final String CHEMIN = "/simulations/auto";
    static final String CHEMIN_LECTURE = "/simulations/carte-grise/lecture";
    private static final Duration FENETRE = Duration.ofMinutes(1);
    private static final int ADRESSES_MAX = 100_000;

    private final int limite;
    private final int limiteLectures;
    private final Horloge horloge;
    private final JsonMapper json;
    /** Instants des dernières requêtes par adresse ; les plus anciennes adresses sont oubliées au-delà du maximum. */
    private final Map<String, Deque<Long>> requetes = new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Deque<Long>> plusAncienne) {
            return size() > ADRESSES_MAX;
        }
    };

    LimiteurSimulations(@Value("${walloo.simulation.requetes-par-minute:10}") int limite,
                        @Value("${walloo.lecture-carte-grise.lectures-par-minute:5}") int limiteLectures,
                        Horloge horloge, JsonMapper json) {
        this.limite = limite;
        this.limiteLectures = limiteLectures;
        this.horloge = horloge;
        this.json = json;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest requete) {
        return !("POST".equals(requete.getMethod())
                && (CHEMIN.equals(requete.getRequestURI()) || CHEMIN_LECTURE.equals(requete.getRequestURI())));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest requete, HttpServletResponse reponse, FilterChain chaine)
            throws ServletException, IOException {
        var lecture = CHEMIN_LECTURE.equals(requete.getRequestURI());
        var attente = lecture
                ? enregistrer(CHEMIN_LECTURE + " " + requete.getRemoteAddr(), horloge.maintenant().toEpochMilli(), limiteLectures)
                : enregistrer(requete.getRemoteAddr(), horloge.maintenant().toEpochMilli());
        if (attente > 0) {
            refuser(requete, reponse, attente);
            return;
        }
        chaine.doFilter(requete, reponse);
    }

    /** Renvoie 0 si la requête est admise, sinon le nombre de secondes à attendre. */
    synchronized long enregistrer(String adresse, long maintenantMs) {
        return enregistrer(adresse, maintenantMs, limite);
    }

    /** Idem avec une limite donnée ; la clé distingue les chemins (« chemin adresse »). */
    synchronized long enregistrer(String cle, long maintenantMs, int max) {
        var instants = requetes.computeIfAbsent(cle, a -> new ArrayDeque<>());
        var debutFenetre = maintenantMs - FENETRE.toMillis();
        while (!instants.isEmpty() && instants.peekFirst() <= debutFenetre) {
            instants.pollFirst();
        }
        if (instants.size() >= max) {
            var liberation = instants.peekFirst() + FENETRE.toMillis();
            return Math.max(1, (liberation - maintenantMs + 999) / 1000);
        }
        instants.addLast(maintenantMs);
        return 0;
    }

    synchronized void reinitialiser() {
        requetes.clear();
    }

    private void refuser(HttpServletRequest requete, HttpServletResponse reponse, long attente) throws IOException {
        var code = CodeErreur.TROP_DE_REQUETES;
        var corps = new LinkedHashMap<String, Object>();
        corps.put("type", code.typeUri());
        corps.put("title", code.titre());
        corps.put("status", code.statutHttp());
        var quoi = CHEMIN_LECTURE.equals(requete.getRequestURI()) ? "lectures de carte grise" : "simulations";
        corps.put("detail", "Trop de " + quoi + " depuis cette adresse. Réessayez dans " + attente + " s.");
        corps.put("instance", requete.getRequestURI());
        corps.put("code", code.name());
        reponse.setStatus(code.statutHttp());
        reponse.setHeader("Retry-After", Long.toString(attente));
        reponse.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        reponse.setCharacterEncoding("UTF-8");
        reponse.getWriter().write(json.writeValueAsString(corps));
    }
}
