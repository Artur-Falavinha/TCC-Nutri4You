package com.nutri4you.backend.dto;

import com.nutri4you.backend.model.NotificacaoRespostaVinculo.Tipo;

import java.time.Instant;

public record NotificacaoRespostaVinculoDTO(Long id, Integer pacienteId, String pacienteNome,
                                           Tipo tipo, Instant criadaEm) {
}
