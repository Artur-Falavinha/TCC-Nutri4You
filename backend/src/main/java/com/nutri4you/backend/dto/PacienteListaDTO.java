package com.nutri4you.backend.dto;

import java.time.LocalDate;

public record PacienteListaDTO(
        Integer id,
        String nome,
        String email,
        String telefone,
        String sexo,
        LocalDate dataNascimento,
        boolean relacaoAtiva) {
}
