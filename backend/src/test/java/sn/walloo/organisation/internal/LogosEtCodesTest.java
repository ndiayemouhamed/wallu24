package sn.walloo.organisation.internal;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;

/** Règles sans base de données : code opérateur (O1), contrôle et assainissement des logos (O7). */
class LogosEtCodesTest {

    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0, 0, 13};

    // ---------- Code opérateur ----------

    @Test
    void codeOperateurSansAccentsNiCaracteresSpeciaux() {
        assertThat(ServiceOrganisation.codeOperateur("SN", "Walloo", 1)).isEqualTo("SN-WALLOO-0001");
        assertThat(ServiceOrganisation.codeOperateur("SN", "Société Générale d'Assurance", 42))
                .isEqualTo("SN-SOCIETEGENERALEDASSURANCE-0042");
        assertThat(ServiceOrganisation.codeOperateur("CI", "!!!", 7)).isEqualTo("CI-OPERATEUR-0007");
        assertThat(ServiceOrganisation.codeOperateur("SN", "A".repeat(50), 9999))
                .matches("^[A-Z]{2}-[A-Z0-9]{1,30}-[0-9]{4}$").hasSize(2 + 1 + 30 + 1 + 4);
    }

    // ---------- Contrôle des logos ----------

    @Test
    void pngEtJpegReconnusParLeurSignature() {
        assertThat(ServiceLogos.valider(PNG, "image/png").type()).isEqualTo("image/png");
        assertThat(ServiceLogos.valider(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00}, "image/jpeg").type())
                .isEqualTo("image/jpeg");
    }

    @Test
    void contenuNonConformeAuTypeAnnonceRefuse() {
        assertRefus(() -> ServiceLogos.valider(PNG, "image/jpeg"), CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
        assertRefus(() -> ServiceLogos.valider("pas une image".getBytes(UTF_8), "image/png"), CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
        assertRefus(() -> ServiceLogos.valider(PNG, "image/gif"), CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
        assertRefus(() -> ServiceLogos.valider(new byte[0], "image/png"), CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
    }

    @Test
    void auDelaDUnMegaOctetRefuse() {
        var gros = new byte[ServiceLogos.TAILLE_MAX + 1];
        System.arraycopy(PNG, 0, gros, 0, PNG.length);
        assertRefus(() -> ServiceLogos.valider(gros, "image/png"), CodeErreur.FICHIER_TROP_VOLUMINEUX);
        var limite = new byte[ServiceLogos.TAILLE_MAX];
        System.arraycopy(PNG, 0, limite, 0, PNG.length);
        assertThat(ServiceLogos.valider(limite, "image/png").contenu()).hasSize(ServiceLogos.TAILLE_MAX);
    }

    // ---------- Assainissement SVG ----------

    @Test
    void svgAssainiGardeLeDessin() throws Exception {
        var svg = """
                <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
                     viewBox="0 0 10 10" onload="alert(1)">
                  <script>alert('x')</script>
                  <defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs>
                  <rect width="10" height="10" fill="url(#g)" onclick="voler()"/>
                  <a href="https://exemple.test"><circle r="2"/></a>
                  <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
                  <image href="https://exemple.test/pixel.png"/>
                  <use xlink:href="#g"/>
                  <use xlink:href="https://exemple.test/sprite.svg#x"/>
                  <path d="M0 0L10 10" style="fill:url(https://exemple.test/x)"/>
                  <style>@import url(https://exemple.test/x.css);</style>
                  <!-- commentaire -->
                </svg>
                """;

        var propre = new String(NettoyeurSvg.nettoyer(svg.getBytes(UTF_8)), UTF_8);

        assertThat(propre).contains("<rect", "fill=\"url(#g)\"", "linearGradient", "<path", "xlink:href=\"#g\"")
                .doesNotContain("script", "alert", "onload", "onclick", "foreignObject", "<image", "<a ",
                        "exemple.test", "<style", "@import", "commentaire");
    }

    @Test
    void svgAvecDtdOuEntitesRefuse() {
        var xxe = """
                <?xml version="1.0"?>
                <!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
                <svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>
                """;
        assertThatThrownBy(() -> NettoyeurSvg.nettoyer(xxe.getBytes(UTF_8))).isInstanceOf(NettoyeurSvg.SvgInvalide.class);
    }

    @Test
    void documentQuiNEstPasUnSvgRefuse() {
        assertThatThrownBy(() -> NettoyeurSvg.nettoyer("<html><body/></html>".getBytes(UTF_8)))
                .isInstanceOf(NettoyeurSvg.SvgInvalide.class);
        assertThatThrownBy(() -> NettoyeurSvg.nettoyer("<svg>sans espace de noms</svg>".getBytes(UTF_8)))
                .isInstanceOf(NettoyeurSvg.SvgInvalide.class);
        assertThatThrownBy(() -> NettoyeurSvg.nettoyer("pas du xml".getBytes(UTF_8)))
                .isInstanceOf(NettoyeurSvg.SvgInvalide.class);
        assertRefus(() -> ServiceLogos.valider("pas du xml".getBytes(UTF_8), "image/svg+xml"), CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
    }

    private static void assertRefus(org.assertj.core.api.ThrowableAssert.ThrowingCallable appel, CodeErreur code) {
        assertThatThrownBy(appel).isInstanceOf(ErreurMetier.class)
                .satisfies(e -> assertThat(((ErreurMetier) e).code()).isEqualTo(code));
    }
}
