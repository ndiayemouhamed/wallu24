package sn.walloo.support;

import java.util.concurrent.ThreadLocalRandom;

/** Plaques et numéros de châssis aléatoires, au format accepté par l'API (« DK 123 AB », VIN de 17 caractères). */
public final class Plaques {

    private static final String LETTRES = "ABCDEFGHJKLMNPRSTUVWXYZ";
    private static final String VIN = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";

    private Plaques() {}

    /** « DK 427 MX » : région donnée, chiffres et série tirés au hasard. */
    public static String aleatoire(String region) {
        var r = ThreadLocalRandom.current();
        return "%s %03d %c%c".formatted(region, r.nextInt(1_000), LETTRES.charAt(r.nextInt(LETTRES.length())),
                LETTRES.charAt(r.nextInt(LETTRES.length())));
    }

    /** Ancien format « KL 4271 MX » : code de ville donné, 4 chiffres et série tirés au hasard. */
    public static String ancienne(String ville) {
        var r = ThreadLocalRandom.current();
        return "%s %04d %c%c".formatted(ville, r.nextInt(10_000), LETTRES.charAt(r.nextInt(LETTRES.length())),
                LETTRES.charAt(r.nextInt(LETTRES.length())));
    }

    public static String aleatoire() {
        return aleatoire("DK");
    }

    /** Numéro de châssis (VIN) de 17 caractères, sans I, O ni Q. */
    public static String chassis() {
        var r = ThreadLocalRandom.current();
        var sb = new StringBuilder(17);
        for (int i = 0; i < 17; i++) sb.append(VIN.charAt(r.nextInt(VIN.length())));
        return sb.toString();
    }
}
