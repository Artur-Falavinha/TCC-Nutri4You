package com.nutri4you.backend.service;

import com.nutri4you.backend.exception.AnamneseValidationException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.*;

@Component
public class AnamneseCatalog {
    public record Condition(String key, List<String> values) {}
    public record Field(String key, String section, String label, String type, boolean required,
                        Integer maxLength, BigDecimal min, BigDecimal max, BigDecimal step,
                        String pattern, List<String> options, String exclusive, Condition when,
                        String image, String imageAlt) {}
    private final List<Field> fields;
    public AnamneseCatalog(ObjectMapper mapper) throws IOException {
        try (var stream = new ClassPathResource("anamnese-fields.json").getInputStream()) {
            fields = List.of(mapper.readValue(stream, Field[].class));
        }
    }
    public List<Field> fields() { return fields; }

    public boolean visible(Field field, Map<String, Object> values) {
        if (field.when() == null) return true;
        var parent = fields.stream().filter(f -> f.key().equals(field.when().key())).findFirst().orElseThrow();
        if (!visible(parent, values)) return false;
        Object answer = values.get(parent.key());
        return answer instanceof List<?> list
            ? list.stream().anyMatch(field.when().values()::contains)
            : field.when().values().contains(answer);
    }

    public Map<String, Object> validate(Map<String, Object> input) {
        Map<String, String> errors = new LinkedHashMap<>();
        Set<String> known = new HashSet<>();
        fields.forEach(f -> known.add(f.key()));
        input.keySet().stream().filter(k -> !known.contains(k))
            .forEach(k -> errors.put(k, "Campo desconhecido."));
        Map<String, Object> clean = new LinkedHashMap<>();
        for (Field field : fields) {
            if (!visible(field, clean)) continue;
            Object value = input.get(field.key());
            if (value instanceof String s) value = s.trim();
            if (value == null || "".equals(value)) continue;
            if ("checkbox".equals(field.type())) {
                validarCheckbox(field, value, clean, errors);
                continue;
            }
            String error = validateValue(field, value);
            if (error != null) errors.put(field.key(), error);
            else clean.put(field.key(), value);
        }
        if (!errors.isEmpty()) throw new AnamneseValidationException(errors);
        return clean;
    }

    private void validarCheckbox(Field field, Object value, Map<String, Object> clean, Map<String, String> errors) {
        if (!(value instanceof List<?> list)) {
            errors.put(field.key(), "Informe uma lista de opções.");
            return;
        }
        Set<String> selecionadas = new LinkedHashSet<>();
        for (Object opcao : list) {
            String canonica = opcao instanceof String texto ? opcaoCanonica(field, texto) : null;
            if (canonica == null) {
                errors.put(field.key(), "Há uma opção que não pertence a esta pergunta.");
                return;
            }
            selecionadas.add(canonica);
        }
        if (field.exclusive() != null && selecionadas.contains(field.exclusive()) && selecionadas.size() > 1) {
            errors.put(field.key(), "A opção '" + field.exclusive() + "' não pode ser combinada com outras.");
            return;
        }
        if (!selecionadas.isEmpty()) clean.put(field.key(), List.copyOf(selecionadas));
    }

    private String opcaoCanonica(Field field, String valor) {
        String normalizado = normalizarOpcao(valor);
        return field.options().stream().filter(opcao -> normalizarOpcao(opcao).equals(normalizado)).findFirst().orElse(null);
    }

    private String normalizarOpcao(String opcao) {
        return Normalizer.normalize(opcao.strip(), Normalizer.Form.NFC);
    }

    private String validateValue(Field field, Object value) {
        return switch (field.type()) {
            case "number", "range" -> {
                if (!(value instanceof Number)) yield "Informe um número válido.";
                BigDecimal n;
                try { n = new BigDecimal(value.toString()); }
                catch (NumberFormatException e) { yield "Informe um número válido."; }
                if (n.compareTo(field.min()) < 0 || n.compareTo(field.max()) > 0)
                    yield "Informe um valor entre " + field.min() + " e " + field.max() + ".";
                if (n.subtract(field.min()).remainder(field.step()).compareTo(BigDecimal.ZERO) != 0)
                    yield "Precisão inválida para este campo.";
                yield null;
            }
            case "select" -> field.options().contains(value) ? null : "Selecione uma opção válida.";
            default -> {
                if (!(value instanceof String s)) yield "Informe um texto válido.";
                if (s.length() > field.maxLength()) yield "Use até " + field.maxLength() + " caracteres.";
                if (field.pattern() != null && !s.matches(field.pattern())) yield "Formato inválido.";
                yield null;
            }
        };
    }
}
