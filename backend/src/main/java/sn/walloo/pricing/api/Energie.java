package sn.walloo.pricing.api;

/** Énergie du véhicule (contrat : schéma Energie) et libellé correspondant dans les barèmes RC. */
public enum Energie {
    ESSENCE("ESSENCE"),
    DIESEL("DIESEL"),
    HYBRIDE_ESSENCE("ESSENCE/ELECT"),
    HYBRIDE_DIESEL("DIESEL/ELECT"),
    ELECTRIQUE("100% ELECT");

    private final String libelleBareme;

    Energie(String libelleBareme) {
        this.libelleBareme = libelleBareme;
    }

    public String libelleBareme() {
        return libelleBareme;
    }

    /** Énergie d'un libellé de barème (« ESSENCE/ELECT »…), ou {@code null} si inconnu. */
    public static Energie depuisBareme(String libelle) {
        for (var e : values()) {
            if (e.libelleBareme.equals(libelle)) {
                return e;
            }
        }
        return null;
    }
}
