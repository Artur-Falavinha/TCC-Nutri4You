package com.nutri4you.backend.service;

import com.nutri4you.backend.dto.*;
import com.nutri4you.backend.exception.AnamneseConflictException;
import com.nutri4you.backend.exception.AnamneseValidationException;
import com.nutri4you.backend.model.*;
import com.nutri4you.backend.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AnamneseService {
    private static final int LIMITE_OBSERVACOES = 5000;
    private static final Set<String> CAMPOS_ATENDIMENTO = Set.of(
        "height", "weight",
        "foodPreferences", "typicalDay", "diet", "dietOther", "supplement", "supplementDetails",
        "diagnoses", "diagnosisOther", "medication", "medicationDetails", "allergy", "allergyDetails",
        "recentExams", "exam", "examOther", "digestiveHealth", "physicalActivity", "activities", "activityOther");
    private final GestaoPacienteService patients;
    private final AnamneseRepository records;
    private final PerguntaAnamneseRepository questions;
    private final RespostaAnamneseRepository answers;
    private final AnamneseCatalog catalog;
    private final ObjectMapper mapper;
    private final EntityManager entityManager;

    public AnamneseService(GestaoPacienteService patients, AnamneseRepository records,
        PerguntaAnamneseRepository questions, RespostaAnamneseRepository answers,
        AnamneseCatalog catalog, ObjectMapper mapper, EntityManager entityManager) {
        this.patients = patients;
        this.records = records;
        this.questions = questions;
        this.answers = answers;
        this.catalog = catalog;
        this.mapper = mapper;
        this.entityManager = entityManager;
    }

    @Transactional(readOnly = true)
    public AnamneseResponse get(Nutricionista nutritionist, Integer patientId) {
        var patient = patients.buscarPorId(nutritionist, patientId);
        return response(patient, records.findById(patientId).orElse(null));
    }

    @Transactional
    public AnamneseResponse save(Nutricionista nutritionist, Integer patientId, AnamneseRequest request) {
        var patient = patients.buscarPorId(nutritionist, patientId);
        if (request == null) throw new IllegalArgumentException("Informe os dados da anamnese.");
        // Serializa também a criação da primeira anamnese do paciente.
        entityManager.find(Paciente.class, patientId, LockModeType.PESSIMISTIC_WRITE);
        var record = records.findById(patientId).orElse(null);
        checkVersion(record, request.versao());

        Set<String> campos = camposAtuais();
        var preenchimento = respostasPublicadas(patientId, campos);
        var recuperado = preenchimentoAnterior(record, campos);
        if (recuperado != null) preenchimento.putAll(recuperado);
        if (request.respostas() != null) preenchimento.putAll(request.respostas());
        var clean = catalog.validate(preenchimento);
        var observacoes = request.observacoesNutricionista() == null
            ? record == null ? null : record.observacoesNutricionista
            : validarObservacoes(request.observacoesNutricionista());
        if (record == null) {
            record = new Anamnese();
            record.pacienteId = patientId;
        }
        record.nutricionistaId = nutritionist.getId();
        record.atualizadaEm = Instant.now();
        record.finalizadaEm = record.atualizadaEm;
        record.observacoesNutricionista = observacoes;
        persistAnswers(patientId, clean, record.atualizadaEm);
        record.rascunho = null;
        return response(patient, records.saveAndFlush(record));
    }

    private String validarObservacoes(JsonNode valor) {
        if (valor.isNull()) return null;
        if (!valor.isTextual()) throw new AnamneseValidationException(Map.of(
            "observacoesNutricionista", "Informe um texto válido."));
        String texto = valor.asText();
        if (texto.length() > LIMITE_OBSERVACOES) throw new AnamneseValidationException(Map.of(
            "observacoesNutricionista", "Use até " + LIMITE_OBSERVACOES + " caracteres."));
        return texto.isBlank() ? null : texto;
    }

    private void checkVersion(Anamnese record, Long version) {
        if (!Objects.equals(record == null ? null : record.versao, version))
            throw new AnamneseConflictException();
    }

    private void persistAnswers(Integer patientId, Map<String, Object> clean, Instant now) {
        var questionMap = questions.findByCodigoIsNotNull().stream()
            .collect(Collectors.toMap(q -> q.codigo, Function.identity()));
        var existing = answers.findByPacienteId(patientId).stream()
            .filter(a -> a.pergunta.codigo != null)
            .collect(Collectors.toMap(a -> a.pergunta.codigo, Function.identity()));
        for (var field : catalog.fields()) {
            var answer = existing.get(field.key());
            if (!clean.containsKey(field.key())) {
                if (answer != null) answers.delete(answer);
                continue;
            }
            var question = questionMap.get(field.key());
            if (question == null || !Boolean.TRUE.equals(question.ativo))
                throw new IllegalStateException("Catálogo de anamnese não foi migrado: " + field.key());
            var texto = mapper.writeValueAsString(clean.get(field.key()));
            if (answer != null && Objects.equals(answer.texto, texto)) continue;
            if (answer == null) {
                answer = new RespostaAnamnese();
                answer.pacienteId = patientId;
                answer.pergunta = question;
            }
            answer.texto = texto;
            answer.atualizadaEm = LocalDateTime.ofInstant(now, ZoneOffset.UTC);
            answers.save(answer);
        }
        answers.flush();
    }

    Map<String, Object> respostasFinalizadas(Integer patientId) {
        return records.findById(patientId).filter(record -> record.finalizadaEm != null)
            .map(record -> respostasPublicadas(patientId, CAMPOS_ATENDIMENTO))
            .orElseGet(Map::of);
    }

    private Set<String> camposAtuais() {
        return catalog.fields().stream()
            .map(AnamneseCatalog.Field::key)
            .collect(Collectors.toSet());
    }

    private Map<String, Object> respostasPublicadas(Integer patientId, Set<String> currentFields) {
        Map<String, Object> published = new LinkedHashMap<>();
        for (var answer : answers.findByPacienteId(patientId)) {
            if (answer.pergunta.codigo != null && currentFields.contains(answer.pergunta.codigo))
                published.put(answer.pergunta.codigo, mapper.readValue(answer.texto, Object.class));
        }
        return published;
    }

    private Map<String, Object> preenchimentoAnterior(Anamnese record, Set<String> campos) {
        if (record == null || record.rascunho == null) return null;
        Map<String, Object> preenchimento = mapper.readValue(record.rascunho, new TypeReference<>() {});
        preenchimento.keySet().retainAll(campos);
        return preenchimento;
    }

    private AnamneseResponse response(PacienteResponseDTO patient, Anamnese record) {
        Set<String> campos = camposAtuais();
        Map<String, Object> respostas = respostasPublicadas(patient.id(), campos);
        String status = record != null && record.finalizadaEm != null ? "FINALIZADA" : "NAO_INICIADA";
        return new AnamneseResponse(patient, record == null ? null : record.versao, status,
            respostas, preenchimentoAnterior(record, campos),
            record == null ? null : record.observacoesNutricionista, record == null ? null : record.finalizadaEm,
            record == null ? null : record.atualizadaEm);
    }
}
