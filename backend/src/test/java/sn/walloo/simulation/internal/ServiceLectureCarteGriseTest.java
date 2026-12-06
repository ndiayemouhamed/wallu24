package sn.walloo.simulation.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import tools.jackson.databind.json.JsonMapper;

/** Remise en forme des champs lus sur la carte grise (données fictives). */
class ServiceLectureCarteGriseTest {

    private final JsonMapper json = JsonMapper.builder().build();
    static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16, 'J', 'F', 'I', 'F', 0};

    @Test
    void lesChampsSontRemisEnFormePourLaSimulation() {
        var lue = ServiceLectureCarteGrise.interpreter(json.readTree("""
                {"lisible": true, "immatriculation": "dk 1234 ab", "titulaire": "MME/MLE DIOP AWA",
                 "date_premiere_mise_en_circulation": "15/03/2018", "genre": "Voiture Particulière",
                 "carrosserie": "Berline", "marque": "Toyota", "modele": "Corolla", "energie": "Gas-oil",
                 "puissance_cv": "7 CV", "cylindree_cm3": 1600, "places": 5,
                 "categorie": "Véhicule Particulier Personnel", "a_verifier": ["puissance_cv", "inconnu"]}
                """));

        assertThat(lue.immatriculation()).isEqualTo("DK 1234 AB");
        assertThat(lue.titulaire()).isEqualTo("DIOP AWA");
        assertThat(lue.datePremiereMiseEnCirculation()).isEqualTo(LocalDate.of(2018, 3, 15));
        assertThat(lue.energie()).isEqualTo("DIESEL");
        assertThat(lue.puissanceCv()).isEqualTo(7);
        assertThat(lue.cylindreeCm3()).isEqualTo(1600);
        assertThat(lue.places()).isEqualTo(5);
        assertThat(lue.marque()).isEqualTo("Toyota");
        assertThat(lue.modele()).isEqualTo("Corolla");
        assertThat(lue.engin()).isNull();
        assertThat(lue.aVerifier()).containsExactly("puissanceCv");
    }

    @Test
    void unChampAbsentOuHorsBornesVautNull() {
        var lue = ServiceLectureCarteGrise.interpreter(json.readTree("""
                {"lisible": true, "immatriculation": "AA-001-BB", "puissance_cv": 0, "places": "beaucoup",
                 "date_premiere_mise_en_circulation": "31/02/2020", "energie": "Charbon"}
                """));

        assertThat(lue.puissanceCv()).isNull();
        assertThat(lue.places()).isNull();
        assertThat(lue.datePremiereMiseEnCirculation()).isNull();
        assertThat(lue.energie()).isNull();
        assertThat(lue.marque()).isNull();
        assertThat(lue.aVerifier()).isEmpty();
    }

    @Test
    void energiesEtEngins() {
        assertThat(ServiceLectureCarteGrise.energie("Essence")).isEqualTo("ESSENCE");
        assertThat(ServiceLectureCarteGrise.energie("SUPER")).isEqualTo("ESSENCE");
        assertThat(ServiceLectureCarteGrise.energie("Gazole")).isEqualTo("DIESEL");
        assertThat(ServiceLectureCarteGrise.energie("Électrique")).isEqualTo("ELECTRIQUE");
        assertThat(ServiceLectureCarteGrise.energie("Hybride essence")).isEqualTo("HYBRIDE");
        assertThat(ServiceLectureCarteGrise.engin("Motocyclette")).isEqualTo("MOTO");
        assertThat(ServiceLectureCarteGrise.engin("Cyclomoteur")).isEqualTo("MOTO");
        assertThat(ServiceLectureCarteGrise.engin("Tricycle")).isEqualTo("TRIPORTEUR");
        assertThat(ServiceLectureCarteGrise.engin("Voiture Particulière")).isNull();
    }

    @Test
    void uneCarteIllisibleEstRefusee() {
        assertThatThrownBy(() -> ServiceLectureCarteGrise.interpreter(json.readTree("{\"lisible\": false}")))
                .isInstanceOf(ErreurMetier.class)
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.CARTE_GRISE_ILLISIBLE);
        assertThatThrownBy(() -> ServiceLectureCarteGrise.interpreter(json.readTree("{\"lisible\": true, \"titulaire\": \"X\"}")))
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.CARTE_GRISE_ILLISIBLE);
    }

    @Test
    void lesEcartsDesModelesSansSortieStructureeSontToleres() {
        // « lisible » en texte, objet emballé, noms de l'API : la lecture passe quand même.
        var lue = ServiceLectureCarteGrise.interpreter(json.readTree(
                "{\"carte_grise\": {\"lisible\": \"true\", \"immatriculation\": \"AA-123-BB\", \"puissanceCv\": \"9 CV\"}}"));
        assertThat(lue.immatriculation()).isEqualTo("AA 123 BB");
        assertThat(lue.puissanceCv()).isEqualTo(9);
        // « lisible » absent mais des champs utiles : acceptée.
        assertThat(ServiceLectureCarteGrise.interpreter(json.readTree("{\"cylindree_cm3\": 125}")).cylindreeCm3()).isEqualTo(125);
        // « lisible » à "false" en texte : refusée.
        assertThatThrownBy(() -> ServiceLectureCarteGrise.interpreter(json.readTree("{\"lisible\": \"false\", \"cylindree_cm3\": 125}")))
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.CARTE_GRISE_ILLISIBLE);
    }

    @Test
    void seulesLesPhotosSontAcceptees() {
        assertThat(ServiceLectureCarteGrise.typeImage(JPEG)).isEqualTo("image/jpeg");
        assertThat(ServiceLectureCarteGrise.typeImage(new byte[] {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0})).isEqualTo("image/png");
        assertThat(ServiceLectureCarteGrise.typeImage("%PDF-1.7 pas une photo".getBytes())).isNull();

        var pdf = new MockMultipartFile("recto", "recto.jpg", "image/jpeg", "%PDF-1.7".getBytes());
        assertThatThrownBy(() -> ServiceLectureCarteGrise.image(pdf, "recto"))
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
        var lourd = new MockMultipartFile("recto", "recto.jpg", "image/jpeg", new byte[(int) ServiceLectureCarteGrise.TAILLE_MAX + 1]);
        assertThatThrownBy(() -> ServiceLectureCarteGrise.image(lourd, "recto"))
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.FICHIER_TROP_VOLUMINEUX);
    }

    @Test
    void sansCleLaLectureEstIndisponible() {
        var service = new ServiceLectureCarteGrise(new LecteurCarteGrise(json, "claude", "http://localhost:9/v1/messages", "", " ", "", "modele"));
        var photo = new MockMultipartFile("recto", "recto.jpg", "image/jpeg", JPEG);
        assertThatThrownBy(() -> service.lire(photo, photo))
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.LECTURE_INDISPONIBLE);
    }
}
