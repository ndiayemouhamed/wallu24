package sn.walloo.common.api;

import java.util.Objects;

/** Détail d'une erreur sur un champ : chemin du champ (ex. {@code vehicule.puissanceFiscaleCv}) et message. */
public record ErreurChamp(String champ, String message) {

    public ErreurChamp {
        Objects.requireNonNull(champ, "champ");
        Objects.requireNonNull(message, "message");
    }
}
