package sn.walloo.common.api;

/** Fichier de référence illisible : source, et position de l'erreur quand l'analyseur la donne. */
public class JsoncInvalideException extends RuntimeException {

    private final String source;

    public JsoncInvalideException(String source, String message, Throwable cause) {
        super(source + " : " + message, cause);
        this.source = source;
    }

    public String source() {
        return source;
    }
}
