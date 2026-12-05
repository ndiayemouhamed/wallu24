package sn.walloo.pricing.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import sn.walloo.pricing.internal.ContenuTarif.FraisTarif;
import sn.walloo.pricing.internal.ContenuTarif.PlageRc;
import sn.walloo.pricing.internal.ContenuTarif.TrancheMoto;
import tools.jackson.databind.JsonNode;

/** Corps des requêtes et réponses de /tarifs (BO-T3 à BO-T5 ; schémas de api/openapi.yaml). */
final class MessagesTarifs {

    private MessagesTarifs() {}

    record CompagnieTarifs(String compagnie, Integer numeroPublie, Instant publieLe, UUID brouillonId) {}

    record NouvelleVersion(UUID depuis, @Size(max = 500) String commentaire) {}

    record Differences(int rc, int regles, int frais, List<String> details) {}

    record Comparaison(String categorie, String vehicule, Long primeActuelle, Long primeNouvelle, Long ecart,
                       BigDecimal ecartPourcent) {}

    /** @param ecartMaxPourcent plus grand écart en valeur absolue, ou {@code null} sans version publiée */
    record Controle(Instant effectueLe, List<String> bloquants, List<Comparaison> comparaisons, BigDecimal ecartMaxPourcent,
                    boolean confirmationRequise) {}

    record VersionResume(UUID id, String compagnie, int numero, String statut, String commentaire, String creePar,
                         Instant creeLe, String publiePar, Instant publieLe, Differences differences) {}

    /** @param controle dernier contrôle, s'il porte sur le contenu actuel ; sinon {@code null} */
    record Version(UUID id, String compagnie, int numero, String statut, String commentaire, String creePar,
                   Instant creeLe, String publiePar, Instant publieLe, Differences differences, List<PlageRc> rc,
                   List<JsonNode> regles, List<FraisTarif> frais, List<TrancheMoto> rcMoto, Controle controle, int version) {}

    record VersionModification(
            @Size(max = 500) String commentaire,
            @NotNull @Size(max = 2000) List<@NotNull @Valid PlageRc> rc,
            @NotNull @Size(max = 200) List<@NotNull JsonNode> regles,
            @NotNull @Size(max = 30) List<@NotNull @Valid FraisTarif> frais,
            /** Barème RC moto (catégorie 5) ; absent = celui du brouillon est gardé. */
            @Size(max = 200) List<@NotNull @Valid TrancheMoto> rcMoto,
            @NotNull @PositiveOrZero Integer version) {}

    record Publication(boolean confirmerEcart, @NotNull @PositiveOrZero Integer version) {}
}
