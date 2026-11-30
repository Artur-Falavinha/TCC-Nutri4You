package com.nutri4you.backend.dto;
import tools.jackson.databind.JsonNode;
import java.util.Map;
public record AnamneseRequest(Long versao, Map<String, Object> respostas, JsonNode observacoesNutricionista) {}
