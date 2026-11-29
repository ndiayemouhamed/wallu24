package sn.walloo.common.internal;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;

class GestionnaireErreursTest {

    record Saisie(@NotBlank String nom, @Min(1) int puissance) {}

    @RestController
    static class ControleurDeTest {
        @GetMapping("/metier")
        void metier() {
            throw ErreurMetier.surChamp(CodeErreur.CATEGORIE_NON_SUPPORTEE,
                    "Aucun barème n'existe pour cette catégorie.", "vehicule.categorie", "valeur reçue 4");
        }

        @GetMapping("/panne")
        void panne() {
            throw new IllegalStateException("secret technique");
        }

        @PostMapping("/saisie")
        void saisie(@Valid @RequestBody Saisie saisie) {}
    }

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new ControleurDeTest())
            .setControllerAdvice(new GestionnaireErreurs())
            .build();

    @Test
    void erreurMetier() throws Exception {
        mvc.perform(get("/metier"))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("CATEGORIE_NON_SUPPORTEE"))
                .andExpect(jsonPath("$.type").value("urn:walloo24:erreur:categorie-non-supportee"))
                .andExpect(jsonPath("$.title").value("Catégorie non prise en charge"))
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.instance").value("/metier"))
                .andExpect(jsonPath("$.erreurs[0].champ").value("vehicule.categorie"));
    }

    @Test
    void validation() throws Exception {
        mvc.perform(post("/saisie").contentType(MediaType.APPLICATION_JSON).content("{\"nom\":\"\",\"puissance\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ECHOUEE"))
                .andExpect(jsonPath("$.erreurs.length()").value(2))
                .andExpect(jsonPath("$.erreurs[0].champ").value("nom"))
                .andExpect(jsonPath("$.erreurs[1].champ").value("puissance"));
    }

    @Test
    void corpsIllisible() throws Exception {
        mvc.perform(post("/saisie").contentType(MediaType.APPLICATION_JSON).content("{pas du json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("REQUETE_INVALIDE"));
    }

    @Test
    void erreurDuFrameworkRecoitUnCode() throws Exception {
        mvc.perform(delete("/metier"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHODE_NON_SUPPORTEE"));
        mvc.perform(post("/saisie").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("TYPE_MEDIA_NON_SUPPORTE"));
    }

    @Test
    void erreurInattendueSansDetailTechnique() throws Exception {
        mvc.perform(get("/panne"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("ERREUR_INTERNE"))
                .andExpect(content().string(not(containsString("secret technique"))));
    }
}
