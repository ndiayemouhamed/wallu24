package sn.walloo.contenu.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.zip.CRC32;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.Parametres;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;

/**
 * Pilotage de l'application mobile : feature flags et mises à jour de l'application installée.
 * L'application lit sa configuration au lancement ({@code GET /application/configuration}, public) ;
 * la plateforme la règle dans le back office. Les mises à jour du code JavaScript sont publiées
 * silencieusement par EAS Update (voir docs/mises-a-jour.md) ; ces seuils ne servent qu'aux
 * changements qui exigent un nouvel APK ou une nouvelle version iOS.
 */
@RestController
class ControleurApplication {

    static final String SEMVER = "^[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}$";
    static final List<String> PLATEFORMES_NATIVES = List.of("android", "ios");

    enum EtatMiseAJour { A_JOUR, CONSEILLEE, OBLIGATOIRE }

    record MiseAJour(EtatMiseAJour etat, String lien) {}

    record Configuration(Map<String, Boolean> fonctionnalites, MiseAJour miseAJour) {}

    record Fonctionnalite(String code, String libelle, String description, boolean actif, boolean android, boolean ios, boolean web,
                          String versionMin, int pourcentage, int version, Instant modifieLe) {}

    record SaisieFonctionnalite(@Pattern(regexp = "^[a-z][a-z0-9_]{1,39}$") String code,
                                @NotBlank @Size(min = 2, max = 80) String libelle, @Size(max = 300) String description,
                                @NotNull Boolean actif, @NotNull Boolean android, @NotNull Boolean ios, @NotNull Boolean web,
                                @Pattern(regexp = SEMVER) String versionMin, @NotNull @Min(0) @Max(100) Integer pourcentage,
                                @PositiveOrZero Integer version) {}

    /** Dernière version publiée sur Expo (lecture seule, ignorée en saisie). */
    record DerniereVersion(int numero, String page) {}

    record SeuilsPlateforme(@PositiveOrZero Integer buildMinimum, @PositiveOrZero Integer buildConseille,
                            @Size(max = 300) @Pattern(regexp = "^https://\\S+$") String lien, DerniereVersion derniere) {}

    record SeuilsMiseAJour(@Valid @NotNull SeuilsPlateforme android, @Valid @NotNull SeuilsPlateforme ios) {}

    private final JdbcClient jdbc;
    private final Parametres parametres;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final DerniereVersionExpo expo;

    ControleurApplication(JdbcClient jdbc, Parametres parametres, UtilisateurCourant utilisateurs, Horloge horloge, JournalAudit journal,
                          DerniereVersionExpo expo) {
        this.expo = expo;
        this.jdbc = jdbc;
        this.parametres = parametres;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
        this.journal = journal;
    }

    // ---------- Public (application mobile) ----------

    @GetMapping("/application/configuration")
    @Transactional(readOnly = true)
    ResponseEntity<Configuration> configuration(@RequestParam String plateforme, @RequestParam(required = false) String version,
                                                @RequestParam(required = false) Integer build, @RequestParam(required = false) UUID appareil) {
        if (!List.of("android", "ios", "web").contains(plateforme)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Plateforme inconnue.", "plateforme", "android, ios ou web");
        }
        if (version != null && !version.matches(SEMVER)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Version invalide.", "version", "au format 1.2.3");
        }
        var flags = new LinkedHashMap<String, Boolean>();
        for (var f : jdbc.sql(SELECT + " ORDER BY code").query(this::fonctionnalite).list()) {
            flags.put(f.code(), active(f, plateforme, version, appareil));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Configuration(flags, miseAJour(plateforme, build)));
    }

    static boolean active(Fonctionnalite f, String plateforme, String version, UUID appareil) {
        if (!f.actif()) return false;
        var cochee = switch (plateforme) {
            case "android" -> f.android();
            case "ios" -> f.ios();
            default -> f.web();
        };
        if (!cochee) return false;
        if (f.versionMin() != null && (version == null || comparer(version, f.versionMin()) < 0)) return false;
        if (f.pourcentage() >= 100) return true;
        if (f.pourcentage() <= 0 || appareil == null) return false;
        return seau(f.code(), appareil) < f.pourcentage();
    }

    /** Tirage stable de 0 à 99 : un appareil garde la même réponse quand on augmente le pourcentage. */
    static int seau(String code, UUID appareil) {
        var crc = new CRC32();
        crc.update((code + ":" + appareil).getBytes(StandardCharsets.UTF_8));
        return (int) (crc.getValue() % 100);
    }

    static int comparer(String a, String b) {
        var x = a.split("\\.");
        var y = b.split("\\.");
        for (int i = 0; i < 3; i++) {
            int c = Integer.compare(Integer.parseInt(x[i]), Integer.parseInt(y[i]));
            if (c != 0) return c;
        }
        return 0;
    }

    /**
     * Lien vide au back office : « Mettre à jour » mène à la dernière version publiée sur Expo (via
     * {@code /application/telechargement/…}), et elle est proposée dès qu'elle est plus récente que
     * le build installé, sans seuil à régler (phase de test).
     */
    private MiseAJour miseAJour(String plateforme, Integer build) {
        if (!PLATEFORMES_NATIVES.contains(plateforme) || build == null) {
            return new MiseAJour(EtatMiseAJour.A_JOUR, null); // la version web se met à jour seule
        }
        var s = seuils(plateforme);
        var derniere = s.lien() == null ? expo.derniere(plateforme) : Optional.<DerniereVersionExpo.Build>empty();
        var lien = s.lien() != null ? s.lien() : derniere.isPresent() ? cheminTelechargement(plateforme) : null;
        if (s.buildMinimum() != null && build < s.buildMinimum()) return new MiseAJour(EtatMiseAJour.OBLIGATOIRE, lien);
        if (s.buildConseille() != null && build < s.buildConseille()) return new MiseAJour(EtatMiseAJour.CONSEILLEE, lien);
        if (s.buildConseille() == null && derniere.isPresent() && derniere.get().numero() > build) {
            return new MiseAJour(EtatMiseAJour.CONSEILLEE, lien);
        }
        return new MiseAJour(EtatMiseAJour.A_JOUR, null);
    }

    static String cheminTelechargement(String plateforme) {
        return "/application/telechargement/" + plateforme;
    }

    /** Lien fixe vers la dernière version installable : page Expo du dernier build, sinon lien du back office. */
    @GetMapping("/application/telechargement/{plateforme}")
    @Transactional(readOnly = true)
    ResponseEntity<Void> telecharger(@PathVariable String plateforme) {
        if (!PLATEFORMES_NATIVES.contains(plateforme)) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Plateforme inconnue.");
        }
        var cible = expo.derniere(plateforme).map(DerniereVersionExpo.Build::page).or(() -> Optional.ofNullable(seuils(plateforme).lien()))
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Aucune version à télécharger."));
        return ResponseEntity.status(302).location(URI.create(cible)).cacheControl(CacheControl.noStore()).build();
    }

    // ---------- Back office (plateforme) ----------

    @GetMapping("/application/fonctionnalites")
    @Transactional(readOnly = true)
    List<Fonctionnalite> lister() {
        exiger();
        return jdbc.sql(SELECT + " ORDER BY code").query(this::fonctionnalite).list();
    }

    @PostMapping("/application/fonctionnalites")
    @Transactional
    ResponseEntity<Fonctionnalite> creer(@Valid @RequestBody SaisieFonctionnalite s) {
        var u = exiger();
        if (s.code() == null) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Code manquant.", "code", "obligatoire");
        }
        if (jdbc.sql("SELECT count(*) FROM contenu.fonctionnalite WHERE code = :c").param("c", s.code()).query(Integer.class).single() > 0) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce code existe déjà.", "code", "déjà utilisé");
        }
        jdbc.sql("""
                INSERT INTO contenu.fonctionnalite (code, libelle, description, actif, android, ios, web, version_min, pourcentage, modifie_le)
                VALUES (:c, :l, :d, :a, :an, :io, :w, :v, :p, :m)
                """).param("c", s.code()).param("l", s.libelle().strip()).param("d", vide(s.description())).param("a", s.actif())
                .param("an", s.android()).param("io", s.ios()).param("w", s.web()).param("v", vide(s.versionMin()))
                .param("p", s.pourcentage()).param("m", utc(horloge.maintenant())).update();
        auditer(u, "CONTENU.FONCTIONNALITE_CREEE", s.code(), details(s));
        return ResponseEntity.created(URI.create("/application/fonctionnalites/" + s.code())).body(lire(s.code()));
    }

    @PutMapping("/application/fonctionnalites/{code}")
    @Transactional
    Fonctionnalite modifier(@PathVariable String code, @Valid @RequestBody SaisieFonctionnalite s) {
        var u = exiger();
        lire(code);
        if (s.version() == null) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Version manquante.", "version", "obligatoire");
        }
        var n = jdbc.sql("""
                UPDATE contenu.fonctionnalite SET libelle = :l, description = :d, actif = :a, android = :an, ios = :io, web = :w,
                       version_min = :v, pourcentage = :p, version = version + 1, modifie_le = :m
                WHERE code = :c AND version = :ver
                """).param("c", code).param("l", s.libelle().strip()).param("d", vide(s.description())).param("a", s.actif())
                .param("an", s.android()).param("io", s.ios()).param("w", s.web()).param("v", vide(s.versionMin()))
                .param("p", s.pourcentage()).param("ver", s.version()).param("m", utc(horloge.maintenant())).update();
        if (n == 0) {
            throw new ErreurMetier(CodeErreur.CONFLIT_VERSION, "La fonctionnalité a été modifiée entre-temps : rechargez-la.");
        }
        auditer(u, "CONTENU.FONCTIONNALITE_MODIFIEE", code, details(s));
        return lire(code);
    }

    @DeleteMapping("/application/fonctionnalites/{code}")
    @Transactional
    ResponseEntity<Void> supprimer(@PathVariable String code) {
        var u = exiger();
        lire(code);
        jdbc.sql("DELETE FROM contenu.fonctionnalite WHERE code = :c").param("c", code).update();
        auditer(u, "CONTENU.FONCTIONNALITE_SUPPRIMEE", code, Map.of());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/application/mises-a-jour")
    @Transactional(readOnly = true)
    SeuilsMiseAJour lireSeuils() {
        exiger();
        return new SeuilsMiseAJour(avecDerniere("android"), avecDerniere("ios"));
    }

    @PutMapping("/application/mises-a-jour")
    @Transactional
    SeuilsMiseAJour modifierSeuils(@Valid @RequestBody SeuilsMiseAJour s) {
        var u = exiger();
        for (var p : PLATEFORMES_NATIVES) {
            var v = "android".equals(p) ? s.android() : s.ios();
            if (v.buildMinimum() != null && v.buildConseille() != null && v.buildConseille() < v.buildMinimum()) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Le build conseillé précède le build minimum.",
                        p + ".buildConseille", "au moins le build minimum");
            }
            if ((v.buildMinimum() != null || v.buildConseille() != null) && vide(v.lien()) == null && !expo.configuree()) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Lien de téléchargement manquant (pas de jeton Expo sur le serveur).",
                        p + ".lien", "obligatoire");
            }
            parametres.ecrire(cle(p, "build-minimum"), v.buildMinimum() == null ? "" : v.buildMinimum().toString(), u.compteId());
            parametres.ecrire(cle(p, "build-conseille"), v.buildConseille() == null ? "" : v.buildConseille().toString(), u.compteId());
            parametres.ecrire(cle(p, "lien"), v.lien() == null ? "" : v.lien().strip(), u.compteId());
        }
        var details = new LinkedHashMap<String, Object>();
        details.put("android", s.android().toString());
        details.put("ios", s.ios().toString());
        journal.enregistrer(EvenementAudit.succes("CONTENU.MISES_A_JOUR_MODIFIEES").parActeur(u.compteId(), u.operateurId())
                .surCible("application", "mises-a-jour").avecDetails(details));
        return lireSeuils();
    }

    // ---------- Outils ----------

    private static final String SELECT = """
            SELECT code, libelle, description, actif, android, ios, web, version_min, pourcentage, version, modifie_le
            FROM contenu.fonctionnalite
            """;

    private Fonctionnalite lire(String code) {
        return jdbc.sql(SELECT + " WHERE code = :c").param("c", code).query(this::fonctionnalite).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Fonctionnalité introuvable."));
    }

    private Fonctionnalite fonctionnalite(ResultSet rs, int n) throws SQLException {
        return new Fonctionnalite(rs.getString("code"), rs.getString("libelle"), rs.getString("description"), rs.getBoolean("actif"),
                rs.getBoolean("android"), rs.getBoolean("ios"), rs.getBoolean("web"), rs.getString("version_min"), rs.getInt("pourcentage"),
                rs.getInt("version"), rs.getObject("modifie_le", OffsetDateTime.class).toInstant());
    }

    private SeuilsPlateforme seuils(String p) {
        return new SeuilsPlateforme(entier(cle(p, "build-minimum")), entier(cle(p, "build-conseille")),
                vide(parametres.texte(cle(p, "lien"), "")), null);
    }

    private SeuilsPlateforme avecDerniere(String p) {
        var s = seuils(p);
        var d = expo.derniere(p).map(b -> new DerniereVersion(b.numero(), b.page())).orElse(null);
        return new SeuilsPlateforme(s.buildMinimum(), s.buildConseille(), s.lien(), d);
    }

    private Integer entier(String cle) {
        var v = parametres.texte(cle, "").strip();
        return v.isEmpty() ? null : Integer.valueOf(v);
    }

    private static String cle(String plateforme, String nom) {
        return "application." + plateforme + "." + nom;
    }

    private Utilisateur exiger() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale()) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Seule la plateforme pilote l'application.");
        }
        return u;
    }

    private void auditer(Utilisateur u, String action, String code, Map<String, Object> details) {
        journal.enregistrer(EvenementAudit.succes(action).parActeur(u.compteId(), u.operateurId()).surCible("fonctionnalite", code)
                .avecDetails(details));
    }

    private static Map<String, Object> details(SaisieFonctionnalite s) {
        var d = new LinkedHashMap<String, Object>();
        d.put("actif", s.actif());
        d.put("pourcentage", s.pourcentage());
        d.put("plateformes", (s.android() ? "android " : "") + (s.ios() ? "ios " : "") + (s.web() ? "web" : ""));
        if (s.versionMin() != null) d.put("versionMin", s.versionMin());
        return d;
    }

    private static String vide(String v) {
        return v == null || v.isBlank() ? null : v.strip();
    }

    private static OffsetDateTime utc(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }
}
