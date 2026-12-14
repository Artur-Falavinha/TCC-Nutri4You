package com.nutri4you.backend.controller;

import com.nutri4you.backend.dto.ApiResponse;
import com.nutri4you.backend.dto.NotificacaoVinculoPacienteDTO;
import com.nutri4you.backend.exception.AcessoNegadoException;
import com.nutri4you.backend.model.Paciente;
import com.nutri4you.backend.service.SolicitacaoVinculoService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;

@RestController
public class NotificacaoVinculoPacienteController {
    private final SolicitacaoVinculoService service;
    public NotificacaoVinculoPacienteController(SolicitacaoVinculoService service) { this.service = service; }

    @GetMapping("/api/v1/usuarios/me/notificacoes-vinculos")
    public ApiResponse<List<NotificacaoVinculoPacienteDTO>> listar(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof Paciente paciente))
            throw new AcessoNegadoException("Acesso restrito a pacientes.");
        return ApiResponse.ok(service.listarRespostasPaciente(paciente), "Notificações de vínculo carregadas.");
    }
}
