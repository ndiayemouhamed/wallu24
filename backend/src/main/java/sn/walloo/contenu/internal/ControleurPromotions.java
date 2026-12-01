package sn.walloo.contenu.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.net.URI;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.StockageObjets;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;

/**
 * Promotions de l'accueil (BO-T11). Lecture publique des promotions en cours ; gestion dans le back
 * office avec la permission {@value #PERMISSION} « Gérer les promotions ». Une promotion expirée
 * disparaît de l'accueil sans intervention.
 */
@RestController
class ControleurPromotions {

    static final String PERMISSION = "42gp";
    static final int TAILLE_MAX_IMAGE = 1024 * 1024;
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};

    /** Vue publique (application mobile). */
    record PromotionPublique(UUID id, String titre, String texte, String compagnie, String lien, String image) {}

    record Promotion(UUID id, String titre, String texte, String compagnie, String lien, LocalDate debut, LocalDate fin,
                     int ordre, boolean actif, boolean enCours, String image, int version, Instant modifieLe) {}

    record Saisie(@NotBlank @Size(min = 2, max = 80) String titre, @Size(max = 200) String texte,
                  @Pattern(regexp = "^[A-Z][A-Z0-9]{1,19}$") String compagnie,
                  @Pattern(regexp = "^(SIMULATION|AUCUN)$") String lien,
                  @NotNull LocalDate debut, @NotNull LocalDate fin, @NotNull @Positive Integer ordre, @NotNull Boolean actif,
                  @PositiveOrZero Integer version) {}

    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final StockageObjets stockage;
    private final Horloge horloge;
    private final JournalAudit journal;

    ControleurPromotions(JdbcClient jdbc, UtilisateurCourant utilisateurs, StockageObjets stockage, Horloge horloge, JournalAudit journal) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.stockage = stockage;
        this.horloge = horloge;
        this.journal = journal;
    }

    // ---------- Public ----------

    @GetMapping("/promotions")
    @Transactional(readOnly = true)
    ResponseEntity<List<PromotionPublique>> enCours() {
        var liste = jdbc.sql("""
                SELECT id, titre, texte, compagnie_code, lien, image_cle FROM contenu.promotion
                WHERE actif AND debut <= :j AND fin >= :j ORDER BY ordre, debut DESC
                """).param("j", horloge.aujourdhui()).query((rs, n) -> {
                    var id = rs.getObject("id", UUID.class);
                    return new PromotionPublique(id, rs.getString("titre"), rs.getString("texte"), rs.getString("compagnie_code"),
                            rs.getString("lien"), rs.getString("image_cle") == null ? null : "/promotions/" + id + "/image");
                }).list();
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(5)).cachePublic()).body(liste);
    }

    @GetMapping("/promotions/{id}/image")
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> image(@PathVariable UUID id) {
        var ligne = jdbc.sql("SELECT image_cle, image_type FROM contenu.promotion WHERE id = :id AND image_cle IS NOT NULL")
                .param("id", id).query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Aucune image."));
        var objet = stockage.lire(ligne[0]).orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Aucune image."));
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(ligne[1])).cacheControl(CacheControl.maxAge(java.time.Duration.ofHours(1)))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline").body(objet.contenu());
    }

    // ---------- Back office ----------

    @GetMapping("/contenus/promotions")
    @Transactional(readOnly = true)
    List<Promotion> lister() {
        exiger();
        return jdbc.sql(SELECT + " ORDER BY (fin >= :j) DESC, ordre, debut DESC").param("j", horloge.aujourdhui()).query(this::promotion).list();
    }

    @PostMapping("/contenus/promotions")
    @Transactional
    ResponseEntity<Promotion> creer(@Valid @RequestBody Saisie s) {
        var u = exiger();
        valider(s);
        var id = UUID.randomUUID();
        var m = utc(horloge.maintenant());
        jdbc.sql("""
                INSERT INTO contenu.promotion (id, titre, texte, compagnie_code, lien, debut, fin, ordre, actif, cree_le, modifie_le)
                VALUES (:id, :t, :x, :c, :l, :d, :f, :o, :a, :m, :m)
                """).param("id", id).param("t", s.titre().strip()).param("x", vide(s.texte())).param("c", s.compagnie())
                .param("l", s.lien() == null ? "SIMULATION" : s.lien()).param("d", s.debut()).param("f", s.fin()).param("o", s.ordre())
                .param("a", s.actif()).param("m", m).update();
        auditer(u, "CONTENU.PROMOTION_CREEE", id, Map.of("titre", s.titre().strip(), "du", s.debut().toString(), "au", s.fin().toString()));
        return ResponseEntity.created(URI.create("/contenus/promotions/" + id)).body(lire(id));
    }

    @PutMapping("/contenus/promotions/{id}")
    @Transactional
    Promotion modifier(@PathVariable UUID id, @Valid @RequestBody Saisie s) {
        var u = exiger();
        lire(id);
        valider(s);
        if (s.version() == null) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Version manquante.", "version", "obligatoire");
        }
        var n = jdbc.sql("""
                UPDATE contenu.promotion SET titre = :t, texte = :x, compagnie_code = :c, lien = :l, debut = :d, fin = :f, ordre = :o,
                       actif = :a, version = version + 1, modifie_le = :m
                WHERE id = :id AND version = :v
                """).param("id", id).param("t", s.titre().strip()).param("x", vide(s.texte())).param("c", s.compagnie())
                .param("l", s.lien() == null ? "SIMULATION" : s.lien()).param("d", s.debut()).param("f", s.fin()).param("o", s.ordre())
                .param("a", s.actif()).param("v", s.version()).param("m", utc(horloge.maintenant())).update();
        if (n == 0) {
            throw new ErreurMetier(CodeErreur.CONFLIT_VERSION, "La promotion a été modifiée entre-temps : rechargez-la.");
        }
        auditer(u, "CONTENU.PROMOTION_MODIFIEE", id, Map.of("actif", s.actif(), "du", s.debut().toString(), "au", s.fin().toString()));
        return lire(id);
    }

    @DeleteMapping("/contenus/promotions/{id}")
    @Transactional
    ResponseEntity<Void> supprimer(@PathVariable UUID id) {
        var u = exiger();
        var p = lire(id);
        cleImage(id).ifPresent(stockage::supprimer);
        jdbc.sql("DELETE FROM contenu.promotion WHERE id = :id").param("id", id).update();
        auditer(u, "CONTENU.PROMOTION_SUPPRIMEE", id, Map.of("titre", p.titre()));
        return ResponseEntity.noContent().build();
    }

    @PutMapping(value = "/contenus/promotions/{id}/image", consumes = {MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE})
    @Transactional
    ResponseEntity<Void> deposerImage(@PathVariable UUID id, HttpServletRequest requete) throws IOException {
        var u = exiger();
        lire(id);
        if (requete.getContentLengthLong() > TAILLE_MAX_IMAGE) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "L'image ne doit pas dépasser 1 Mo.");
        }
        byte[] contenu;
        try (var flux = requete.getInputStream()) {
            contenu = flux.readNBytes(TAILLE_MAX_IMAGE + 1);
        }
        if (contenu.length > TAILLE_MAX_IMAGE) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "L'image ne doit pas dépasser 1 Mo.");
        }
        var type = requete.getContentType() == null ? "" : requete.getContentType().split(";")[0].strip().toLowerCase(Locale.ROOT);
        var valide = (MediaType.IMAGE_PNG_VALUE.equals(type) && commencePar(contenu, PNG)) || (MediaType.IMAGE_JPEG_VALUE.equals(type) && commencePar(contenu, JPEG));
        if (!valide) {
            throw new ErreurMetier(CodeErreur.TYPE_MEDIA_NON_SUPPORTE, "L'image doit être un PNG ou un JPEG valide, conforme au type annoncé.");
        }
        var ancienne = cleImage(id);
        var cle = "promotions/" + id + "/" + UUID.randomUUID();
        stockage.deposer(cle, contenu, type);
        jdbc.sql("UPDATE contenu.promotion SET image_cle = :c, image_type = :t, version = version + 1, modifie_le = :m WHERE id = :id")
                .param("c", cle).param("t", type).param("m", utc(horloge.maintenant())).param("id", id).update();
        ancienne.ifPresent(stockage::supprimer);
        auditer(u, "CONTENU.PROMOTION_IMAGE", id, Map.of());
        return ResponseEntity.noContent().build();
    }

    // ---------- Outils ----------

    private static final String SELECT = """
            SELECT id, titre, texte, compagnie_code, lien, debut, fin, ordre, actif, image_cle, version, modifie_le,
                   (actif AND debut <= :j AND fin >= :j) AS en_cours
            FROM contenu.promotion
            """;

    private Promotion lire(UUID id) {
        return jdbc.sql(SELECT + " WHERE id = :id").param("id", id).param("j", horloge.aujourdhui()).query(this::promotion).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Promotion introuvable."));
    }

    private java.util.Optional<String> cleImage(UUID id) {
        return jdbc.sql("SELECT image_cle FROM contenu.promotion WHERE id = :id AND image_cle IS NOT NULL").param("id", id)
                .query(String.class).optional();
    }

    private Promotion promotion(ResultSet rs, int n) throws SQLException {
        var id = rs.getObject("id", UUID.class);
        return new Promotion(id, rs.getString("titre"), rs.getString("texte"), rs.getString("compagnie_code"), rs.getString("lien"),
                rs.getObject("debut", LocalDate.class), rs.getObject("fin", LocalDate.class), rs.getInt("ordre"), rs.getBoolean("actif"),
                rs.getBoolean("en_cours"), rs.getString("image_cle") == null ? null : "/promotions/" + id + "/image", rs.getInt("version"),
                rs.getObject("modifie_le", OffsetDateTime.class).toInstant());
    }

    private void valider(Saisie s) {
        if (s.fin().isBefore(s.debut())) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "La fin précède le début.", "fin", "au plus tôt le jour de début");
        }
    }

    private Utilisateur exiger() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(PERMISSION)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas gérer les promotions.");
        }
        return u;
    }

    private void auditer(Utilisateur u, String action, UUID id, Map<String, Object> details) {
        journal.enregistrer(EvenementAudit.succes(action).parActeur(u.compteId(), u.operateurId()).surCible("promotion", id.toString())
                .avecDetails(details));
    }

    private static boolean commencePar(byte[] c, byte[] s) {
        return c.length >= s.length && Arrays.equals(c, 0, s.length, s, 0, s.length);
    }

    private static String vide(String v) {
        return v == null || v.isBlank() ? null : v.strip();
    }

    private static OffsetDateTime utc(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }
}
