package sn.walloo.pricing.internal;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.internal.CalculPrime.BaseFrais;
import sn.walloo.pricing.internal.CalculPrime.ParametreFrais;
import sn.walloo.pricing.internal.CalculPrime.Regle;
import sn.walloo.pricing.internal.CalculPrime.TypeFrais;
import tools.jackson.databind.JsonNode;

/**
 * Contenu d'une version de tarif (BO-T3 à BO-T5) : barème RC en plages de puissance, règles des
 * autres garanties (format de regles_garanties.json) et taxes et frais, dans l'ordre de calcul.
 * Calculs purs : validation de forme, contrôles avant publication, prime d'un véhicule test.
 */
record ContenuTarif(List<PlageRc> rc, List<JsonNode> regles, List<FraisTarif> frais) {

    /** Bornes incluses ; {@code a} au plus {@value BaremesRc#PUISSANCE_MAX_BAREME} CV. */
    record PlageRc(String categorie, Energie energie, boolean remorque, int de, int a, long montant) {}

    /** {@code tauxPourcent} (texte décimal) et {@code base} pour un TAUX ; {@code montant} pour un MONTANT. */
    record FraisTarif(int ordre, String code, String libelle, String type, String tauxPourcent, String base, Long montant) {}

    static final String CATEGORIE = "^CAT[1-5]$";
    static final int CV_MAX = BaremesRc.PUISSANCE_MAX_BAREME;

    ContenuTarif {
        rc = List.copyOf(rc);
        regles = List.copyOf(regles);
        frais = List.copyOf(frais);
    }

    // ---------- Forme (refus immédiat à l'enregistrement d'un brouillon) ----------

    /** Erreurs de forme, avec le chemin de l'élément fautif (rc[3], regles[0], frais[1]). */
    List<ErreurChamp> erreursDeForme() {
        var e = new ArrayList<ErreurChamp>();
        for (int i = 0; i < rc.size(); i++) {
            var p = rc.get(i);
            var champ = "rc[" + i + "]";
            if (p.categorie() == null || !p.categorie().matches(CATEGORIE)) {
                e.add(new ErreurChamp(champ, "catégorie attendue de CAT1 à CAT5"));
            }
            if (p.energie() == null) {
                e.add(new ErreurChamp(champ, "énergie absente"));
            }
            if (p.de() < 1 || p.a() > CV_MAX || p.a() < p.de()) {
                e.add(new ErreurChamp(champ, "plage de puissance invalide (" + p.de() + " à " + p.a() + " CV, entre 1 et " + CV_MAX + ")"));
            }
            if (p.montant() <= 0) {
                e.add(new ErreurChamp(champ, "la prime doit être positive"));
            }
        }
        var cles = new HashSet<String>();
        for (int i = 0; i < regles.size(); i++) {
            try {
                var r = LecteurReglesGaranties.regle(regles.get(i));
                if (!cles.add(r.categorie() + "/" + r.garantie())) {
                    e.add(new ErreurChamp("regles[" + i + "]", "règle en double pour " + r.categorie() + "/" + r.garantie()));
                }
            } catch (IllegalArgumentException ex) {
                e.add(new ErreurChamp("regles[" + i + "]", ex.getMessage()));
            }
        }
        var codes = new HashSet<String>();
        var ordres = new HashSet<Integer>();
        for (int i = 0; i < frais.size(); i++) {
            var f = frais.get(i);
            var champ = "frais[" + i + "]";
            if (f.code() == null || !f.code().matches("^[A-Z][A-Z0-9_]{0,29}$")) {
                e.add(new ErreurChamp(champ, "code en majuscules (ex. FGA)"));
            } else if (!codes.add(f.code())) {
                e.add(new ErreurChamp(champ, "code en double : " + f.code()));
            }
            if (f.ordre() < 1 || !ordres.add(f.ordre())) {
                e.add(new ErreurChamp(champ, "ordre absent ou en double"));
            }
            if (f.libelle() == null || f.libelle().isBlank() || f.libelle().length() > 100) {
                e.add(new ErreurChamp(champ, "libellé obligatoire (100 caractères au plus)"));
            }
            try {
                parametre(f);
            } catch (IllegalArgumentException ex) {
                e.add(new ErreurChamp(champ, ex.getMessage()));
            }
        }
        return e;
    }

    // ---------- Contrôles bloquants avant publication (C11) ----------

    /**
     * Plages continues de 1 à {@value #CV_MAX} CV sans chevauchement pour chaque groupe (catégorie,
     * énergie, remorque) ; toutes les énergies sans remorque pour chaque catégorie ; catégories de la
     * version publiée toujours présentes.
     */
    List<String> anomalies(Set<String> categoriesPubliees) {
        var a = new ArrayList<String>();
        if (rc.isEmpty()) {
            a.add("Le barème RC est vide.");
        }
        var groupes = new TreeMap<String, List<PlageRc>>();
        for (var p : rc) {
            groupes.computeIfAbsent(p.categorie() + " · " + p.energie() + (p.remorque() ? " · avec remorque" : ""),
                    k -> new ArrayList<>()).add(p);
        }
        groupes.forEach((groupe, plages) -> {
            var triees = plages.stream().sorted(Comparator.comparingInt(PlageRc::de)).toList();
            int attendu = 1;
            for (var p : triees) {
                if (p.de() < attendu) {
                    a.add(groupe + " : plages qui se chevauchent à " + p.de() + " CV.");
                } else if (p.de() > attendu) {
                    a.add(groupe + " : aucune prime de " + attendu + " à " + (p.de() - 1) + " CV.");
                }
                attendu = Math.max(attendu, p.a() + 1);
            }
            if (attendu <= CV_MAX) {
                a.add(groupe + " : aucune prime de " + attendu + " à " + CV_MAX + " CV.");
            }
        });
        for (var categorie : categories()) {
            for (var energie : Energie.values()) {
                if (rc.stream().noneMatch(p -> p.categorie().equals(categorie) && p.energie() == energie && !p.remorque())) {
                    a.add(categorie + " : aucune prime pour l'énergie " + energie + ".");
                }
            }
        }
        for (var categorie : categoriesPubliees) {
            if (!categories().contains(categorie)) {
                a.add(categorie + " : catégorie présente dans la version publiée mais absente de celle-ci.");
            }
        }
        return a;
    }

    Set<String> categories() {
        var s = new java.util.TreeSet<String>();
        rc.forEach(p -> s.add(p.categorie()));
        return s;
    }

    // ---------- Calcul (simulation de contrôle) ----------

    /** Prime annuelle RC, ou {@code null} sans plage ; au-delà de 50 CV, celle de 50 CV (T4). */
    Long primeRc(String categorie, Energie energie, int cv, boolean remorque) {
        var puissance = Math.min(cv, CV_MAX);
        return rc.stream().filter(p -> p.categorie().equals(categorie) && p.energie() == energie && p.remorque() == remorque
                && puissance >= p.de() && puissance <= p.a()).map(PlageRc::montant).findFirst().orElse(null);
    }

    Map<String, Regle> reglesParCle() {
        var m = new HashMap<String, Regle>();
        for (var n : regles) {
            var r = LecteurReglesGaranties.regle(n);
            m.put(r.categorie() + "/" + r.garantie(), r);
        }
        return m;
    }

    List<ParametreFrais> parametresFrais() {
        return frais.stream().sorted(Comparator.comparingInt(FraisTarif::ordre)).map(ContenuTarif::parametre).toList();
    }

    static ParametreFrais parametre(FraisTarif f) {
        return switch (f.type() == null ? "" : f.type()) {
            case "MONTANT" -> {
                if (f.montant() == null || f.montant() < 0 || f.tauxPourcent() != null || f.base() != null) {
                    throw new IllegalArgumentException("montant entier positif attendu, sans taux ni base");
                }
                yield new ParametreFrais(f.code(), f.libelle(), TypeFrais.MONTANT, null, null, f.montant());
            }
            case "TAUX" -> {
                BigDecimal taux;
                try {
                    taux = new BigDecimal(f.tauxPourcent() == null ? "" : f.tauxPourcent().strip().replace(',', '.'));
                } catch (NumberFormatException ex) {
                    throw new IllegalArgumentException("taux en pourcentage attendu (ex. 2.5)");
                }
                if (taux.signum() < 0 || taux.compareTo(BigDecimal.valueOf(100)) > 0 || taux.scale() > 4) {
                    throw new IllegalArgumentException("taux entre 0 et 100, 4 décimales au plus");
                }
                if (f.base() == null || !List.of("RC", "GARANTIES", "CUMUL").contains(f.base()) || f.montant() != null) {
                    throw new IllegalArgumentException("base RC, GARANTIES ou CUMUL attendue, sans montant");
                }
                yield new ParametreFrais(f.code(), f.libelle(), TypeFrais.TAUX, taux, BaseFrais.valueOf(f.base()), null);
            }
            default -> throw new IllegalArgumentException("type MONTANT ou TAUX attendu");
        };
    }

    /** Barème RC des lignes par puissance (format de pricing.tarif_rc), pour la publication. */
    List<LecteurBaremesRc.Ligne> lignesRc(String compagnie, String source) {
        var lignes = new ArrayList<LecteurBaremesRc.Ligne>();
        for (var p : rc) {
            for (int cv = p.de(); cv <= p.a(); cv++) {
                lignes.add(new LecteurBaremesRc.Ligne(compagnie, p.categorie(), p.energie(), cv, p.remorque(), (int) p.montant(), source));
            }
        }
        return lignes;
    }

    /** Regroupe des lignes par puissance en plages de même prime (lecture de pricing.tarif_rc). */
    static List<PlageRc> enPlages(List<LecteurBaremesRc.Ligne> lignes) {
        var triees = lignes.stream().sorted(Comparator.comparing(LecteurBaremesRc.Ligne::categorie)
                .thenComparing(LecteurBaremesRc.Ligne::energie).thenComparing(LecteurBaremesRc.Ligne::remorque)
                .thenComparingInt(LecteurBaremesRc.Ligne::puissanceCv)).toList();
        var plages = new ArrayList<PlageRc>();
        PlageRc courante = null;
        for (var l : triees) {
            if (courante != null && courante.categorie().equals(l.categorie()) && courante.energie() == l.energie()
                    && courante.remorque() == l.remorque() && courante.a() + 1 == l.puissanceCv() && courante.montant() == l.montant()) {
                courante = new PlageRc(courante.categorie(), courante.energie(), courante.remorque(), courante.de(), l.puissanceCv(), courante.montant());
            } else {
                if (courante != null) {
                    plages.add(courante);
                }
                courante = new PlageRc(l.categorie(), l.energie(), l.remorque(), l.puissanceCv(), l.puissanceCv(), l.montant());
            }
        }
        if (courante != null) {
            plages.add(courante);
        }
        return plages;
    }
}
