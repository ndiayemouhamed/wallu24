package sn.walloo.souscription.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.Parametres;
import sn.walloo.iam.api.Comptes;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.organisation.api.FraisOperation;
import sn.walloo.souscription.internal.MessagesSouscription.TypePiece;

/**
 * Paramètres de la souscription (BO-T6) : frais d'opération par défaut, moyens de paiement
 * autorisés, durées des devis ({@code /parametres/souscription}, administrateur plateforme) et
 * pièces exigées par produit ({@code /catalogue/produits/{code}/pieces-requises}, permission 38ms).
 * Les taux propres à un opérateur restent sur {@code /operateurs/{id}/frais-operation}.
 */
@RestController
class ParametresSouscription {

    static final List<String> MOYENS = List.of("WAVE", "ORANGE_MONEY", "FREE_MONEY", "CARTE");
    static final List<String> PERMISSIONS_LECTURE = List.of("36a", "36mr", "38ms", "48ac");
    static final String PERMISSION_PIECES = "38ms";

    record Saisie(
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") @Digits(integer = 3, fraction = 2) BigDecimal fraisOperationDefaut,
            @NotNull @Min(5) @Max(1440) Integer validiteDevisMinutes,
            @NotNull @Min(1) @Max(90) Integer conservationDevisJours,
            @NotNull List<@NotNull String> moyensPaiement) {}

    record Vue(BigDecimal fraisOperationDefaut, int validiteDevisMinutes, int conservationDevisJours,
               List<String> moyensPaiement, Instant modifieLe, String modifiePar) {}

    record Pieces(String produit, List<TypePiece> pieces) {}

    record PiecesSaisie(@NotNull List<@NotNull TypePiece> pieces) {}

    private final Parametres parametres;
    private final FraisOperation fraisOperation;
    private final ServiceDevis devis;
    private final UtilisateurCourant utilisateurs;
    private final Comptes comptes;
    private final JournalAudit journal;

    ParametresSouscription(Parametres parametres, FraisOperation fraisOperation, ServiceDevis devis,
                           UtilisateurCourant utilisateurs, Comptes comptes, JournalAudit journal) {
        this.parametres = parametres;
        this.fraisOperation = fraisOperation;
        this.devis = devis;
        this.utilisateurs = utilisateurs;
        this.comptes = comptes;
        this.journal = journal;
    }

    @GetMapping("/parametres/souscription")
    @Transactional(readOnly = true)
    Vue lire() {
        exigerLecture();
        return vue();
    }

    @PutMapping("/parametres/souscription")
    @Transactional
    Vue modifier(@Valid @RequestBody Saisie s) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale()) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Seul un administrateur plateforme modifie ces paramètres.");
        }
        var moyens = new LinkedHashSet<String>(s.moyensPaiement());
        if (moyens.isEmpty() || !MOYENS.containsAll(moyens)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Choisissez au moins un moyen de paiement connu.",
                    "moyensPaiement", "valeurs possibles : " + String.join(", ", MOYENS));
        }
        var avant = vue();
        var ordonnes = MOYENS.stream().filter(moyens::contains).toList();
        parametres.ecrire(Parametres.FRAIS_OPERATION_DEFAUT, s.fraisOperationDefaut().setScale(2, RoundingMode.UNNECESSARY).toPlainString(), u.compteId());
        parametres.ecrire(Parametres.VALIDITE_DEVIS_MINUTES, String.valueOf(s.validiteDevisMinutes()), u.compteId());
        parametres.ecrire(Parametres.CONSERVATION_DEVIS_JOURS, String.valueOf(s.conservationDevisJours()), u.compteId());
        parametres.ecrire(Parametres.MOYENS_PAIEMENT, String.join(",", ordonnes), u.compteId());
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.PARAMETRES_MODIFIES").parActeur(u.compteId(), u.operateurId())
                .avecDetails(Map.of("avant", resume(avant), "apres", resume(vue()))));
        return vue();
    }

    @GetMapping("/catalogue/produits/{code}/pieces-requises")
    @Transactional(readOnly = true)
    Pieces pieces(@PathVariable String code) {
        exigerLecture();
        return new Pieces(code, devis.piecesRequisesProduit(code));
    }

    @PutMapping("/catalogue/produits/{code}/pieces-requises")
    @Transactional
    Pieces modifierPieces(@PathVariable String code, @Valid @RequestBody PiecesSaisie s) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(PERMISSION_PIECES)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas modifier les pièces exigées.");
        }
        if (!code.matches("^[A-Z][A-Z0-9]{1,19}-[A-Z]{2,20}$")) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Produit introuvable.");
        }
        var types = new ArrayList<String>();
        for (var t : TypePiece.values()) {
            if (s.pieces().contains(t)) {
                types.add(t.name());
            }
        }
        parametres.ecrire(Parametres.PREFIXE_PIECES + code, String.join(",", types), u.compteId());
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.PIECES_MODIFIEES").parActeur(u.compteId(), u.operateurId())
                .surCible("produit", code).avecDetails(Map.of("pieces", String.join(",", types))));
        return new Pieces(code, devis.piecesRequisesProduit(code));
    }

    private Vue vue() {
        var derniere = parametres.lire(Parametres.MOYENS_PAIEMENT);
        var moyens = parametres.texte(Parametres.MOYENS_PAIEMENT, String.join(",", MOYENS));
        return new Vue(fraisOperation.tauxPour(null), (int) devis.validite().toMinutes(), (int) devis.conservation().toDays(),
                MOYENS.stream().filter(m -> List.of(moyens.split(",")).contains(m)).toList(),
                derniere.map(Parametres.Valeur::modifieLe).orElse(null),
                derniere.flatMap(v -> comptes.nom(v.modifiePar())).orElse(null));
    }

    private static String resume(Vue v) {
        return v.fraisOperationDefaut().toPlainString() + " % ; devis " + v.validiteDevisMinutes() + " min, conservés "
                + v.conservationDevisJours() + " j ; " + String.join(",", v.moyensPaiement());
    }

    private Utilisateur exigerLecture() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && PERMISSIONS_LECTURE.stream().noneMatch(u::aPermission)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte n'a pas accès à ces paramètres.");
        }
        return u;
    }
}
