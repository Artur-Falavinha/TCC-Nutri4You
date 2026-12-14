package com.nutri4you.backend.dto;

import com.nutri4you.backend.model.NotificacaoRespostaVinculo.Tipo;
import java.time.Instant;

public record NotificacaoVinculoPacienteDTO(Long id, Integer nutricionistaId, String nutricionistaNome,
                                           Tipo tipo, Instant criadaEm) {}
