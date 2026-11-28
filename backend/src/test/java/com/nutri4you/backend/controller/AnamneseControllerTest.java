package com.nutri4you.backend.controller;

import com.nutri4you.backend.service.PrivacidadeService;
import com.nutri4you.backend.model.*;
import com.nutri4you.backend.repository.*;
import com.nutri4you.backend.security.TokenService;
import com.nutri4you.backend.service.AnamneseCatalog;
import com.nutri4you.backend.support.TestDataFactory;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.*;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.JsonNode;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AnamneseControllerTest {
    @Autowired PrivacidadeService privacidade;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired AnamneseCatalog catalog;
    @Autowired PacienteRepository patients;
    @Autowired NutricionistaRepository nutritionists;
    @Autowired ConsultaRepository consultations;
    @Autowired RelacaoClinicaRepository relations;
    @Autowired PerguntaAnamneseRepository questions;
    @Autowired RespostaAnamneseRepository answers;
    @Autowired AnamneseRepository records;
    @Autowired PasswordEncoder encoder;
    @Autowired TokenService tokens;
    private Paciente patient;
    private Nutricionista nutritionist;
    private String token;
    private String path;

    @BeforeEach void seed() {
        nutritionist = nutritionists.save(TestDataFactory.nutricionista(encoder));
        patient = patients.save(TestDataFactory.pacienteConfirmado(encoder));
        TestDataFactory.registrarAceite(privacidade, nutritionist, patient);
        consultations.save(TestDataFactory.consulta(patient, nutritionist));
        relations.save(RelacaoClinica.criar(patient, nutritionist));
        token = "Bearer " + tokens.gerarToken(nutritionist);
        path = "/api/v1/gestao-pacientes/" + patient.getId() + "/anamnese";
        for (var field : catalog.fields()) {
            var question = new PerguntaAnamnese();
            question.codigo = field.key();
            question.texto = field.label();
            question.categoria = field.section();
            question.tipo = field.type();
            question.ativo = true;
            questions.save(question);
        }
    }

    @Test void noTokenOrPatientRoleCannotReadOrWrite() throws Exception {
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(put(path).contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
        mvc.perform(get(path).header("Authorization", "Bearer " + tokens.gerarToken(patient)))
            .andExpect(status().isForbidden());
    }

    @Test void unrelatedNutritionistCannotReadOrWrite() throws Exception {
        var other = nutritionists.save(TestDataFactory.nutricionistaConfirmado("Outro", "other@example.test", encoder.encode("secret"), "CRN-OTHER"));
        TestDataFactory.registrarAceite(privacidade, other);
        String otherToken = "Bearer " + tokens.gerarToken(other);
        mvc.perform(get(path).header("Authorization", otherToken)).andExpect(status().isForbidden());
        mvc.perform(put(path).header("Authorization", otherToken)
            .contentType(MediaType.APPLICATION_JSON).content("{\"respostas\":{}}")).andExpect(status().isForbidden());
    }

    @Test void activeRelationWithoutConsultationGrantsAccess() throws Exception {
        consultations.deleteAll();
        mvc.perform(get(path).header("Authorization", token)).andExpect(status().isOk());
    }

    @Test void startsEmptyWithIdentificationFromDatabase() throws Exception {
        mvc.perform(get(path).header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("NAO_INICIADA"))
            .andExpect(jsonPath("$.data.paciente.nome").value(patient.getNome()))
            .andExpect(jsonPath("$.data.versao").isEmpty());
        assertEquals(0, records.count());
    }

    @Test void savesIncompleteAnswersAndKeepsConditionalYesWithoutDetails() throws Exception {
        save(null, Map.of("profession", "   ", "allergy", "Sim", "medication", "Sim", "physicalActivity", "Sim"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("FINALIZADA"))
            .andExpect(jsonPath("$.data.respostas.allergy").value("Sim"))
            .andExpect(jsonPath("$.data.respostas.medication").value("Sim"))
            .andExpect(jsonPath("$.data.respostas.physicalActivity").value("Sim"))
            .andExpect(jsonPath("$.data.respostas.profession").doesNotExist())
            .andExpect(jsonPath("$.data.respostas.allergyDetails").doesNotExist())
            .andExpect(jsonPath("$.data.respostas.medicationDetails").doesNotExist())
            .andExpect(jsonPath("$.data.respostas.activities").doesNotExist())
            .andExpect(jsonPath("$.data.preenchimentoAnterior").isEmpty());
        assertEquals(3, answers.count());
    }

    @Test void validatesOnlyValuesProvidedAndKeepsNumericLimits() throws Exception {
        save(null, Map.of("allergy", "Talvez", "profession", List.of("x"),
                "mealsPerDay", 2.5, "phone", "123"))
            .andExpect(status().isUnprocessableContent())
            .andExpect(jsonPath("$.fields.allergy").exists())
            .andExpect(jsonPath("$.fields.profession").exists())
            .andExpect(jsonPath("$.fields.mealsPerDay").exists())
            .andExpect(jsonPath("$.fields.phone").exists());
        save(null, Map.of("mealsPerDay", "1e1"))
            .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.fields.mealsPerDay").exists());
        save(null, Map.of("mealsPerDay", 21))
            .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.fields.mealsPerDay").exists());
        save(null, Map.of("profession", "x".repeat(81))).andExpect(status().isUnprocessableContent());
        save(null, Map.of("mealsPerDay", 20, "height", 1.75, "weight", 70.25))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.respostas.weight").value(70.25));
    }

    @Test void unknownFieldsAreRejected() throws Exception {
        save(null, Map.of("id_paciente", 999))
            .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.fields.id_paciente").exists());
    }

    @Test void savesMultipleVisibleCheckboxValuesIncludingCanonicallyEquivalentLegacyOptions() throws Exception {
        String objetivo = "Melhorar saúde geral / disposição e hábitos alimentares";
        save(null, Map.of("objectives", List.of("Perder peso", "Ganhar massa muscular",
                Normalizer.normalize(objetivo, Normalizer.Form.NFD) + " ", objetivo)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.respostas.objectives.length()").value(3))
            .andExpect(jsonPath("$.data.respostas.objectives[2]").value(objetivo));
        mvc.perform(get(path).header("Authorization", token)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.respostas.objectives[1]").value("Ganhar massa muscular"));
    }

    @Test void rejectsUnknownCheckboxValuesAndExplainsExclusiveOptions() throws Exception {
        save(null, Map.of("objectives", "Perder peso")).andExpect(status().isUnprocessableContent())
            .andExpect(jsonPath("$.fields.objectives").value("Informe uma lista de opções."));
        save(null, Map.of("objectives", List.of("Opção inexistente"))).andExpect(status().isUnprocessableContent())
            .andExpect(jsonPath("$.fields.objectives").value("Há uma opção que não pertence a esta pergunta."));
        save(null, Map.of("diagnoses", List.of("Nenhum diagnóstico", "Diabetes")))
            .andExpect(status().isUnprocessableContent())
            .andExpect(jsonPath("$.fields.diagnoses").value("A opção 'Nenhum diagnóstico' não pode ser combinada com outras."));
    }

    @Test void mergesPartialChangesAndClearsOnlyExplicitAndInapplicableAnswers() throws Exception {
        long versao = version(save(null, Map.of("profession", "Professor", "weight", 75, "height", 1.8,
            "allergy", "Sim", "allergyDetails", "Amendoim", "recentExams", "Sim", "exam", "Outro",
            "examOther", "Exame anterior")).andExpect(status().isOk()));
        Map<String, Object> patch = new HashMap<>();
        patch.put("weight", null);
        patch.put("allergy", "Não");
        patch.put("recentExams", "Não");
        save(versao, patch).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.respostas.profession").value("Professor"))
            .andExpect(jsonPath("$.data.respostas.height").value(1.8))
            .andExpect(jsonPath("$.data.respostas.weight").doesNotExist())
            .andExpect(jsonPath("$.data.respostas.allergyDetails").doesNotExist())
            .andExpect(jsonPath("$.data.respostas.exam").doesNotExist())
            .andExpect(jsonPath("$.data.respostas.examOther").doesNotExist());
        assertEquals(1, records.count());
    }

    @Test void recoversLegacyFillingWithoutReplacingTheSavedReferenceUntilExplicitSave() throws Exception {
        long versao = version(save(null, Map.of("profession", "Professor", "weight", 75)).andExpect(status().isOk()));
        Anamnese existente = records.findById(patient.getId()).orElseThrow();
        existente.rascunho = "{\"profession\":\"Pesquisador\",\"allergy\":\"Sim\"}";
        records.flush();
        assertTrue(existente.versao > versao);
        mvc.perform(get(path).header("Authorization", token)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("FINALIZADA"))
            .andExpect(jsonPath("$.data.respostas.profession").value("Professor"))
            .andExpect(jsonPath("$.data.preenchimentoAnterior.profession").value("Pesquisador"));

        save(existente.versao, Map.of("mealsPerDay", 4)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.respostas.profession").value("Pesquisador"))
            .andExpect(jsonPath("$.data.respostas.weight").value(75))
            .andExpect(jsonPath("$.data.respostas.allergy").value("Sim"))
            .andExpect(jsonPath("$.data.respostas.mealsPerDay").value(4))
            .andExpect(jsonPath("$.data.preenchimentoAnterior").isEmpty());
        assertNull(records.findById(patient.getId()).orElseThrow().rascunho);
    }

    @Test void legacyOnlyRecordIsNotPublishedOnReadAndCannotBeDiscardedThroughOldRoutes() throws Exception {
        Anamnese legado = new Anamnese();
        legado.pacienteId = patient.getId();
        legado.nutricionistaId = nutritionist.getId();
        legado.atualizadaEm = Instant.now();
        legado.rascunho = "{\"profession\":\"Professor\"}";
        records.saveAndFlush(legado);

        mvc.perform(get(path).header("Authorization", token)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("NAO_INICIADA"))
            .andExpect(jsonPath("$.data.respostas").isEmpty())
            .andExpect(jsonPath("$.data.preenchimentoAnterior.profession").value("Professor"));
        mvc.perform(put(path + "/rascunho").header("Authorization", token)
            .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNotFound());
        mvc.perform(delete(path + "/rascunho").header("Authorization", token).param("versao", "0"))
            .andExpect(status().isNotFound());
        assertEquals(0, answers.count());
        assertNotNull(records.findById(patient.getId()).orElseThrow().rascunho);
    }

    @Test void staleWritesReturnConflictWithoutOverwrite() throws Exception {
        long versao = version(save(null, Map.of("profession", "Primeiro")).andExpect(status().isOk()));
        save(null, Map.of("profession", "Concorrente")).andExpect(status().isConflict());
        save(versao, Map.of("profession", "Segundo")).andExpect(status().isOk());
        save(versao, Map.of("profession", "Desatualizado")).andExpect(status().isConflict());
        mvc.perform(get(path).header("Authorization", token)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.respostas.profession").value("Segundo"));
    }

    @Test void recordsProfessionalNotesSeparatelyAndPreservesLineBreaks() throws Exception {
        String observacoes = "Primeira linha\nSegunda linha";
        long versao = version(saveBody(null, Map.of("allergy", "Sim"), Map.of("observacoesNutricionista", observacoes))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.observacoesNutricionista").value(observacoes))
            .andExpect(jsonPath("$.data.respostas.observacoesNutricionista").doesNotExist()));
        long novaVersao = version(save(versao, Map.of("medication", "Sim"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.observacoesNutricionista").value(observacoes)));
        assertEquals(2, answers.count());
        String tokenPaciente = "Bearer " + tokens.gerarToken(patient);
        mvc.perform(get(path).header("Authorization", tokenPaciente))
            .andExpect(status().isForbidden()).andExpect(jsonPath("$.data.observacoesNutricionista").doesNotExist());
        mvc.perform(get("/api/v1/usuarios/me/historico").header("Authorization", tokenPaciente))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.observacoesNutricionista").doesNotExist());
        saveBody(novaVersao, Map.of(), Map.of("observacoesNutricionista", "x".repeat(5001)))
            .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.fields.observacoesNutricionista").exists());
        saveBody(novaVersao, Map.of(), Collections.singletonMap("observacoesNutricionista", null))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.observacoesNutricionista").isEmpty());
    }

    @Test void missingPatientAndMalformedBodyHaveAppropriateStatus() throws Exception {
        mvc.perform(get("/api/v1/gestao-pacientes/2147483647/anamnese").header("Authorization", token))
            .andExpect(status().isNotFound());
        mvc.perform(put(path).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{"))
            .andExpect(status().isBadRequest());
    }

    private ResultActions save(Long version, Map<String, Object> values) throws Exception {
        return saveBody(version, values, Map.of());
    }

    private ResultActions saveBody(Long version, Map<String, Object> values, Map<String, Object> extras) throws Exception {
        Map<String, Object> body = new HashMap<>(extras);
        body.put("versao", version);
        body.put("respostas", values);
        return mvc.perform(put(path).header("Authorization", token)
            .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body)));
    }

    private long version(ResultActions action) throws Exception {
        JsonNode json = mapper.readTree(action.andReturn().getResponse().getContentAsString());
        return json.path("data").path("versao").asLong();
    }
}
