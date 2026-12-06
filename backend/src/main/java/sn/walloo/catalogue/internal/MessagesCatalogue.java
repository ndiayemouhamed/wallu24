package sn.walloo.catalogue.internal;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Corps des requêtes et réponses de /catalogue (back office, BO-T2 ; schémas de api/openapi.yaml). */
final class MessagesCatalogue {

    static final String E164 = "^\\+[1-9][0-9]{7,14}$";
    static final String MESSAGE_E164 = "doit être au format international (+221...)";

    private MessagesCatalogue() {}

    // ---------- Compagnies ----------

    /** CompagnieCreation : le code est fixé une fois pour toutes. */
    record CompagnieCreation(
            @NotBlank @Pattern(regexp = "^[A-Z][A-Z0-9]{1,19}$", message = "majuscules et chiffres, 2 à 20 caractères") String code,
            @NotBlank @Size(min = 2, max = 100) String nom,
            @Size(max = 200) String adresse,
            @Size(max = 100) String contactNom,
            @Pattern(regexp = E164, message = MESSAGE_E164) String telephone,
            @Email @Size(max = 254) String email,
            @Size(max = 50) String registreCommerce) {}

    record CompagnieModification(
            @NotBlank @Size(min = 2, max = 100) String nom,
            @Size(max = 200) String adresse,
            @Size(max = 100) String contactNom,
            @Pattern(regexp = E164, message = MESSAGE_E164) String telephone,
            @Email @Size(max = 254) String email,
            @Size(max = 50) String registreCommerce,
            @NotNull Boolean actif,
            @NotNull @PositiveOrZero Integer version) {}

    /** @param logo chemin du logo ou {@code null} */
    record CompagnieAdmin(String code, String nom, String adresse, String contactNom, String telephone, String email,
                          String registreCommerce, boolean actif, String logo, int nombreProduitsActifs, int version) {}

    // ---------- Catalogue générique ----------

    record SousBrancheAdmin(int id, int code, String categorie, String libelle, String description, String slogan,
                            boolean actif, int version, String titreApplication, String sousTitreApplication) {}

    record GarantieAdmin(String code, String libelle, String description, boolean obligatoire, boolean actif, int version) {}

    record BrancheAdmin(int id, int code, String type, String libelle, String description, String slogan, boolean actif,
                        int version, List<SousBrancheAdmin> sousBranches, List<GarantieAdmin> garanties) {}

    /** BrancheModification et SousBrancheModification. */
    record LibellesModification(
            @NotBlank @Size(min = 2, max = 200) String libelle,
            @Size(max = 500) String description,
            @Size(max = 200) String slogan,
            @NotNull Boolean actif,
            @NotNull @PositiveOrZero Integer version) {}

    /** Catégorie (sous-branche) : libellés, plus le titre et le sous-titre affichés dans l'application mobile. */
    record SousBrancheModification(
            @NotBlank @Size(min = 2, max = 200) String libelle,
            @Size(max = 500) String description,
            @Size(max = 200) String slogan,
            @Size(max = 60) String titreApplication,
            @Size(max = 100) String sousTitreApplication,
            @NotNull Boolean actif,
            @NotNull @PositiveOrZero Integer version) {}

    record GarantieModification(
            @NotBlank @Size(min = 2, max = 100) String libelle,
            @Size(max = 1000) String description,
            @NotNull Boolean actif,
            @NotNull @PositiveOrZero Integer version) {}

    // ---------- Produits ----------

    record ProduitCreation(@NotBlank String compagnie, @NotNull Integer brancheId) {}

    record ProduitResume(String code, String compagnie, String compagnieNom, int brancheId, String brancheType,
                         String brancheLibelle, String libelle, boolean actif, int nombreGaranties, int nombreCategories) {}

    /** @param bareme la compagnie a un barème RC pour cette catégorie */
    record CategorieProduit(String categorie, String libelle, boolean proposee, boolean bareme) {}

    record GarantieProduit(String code, String libelle, boolean obligatoire, boolean accordee) {}

    record Produit(String code, String compagnie, String compagnieNom, int brancheId, String brancheType,
                   String brancheLibelle, String libelle, String description, String slogan, boolean actif, int version,
                   List<CategorieProduit> categories, List<GarantieProduit> garanties) {}

    record ProduitModification(
            @Size(max = 200) String libelle,
            @Size(max = 500) String description,
            @Size(max = 200) String slogan,
            @NotNull Boolean actif,
            @NotNull List<@NotBlank String> categories,
            @NotNull List<@NotBlank String> garanties,
            @NotNull @PositiveOrZero Integer version) {}
}
