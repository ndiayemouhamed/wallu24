package sn.walloo.common.api;

import java.util.List;
import java.util.Objects;

/**
 * Erreur attendue, traduite en Problem Details avec son {@link CodeErreur}.
 * À lever par les modules pour toute erreur destinée au client ; le message
 * ({@code detail}) est affiché tel quel, il ne doit contenir aucune donnée sensible.
 */
public class ErreurMetier extends RuntimeException {

    private final CodeErreur code;
    private final transient List<ErreurChamp> erreurs;
    /** Secondes à attendre avant de réessayer (en-tête {@code Retry-After}) ; 0 si sans objet. */
    private final long reessayerDans;

    public ErreurMetier(CodeErreur code, String detail) {
        this(code, detail, List.of());
    }

    public ErreurMetier(CodeErreur code, String detail, List<ErreurChamp> erreurs) {
        this(code, detail, erreurs, 0);
    }

    private ErreurMetier(CodeErreur code, String detail, List<ErreurChamp> erreurs, long reessayerDans) {
        super(detail);
        this.code = Objects.requireNonNull(code, "code");
        this.erreurs = List.copyOf(erreurs);
        this.reessayerDans = reessayerDans;
    }

    /** {@code 429 TROP_DE_REQUETES} avec l'en-tête {@code Retry-After}. */
    public static ErreurMetier tropDeRequetes(String detail, long secondes) {
        return new ErreurMetier(CodeErreur.TROP_DE_REQUETES, detail, List.of(), Math.max(1, secondes));
    }

    /** Raccourci pour une erreur portant sur un seul champ. */
    public static ErreurMetier surChamp(CodeErreur code, String detail, String champ, String message) {
        return new ErreurMetier(code, detail, List.of(new ErreurChamp(champ, message)));
    }

    public CodeErreur code() {
        return code;
    }

    public List<ErreurChamp> erreurs() {
        return erreurs;
    }

    public long reessayerDans() {
        return reessayerDans;
    }
}
